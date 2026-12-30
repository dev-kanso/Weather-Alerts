#!/usr/bin/env python3
"""Deployment checks. No network, no dependencies (Python 3.11+).
   python3 scripts/check_deploy.py                        structure and public files
   python3 scripts/check_deploy.py --release preview      also require filled-in values
   python3 scripts/check_deploy.py --release production
"""
import pathlib, re, sys, tomllib
root = pathlib.Path(__file__).resolve().parent.parent
release = sys.argv[sys.argv.index('--release') + 1] if '--release' in sys.argv else None
errors = []
def need(ok, message):
    if not ok: errors.append(message)

cfg = tomllib.loads((root / 'backend/wrangler.toml').read_text())
VARS = {'REGISTRATION_OPEN', 'MONITORING_ENABLED', 'NWS_CONTACT', 'WEB_ORIGIN', 'PUSH_ENABLED', 'VAPID_PUBLIC_KEY', 'VAPID_SUBJECT'}
monitor = re.search(r"MONITOR_CRON = '([^']+)'", (root / 'backend/src/constants.js').read_text())[1]
ids = []
for name in ('preview', 'production'):
    env = cfg['env'][name]
    v, db = env['vars'], env['d1_databases'][0]
    ids.append(db['database_id'])
    need(set(v) == VARS, f'{name}: vars differ from the expected list: {sorted(set(v) ^ VARS)}')
    for flag in ('REGISTRATION_OPEN', 'MONITORING_ENABLED', 'PUSH_ENABLED'):
        need(v.get(flag) in ('0', '1'), f'{name}: {flag} must be "0" or "1"')
    need(db['binding'] == 'DB' and db['database_name'] != cfg['d1_databases'][0]['database_name'], f'{name}: D1 binding/name')
    crons = env['triggers']['crons']
    need('17 * * * *' in crons, f'{name}: hourly cleanup cron missing')
    need(name != 'production' or monitor in crons, 'production: monitor cron does not match MONITOR_CRON')
    need('DATA_KEY' in env['secrets']['required'], f'{name}: DATA_KEY not required')
    if v.get('PUSH_ENABLED') == '1':
        need('VAPID_PRIVATE_KEY' in env['secrets']['required'], f'{name}: require VAPID_PRIVATE_KEY')
        need(re.fullmatch(r'[A-Za-z0-9_-]{87}', v['VAPID_PUBLIC_KEY']), f'{name}: VAPID_PUBLIC_KEY format')
        need(re.match(r'(mailto:[^\s@]+@[^\s@]+|https://\S+)$', v['VAPID_SUBJECT']), f'{name}: VAPID_SUBJECT')
    if v.get('MONITORING_ENABLED') == '1':
        need(v['NWS_CONTACT'], f'{name}: monitoring needs NWS_CONTACT')
    if release == name:
        need(re.fullmatch(r'[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}', db['database_id']), f'{name}: set the real database_id')
        need((root / 'dist/web/places/CA.json').exists(), 'build has no place data')
        if name == 'production' and v['REGISTRATION_OPEN'] == '1':
            need(v['PUSH_ENABLED'] == '1' and v['MONITORING_ENABLED'] == '1', 'open registration needs push and monitoring on')
            need('Not chosen yet' not in (root / 'dist/web/app.js').read_text(), 'privacy page has no contact')
need(len(set(ids)) == 2, 'preview and production share a database id')

text = (root / 'backend/wrangler.toml').read_text()
need(not re.search(r'^\s*(DATA_KEY|VAPID_PRIVATE_KEY|ALLOW_SIMULATED_ACTIVATION)\s*=', text, re.M), 'secret or development flag in wrangler.toml')
numbers = [p.name[:4] for p in sorted((root / 'backend/migrations').glob('*.sql'))]
need(numbers == [f'{i:04d}' for i in range(1, len(numbers) + 1)], 'migration numbering has a gap or duplicate')

dist = root / 'dist/web'
need(dist.exists(), 'run scripts/build.mjs first')
if dist.exists():
    need((dist / 'config.js').read_text() == "window.CONFIG = { api: '' };\n", 'dist config.js is not the live configuration')
    need('Springfield' not in (dist / 'mock.js').read_text(), 'sample data in build')
    for p in dist.rglob('*'):
        if p.is_file():
            need(not re.search(r'(^\.|\.(sqlite|pem|env|sql|toml|md)$)', p.name), f'unexpected public file {p.name}')
            if p.suffix in ('.js', '.json', '.html'):
                need(not re.search(r'DATA_KEY|VAPID_PRIVATE|PRIVATE KEY|ALLOW_SIMULATED', p.read_text()), f'secret name in {p.name}')
for e in errors: print('FAIL', e)
print(f'{len(errors)} problem(s)' if errors else f'OK ({release or "structure"})')
sys.exit(1 if errors else 0)
