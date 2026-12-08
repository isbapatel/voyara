// Third-party APIs (none of them needs a key). Responses are cached and every call can fail safely.
const cache = new Map();
const UA = 'Voyara-portfolio-project/1.0 (student demo)';

async function cachedJson(url, ttlMs) {
  const hit = cache.get(url);
  if (hit && hit.expires > Date.now()) return hit.value;
  let value = null;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(4000) });
    if (res.ok) value = await res.json();
  } catch { /* offline or slow: the caller shows a fallback */ }
  // remember failures briefly so a dead API does not slow every request
  cache.set(url, { value, expires: Date.now() + (value ? ttlMs : 60_000) });
  return value;
}

export async function weather(lat, lon) {
  const data = await cachedJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=5&timezone=auto',
    15 * 60_000,
  );
  if (!data?.current) return null;
  return {
    temperature: data.current.temperature_2m,
    code: data.current.weather_code,
    days: data.daily.time.map((date, i) => ({
      date,
      code: data.daily.weather_code[i],
      max: data.daily.temperature_2m_max[i],
      min: data.daily.temperature_2m_min[i],
    })),
  };
}

export async function rates() {
  const data = await cachedJson('https://open.er-api.com/v6/latest/INR', 6 * 3600_000);
  if (!data?.rates) return null;
  const { USD, EUR, GBP, JPY, AED } = data.rates;
  return { INR: 1, USD, EUR, GBP, JPY, AED };
}

export async function wikiPhoto(title) {
  const data = await cachedJson(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
    24 * 3600_000,
  );
  const thumb = data?.thumbnail?.source;
  if (!thumb) return null;
  // ask for a wide version, but never wider than the original file
  const wide = data.originalimage?.width > 1280 ? thumb.replace(/\/\d+px-/, '/1280px-') : data.originalimage?.source;
  return wide || thumb;
}
