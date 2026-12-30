"""Frontend + backend in a browser. From the project root: python3 tests/integration.py (needs Node 22 and Playwright)."""
import subprocess
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['node', 'scripts/dev-server.mjs', '0'], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
url = srv.stdout.readline().split()[-1] + '/'
results = []
def check(name, ok):
    results.append(ok); print('PASS' if ok else 'FAIL', name)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 320, 'height': 700}); pg = ctx.new_page()
        errors, seen = [], []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('request', lambda r: seen.append((r.method, r.url)))
        text = lambda: pg.inner_text('main')
        has = lambda s: pg.wait_for_selector(f'text={s}', timeout=5000) is not None
        narrow = lambda: pg.evaluate('document.documentElement.scrollWidth <= innerWidth')
        def find(zip_='', state='', city=''):
            pg.select_option('[name=state]', state); pg.fill('[name=city]', city); pg.fill('[name=zip]', zip_); pg.click('text=Find place')
        pg.goto(url); pg.click('text=Set up alerts')
        find(zip_='99999'); check('unknown ZIP', has('find that ZIP'))
        find(zip_='01103', state='IL'); check('wrong-state ZIP', has('not in the chosen state'))
        find(state='CA', city='zz'); check('unlisted city', has('Choose a place from the list'))
        find(state='CA', city='oak'); pg.click('#usePlace'); pg.wait_for_selector('#prefForm')
        pg.fill('[name=maxT]', '95'); pg.click('text=Continue'); pg.wait_for_selector('#turnOn')
        check('nothing sent to the API before consent', not [u for _, u in seen if '/api/' in u])
        pg.click('#turnOn'); check('sign-up saved', has('monitoring has not started'))
        check('no false all-clear', 'No active' not in text() and narrow())
        pg.reload(); check('survives reload', has('monitoring has not started') and 'Oakland, CA' in text())
        pg.click('text=History'); check('empty history', has('does not mean'))
        pg.click('text=Back'); pg.click('text=Settings'); pg.click('text=Change alert choices')
        check('saved value restored', pg.input_value('[name=maxT]') == '95')
        pg.fill('[name=gust]', '60'); pg.click('text=Save'); check('preferences saved', has('Saved.'))
        pg.reload(); pg.wait_for_selector('text=Change place'); pg.click('text=Change place')
        find(zip_='78701'); pg.click('#usePlace'); check('place changed', has('Place changed.'))
        pg.goto(url + '#dashboard'); pg.reload(); check('new place kept', has('ZIP 78701, TX'))
        pg.click('text=Settings')
        pg.route('**/api/subscription', lambda r: r.abort() if r.request.method == 'DELETE' else r.continue_())
        pg.click('#ask'); pg.click('#del'); check('delete failure reported', has('Nothing was changed'))
        pg.unroute('**/api/subscription')
        token = "new Promise(d => { const o = indexedDB.open('weather'); o.onsuccess = () => { const r = o.result.transaction('kv').objectStore('kv').get('token'); r.onsuccess = () => d(r.result || null); }; })"
        old = pg.evaluate(token); check('token kept after failure', bool(old))
        pg.click('#del'); check('deleted', has('Deleted.'))
        check('token cleared', pg.evaluate(token) is None)
        check('old token rejected', pg.request.get(url + 'api/subscription', headers={'authorization': f'Bearer {old}'}).status == 401)
        check('token never in a URL', all(old not in u for _, u in seen))
        # A second device whose record disappears on the server.
        pg.click('text=Set up alerts'); find(zip_='62701'); pg.click('#usePlace'); pg.click('text=Continue'); pg.click('#turnOn'); has('monitoring has not started')
        pg.request.delete(url + 'api/subscription', headers={'authorization': f'Bearer {pg.evaluate(token)}'})
        pg.reload(); pg.wait_for_selector('text=Set up alerts'); check('unknown token cleared', pg.evaluate(token) is None)
        check('no script errors', not errors)
        check('same-origin requests only', all(u.startswith(url) for _, u in seen))
        b.close()
finally:
    srv.terminate()
print(f'{sum(results)}/{len(results)} passed'); raise SystemExit(not all(results))
