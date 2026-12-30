// Browser side of Web Push. Nothing here asks for permission; app.js does, after a tap.
const toBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const registration = async () => { await navigator.serviceWorker.register('sw.js'); return navigator.serviceWorker.ready; };
const remember = (k, v) => store('readwrite', s => s.put(v, k));

async function subscribePush(key) {
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  const old = sub?.options?.applicationServerKey;
  // A subscription made with another VAPID key can never be delivered to.
  if (old && String(new Uint8Array(old)) !== String(toBytes(key))) { await sub.unsubscribe(); sub = null; }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
  await remember('vapid', key);
  await remember('endpoint', sub.endpoint);
  return sub.endpoint;
}

// 'on' | 'off' | 'blocked' | 'unavailable'. Tells the server if the browser changed the address.
async function refreshPush(key) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'unavailable';
  if (Notification.permission === 'denied') return 'blocked';
  const sub = await (await registration()).pushManager.getSubscription();
  if (!sub || Notification.permission !== 'granted') return 'off';
  // After a VAPID key change the old subscription looks fine here but can never be delivered to.
  const old = sub.options?.applicationServerKey;
  if (key && old && String(new Uint8Array(old)) !== String(toBytes(key))) return 'off';
  if (await store('readonly', s => s.get('endpoint')) !== sub.endpoint) {
    await api('PUT', 'subscription/endpoint', { endpoint: sub.endpoint });
    await remember('endpoint', sub.endpoint);
  }
  return 'on';
}

async function unsubscribePush() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await (await reg?.pushManager.getSubscription())?.unsubscribe();
    await store('readwrite', s => s.delete('endpoint'));
  } catch { /* server data is already deleted; the browser address expires by itself */ }
}
