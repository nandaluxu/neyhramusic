/* Multi-source Song Chords Scraper (Ultimate Guitar js-store + optional ultimate-guitar pkg + CifraClub fallback) */
import { httpFetch, httpJson } from '../lib/http.js';
function cleanTitle(raw = '') {
  return String(raw || '')
    .replace(/\s*[\(\[](official|music|lyric|lyrics|audio|video|hd|hq|4k|mv|visualizer|live|remaster(?:ed)?|feat\.?[^\)\]]*|ft\.?[^\)\]]*)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s+(feat\.?|ft\.?)\s+.*$/i, '')
    .replace(/\s*[-–|]\s*(official|lyric|audio|mv|music video).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanArtist(raw = '') {
  return String(raw || '')
    .split(/,|&|\bfeat\.?\b|\bft\.?\b|\bx\b/i)[0]
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const UG_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
}

function extractUgJsStore(html = '') {
  const m = String(html).match(/class=["']js-store["']\s+data-content=["']([^"']+)["']/i);
  if (!m) return null;
  try {
    return JSON.parse(decodeHtmlEntities(m[1]));
  } catch {
    return null;
  }
}

function scoreUgCandidate(item, cleanT, cleanA) {
  if (!item || item.type !== 'Chords' || !item.tab_url) return -1;
  const rating = Number(item.rating) || 0;
  const votes = Number(item.votes) || 0;
  let score = rating * Math.log10(votes + 10) * 10;

  const songLow = String(item.song_name || '').toLowerCase();
  const artLow = String(item.artist_name || '').toLowerCase();
  const tLow = cleanT.toLowerCase();
  const aLow = cleanA.toLowerCase();

  if (tLow && songLow === tLow) score += 45;
  else if (tLow && (songLow.includes(tLow) || tLow.includes(songLow))) score += 20;

  if (aLow && artLow === aLow) score += 35;
  else if (aLow && (artLow.includes(aLow) || aLow.includes(artLow))) score += 15;

  if (/official|pro|bass|ukulele|power|drum/i.test(String(item.type || ''))) score -= 100;
  return score;
}

async function fetchUltimateGuitarDirect({ title, artist }) {
  const query = [title, artist].filter(Boolean).join(' ').trim();
  if (!query) return null;

  const searchUrl = `https://www.ultimate-guitar.com/search.php?search_type=title&value=${encodeURIComponent(query)}`;
  const searchRes = await httpFetch(searchUrl, {
    headers: {
      'User-Agent': UG_UA,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9'
    },
    timeout: 7500,
    tag: 'ug-search'
  });
  if (!searchRes.ok) return null;

  const searchHtml = await searchRes.text();
  const store = extractUgJsStore(searchHtml);
  const results = store?.store?.page?.data?.results;
  if (!Array.isArray(results) || !results.length) return null;

  const ranked = results
    .map((item) => ({ item, score: scoreUgCandidate(item, title, artist) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score);

  const best = ranked[0]?.item;
  if (!best?.tab_url) return null;

  const tabRes = await httpFetch(best.tab_url, {
    headers: {
      'User-Agent': UG_UA,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9'
    },
    timeout: 7500,
    tag: 'ug-tab'
  });
  if (!tabRes.ok) return null;

  const tabHtml = await tabRes.text();
  const tabStore = extractUgJsStore(tabHtml);
  const pageData = tabStore?.store?.page?.data;
  const rawContent = pageData?.tab_view?.wiki_tab?.content;
  if (!rawContent || typeof rawContent !== 'string') return null;

  const meta = pageData?.tab_view?.meta || {};
  const tab = pageData?.tab || best;

  return {
    found: true,
    provider: 'Ultimate Guitar',
    title: String(tab.song_name || title),
    artist: String(tab.artist_name || artist),
    capo: Number(meta.capo) || 0,
    tonality: String(meta.tonality || tab.tonality_name || ''),
    tuning: String(meta.tuning?.name || 'Standard'),
    difficulty: String(meta.difficulty || ''),
    rating: Number(tab.rating) || 0,
    votes: Number(tab.votes) || 0,
    content: rawContent.replace(/\r\n/g, '\n').trim()
  };
}

async function fetchUltimateGuitarPkg({ title, artist }) {
  try {
    const mod = await import('ultimate-guitar');
    const searchFn = mod.searchSong || mod.default?.searchSong;
    const fetchFn = mod.fetchChords || mod.default?.fetchChords;
    if (typeof searchFn !== 'function' || typeof fetchFn !== 'function') return null;

    const query = [title, artist].filter(Boolean).join(' ').trim();
    const list = await searchFn(query, 'chords');
    const items = Array.isArray(list) ? list : Array.isArray(list?.results) ? list.results : [];
    const best = items.find((x) => x?.url || x?.tab_url);
    const url = best?.url || best?.tab_url;
    if (!url) return null;

    const tab = await fetchFn(url);
    const content = tab?.content || tab?.chords || '';
    if (!content) return null;
    return {
      found: true,
      provider: 'Ultimate Guitar',
      title: String(best.song_name || best.title || title),
      artist: String(best.artist_name || best.artist || artist),
      capo: Number(tab?.capo) || 0,
      tonality: String(tab?.tonality || tab?.key || ''),
      tuning: String(tab?.tuning || 'Standard'),
      difficulty: String(tab?.difficulty || ''),
      rating: Number(best?.rating) || 0,
      votes: Number(best?.votes) || 0,
      content: String(content).replace(/\r\n/g, '\n').trim()
    };
  } catch {
    return null;
  }
}

async function fetchCifraClub({ title, artist }) {
  const query = [title, artist].filter(Boolean).join(' ').trim();
  if (!query) return null;
  const rawRes = await httpFetch(`https://solr.sscdn.co/cc/h2/?q=${encodeURIComponent(query)}`, {
    headers: { 'User-Agent': UG_UA },
    timeout: 6000,
    tag: 'cifraclub-search'
  });
  if (!rawRes.ok) return null;
  const txt = (await rawRes.text()).trim();
  const jsonStr = txt.startsWith('(') && txt.endsWith(')') ? txt.slice(1, -1) : txt;
  let data;
  try {
    data = JSON.parse(jsonStr);
  } catch {
    return null;
  }
  const docs = data?.response?.docs;
  const hit = Array.isArray(docs) ? docs.find((d) => d && d.t === '2' && d.u && d.d) : null;
  if (!hit) return null;

  const pageUrl = `https://www.cifraclub.com.br/${hit.d}/${hit.u}/`;
  const pageRes = await httpFetch(pageUrl, {
    headers: { 'User-Agent': UG_UA },
    timeout: 6500,
    tag: 'cifraclub-page'
  });
  if (!pageRes.ok) return null;
  const html = await pageRes.text();
  const preMatch = html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
  if (!preMatch) return null;

  /* Convert CifraClub <b>Am</b> tags into Ultimate Guitar [ch]Am[/ch] tags so one unified parser handles both */
  const converted = decodeHtmlEntities(
    preMatch[1]
      .replace(/<b[^>]*>([^<]+)<\/b>/gi, '[ch]$1[/ch]')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\r\n/g, '\n')
    .trim();

  if (!converted) return null;
  const keyMatch = html.match(/Tom:\s*<a[^>]*>([^<]+)<\/a>/i);
  return {
    found: true,
    provider: 'CifraClub',
    title: String(hit.m || title),
    artist: String(hit.a || artist),
    capo: 0,
    tonality: keyMatch ? decodeHtmlEntities(keyMatch[1]).trim() : '',
    tuning: 'Standard',
    difficulty: '',
    rating: 0,
    votes: 0,
    content: converted
  };
}

export async function getSongChords({ title = '', artist = '' } = {}) {
  const cleanT = cleanTitle(title);
  const primaryA = cleanArtist(artist);
  if (!cleanT) return { found: false, content: '' };

  /* 1. Try direct Ultimate Guitar scraper (zero bloat, fast) */
  let res = await fetchUltimateGuitarDirect({ title: cleanT, artist: primaryA }).catch(() => null);
  if (res?.found) return res;

  /* 2. Retry UG with title-only if artist name differed slightly */
  if (primaryA) {
    res = await fetchUltimateGuitarDirect({ title: cleanT, artist: '' }).catch(() => null);
    if (res?.found) return res;
  }

  /* 3. Optional ultimate-guitar npm package fallback (if installed) */
  res = await fetchUltimateGuitarPkg({ title: cleanT, artist: primaryA }).catch(() => null);
  if (res?.found) return res;

  /* 4. CifraClub fallback */
  res = await fetchCifraClub({ title: cleanT, artist: primaryA }).catch(() => null);
  if (res?.found) return res;

  return { found: false, provider: '', title: cleanT, artist: primaryA, content: '' };
}
