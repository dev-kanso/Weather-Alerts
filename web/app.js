const $ = s => document.querySelector(s), main = $('#main');
const esc = v => String(v).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const time = d => d.toLocaleString([], {weekday:'short', hour:'numeric', minute:'2-digit', timeZoneName:'short'});
// id, label, triggers: [key, text, unit, default, min, max, step]
const CATS = [
  ['heat','Heat',[['maxT','Forecast high at or above','°F',100,80,130,1]]],
  ['cold','Cold',[['minT','Forecast low at or below','°F',20,-60,50,1]]],
  ['rain','Heavy rain and flooding',[['rainIn','Rain per day at or above','in',2,.5,10,.1]]],
  ['wind','Wind',[['gust','Gusts at or above','mph',45,25,100,1]]],
  ['storm','Thunderstorms (official only)',[]],
  ['snow','Snow and ice',[['snowIn','Snow per day at or above','in',2,.5,36,.5],['iceIn','Ice per day at or above','in',.1,.01,2,.01]]],
  ['other','Tornado, hurricane and other official alerts',[]]];
const defaults = () => {
  const p = {advisories:false};
  CATS.forEach(([id,, t]) => { p[id] = true; t.forEach(([k,,, v]) => { p[k] = v; p[k+'On'] = true; }); });
  return p;
};
let place, prefs = defaults(), active = false, preview = 'ok', note = '';
const query = new URLSearchParams(location.search);
const ios = query.has('ios') || (/iP(hone|ad|od)/.test(navigator.userAgent) && !navigator.standalone);
const noPush = query.has('nopush') || !('PushManager' in window);
const EXPLAIN = '<p><strong>Official alerts</strong> are issued by the National Weather Service. We pass them on in its words. <strong>Forecast alerts</strong> are our own check of NWS forecast numbers against your limits. They are predictions and can be wrong.</p>';
const LIMITS = 'This service adds to, and does not replace, Wireless Emergency Alerts, NOAA Weather Radio or local officials. Notifications can be late or never arrive.';
const STORE = 'To send alerts we store: your chosen place, your alert choices, a code your browser gives us for sending notifications, and 30 days of notification history and delivery results, and which alerts apply to you (removed 30 days after they end). No name, email, phone or GPS. To limit abuse we keep a scrambled form of your network address for about 25 hours. Our server sends the centre point and zone codes of your chosen place to the National Weather Service, with the operator’s contact address, but nothing that identifies you. Cloudflare and your browser’s notification service see technical data such as IP address.';
// Only NWS addresses become links.
const linked = url => /^https:\/\/api\.weather\.gov\//.test(url) ? `<a href="${esc(url)}" rel="noreferrer" target="_blank">NWS source message</a>` : '';
const back = to => `<a href="#${to}">Back</a>`;
const name = () => `${esc(place.city)}, ${esc(place.state)}`;
const go = r => { location.hash === '#'+r ? render() : location.hash = r; };
const choose = (label, opts) => `<label>${label} <select id="preview">${opts.map(([v,t]) => `<option value="${v}"${v===preview?' selected':''}>${t}</option>`).join('')}</select></label>`;
const card = (a, extra='') => `<article class="alert ${a.type}"><p>${a.type==='official'?'Official NWS alert':'Forecast estimate'}</p><h3>${a.title}</h3>${extra}<details><summary>Details and source</summary><p>${a.text}</p><p>${a.source}</p></details></article>`;

