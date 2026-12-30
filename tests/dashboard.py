"""Connected dashboard with canned /api/status replies. From the project root: python3 tests/dashboard.py"""
import subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['node', 'scripts/dev-server.mjs', '0'], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
url = srv.stdout.readline().split()[-1] + '/'
results, errors = [], []
def check(name, ok):
    results.append(ok); print('PASS' if ok else 'FAIL', name)
def status(**over):
    now = int(time.time())
    return {'serverTime': now, 'monitoring': 'on', 'alertsState': 'current', 'alertsCheckedAt': now - 60,
            'forecastState': 'current', 'forecastCheckedAt': now - 600, 'forecastDataAt': now - 600,
            'evaluationState': 'current', 'evaluatedAt': now - 30,
            'official': [], 'forecastAlerts': [], **over}
alert = {'event': 'Flood Warning', 'headline': '<img src=x onerror=alert(1)>', 'body': 'Water rising.', 'instruction': None,
         'issuer': 'NWS Test', 'sourceUrl': 'https://api.weather.gov/alerts/x', 'endsAt': int(time.time()) + 3600, 'expiresAt': int(time.time()) + 3600}
reply = {'v': status()}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 320, 'height': 700})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.route('**/api/status', lambda r: r.fulfill(json=reply['v']))
        pg.goto(url); pg.click('text=Set up alerts'); pg.fill('[name=zip]', '01103'); pg.click('text=Find place'); pg.click('#usePlace')
        pg.click('text=Continue'); pg.click('#turnOn'); pg.wait_for_selector('text=Active official alerts')
        def show(v):
            reply['v'] = v; pg.click('#retry'); pg.wait_for_timeout(300); return pg.inner_text('main')
        t = show(status()); check('fresh and empty says none found', 'No active NWS alerts found' in t)
        t = show(status(alertsState='stale', alertsCheckedAt=int(time.time()) - 900)); check('stale never says none', 'No active' not in t and 'Status unknown' in t)
        t = show(status(alertsState='unknown', alertsCheckedAt=None, forecastState='unknown', forecastCheckedAt=None)); check('unknown', 'can’t say whether there are active' in t and 'No forecast alerts' not in t)
        t = show(status(forecastState='partial')); check('partial forecast', 'incomplete' in t and 'No forecast alerts' not in t)
        t = show(status(official=[alert], forecastAlerts=[{'title': 'Forecast: heat', 'reason': 'Hot.', 'date': '2026-12-30'}]))
        check('both kinds labelled', 'Official NWS alert' in t and 'Forecast estimate' in t and 'NWS: Flood Warning' in t)
        check('provider text stays text', pg.locator('main img').count() == 0)
        check('NWS source linked', pg.locator('a[href="https://api.weather.gov/alerts/x"]').count() == 1)
        check('fits 320px', pg.evaluate('document.documentElement.scrollWidth <= innerWidth'))
        check('page title follows screen', pg.title() == 'ZIP 01103, MA | Weather alerts' or pg.title().endswith('| Weather alerts'))
        t = show(status(evaluationState='unknown', evaluatedAt=None))
        check('unevaluated limits never say none', 'No forecast alerts' not in t and 'can’t confirm' in t)
        t = show(status(alertsCheckedAt=int(time.time()) - 297)); first = 'No active NWS alerts found' in t
        pg.wait_for_timeout(5000); t = pg.inner_text('main')  # no click, no request
        check('open page stops saying none as data ages', first and 'No active' not in t and 'Status unknown' in t)
        show(status()); pg.context.set_offline(True); pg.wait_for_timeout(300)
        check('offline never says none', 'No active' not in pg.inner_text('main'))
        check('no script errors', not errors); b.close()
finally:
    srv.terminate()
print(f'{sum(results)}/{len(results)} passed'); raise SystemExit(not all(results))
