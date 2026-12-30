#!/usr/bin/env python3
"""Read-only database report: integrity, retention, deletion and delivery. Run from the project root.
   python3 scripts/diagnose.py --env production          (uses Wrangler; needs your Cloudflare login)
   python3 scripts/diagnose.py --env preview
   python3 scripts/diagnose.py --sqlite path/to/db       (local file)
Prints counts and codes only: no places, addresses, tokens or message text.
Exit 0 when every must-be-zero check is zero, 1 otherwise."""
import json, pathlib, sqlite3, subprocess, sys

WRANGLER = 'wrangler@4.173.1'
NOW = "CAST(strftime('%s','now') AS INTEGER)"
H, D = 3600, 86400

def older(table, column, seconds, extra=''):
    return f'SELECT COUNT(*) AS n FROM {table} WHERE {column} <= {NOW} - {seconds}{extra}'

# Each must return n = 0. Retention checks allow two hours for the hourly cleanup.
MUST_BE_ZERO = {
    'deleted subscriptions still present': 'SELECT COUNT(*) AS n FROM subscriptions WHERE id IN (SELECT subscription_id FROM deletions)',
    'places kept with no subscriber': 'SELECT COUNT(*) AS n FROM locations WHERE place_id NOT IN (SELECT place_id FROM subscriptions)',
    'events whose subscription is gone': 'SELECT COUNT(*) AS n FROM alert_events WHERE subscription_id NOT IN (SELECT id FROM subscriptions)',
    'history whose subscription is gone': 'SELECT COUNT(*) AS n FROM notifications WHERE subscription_id NOT IN (SELECT id FROM subscriptions)',
    'pending sign-ups past 24 h': older('subscriptions', 'created_at', D + 2 * H, " AND status = 'pending'"),
    'history past 30 days': older('notifications', 'sent_at', 30 * D + 2 * H),
    'delivery results past 30 days': older('delivery_attempts', 'at', 30 * D + 2 * H),
    'closed alert events past 30 days': older('alert_events', 'closed_at', 30 * D + 2 * H),
    'throttle rows past 24 h': older('throttle', 'window_start', D + 2 * H),
    'deletion ledger past 8 days': older('deletions', 'deleted_at', 8 * D + 2 * H),
    'unshown test markers past 5 min': older('push_tests', 'at', 300 + 2 * H),
}
INFORMATION = {
    'subscriptions (pilot cap 100 active)': 'SELECT status, COUNT(*) AS n FROM subscriptions GROUP BY status',
    'places in use': 'SELECT COUNT(*) AS n FROM locations',
    'place mapping errors': 'SELECT point_error AS error, COUNT(*) AS n FROM locations WHERE point_error IS NOT NULL GROUP BY 1',
    'forecast feed': 'SELECT outcome, error, COUNT(*) AS n FROM feed_status GROUP BY 1, 2',
    'deliveries, last 24 h': f'SELECT kind, outcome, status, COUNT(*) AS n FROM delivery_attempts WHERE at > {NOW} - {D} GROUP BY 1, 2, 3',
    'notification queue': f"SELECT status, COUNT(*) AS n, ({NOW} - MIN(sent_at)) / 60 AS oldest_minutes FROM notifications WHERE status <> 'sent' GROUP BY 1",
    'monitor': f"""SELECT json_extract(data,'$.lastError.code') AS last_error, ({NOW} - json_extract(data,'$.lastError.at')) / 60 AS error_minutes_ago,
        ({NOW} - json_extract(data,'$.lastRunAt')) AS run_seconds_ago, ({NOW} - cleanup_at) / 60 AS cleanup_minutes_ago,
        MAX(0, COALESCE(json_extract(data,'$.pauseUntil'), 0) - {NOW}) AS paused_seconds FROM monitor_state""",
    'largest tables': """SELECT 'places' AS name, COUNT(*) AS n FROM places UNION ALL SELECT 'official_alerts', COUNT(*) FROM official_alerts
        UNION ALL SELECT 'alert_events', COUNT(*) FROM alert_events UNION ALL SELECT 'forecast_events', COUNT(*) FROM forecast_events""",
}

def runner():
    args = sys.argv[1:]
    if len(args) == 2 and args[0] == '--sqlite' and pathlib.Path(args[1]).is_file():
        db = sqlite3.connect(f'{pathlib.Path(args[1]).resolve().as_uri()}?mode=ro', uri=True)
        db.row_factory = sqlite3.Row
        return lambda sql: [dict(r) for r in db.execute(sql)]
    if len(args) == 2 and args[0] == '--env' and args[1] in ('preview', 'production'):
        backend = pathlib.Path(__file__).resolve().parent.parent / 'backend'
        def remote(sql):
            done = subprocess.run(['npx', WRANGLER, 'd1', 'execute', 'DB', '--remote', '--env', args[1], '--json', '--command', ' '.join(sql.split())],
                                  cwd=backend, capture_output=True, text=True, timeout=120)
            if done.returncode:
                raise RuntimeError((done.stderr or done.stdout).strip()[-400:])
            return json.loads(done.stdout)[0]['results']
        return remote
    print(__doc__); sys.exit(2)

query, failed = runner(), 0
try:
    print('Must be zero')
    for name, sql in MUST_BE_ZERO.items():
        n = query(sql)[0]['n']; failed += n != 0
        print(f"  {'ok  ' if n == 0 else 'FAIL'} {name}: {n}")
    check = [list(r.values())[0] for r in query('PRAGMA quick_check')]; failed += check != ['ok']
    print(f"  {'ok  ' if check == ['ok'] else 'FAIL'} database quick_check: {check[0] if check else 'no answer'}")
    broken = query('PRAGMA foreign_key_check'); failed += bool(broken)
    print(f"  {'FAIL' if broken else 'ok  '} broken foreign keys: {len(broken)}")
    print('Information')
    for name, sql in INFORMATION.items():
        print(f'  {name}: {query(sql) or "none"}')
except Exception as error:
    print(f'Could not read the database: {error}'); sys.exit(1)
sys.exit(1 if failed else 0)