const views = {
  home: () => `<h1>Weather alerts, no weather app needed</h1><p>Get a notification when weather near your US town needs attention.</p>
    ${unreachable ? '<p class="notice">We can’t reach the service. Your saved settings are unchanged. Reload to try again.</p>' : noPush && !ios ? '<p class="notice">This browser can’t receive these alerts.</p>' : `<a class="btn primary" href="#${ios?'install':'place'}">Set up alerts</a>`}
    <ul><li>Free. No ads or tracking.</li><li>No account, no GPS.</li><li>United States only: 50 states and DC.</li></ul>${EXPLAIN}<p>${LIMITS}</p>`,
  install: () => `<h1>One step first</h1><p>iPhone and iPad only allow alerts from sites on the Home Screen.</p><ol><li>Tap the Share button</li><li>Choose “Add to Home Screen”</li><li>Open the new icon</li></ol>${back('home')}`,
  place: () => `${back(active?'settings':'home')}<h1>Where should we watch?</h1><p>${live ? '' : 'Sample places only: Springfield IL or MA, Oakland CA, Austin TX.'}</p>
    <form id="placeForm" novalidate><label>State <select name="state"><option value="">Choose</option>${STATES.map(s=>`<option>${s}</option>`).join('')}</select></label>
    <label>City <input name="city" maxlength="60" autocomplete="address-level2"></label>
    <label>ZIP (optional) <input name="zip" inputmode="numeric" autocomplete="postal-code"></label>
    <p class="err" id="error" role="alert"></p><div id="matches"></div><button class="primary">Find place</button></form><p>We never use GPS.</p>`,
  choices: () => `${back(active?'settings':'place')}<h1>What should we tell you about?</h1><form id="prefForm" novalidate>
    ${CATS.map(([id,label,t]) => `<fieldset><label><input type="checkbox" name="${id}"${prefs[id]?' checked':''}>${label}</label>${t.map(([k,text,u,,min,max,step]) => `<div class="sub"><label><input type="checkbox" name="${k}On"${prefs[k+'On']?' checked':''}>${text} (${u})</label><input type="number" name="${k}" value="${prefs[k]}" min="${min}" max="${max}" step="${step}" aria-label="${text}, ${u}" aria-describedby="${k}Err"><p class="err" id="${k}Err"></p></div>`).join('')}</fieldset>`).join('')}
    <label><input type="checkbox" name="advisories"${prefs.advisories?' checked':''}>Also send advisories and statements</label>
    <p id="otherOff" class="notice"${prefs.other?' hidden':''}>You will not be notified of tornado or hurricane alerts.</p>
    <details><summary>What is official vs forecast?</summary>${EXPLAIN}</details><p class="err" id="error" role="alert"></p>
    <button type="button" id="reset">Reset to defaults</button><button class="primary">${active?'Save':'Continue'}</button></form>`,
  review: () => `${back('choices')}<h1>Check your choices</h1><p>Place: ${name()} <a href="#place">Edit place</a></p><p>Alerts: ${CATS.filter(c=>prefs[c[0]]).length} categories <a href="#choices">Edit alerts</a></p><p>Send by: phone or browser notification</p><p>${STORE} <a href="#privacy">Privacy and terms</a></p><p>${LIMITS}</p>
    ${choose('Preview outcome', [['ok','Allowed'],['denied','Permission blocked'],['full','Pilot full'],['error','Server error']])}
    <p class="err" id="error" role="alert"></p><button class="primary" id="turnOn">Turn on alerts</button><p>Preview only: no permission prompt, nothing sent.</p>`,
  dashboard: () => {
    const states = [['ok','Alerts active'],['none','Nothing active'],['stale','Alerts out of date'],['oldForecast','Forecast out of date'],['pending','First check pending'],['down','NWS unreachable'],['limit','Service limit reached'],['paused','Sending paused'],['error','Server error'],['loading','Loading']];
    const offline = !navigator.onLine;
    const checked = ago(preview==='stale'||preview==='down' ? 12 : 1), fc = ago(preview==='oldForecast' ? 240 : 30);
    const stale = offline || Date.now()-checked > 300000, oldFc = offline || Date.now()-fc > 10800000;
    const msg = {down:'We can’t reach the National Weather Service. Check official sources.', limit:'Service paused until 00:00 UTC. Alerts are not being sent. Check official sources.', paused:'Notifications are paused. Check official sources.', pending:'First check pending. Status unknown.'}[preview];
    let body;
    if (preview==='loading') body = '<p role="status">Loading alerts…</p>';
    else if (preview==='error') body = '<p class="notice" role="alert">Something went wrong. Nothing was changed.</p><button id="retry">Try again</button>';
    else if (preview==='pending') body = `<p class="notice">${msg}</p>`;
    else {
      const unknown = stale || preview==='limit';
      const old = unknown ? '<p><strong>May be out of date</strong></p>' : '';
      body = `${msg?`<p class="notice">${msg}</p>`:''}<p class="${unknown?'notice':''}">${unknown?'Status unknown: check official sources. ':''}Alerts last checked ${time(checked)}.</p>
      <p class="${oldFc?'notice':''}">${oldFc?'Forecast status unknown. Last checked':'Forecast checked'} ${time(fc)}.</p>
      <h2>Active official alerts (sample)</h2>${preview==='none' ? `<p>No active NWS alerts found for this place as of ${time(checked)}.</p>` : card(HISTORY[0], old)}
      <h2>Forecast alerts (sample)</h2>${preview==='none' ? '<p>No forecast alerts to show.</p>' : card(HISTORY[1], oldFc?'<p><strong>May be out of date</strong></p>':'')}`;
    }
    return `<h1>${name()}</h1>${note?`<p role="status" class="notice">${note}</p>`:''}${choose('Preview state', states)}${body}<p><a class="btn" href="#history">History</a><a class="btn" href="#settings">Settings</a></p><p>${LIMITS}</p>`;
  },
  history: () => `${back('dashboard')}<h1>History, last 30 days</h1>${choose('Preview state', [['ok','Sample items'],['empty','Empty']])}${preview==='empty' ? '<p>No notifications in the last 30 days. This does not mean there was no severe weather.</p>' : HISTORY.filter(h => Date.now()-h.sent < 2592e6).sort((a,b)=>b.sent-a.sent).map(h=>card(h, `<p>Sent (sample): ${time(h.sent)}</p>`)).join('')}`,
  settings: () => `${back('dashboard')}<h1>Settings</h1>${note?`<p role="status" class="notice">${note}</p>`:''}<p><a href="#place">Change place</a></p><p><a href="#choices">Change alert choices</a></p><p><a href="#privacy">Privacy and terms</a></p><button id="test">Send a test notification</button>
    <h2>Unsubscribe and delete</h2><button id="ask">Unsubscribe and delete my data</button><div id="confirm" hidden><p>Delete everything? Alerts will stop.</p>${choose('Preview outcome', [['ok','Success'],['error','Request fails']])}<button class="primary" id="del">Delete</button><button id="keep">Keep</button></div><p class="err" id="error" role="alert"></p>`,
  privacy: () => `${back(active?'settings':'home')}<h1>Privacy and terms</h1><p><strong>Draft for owner and legal review.</strong></p>
    <h2>What we store and why</h2><p>${STORE}</p><h2>How long</h2><p>Until you unsubscribe, or the push service reports your subscription gone. History: 30 days. Never-activated records: deleted after 24 hours.</p>
    <h2>Deleting your data</h2><p>Use Settings. Database recovery copies may keep deleted data for up to 7 days. If your browser data is lost, turn off the notification permission; removal then happens at the next failed send, which may take until an alert is due. After deletion we keep a random record number for 8 days so a restored backup does not bring your data back.</p>
    <h2>Service limits</h2><p>${LIMITS}</p><h2>Contact</h2><p>Not chosen yet.</p>`
};

