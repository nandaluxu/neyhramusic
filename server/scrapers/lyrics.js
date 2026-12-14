/* Synced lyrics (LRCLIB + YouTube Music fallback) & batch translation (DeepL mobile + Google fallback)
   Inspired by kuro-core (sanitizer, LRC parser, DeepL mobile translator) */
import { httpJson } from '../lib/http.js';
import { musicSong } from './music.js';

const MAX_LYRIC_LINES = 2000;
const DEEPL_ENDPOINTS = [
  'https://oneshot.fal.free.deepl.com/v1/translate',
  'https://oneshot.kef.free.deepl.com/v1/translate'
];
const DEEPL_UA = 'DeepL/26.41.0 (com.deepl.mobiletranslator; build:264100; Android 14)';

/* ---------- Title & Artist Sanitizer (ported from kuro-core/sanitizer.rs) ---------- */
const NOISE_RE = /\s*[\(\[]\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)|music\s*video|lyric\s*video|lyrics?|audio|visualizer|hd|hq|4k|mv|m\/v|live\s*performance|sped\s*up|slowed(?:\s*\+?\s*reverb)?)\s*[\)\]]/gi;
const FEAT_RE = /\s*[\(\[]\s*(?:feat\.?|ft\.?)\s+[^\)\]]+[\)\]]/gi;
const PIPE_NOISE_RE = /\s*\|\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric)|visualizer).*$/i;
const ARTIST_NOISE_RE = /\s*(?:-\s*topic|vevo|official\s*(?:music|channel|artist)?)$/i;

