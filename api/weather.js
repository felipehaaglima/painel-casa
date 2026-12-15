const { getJSON, setJSON } = require('../lib/store');
const { approvedDevice } = require('../lib/auth');

// Blumenau/SC weather from Open-Meteo (no key), cached ~30 min.
// Only approved devices. Returns now / later (+6h) / tomorrow, short pt-BR labels.
const CACHE_KEY = 'painel:weather';
const CACHE_MS = 30 * 60 * 1000;
const URL =
  'https://api.open-meteo.com/v1/forecast?latitude=-26.9194&longitude=-49.0661' +
  '&current=temperature_2m,weather_code' +
  '&hourly=temperature_2m,precipitation_probability,weather_code' +
  '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
  '&timezone=America%2FSao_Paulo&forecast_days=3';

function label(code) {
  if (code === 0) return 'limpo';
  if (code === 1 || code === 2) return 'parcialmente nublado';
  if (code === 3) return 'nublado';
  if (code === 45 || code === 48) return 'neblina';
  if (code >= 51 && code <= 57) return 'garoa';
  if (code >= 61 && code <= 67) return 'chuva';
  if (code >= 71 && code <= 77) return 'neve';
  if (code >= 80 && code <= 82) return 'pancadas';
  if (code === 85 || code === 86) return 'neve';
  if (code >= 95) return 'trovoadas';
  return 'tempo variável';
}
function round(v) { return v === null || v === undefined ? null : Math.round(Number(v)); }

function shape(data) {
  const cur = data.current || {};
  const hourly = data.hourly || {};
  const daily = data.daily || {};
  let later = null;
  if (hourly.time && cur.time) {
    const idx = hourly.time.indexOf(cur.time.slice(0, 13) + ':00');
    const j = idx >= 0 ? Math.min(idx + 6, hourly.time.length - 1) : -1;
    if (j >= 0) {
      later = {
        temp: round(hourly.temperature_2m[j]),
        label: label(hourly.weather_code[j]),
        rain: round(hourly.precipitation_probability[j]),
      };
    }
  }
  const tomorrow = daily.time && daily.time.length > 1 ? {
    min: round(daily.temperature_2m_min[1]),
    max: round(daily.temperature_2m_max[1]),
    label: label(daily.weather_code[1]),
    rain: round(daily.precipitation_probability_max[1]),
  } : null;
  return {
    now: { temp: round(cur.temperature_2m), label: label(cur.weather_code) },
    later,
    tomorrow,
  };
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
  const device = await approvedDevice(req);
  if (!device) return res.status(403).json({ status: 'not-approved' });

  const cached = await getJSON(CACHE_KEY, null);
  const now = Date.now();
  if (cached && cached.fetchedAt && now - cached.fetchedAt < CACHE_MS && cached.weather) {
    return res.status(200).json({ weather: cached.weather, cached: true });
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const r = await fetch(URL, { signal: controller.signal });
    clearTimeout(timer);
    if (!r.ok) throw new Error('weather ' + r.status);
    const weather = shape(await r.json());
    await setJSON(CACHE_KEY, { fetchedAt: now, weather });
    return res.status(200).json({ weather, cached: false });
  } catch (e) {
    if (cached && cached.weather) return res.status(200).json({ weather: cached.weather, cached: true, stale: true });
    return res.status(200).json({ weather: null, error: 'weather unavailable' });
  }
};
