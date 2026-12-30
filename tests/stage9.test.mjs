import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadVapid, authorization } from '../backend/src/push/vapid.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = (...a) => execFileSync(process.execPath, ['scripts/build.mjs', ...a], { cwd: root, stdio: 'pipe' });

test('production build is in live mode and carries no sample data', () => {
  run('--no-places');
  const read = f => readFileSync(`${root}/dist/web/${f}`, 'utf8');
  assert.equal(read('config.js'), "window.CONFIG = { api: '' };\n");
  assert.doesNotMatch(read('mock.js'), /Springfield|Sample/);
  assert.doesNotMatch(read('index.html'), /sample data|\(preview\)/);
  assert.ok(!existsSync(`${root}/dist/web/places`));
});

test('build refuses fixture-sized or missing place data', () => {
  assert.equal(spawnSync(process.execPath, ['scripts/build.mjs', '--places', 'tests/fixtures'], { cwd: root }).status, 1);
});

test('push token is reused across runs and renewed before expiry', async () => {
  const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  const env = {
    PUSH_ENABLED: '1', VAPID_SUBJECT: 'mailto:a@example.com',
    VAPID_PUBLIC_KEY: Buffer.from(await crypto.subtle.exportKey('raw', publicKey)).toString('base64url'),
    VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey('jwk', privateKey)).d,
  };
  const url = 'https://web.push.apple.com/x', now = 1_800_000_000;
  const first = await authorization(await loadVapid(env), url, now);
  assert.equal(await authorization(await loadVapid(env), url, now + 3600), first);
  assert.notEqual(await authorization(await loadVapid(env), url, now + 11.5 * 3600), first);
});

test('the Worker entry exports only its handler object (workerd refuses anything else)', async () => {
  assert.deepEqual(Object.keys(await import('../backend/src/index.js')), ['default']);
});
