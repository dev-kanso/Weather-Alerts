#!/usr/bin/env python3
"""Ask a deployed (or local) site whether it is healthy. Read-only, no secrets, standard library only.
   python3 scripts/check_health.py https://weather-alerts.<account>.workers.dev --expect-monitoring
Exit 0 healthy, 1 unhealthy or unreachable, 2 wrong usage."""
import json, sys, urllib.error, urllib.request

args = [a for a in sys.argv[1:] if not a.startswith('--')]
if len(args) != 1 or not args[0].startswith(('https://', 'http://localhost', 'http://127.0.0.1')):
    print(__doc__); sys.exit(2)
request = urllib.request.Request(args[0].rstrip('/') + '/api/health', headers={'user-agent': 'weather-alerts-health-check'})
try:
    with urllib.request.urlopen(request, timeout=20) as response:
        body = response.read()
except urllib.error.HTTPError as error:
    body = error.read()
except OSError as error:
    print(f'UNREACHABLE: {error}'); sys.exit(1)
try:
    report = json.loads(body)
    ok, checks, monitoring = report['ok'], report['checks'], report['monitoring']
except (ValueError, KeyError, TypeError):
    print('UNHEALTHY: no health report (server error, daily limit reached, or wrong address):', body[:200].decode(errors='replace'))
    sys.exit(1)
print(json.dumps(report, indent=2))
if '--expect-monitoring' in sys.argv and monitoring != 'on':
    print(f'UNHEALTHY: monitoring is {monitoring}'); ok = False
if checks.get('cleanup', {}).get('state') == 'never':
    print('NOTE: cleanup has not run yet. If this persists over an hour, check the "17 * * * *" cron.')
print('OK' if ok else 'UNHEALTHY')
sys.exit(0 if ok else 1)