export function cleanTitle(raw = '') {
  return String(raw)
    .slice(0, 512)
    .replace(NOISE_RE, '')
    .replace(FEAT_RE, '')
    .replace(PIPE_NOISE_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function cleanArtist(raw = '') {
  return String(raw || '')
    .split(/,|&|\bx\b|\bfeat\.?\b|\bft\.?\b/i)[0]
    .replace(ARTIST_NOISE_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/* ---------- LRC Parser (ported from kuro-core/liriqo.rs) ---------- */
function parseLrcTimestamp(tag) {
  const parts = tag.trim().split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  const parseSec = (s) => {
    const [secStr, fracStr = ''] = s.trim().split('.');
    if (!/^\d+$/.test(secStr)) return null;
    let fracMs = 0;
    if (fracStr) {
      if (!/^\d+$/.test(fracStr)) return null;
      if (fracStr.length === 1) fracMs = Number(fracStr) * 100;
      else if (fracStr.length === 2) fracMs = Number(fracStr) * 10;
      else fracMs = Math.floor(Number(fracStr.slice(0, 3)));
    }
    return Number(secStr) * 1000 + fracMs;
  };

  if (parts.length === 3) {
    if (!/^\d+$/.test(parts[0].trim()) || !/^\d+$/.test(parts[1].trim())) return null;
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    const sMs = parseSec(parts[2]);
    if (m >= 60 || sMs === null) return null;
    return (h * 3600 + m * 60) * 1000 + sMs;
  }

  if (!/^\d+$/.test(parts[0].trim())) return null;
  const m = Number(parts[0]);
  const sMs = parseSec(parts[1]);
  if (sMs === null) return null;
  return m * 60 * 1000 + sMs;
}

export function parseLrc(lrc = '', durationMs = 0) {
  const lines = [];
  let offsetMs = 0;

  for (const rawLine of String(lrc).split(/\r?\n/)) {
    if (lines.length >= MAX_LYRIC_LINES) break;
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.length > 16384) continue;

    if (/^\[offset:/i.test(trimmed) && trimmed.endsWith(']')) {
      const val = Number(trimmed.slice(8, -1).trim());
      if (Number.isFinite(val)) offsetMs = val;
      continue;
    }
    if (/^\[(ti|ar|al|by|re|ve):/i.test(trimmed)) continue;

    let rest = trimmed;
    const timestamps = [];
    while (rest.startsWith('[')) {
      const close = rest.indexOf(']');
      if (close === -1) break;
      const ts = parseLrcTimestamp(rest.slice(1, close));
      if (ts === null) break;
      if (timestamps.length < 16) timestamps.push(Math.max(0, ts + offsetMs));
      rest = rest.slice(close + 1);
    }

    if (!timestamps.length) continue;
    const text = rest.trim();
    if (!text) continue;

    for (const timeMs of timestamps) {
      if (durationMs > 0 && timeMs > durationMs + 10000) continue;
      lines.push({ timeMs, text });
    }
  }

  lines.sort((a, b) => a.timeMs - b.timeMs);
  return lines;
}

function parsePlainLines(plain = '') {
  return String(plain)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, MAX_LYRIC_LINES)
    .map((text) => ({ timeMs: 0, text }));
}

/* ---------- LRCLIB Fetchers ---------- */
async function fetchLrclibExact({ title, artist, album, duration }) {
  const params = new URLSearchParams({ track_name: title, artist_name: artist });
  if (album) params.set('album_name', album);
  if (duration > 0) params.set('duration', String(Math.round(duration)));
  const data = await httpJson(`https://lrclib.net/api/get?${params.toString()}`, {
    headers: { 'User-Agent': 'NeyhraMusic/1.0' },
    timeout: 6000,
    tag: 'lrclib-get'
  });
  return data;
}

async function fetchLrclibSearch({ title, artist, duration }) {
  const params = new URLSearchParams({ track_name: title });
  if (artist) params.set('artist_name', artist);
  const list = await httpJson(`https://lrclib.net/api/search?${params.toString()}`, {
    headers: { 'User-Agent': 'NeyhraMusic/1.0' },
    timeout: 6000,
    tag: 'lrclib-search'
  });
  if (!Array.isArray(list) || !list.length) return null;

  /* Prefer syncedLyrics closest to track duration */
  const scored = list
    .filter((item) => item && (item.syncedLyrics || item.plainLyrics))
    .map((item) => {
      const hasSync = item.syncedLyrics ? 1000 : 0;
      const durDiff = duration > 0 && item.duration ? Math.abs(item.duration - duration) : 0;
      const durPenalty = Math.min(200, durDiff * 4);
      return { item, score: hasSync - durPenalty };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.item || null;
}

export async function getSyncedLyrics({ id = '', title = '', artist = '', album = '', duration = 0 }) {
  const cleanT = cleanTitle(title);
  const primaryArtist = cleanArtist(artist);
  const durationMs = duration > 0 ? duration * 1000 : 0;

  let upNext = [];
  let related = [];
  let ytPlain = null;
  let ytSource = '';

  /* Run YouTube Music song info, LRCLIB exact, and LRCLIB search in parallel for low latency & high reliability */
  const ytPromise = id
    ? musicSong(id, true)
        .then((song) => {
          upNext = song?.upNext || [];
          related = song?.related || [];
          if (song?.lyrics?.text) {
            ytPlain = song.lyrics.text;
            ytSource = song.lyrics.source || 'YouTube Music';
          }
        })
        .catch(() => {})
    : Promise.resolve();

  const exactPromise =
    cleanT && primaryArtist
      ? fetchLrclibExact({ title: cleanT, artist: primaryArtist, album, duration }).catch(() => null)
      : Promise.resolve(null);

  const searchPromise = cleanT
    ? fetchLrclibSearch({ title: cleanT, artist: primaryArtist, duration }).catch(() => null)
    : Promise.resolve(null);

  const [exactRec, searchRec] = await Promise.all([exactPromise, searchPromise, ytPromise]);

  let lrcRecord = null;
  if (exactRec?.syncedLyrics) lrcRecord = exactRec;
  else if (searchRec?.syncedLyrics) lrcRecord = searchRec;
  else if (exactRec?.plainLyrics) lrcRecord = exactRec;
  else if (searchRec?.plainLyrics) lrcRecord = searchRec;

  if (lrcRecord?.syncedLyrics) {
    const lines = parseLrc(lrcRecord.syncedLyrics, durationMs);
    if (lines.length) {
      return {
        synced: true,
        provider: 'LRCLIB',
        lines,
        upNext,
        related
      };
    }
  }

  if (lrcRecord?.plainLyrics) {
    const lines = parsePlainLines(lrcRecord.plainLyrics);
    if (lines.length) {
      return {
        synced: false,
        provider: 'LRCLIB',
        lines,
        upNext,
        related
      };
    }
  }

  if (ytPlain) {
    const lines = parsePlainLines(ytPlain);
    if (lines.length) {
      return {
        synced: false,
        provider: ytSource || 'YouTube Music',
        lines,
        upNext,
        related
      };
    }
  }

  return {
    synced: false,
    provider: '',
    lines: [],
    upNext,
    related
  };
}

/* ---------- Batch Translator (DeepL Mobile from kuro-core/translator.rs + Google fallback) ---------- */
function normalizeTargetLang(lang = 'id') {
  const t = String(lang || 'id').trim();
  if (!t || /^in$/i.test(t) || /^id$/i.test(t)) return 'id';
  if (/^zh(-hans)?$/i.test(t)) return 'zh-Hans';
  if (/^pt(-br)?$/i.test(t)) return 'pt-BR';
  if (/^[a-z]{2}(-[a-z]{2})?$/i.test(t)) return t.toLowerCase();
  return 'id';
}

async function translateDeepL(lines, targetLang) {
  const body = JSON.stringify({ text: lines, target_lang: targetLang });
  for (const endpoint of DEEPL_ENDPOINTS) {
    try {
      const res = await httpJson(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': DEEPL_UA
        },
        body,
        timeout: 3000,
        tag: 'deepl-translate'
      });
      const items = res?.translations;
      if (Array.isArray(items) && items.length === lines.length && items.some((i) => i?.text)) {
        return items.map((i) => String(i?.text ?? ''));
      }
    } catch {
      /* try next endpoint */
    }
  }
  return null;
}

async function translateGoogleFallback(lines, targetLang) {
  const tl = targetLang === 'zh-Hans' ? 'zh-CN' : targetLang;
  const CHUNK_SIZE = 25;
  const chunks = [];
  for (let i = 0; i < lines.length; i += CHUNK_SIZE) {
    chunks.push(lines.slice(i, i + CHUNK_SIZE));
  }
  const translatedChunks = await Promise.all(
    chunks.map(async (chunk) => {
      const joined = chunk.join('\n');
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(joined)}`;
      const data = await httpJson(url, { timeout: 8000, tag: 'google-translate' });
      const full = Array.isArray(data?.[0]) ? data[0].map((seg) => seg?.[0] || '').join('') : '';
      const split = full.split(/\r?\n/);
      return chunk.map((orig, j) => (split[j] || orig).trim());
    })
  );
  return translatedChunks.flat();
}

export async function translateLyricLines(rawLines = [], target = 'id') {
  const lines = Array.isArray(rawLines) ? rawLines.slice(0, 300).map((l) => String(l ?? '')) : [];
  if (!lines.length) return { targetLang: target, provider: '', translations: [] };

  const targetLang = normalizeTargetLang(target);

  /* Try DeepL Mobile first; parallelize remaining chunks once first chunk succeeds */
  try {
    const first = await translateDeepL(lines.slice(0, 50), targetLang);
    if (first) {
      const restChunks = [];
      for (let i = 50; i < lines.length; i += 50) {
        restChunks.push(lines.slice(i, i + 50));
      }
      const restResults = restChunks.length
        ? await Promise.all(restChunks.map((c) => translateDeepL(c, targetLang)))
        : [];
      if (restResults.every(Boolean)) {
        const all = [...first, ...restResults.flat()];
        if (all.length === lines.length) {
          return { targetLang, provider: 'DeepL', translations: all };
        }
      }
    }
  } catch {
    /* fallback below */
  }

  const fallback = await translateGoogleFallback(lines, targetLang);
  return { targetLang, provider: 'Google Translate', translations: fallback };
}
