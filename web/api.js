// Connected mode only (window.CONFIG set). Talks to the backend and keeps the token in IndexedDB.
const live = window.CONFIG;
let token, remote;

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
const saveToken = async t => { await store('readwrite', s => s.put(t, 'token')); token = t; };
const clearToken = async () => { token = undefined; await store('readwrite', s => s.delete('token')).catch(() => {}); };
const loadToken = async () => { token = await store('readonly', s => s.get('token')).catch(() => undefined); };

async function api(method, path, body) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body) headers['content-type'] = 'application/json';
  let res, data = null;
  try {
    res = await fetch(`${live.api}/api/${path}`, { method, headers, body: body && JSON.stringify(body), cache: 'no-store', credentials: 'omit' });
    if (res.status !== 204) data = await res.json();
  } catch { throw Object.assign(new Error('We can’t reach the service. Please try again.'), { code: 'network' }); }
  if (!res.ok) throw Object.assign(new Error(data?.error?.message || 'Something went wrong.'), { code: data?.error?.code, status: res.status });
  return data;
}

// Place files are static, so typed searches never reach the API before consent.
async function placeFile(path) {
  const res = await fetch(`places/${path}.json`).catch(() => null);
  if (res?.status === 404) return null;
  if (!res?.ok) throw new Error('We couldn’t load the place list. Please try again.');
  return res.json();
}
