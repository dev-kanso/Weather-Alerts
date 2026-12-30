// Push and notification clicks only: no caching, polling, location or background work.
// Pushes carry no data. This fetches what is waiting for this device.
function store(mode, run) {
  return new Promise((done, fail) => {
    const open = indexedDB.open('weather', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', mode), req = run(tx.objectStore('kv'));
      tx.oncomplete = () => { open.result.close(); done(req.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); fail(tx.error); };
    };
  });
}
const read = key => store('readonly', s => s.get(key));
const show = (title, body, tag, url) => self.registration.showNotification(title, { body, tag, icon: 'icon-192.png', data: { url } });

async function onPush() {
  let found;
  try {
    const res = await fetch('/api/push/pending', { method: 'POST', cache: 'no-store', credentials: 'omit',
      headers: { authorization: `Bearer ${await read('token')}` } });
    if (res.ok) found = await res.json();
  } catch { /* fall through to the generic notice */ }
  const jobs = (found?.items ?? []).map(n => show(n.title, n.body, `n${n.id}`, '/#history'));
  if (found?.test) jobs.push(show('TEST: not a weather alert', 'Notifications work on this device.', 'test', '/#settings'));
  // Browsers require something visible for every push. Never guess what the weather is.
  if (!jobs.length) jobs.push(show('Weather alerts: open to check', 'We could not load details. Check official sources.', 'generic', '/#dashboard'));
  await Promise.all(jobs);
}

async function onClick(url) {
  const [client] = await self.clients.matchAll({ type: 'window' });
  if (!client) return self.clients.openWindow(url);
  await client.focus();
  return client.navigate(url).catch(() => self.clients.openWindow(url));
}

async function onChange() {
  const [token, key] = [await read('token'), await read('vapid')];
  if (!token || !key) return;
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  const res = await fetch('/api/subscription/endpoint', { method: 'PUT', credentials: 'omit',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
  if (res.ok) await store('readwrite', s => s.put(sub.endpoint, 'endpoint'));
}

self.addEventListener('push', e => e.waitUntil(onPush()));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(onClick(e.notification.data?.url ?? '/')); });
self.addEventListener('pushsubscriptionchange', e => e.waitUntil(onChange()));
