// Local development: the site and API on one address, with sample places and a throwaway database.
// node scripts/dev-server.mjs [port]   (nothing external is contacted)
import http from 'node:http';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import worker from '../backend/src/index.js';
import { localD1 } from './local-d1.mjs';
import { build, write } from './build_places.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'weather-dev-'));
const fixture = f => readFileSync(join(root, 'tests/fixtures', f), 'utf8');
write(build(fixture('places.txt'), fixture('zcta.txt'), fixture('rel.txt')), tmp);
const DB = localD1();
DB.migrate();
DB.sqlite.exec(readFileSync(join(tmp, 'seed.sql'), 'utf8'));
const env = { DB, DATA_KEY: randomBytes(32).toString('base64'), REGISTRATION_OPEN: '1', ALLOW_SIMULATED_ACTIVATION: '1' };

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith('/api/')) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const headers = new Headers(req.headers);
    headers.set('cf-connecting-ip', req.socket.remoteAddress);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const out = await worker.fetch(new Request(url, { method: req.method, headers, body }), env);
    res.writeHead(out.status, Object.fromEntries(out.headers));
    return res.end(Buffer.from(await out.arrayBuffer()));
  }
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  if (path === '/config.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' });
    return res.end("window.CONFIG = { api: '', devPush: true };\n");
  }
  const base = resolve(path.startsWith('/places/') ? join(tmp, 'web') : join(root, 'web'));
  const file = resolve(base, '.' + path);
  try {
    if (!file.startsWith(base + sep)) throw new Error('outside');
    const content = readFileSync(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'text/plain' });
    res.end(content);
  } catch { res.writeHead(404).end('Not found'); }
});
server.listen(Number(process.argv[2] ?? 8000), '127.0.0.1', () =>
  console.log(`Development server: http://localhost:${server.address().port}`));
