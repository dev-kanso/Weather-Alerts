// Production build of the static site into dist/web. No dependencies, no network.
// node scripts/build.mjs --places <dir from build_places.mjs>/web/places
// node scripts/build.mjs --no-places     (validation only; check_deploy.py refuses it for release)
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'dist/web'), src = join(root, 'web');
// Allow-list: anything else in web/ is not published.
const FILES = ['_headers', 'api.js', 'app.css', 'app.js', 'icon-192.png', 'icon-512.png', 'index.html', 'manifest.webmanifest', 'push.js', 'sw.js'];

const at = process.argv.indexOf('--places'), places = at > 0 ? process.argv[at + 1] : null;
if (!places && !process.argv.includes('--no-places')) { console.error('usage: build.mjs --places <dir> | --no-places'); process.exit(2); }
if (places) {
  const missing = !existsSync(join(places, 'CA.json')) || !existsSync(join(places, 'zip'));
  const rows = missing ? 0 : readdirSync(places).filter(f => /^[A-Z]{2}\.json$/.test(f))
    .reduce((n, f) => n + JSON.parse(readFileSync(join(places, f), 'utf8')).length, 0);
  // The test fixtures hold a handful of rows; the Census file holds tens of thousands.
  if (rows < 10000) { console.error(`Place data looks incomplete or is test data (${rows} places).`); process.exit(1); }
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of FILES) cpSync(join(src, f), join(out, f));
if (places) cpSync(places, join(out, 'places'), { recursive: true });

// Live mode on the same origin. devPush must never appear here.
writeFileSync(join(out, 'config.js'), "window.CONFIG = { api: '' };\n");
// Only what live mode needs from mock.js: no sample places or sample alerts are published.
const mock = readFileSync(join(src, 'mock.js'), 'utf8');
const keep = ['const STATES', 'const ago'].map(start => mock.split('\n').find(l => l.startsWith(start)));
if (keep.some(l => !l)) throw new Error('mock.js changed; update build.mjs');
writeFileSync(join(out, 'mock.js'), [...keep, 'const PLACES = [], HISTORY = [];', ''].join('\n'));
const html = readFileSync(join(out, 'index.html'), 'utf8')
  .replace('<title>Weather alerts (preview)</title>', '<title>Weather alerts</title>')
  .replace(/<strong>Preview with sample data\.<\/strong>[^<]*/, 'Loading…');
writeFileSync(join(out, 'index.html'), html);
console.log(`Built dist/web${places ? '' : ' WITHOUT place data (not releasable)'}`);