let last;
function render() {
  let r = location.hash.slice(1) || 'home';
  if (!views[r]) r = 'home';
  if (['dashboard','history','settings'].includes(r) && !active) r = 'home';
  if ((r==='choices'||r==='review') && !place) r = 'place';
  if (['place','choices','review'].includes(r) && !active && (noPush || ios)) r = ios ? 'install' : 'home';
  if (r !== last) preview = 'ok';
  const entered = r !== last, loads = live && entered && (r==='dashboard'||r==='history');
  if (loads) remote = undefined; // never draw one screen with another screen's data
  main.innerHTML = views[r]();
  const heading = main.querySelector('h1')?.textContent;
  document.title = heading ? `${heading} | Weather alerts` : 'Weather alerts';
  if (last && r !== last) { main.focus(); scrollTo(0,0); note = ''; }
  last = r;
  if (loads) load(r);
}

let matches = [];
async function findPlace(f) {
  const state = f.state.value, city = f.city.value.trim().toLowerCase(), zip = f.zip.value.trim();
  let found = [], error = '', field = f.zip;
  if (zip) {
    let hit = PLACES.find(p => p.zip === zip);
    if (live && /^\d{5}$/.test(zip)) {
      const states = (await placeFile(`zip/${zip.slice(0,3)}`))?.[zip];
      hit = states && {id: `z:${zip}`, city: `ZIP ${zip}`, state: states.includes(state) ? state : states[0]};
    }
    if (!/^\d{5}$/.test(zip)) error = 'Enter a 5-digit ZIP code.';
    else if (!hit) error = 'We can’t find that ZIP code. Try city and state.';
    else if (state && hit.state !== state) error = 'That ZIP code is not in the chosen state.';
    else found = [hit];
  } else if (!state) { error = 'Choose a state.'; field = f.state; }
  else {
    if (city.length >= 2) {
      const rows = live ? ((await placeFile(state)) || []).map(([id, n]) => ({id, city: n, state})) : PLACES.filter(p => p.state===state);
      found = rows.filter(p => p.city.toLowerCase().startsWith(city)).slice(0, 20);
    }
    if (!found.length) { error = 'Choose a place from the list, or enter a ZIP code.'; field = f.city; }
  }
  [f.state, f.city, f.zip].forEach(x => { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); });
  $('#error').textContent = error;
  if (error) { field.setAttribute('aria-invalid', true); field.setAttribute('aria-describedby','error'); field.focus(); }
  matches = found;
  $('#matches').innerHTML = found.map((p,i) => `<label><input type="radio" name="match" value="${i}"${i?'':' checked'}>${esc(p.city)}, ${esc(p.state)}</label>`).join('') + (found.length ? '<button type="button" class="primary" id="usePlace">Use this place</button>' : '');
}

