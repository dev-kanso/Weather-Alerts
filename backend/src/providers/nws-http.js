// The only code that talks to api.weather.gov. Errors carry a short code and nothing from the
// request or response, so they are safe to store and log.
export const NWS = 'https://api.weather.gov';

export class ProviderError extends Error {
  constructor(code, retryAfter = null) { super(code); this.code = code; this.retryAfter = retryAfter; }
}

// NWS asks for an identifying User-Agent with contact details. Without one we do not call at all.
export function userAgent(contact) {
  const ok = typeof contact === 'string' && contact.length <= 100 &&
    /^([^\s@()<>,]+@[^\s@()<>,]+\.[a-z]{2,}|https:\/\/[^\s()<>,]+)$/i.test(contact);
  return ok ? `(weather-alerts, ${contact})` : null;
}

function retryAfter(value, now) {
  if (!value) return null;
  const seconds = /^\d+$/.test(value) ? Number(value) : Math.ceil(Date.parse(value) / 1000 - now);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 3600) : null;
}

export function createClient({ agent, fetcher = (url, init) => fetch(url, init), timeoutMs = 10_000, now }) {
  const client = { requests: 0 };
  client.getJson = async (path, maxBytes) => {
    client.requests++;
    let res, text;
    try {
      res = await fetcher(NWS + path, {
        headers: { 'user-agent': agent, accept: 'application/geo+json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.url && new URL(res.url).origin !== NWS) throw new ProviderError('bad_redirect');
      if (res.status === 429) throw new ProviderError('rate_limited', retryAfter(res.headers.get('retry-after'), now()));
      if (res.status === 403) throw new ProviderError('blocked', retryAfter(res.headers.get('retry-after'), now()));
      if (!res.ok) throw new ProviderError(res.status === 404 ? 'not_found' : res.status >= 500 ? 'server_error' : 'http_error');
      if (Number(res.headers.get('content-length')) > maxBytes) throw new ProviderError('too_large');
      text = await res.text();
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      throw new ProviderError(e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'timeout' : 'network');
    }
    if (text.length > maxBytes) throw new ProviderError('too_large');
    try { return JSON.parse(text); }
    catch { throw new ProviderError('invalid_json'); }
  };
  return client;
}
