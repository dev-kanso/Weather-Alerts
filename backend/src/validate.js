export class ApiError extends Error {
  constructor(status, code, message, fields) { super(message); Object.assign(this, { status, code, fields }); }
}
const bad = (code, message, fields) => new ApiError(400, code, message, fields);
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

// Rejects unknown properties, so extra personal data (email, name, coordinates) is never accepted.
export function exactKeys(body, keys) {
  if (!isObject(body) || Object.keys(body).length !== keys.length || !keys.every(k => Object.hasOwn(body, k)))
    throw bad('invalid_body', `Send exactly these fields: ${keys.join(', ')}.`);
  return body;
}

export const CATEGORIES = ['heat', 'cold', 'rain', 'wind', 'storm', 'snow', 'other'];
// key: [min, max, step] — must match CATS in web/app.js (a test checks this).
export const THRESHOLDS = {
  maxT: [80, 130, 1], minT: [-60, 50, 1], rainIn: [0.5, 10, 0.1], gust: [25, 100, 1],
  snowIn: [0.5, 36, 0.5], iceIn: [0.01, 2, 0.01],
};

export function validatePrefs(p) {
  const bools = ['advisories', ...CATEGORIES, ...Object.keys(THRESHOLDS).map(k => k + 'On')];
  exactKeys(p, [...bools, ...Object.keys(THRESHOLDS)]);
  const fields = {};
  for (const k of bools) if (typeof p[k] !== 'boolean') fields[k] = 'Must be true or false.';
  for (const [k, [min, max, step]] of Object.entries(THRESHOLDS)) {
    const v = p[k];
    if (typeof v !== 'number' || !(v >= min && v <= max) || Math.abs(v / step - Math.round(v / step)) > 1e-6)
      fields[k] = `Must be from ${min} to ${max} in steps of ${step}.`;
  }
  if (Object.keys(fields).length) throw bad('invalid_preferences', 'Some alert choices are not valid.', fields);
  if (!CATEGORIES.some(c => p[c])) throw bad('invalid_preferences', 'Turn on at least one category.');
  return Object.fromEntries([...bools, ...Object.keys(THRESHOLDS)].map(k => [k, p[k]]));
}

export function validatePlaceId(id) {
  if (typeof id !== 'string' || !/^(p:\d{7}|z:\d{5})$/.test(id)) throw bad('invalid_place', 'Choose a place from the list.');
  return id;
}

// Only real push services, so the server can never be made to call an arbitrary address.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)+notify\.windows\.com$/];
export function validateEndpoint(value) {
  const no = () => bad('invalid_endpoint', 'This browser’s notification address is not supported.');
  if (typeof value !== 'string' || value.length > 1000 || !/^https:\/\/[\x21-\x7e]+$/.test(value)) throw no();
  let u;
  try { u = new URL(value); } catch { throw no(); }
  if (u.username || u.password || u.port || u.hash || u.pathname === '/' || !PUSH_HOSTS.some(r => r.test(u.hostname))) throw no();
  return u.href;
}