async function savePrefs(f) {
  const next = {advisories: f.advisories.checked};
  let bad;
  CATS.forEach(([id,, t]) => {
    next[id] = f[id].checked;
    t.forEach(([k,,u, def, min, max, step]) => {
      const i = f[k], v = Number(i.value), used = next[id] && f[k+'On'].checked;
      const ok = i.value !== '' && v >= min && v <= max && Math.abs(v/step - Math.round(v/step)) < 1e-6;
      next[k+'On'] = f[k+'On'].checked; next[k] = ok ? v : def;
      i.setAttribute('aria-invalid', used && !ok);
      $(`#${k}Err`).textContent = !used || ok ? '' : u==='in' ? `Enter an amount from ${min} to ${max} inches.` : `Enter a whole number from ${min} to ${max}.`;
      if (used && !ok) bad ||= i;
    });
  });
  const none = !CATS.some(c => next[c[0]]);
  $('#error').textContent = none ? 'Turn on at least one category.' : bad ? 'Fix the highlighted values.' : '';
  if (none || bad) return (bad || f.heat).focus();
  if (live && active) { await api('PUT', 'subscription/preferences', {prefs: next}); note = 'Saved.'; }
  else if (active) note = 'Saved in this preview only.';
  prefs = next;
  go(active ? 'settings' : 'review');
}

