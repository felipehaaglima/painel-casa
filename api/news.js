const { getJSON, setJSON } = require('../lib/store');
const { approvedDevice } = require('../lib/auth');

// Headlines from a public Brazilian RSS feed, cached ~30 min in KV.
// Only approved devices. Titles + source + time only; never full text.
const FEEDS = process.env.NEWS_RSS_URL
  ? [{ url: process.env.NEWS_RSS_URL, source: process.env.NEWS_SOURCE || 'Notícias' }]
  : [
      { url: 'https://news.google.com/rss/search?q=' + encodeURIComponent('(site:ajnoticias.com.br OR site:omunicipioblumenau.com.br OR site:ndmais.com.br OR site:nsctotal.com.br) Blumenau when:3d'), source: 'Google Notícias' },
      { url: 'https://news.google.com/rss/search?q=' + encodeURIComponent('site:ajnoticias.com.br when:3d'), source: 'AJ Notícias' },
      { url: 'https://g1.globo.com/rss/g1/sc/santa-catarina/', source: 'G1 SC' },
    ];
const CACHE_KEY = 'painel:news:blumenau4';
const CACHE_MS = 30 * 60 * 1000;

function decodeEntities(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/<[^>]*>/g, '')
    .trim();
}

function parseFeed(xml, source) {
  const items = [];
  const seen = {};
  const blocks = String(xml).split(/<item[\s>]/).slice(1);
  for (const block of blocks) {
    if (items.length >= 8) break;
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
    const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
    let title = titleMatch ? decodeEntities(titleMatch[1]) : '';
    if (!title) continue;
    let itemSource = source;
    const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/);
    if (sourceMatch) {
      itemSource = decodeEntities(sourceMatch[1]) || source;
      const suffix = ' - ' + itemSource;
      if (title.endsWith(suffix)) title = title.slice(0, -suffix.length);
    }
    let time = '';
    if (dateMatch) {
      const d = new Date(decodeEntities(dateMatch[1]));
      if (!isNaN(d.getTime())) {
        try {
          time = d.toLocaleTimeString('pt-BR', {
            timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false,
          });
        } catch (e) { time = ''; }
      }
    }
    const localSources = ['ND Mais','O Município','NSC Total','Pancho','Informe Blumenau','Farol Blumenau','Prefeitura de Blumenau','prefeitura – blumenau','OCP News','Blog do Jaime','AJ Notícias'];
    const isLocal = localSources.indexOf(itemSource) >= 0;
    if (!isLocal) continue;
    if (/tennis|tênis|challenger|atp|predictions|odds|apostas/i.test(title)) continue;
    const key = title.toLowerCase().replace(/[^a-z0-9 ]/g,'').split(' ').filter(Boolean).slice(0,6).join(' ');
    if (seen[key]) continue;
    seen[key] = true;
    items.push({ title, source: itemSource, time, local: isLocal });
  }
  items.sort((a,b)=>(b.local?1:0)-(a.local?1:0));
  return items;
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
  const device = await approvedDevice(req);
  if (!device) return res.status(403).json({ status: 'not-approved' });

  const cached = await getJSON(CACHE_KEY, null);
  const now = Date.now();
  if (cached && cached.fetchedAt && now - cached.fetchedAt < CACHE_MS && cached.items) {
    return res.status(200).json({ items: cached.items, cached: true });
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let items = [];
    let lastError = null;
    for (const feed of FEEDS) {
      try {
        const feedRes = await fetch(feed.url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PainelDaCasa/1.0)' },
          signal: controller.signal,
        });
        if (!feedRes.ok) throw new Error('feed ' + feedRes.status);
        items = items.concat(parseFeed(await feedRes.text(), feed.source));
      } catch (e) { lastError = e; }
    }
    clearTimeout(timer);
    if (!items.length) throw lastError || new Error('empty feed');
    await setJSON(CACHE_KEY, { fetchedAt: now, items });
    return res.status(200).json({ items, cached: false });
  } catch (e) {
    // Graceful fallback: stale cache if we have it, else empty list.
    if (cached && cached.items) return res.status(200).json({ items: cached.items, cached: true, stale: true });
    return res.status(200).json({ items: [], error: 'news unavailable' });
  }
};
