"""Run from the project root: python3 tests/smoke.py (needs Playwright with Chromium)."""
import functools, http.server, threading
from playwright.sync_api import sync_playwright
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory='web'))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_port}/'
results = []
def check(name, ok):
    results.append(ok); print('PASS' if ok else 'FAIL', name)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 320, 'height': 700})
    errors, hosts = [], []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.on('request', lambda r: hosts.append(r.url.startswith(url)))
    text = lambda: pg.inner_text('main')
    narrow = lambda: pg.evaluate('document.documentElement.scrollWidth <= innerWidth')
    pg.goto(url); check('landing, 320px', 'Set up alerts' in text() and narrow())
    pg.click('text=Set up alerts')
    for zip_, msg in [('12', '5-digit'), ('99999', "can’t find")]:
        pg.fill('[name=zip]', zip_); pg.click('text=Find place'); check(f'ZIP {zip_} rejected', msg in text())
    pg.fill('[name=zip]', '01103'); pg.click('text=Find place'); pg.click('#usePlace'); pg.wait_for_selector('#prefForm')
    check('leading-zero ZIP accepted', 'What should we tell' in text())
    pg.fill('[name=maxT]', '200'); pg.click('text=Continue'); check('range error', 'from 80 to 130' in text() and narrow())
    pg.fill('[name=maxT]', '100'); pg.click('text=Continue')
    for v, msg in [('denied', 'blocked'), ('full', 'pilot is full'), ('error', 'went wrong')]:
        pg.select_option('#preview', v); pg.click('#turnOn'); check(f'setup {v}', msg in text())
    pg.select_option('#preview', 'ok'); pg.click('#turnOn'); pg.wait_for_selector('.alert')
    check('dashboard labels', 'Official NWS alert' in text() and 'Forecast estimate' in text() and narrow())
    for v, msg in [('none','No active NWS alerts'),('stale','Status unknown'),('oldForecast','Forecast status unknown'),('pending','First check pending'),('down','can’t reach'),('limit','Service paused'),('paused','Notifications are paused'),('error','went wrong'),('loading','Loading')]:
        pg.select_option('#preview', v); check(f'state {v}', msg in text() and (v != 'stale' or 'No active' not in text()))
    pg.context.set_offline(True); pg.wait_for_timeout(200); check('offline', pg.is_visible('#offline'))
    pg.context.set_offline(False)
    pg.click('text=History'); pg.wait_for_selector('text=last 30 days'); check('history', 'Sent (sample)' in text() and narrow())
    pg.select_option('#preview', 'empty'); check('empty history', 'does not mean' in text())
    pg.click('text=Back'); pg.click('text=Settings'); pg.click('#ask'); pg.select_option('#preview','error'); pg.click('#del')
    check('delete failure', 'Nothing was deleted' in text())
    pg.select_option('#preview','ok'); pg.click('#del'); pg.wait_for_selector('text=Deleted (preview)'); check('delete', True)
    for q, msg in [('?nopush', 'can’t receive'), ('?ios#place', 'Home Screen')]:
        pg.goto(url + q); check(q, msg in text())
    check('no script errors', not errors); check('same-origin requests only', all(hosts))
    b.close()
print(f'{sum(results)}/{len(results)} passed'); raise SystemExit(not all(results))