main.addEventListener('submit', e => { e.preventDefault(); const f = e.target; attempt(() => (f.id==='placeForm' ? findPlace : savePrefs)(f)); });
main.addEventListener('input', e => {
  if (e.target.closest('#placeForm') && e.target.name !== 'match') $('#matches').innerHTML = '';
  if (e.target.name === 'other') $('#otherOff').hidden = e.target.checked;
});
main.addEventListener('change', e => {
  if (e.target.id !== 'preview') return;
  preview = e.target.value;
  if (last==='dashboard' || last==='history') { render(); $('#preview').focus(); }
});
main.addEventListener('click', e => {
  const id = e.target.id, say = t => $('#error').textContent = t;
  if (id==='usePlace') { const chosen = matches[$('[name=match]:checked').value]; attempt(async () => {
    if (live && active) { apply(await api('PUT', 'subscription/location', {placeId: chosen.id})); note = 'Place changed.'; }
    else { place = chosen; if (active) note = 'Place changed in this preview only.'; }
    go(active ? 'settings' : 'choices');
  }); }
  if (id==='reset') { prefs = defaults(); render(); }
  if (id==='turnOn' && live) return attempt(turnOn);
  if (id==='turnOn') {
    const fail = {denied:'Notifications are blocked. Allow them in your browser settings, then try again.', full:'The pilot is full. We have not saved your details.', error:'Something went wrong. Nothing was changed. Try again.'}[preview];
    if (fail) return say(fail);
    active = true; note = 'Setup simulated. No test notification was sent.'; go('dashboard');
  }
  if (id==='test' && live) return attempt(async () => { await api('POST', 'push/test'); note = 'Test sent to this device. Delivery is not guaranteed.'; render(); });
  if (id==='repush') return attempt(async () => {
    if (await Notification.requestPermission() !== 'granted') throw new Error(BLOCKED);
    await api('PUT', 'subscription/endpoint', {endpoint: await subscribePush(vapidKey)});
    pushState = 'on'; note = 'Notifications are on.'; render();
  });
  if (id==='retry' && live) { load(last); render(); }
  else if (id==='retry') { preview = 'ok'; render(); }
  if (id==='test') main.querySelector('h1').insertAdjacentHTML('afterend', '<div role="status" class="notice"><p>Simulated: nothing was sent. With live sending, did you see it?</p><button id="unseen">No</button></div>');
  if (id==='unseen') e.target.parentNode.innerHTML = '<p>Check notification, Focus and battery settings.</p><button id="again">Send again (simulated)</button>';
  if (id==='ask') { $('#confirm').hidden = false; $('#keep').focus(); }
  if (id==='keep') { $('#confirm').hidden = true; $('#ask').focus(); }
  if (id==='del' && live) return attempt(async () => { await api('DELETE', 'subscription'); await unsubscribePush(); await forget('Deleted.'); });
  if (id==='del') {
    if (preview==='error') return say('Something went wrong. Nothing was deleted, and alerts may continue.');
    reset(); go('home');
    setTimeout(() => main.insertAdjacentHTML('afterbegin','<p role="status" class="notice">Deleted (preview).</p>'), 50);
  }
});
$('#skip').onclick = e => { e.preventDefault(); main.focus(); };
const net = () => { $('#offline').hidden = navigator.onLine; if (last==='dashboard') render(); };
// No polling: the dashboard is fetched again only when the person comes back to it.
document.addEventListener('visibilitychange', () => { if (live && last === 'dashboard' && !document.hidden) { load(last); render(); } });
addEventListener('online', net); addEventListener('offline', net); addEventListener('hashchange', render);
if (live) {
  $('#banner').innerHTML = '<strong>Development version.</strong> Do not rely on it for safety. Check official sources.';
  views.review = () => `${back('choices')}<h1>Check your choices</h1><p>Place: ${name()} <a href="#place">Edit place</a></p><p>Alerts: ${CATS.filter(c=>prefs[c[0]]).length} categories <a href="#choices">Edit alerts</a></p><p>Send by: phone or browser notification</p><p>${STORE} <a href="#privacy">Privacy and terms</a></p><p>${LIMITS}</p><p class="err" id="error" role="alert"></p><button class="primary" id="turnOn">Turn on alerts</button>`;
  // Freshness is re-judged on the device, so an open page cannot go on looking current.
  const official = (a, now) => card({type: 'official', title: esc(`NWS: ${a.event}`),
    text: esc([a.headline, a.body, a.instruction].filter(Boolean).join('\n\n')),
    source: `${esc(a.issuer)}. ${linked(a.sourceUrl)}`}, (a.endsAt ?? a.expiresAt) ? `<p>Until ${time(new Date((a.endsAt ?? a.expiresAt)*1000))}</p>` : '');
  let expiry;
  const liveStatus = s => {
    if (s.monitoring !== 'on') return '<p class="notice">Status unknown: check official sources. Weather monitoring has not started, so no alerts are being checked.</p>';
    const now = s.serverTime + Math.max(0, (Date.now() - s.receivedAt) / 1000), online = navigator.onLine;
    const okAlerts = online && s.alertsState === 'current' && now - s.alertsCheckedAt <= 300;
    const okForecast = online && s.forecastState === 'current' && now - s.forecastCheckedAt <= 10800;
    // Fresh forecast data is not enough: the server must also have compared it with the limits.
    const okLimits = okForecast && s.evaluationState === 'current' && now - s.evaluatedAt <= 300;
    const at = t => t ? time(new Date(t*1000)) : 'never';
    const list = s.official.filter(a => (a.endsAt ?? a.expiresAt) > now);
    // No polling: redraw once, from what we already have, when something stops being current.
    const ends = [okAlerts && s.alertsCheckedAt + 300, okForecast && s.forecastCheckedAt + 10800,
      okLimits && s.evaluatedAt + 300, ...list.map(a => a.endsAt ?? a.expiresAt)].filter(Boolean);
    clearTimeout(expiry);
    if (ends.length) expiry = setTimeout(() => { if (last === 'dashboard') render(); }, Math.max(0, Math.min(...ends) - now) * 1000 + 1000);
    return `<p class="${okAlerts ? '' : 'notice'}">${okAlerts ? '' : 'Status unknown: check official sources. '}Alerts last checked: ${at(s.alertsCheckedAt)}.</p>
      <p class="${okForecast ? '' : 'notice'}">${okForecast ? 'Forecast checked' : s.forecastState === 'partial' ? 'Forecast is incomplete. Check official sources. Last data' : 'Forecast status unknown. Last complete check'}: ${at(s.forecastState === 'partial' ? s.forecastDataAt : s.forecastCheckedAt)}.</p>
      <h2>Active official alerts</h2>${list.length ? (okAlerts ? '' : '<p><strong>May be out of date</strong></p>') + list.map(a => official(a, now)).join('')
        : okAlerts ? `<p>No active NWS alerts found for this place as of ${at(s.alertsCheckedAt)}.</p>` : '<p>We can’t say whether there are active alerts.</p>'}
      <h2>Forecast alerts</h2>${okForecast && !okLimits ? '<p class="notice">We can’t confirm that your limits have been checked. Check official sources.</p>' : ''}${s.forecastAlerts.length ? (okLimits ? '' : '<p><strong>May be out of date</strong></p>') + s.forecastAlerts.map(f => card({type: 'forecast', title: esc(f.title), text: esc(f.reason), source: 'From NWS forecast data. Not an official warning.'})).join('')
        : okLimits ? '<p>No forecast alerts for your limits.</p>' : '<p>We can’t say whether your limits will be reached.</p>'}
      <button id="retry">Refresh</button>`;
  };
  views.dashboard = () => {
    let body = '<p role="status">Loading…</p>';
    if (remote?.error) body = `<p class="notice" role="alert">Status unknown: check official sources. ${esc(remote.error)}</p><button id="retry">Try again</button>`;
    else if (remote) body = liveStatus(remote);
    return `<h1>${name()}</h1>${note?`<p role="status" class="notice">${note}</p>`:''}${body}<p><a class="btn" href="#history">History</a><a class="btn" href="#settings">Settings</a></p><p>${LIMITS}</p>`;
  };
  views.history = () => {
    let body = '<p role="status">Loading…</p>';
    if (remote?.error) body = `<p class="notice" role="alert">${esc(remote.error)}</p><button id="retry">Try again</button>`;
    else if (remote) body = remote.items.length ? remote.items.map(h => card({type: h.type === 'official' ? 'official' : 'forecast', title: esc(h.title), text: esc(h.body), source: esc(h.source).replace(/https:\/\/api\.weather\.gov\/\S+/, linked)}, `<p>${esc(h.placeName)}. Sent: ${time(new Date(h.sentAt*1000))}</p>`)).join('') : '<p>No notifications in the last 30 days. This does not mean there was no severe weather.</p>';
    return `${back('dashboard')}<h1>History, last 30 days</h1>${body}`;
  };
  views.settings = () => `${back('dashboard')}<h1>Settings</h1>${note?`<p role="status" class="notice">${note}</p>`:''}<p><a href="#place">Change place</a></p><p><a href="#choices">Change alert choices</a></p><p><a href="#privacy">Privacy and terms</a></p>${pushSection()}
    <h2>Unsubscribe and delete</h2><button id="ask">Unsubscribe and delete my data</button><div id="confirm" hidden><p>Delete everything? Alerts will stop.</p><button class="primary" id="del">Delete</button><button id="keep">Keep</button></div><p class="err" id="error" role="alert"></p>`;
}

let loadCount = 0;
async function load(route) {
  const mine = ++loadCount;
  remote = undefined;
  try {
    const result = await api('GET', route === 'history' ? 'history' : 'status');
    if (mine !== loadCount) return; // a newer screen is loading
    remote = {...result, receivedAt: Date.now()};
  } catch (e) {
    if (mine !== loadCount) return;
    if (e.status === 401) return forget('This device is no longer signed up. Set up again.');
    remote = {error: e.message};
  }
  if (last === route) render();
}
function reset() { active = false; place = undefined; prefs = defaults(); remote = undefined; }
async function forget(message) {
  await clearToken(); reset(); go('home');
  setTimeout(() => main.insertAdjacentHTML('afterbegin', `<p role="status" class="notice">${message}</p>`), 50);
}
// Runs one request at a time; on failure nothing on screen is changed.
let busy = false;
async function attempt(work) {
  if (busy) return;
  busy = true;
  try { await work(); }
  catch (e) {
    if (e.status === 401) await forget('This device is no longer signed up. Set up again.');
    else if ($('#error')) $('#error').textContent = `${e.message} Nothing was changed.`;
  } finally { busy = false; }
}
const apply = sub => { place = {id: sub.place.id, city: sub.place.name, state: sub.place.state}; prefs = sub.prefs; };

async function turnOn() {
  // Ask first, while still inside the tap: some browsers require it.
  if (!live.devPush && await Notification.requestPermission() !== 'granted') throw new Error(BLOCKED);
  const limits = await api('GET', 'availability');
  if (!live.devPush && !limits.vapidPublicKey) throw new Error('Notifications are not available yet.');
  if (!limits.registrationOpen) throw new Error('Sign-up is not open.');
  const endpoint = limits.vapidPublicKey && !live.devPush ? await subscribePush(limits.vapidPublicKey)
    : `https://fcm.googleapis.com/fcm/send/dev-${crypto.randomUUID()}`; // stand-in, never contacted
  const created = await api('POST', 'subscription', {endpoint, placeId: place.id, prefs});
  token = created.token;
  try { await saveToken(token); await api('POST', 'subscription/activate'); }
  catch (e) { await api('DELETE', 'subscription').catch(() => {}); await clearToken(); await unsubscribePush(); throw e; }
  pushState = limits.vapidPublicKey && !live.devPush ? 'on' : 'unavailable';
  active = true; note = pushState === 'on' ? 'Saved. A test notification is on its way.' : 'Saved. Development mode: no notifications are sent.'; go('dashboard');
}

async function start() {
  if (live) {
    await loadToken();
    if (token) try {
      const sub = await api('GET', 'subscription');
      if (sub.status === 'active') { apply(sub); active = true; await syncPush(); }
      else { await api('DELETE', 'subscription'); await clearToken(); }
    } catch (e) {
      if (e.status === 401) await clearToken(); else unreachable = true;
    }
  }
  render(); net();
}
let unreachable = false;
const BLOCKED = 'Notifications are blocked or were not allowed. Allow them in your browser settings, then try again.';
let pushState = 'unavailable', vapidKey;
async function syncPush() {
  try {
    vapidKey = (await api('GET', 'availability')).vapidPublicKey;
    pushState = !vapidKey || live.devPush ? 'unavailable' : await refreshPush(vapidKey);
  } catch { pushState = 'unavailable'; }
  if (pushState !== 'unavailable') $('#banner').innerHTML = '<strong>Development version.</strong> Do not rely on it for safety. Check official sources.';
}
function pushSection() {
  if (pushState === 'on') return '<p>Notifications are on for this device.</p><button id="test">Send a test notification</button>';
  if (pushState === 'off') return '<p class="notice">Notifications are off on this device.</p><button id="repush">Turn notifications back on</button>';
  if (pushState === 'blocked') return `<p class="notice">${BLOCKED}</p>`;
  return '<p>Test notifications are not available yet.</p>';
}
start();
