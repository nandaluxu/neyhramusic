/* Multi-source synced lyrics (am-lyrics providers: lrc.red, LyricsPlus/KPoe, Unison, LRCLIB, YouTube Music)
   & batch translation (DeepL mobile + Google fallback) */
import { httpJson, httpText } from '../lib/http.js';
import { musicSong } from './music.js';

const MAX_LYRIC_LINES = 2000;
const DEEPL_ENDPOINTS = [
  'https://oneshot.fal.free.deepl.com/v1/translate',
  'https://oneshot.kef.free.deepl.com/v1/translate'
];
const DEEPL_UA = 'DeepL/26.41.0 (com.deepl.mobiletranslator; build:264100; Android 14)';
const KPOE_SERVERS = [
  'https://lyricsplus.binimum.org',
  'https://lyricsplus-seven.vercel.app',
  'https://lyricsplus.prjktla.workers.dev'
];
const VALID_SOURCES = new Set(['auto', 'apple', 'unison', 'lrclib', 'ytmusic']);

/* ---------- Title & Artist Sanitizer ---------- */
const NOISE_RE = /\s*[\(\[]\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)|music\s*video|lyric\s*video|lyrics?|audio|visualizer|hd|hq|4k|mv|m\/v|live\s*performance|sped\s*up|slowed(?:\s*\+?\s*reverb)?)\s*[\)\]]/gi;
const FEAT_RE = /\s*[\(\[]\s*(?:feat\.?|ft\.?)\s+[^\)\]]+[\)\]]/gi;
const PIPE_NOISE_RE = /\s*\|\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric)|visualizer).*$/i;
const ARTIST_NOISE_RE = /\s*(?:-\s*topic|vevo|official\s*(?:music|channel|artist)?)$/i;

export function normalizeLyricsSource(src = 'auto') {
  const s = String(src || 'auto').trim().toLowerCase();
  return VALID_SOURCES.has(s) ? s : 'auto';
}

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

function secondsToMs(val, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n * 1000);
}

function toMsFlexible(val, fallback = 0) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n);
}

function decodeXmlEntities(str = '') {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

/* ---------- LRC Parser ---------- */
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
      lines.push({ timeMs, endMs: 0, text });
    }
  }

  lines.sort((a, b) => a.timeMs - b.timeMs);
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].endMs) {
      lines[i].endMs = i + 1 < lines.length ? lines[i + 1].timeMs : lines[i].timeMs + 4000;
    }
  }
  return lines;
}

function parsePlainLines(plain = '') {
  return String(plain)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, MAX_LYRIC_LINES)
    .map((text) => ({ timeMs: 0, endMs: 0, text }));
}

/* ---------- Lightweight TTML Parser (Node-safe, inspired by am-lyrics) ---------- */
function parseTtmlTime(val, fallback = 0) {
  if (!val) return fallback;
  const s = String(val).trim().toLowerCase();
  const unit = s.match(/^(-?\d+(?:\.\d+)?)(ms|h|m|s)$/);
  if (unit) {
    const n = Number(unit[1]);
    if (!Number.isFinite(n)) return fallback;
    if (unit[2] === 'ms') return Math.max(0, Math.round(n));
    if (unit[2] === 's') return Math.max(0, Math.round(n * 1000));
    if (unit[2] === 'm') return Math.max(0, Math.round(n * 60000));
    if (unit[2] === 'h') return Math.max(0, Math.round(n * 3600000));
  }
  const ts = parseLrcTimestamp(s);
  if (ts !== null) return ts;
  const num = Number(s);
  return Number.isFinite(num) ? Math.max(0, Math.round(num * 1000)) : fallback;
}

function getAttr(tagAttrs, name) {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const m = tagAttrs.match(re);
  return m ? decodeXmlEntities(m[1] ?? m[2] ?? '') : '';
}

export function parseTtml(xml = '', durationMs = 0) {
  const src = String(xml || '');
  if (!src || !src.includes('<p')) return null;

  /* Extract songwriters */
  const swMatches = [...src.matchAll(/<songwriter[^>]*>([\s\S]*?)<\/songwriter>/gi)];
  const songwriters = swMatches
    .map((m) => decodeXmlEntities(m[1].replace(/<[^>]+>/g, '').trim()))
    .filter(Boolean)
    .join(', ');

  /* Extract agent types (v1=person, v2=person/other, v1000=group) */
  const agentTypes = {};
  for (const m of src.matchAll(/<ttm:agent\b([^>]*)\/?>/gi)) {
    const id = getAttr(m[1], 'xml:id') || getAttr(m[1], 'id');
    const type = getAttr(m[1], 'type');
    if (id && type) agentTypes[id] = type.toLowerCase();
  }

  const rawLines = [];
  let hasWordSync = false;

  for (const pm of src.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) {
    if (rawLines.length >= MAX_LYRIC_LINES) break;
    const pAttrs = pm[1];
    const pInner = pm[2];
    const timeMs = parseTtmlTime(getAttr(pAttrs, 'begin'), -1);
    const endMs = parseTtmlTime(getAttr(pAttrs, 'end'), timeMs >= 0 ? timeMs + 3000 : 0);
    if (timeMs < 0) continue;
    if (durationMs > 0 && timeMs > durationMs + 10000) continue;

    const agent = getAttr(pAttrs, 'ttm:agent');
    const words = [];
    const bgWords = [];

    /* Extract balanced <span ttm:role="x-bg">...</span> blocks (handles nested word spans) */
    let mainInner = '';
    const bgBlocks = [];
    {
      let cursor = 0;
      const openBgRe = /<span\b[^>]*ttm:role\s*=\s*["']x-bg["'][^>]*>/gi;
      let m;
      while ((m = openBgRe.exec(pInner)) !== null) {
        mainInner += pInner.slice(cursor, m.index);
        let depth = 1;
        let scan = m.index + m[0].length;
        const tagRe = /<(\/?)span\b[^>]*>/gi;
        tagRe.lastIndex = scan;
        let tm;
        let endIdx = pInner.length;
        let innerEnd = pInner.length;
        while ((tm = tagRe.exec(pInner)) !== null) {
          if (tm[1] === '/') depth--;
          else depth++;
          if (depth === 0) {
            innerEnd = tm.index;
            endIdx = tm.index + tm[0].length;
            break;
          }
        }
        bgBlocks.push(pInner.slice(scan, innerEnd));
        cursor = endIdx;
        openBgRe.lastIndex = endIdx;
      }
      mainInner += pInner.slice(cursor);
    }

    const extractSpans = (chunk, targetArr) => {
      const spanRe = /<span\b([^>]*)>([\s\S]*?)<\/span>(\s*)/gi;
      let matched = false;
      for (const sm of chunk.matchAll(spanRe)) {
        const sAttrs = sm[1];
        const bStr = getAttr(sAttrs, 'begin');
        if (!bStr) continue;
        matched = true;
        const eStr = getAttr(sAttrs, 'end');
        const ws = parseTtmlTime(bStr, timeMs);
        const we = parseTtmlTime(eStr, ws + 300);
        const trailingSpace = sm[3] && sm[3].length > 0 ? ' ' : '';
        const txt = decodeXmlEntities(sm[2].replace(/<[^>]+>/g, '')) + trailingSpace;
        if (!txt) continue;
        targetArr.push({
          text: txt,
          startMs: ws,
          endMs: Math.max(ws, we),
          part: trailingSpace === '' && !/\s$/.test(txt)
        });
      }
      return matched;
    };

    const gotMainSpans = extractSpans(mainInner, words);
    let bgText = '';
    for (const blk of bgBlocks) {
      extractSpans(blk, bgWords);
      const plainBg = decodeXmlEntities(blk.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      if (plainBg) bgText = bgText ? `${bgText} ${plainBg}` : plainBg;
    }

    if (gotMainSpans && words.length >= 1) hasWordSync = true;
    const plainMain = words.length
      ? words.map((w) => w.text).join('').replace(/\s+/g, ' ').trim()
      : decodeXmlEntities(mainInner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());

    if (!plainMain && !bgText) continue;

    rawLines.push({
      timeMs,
      endMs: Math.max(timeMs, endMs),
      text: plainMain || bgText,
      words: words.length >= 1 ? words : undefined,
      bgText: bgText || undefined,
      bgWords: bgWords.length >= 1 ? bgWords : undefined,
      _agent: agent
    });
  }

  if (!rawLines.length) return null;

  /* Calculate duet alignment (oppositeTurn) matching am-lyrics */
  let currentLeft = true;
  let lastSinger = null;
  let rightCount = 0;
  for (const line of rawLines) {
    const singer = line._agent;
    if (singer) {
      const type = agentTypes[singer] || (singer === 'v1000' ? 'group' : singer === 'v2000' ? 'other' : 'person');
      if (type === 'group') {
        line.opposite = false;
      } else {
        if (lastSinger === null) currentLeft = type !== 'other';
        else if (singer !== lastSinger) currentLeft = !currentLeft;
        line.opposite = !currentLeft;
        lastSinger = singer;
      }
      if (line.opposite) rightCount++;
    }
    delete line._agent;
  }
  if (rawLines.length > 0 && rightCount / rawLines.length >= 0.85) {
    for (const line of rawLines) line.opposite = !line.opposite;
  }

  rawLines.sort((a, b) => a.timeMs - b.timeMs);
  return { lines: rawLines, wordSynced: hasWordSync, songwriters };
}

/* ---------- Provider 1: lrc.red (Apple Music word-synced JSON & TTML) ---------- */
function parseLrcRedJson(song, durationMs = 0) {
  const entries = song?.lyrics?.lines;
  if (!Array.isArray(entries) || !entries.length) return null;
  const isWord = song?.lyrics?.sync === 'word';
  const lines = [];

  for (const line of entries) {
    if (lines.length >= MAX_LYRIC_LINES) break;
    if (typeof line?.text !== 'string' || !line.text.trim()) continue;
    const timeMs = secondsToMs(line.begin);
    const endMs = secondsToMs(line.end, timeMs + 3000);
    if (durationMs > 0 && timeMs > durationMs + 10000) continue;

    let words;
    if (isWord && Array.isArray(line.words) && line.words.length > 0) {
      words = [];
      for (let wi = 0; wi < line.words.length; wi++) {
        const word = line.words[wi];
        if (!Array.isArray(word)) continue;
        for (let si = 0; si < word.length; si++) {
          const syl = word[si];
          const part = si < word.length - 1;
          const space = !part && wi < line.words.length - 1 ? ' ' : '';
          words.push({
            text: `${syl?.text || ''}${space}`,
            startMs: secondsToMs(syl?.begin, timeMs),
            endMs: secondsToMs(syl?.end, endMs),
            part
          });
        }
      }
    }

    lines.push({
      timeMs,
      endMs: Math.max(timeMs, endMs),
      text: line.text.trim(),
      words: words && words.length >= 1 ? words : undefined,
      opposite: line.voice === 'b'
    });
  }

  if (!lines.length) return null;
  const wordSynced = isWord && lines.some((l) => Array.isArray(l.words) && l.words.length >= 1);
  const songwriters = Array.isArray(song?.songwriters) ? song.songwriters.join(', ') : '';
  return { lines, wordSynced, songwriters };
}

async function fetchLrcRed({ title, artist, duration, durationMs }) {
  if (!title || !artist) return null;
  const params = new URLSearchParams({ track: title, artist });
  if (duration > 0) params.set('duration', String(Math.round(duration)));

  let match = await httpJson(`https://lrc.red/match.json?${params.toString()}`, {
    headers: { 'User-Agent': 'NeyhraMusic/1.0' },
    timeout: 6500,
    tag: 'lrcred-match'
  }).catch(() => null);

  if (!match?.hits?.length && duration > 0) {
    match = await httpJson(`https://lrc.red/match.json?${new URLSearchParams({ track: title, artist }).toString()}`, {
      headers: { 'User-Agent': 'NeyhraMusic/1.0' },
      timeout: 5000,
      tag: 'lrcred-match-loose'
    }).catch(() => null);
  }

  const isrc = match?.hits?.[0]?.isrc;
  if (!isrc || typeof isrc !== 'string') return null;

  const song = await httpJson(`https://lrc.red/s/${encodeURIComponent(isrc.trim())}.song.json`, {
    headers: { 'User-Agent': 'NeyhraMusic/1.0' },
    timeout: 6500,
    tag: 'lrcred-song'
  });
  if (!song) return null;

  /* Prefer TTML if present (carries background vocals), fallback to JSON */
  if (typeof song.source === 'string' && song.source.includes('<p')) {
    const ttmlParsed = parseTtml(song.source, durationMs);
    if (ttmlParsed?.lines?.length) {
      const sw = Array.isArray(song.songwriters) && song.songwriters.length
        ? song.songwriters.join(', ')
        : ttmlParsed.songwriters;
      return {
        synced: true,
        wordSynced: ttmlParsed.wordSynced,
        provider: 'Apple Music (lrc.red)',
        songwriters: sw || '',
        lines: ttmlParsed.lines
      };
    }
  }

  const parsed = parseLrcRedJson(song, durationMs);
  if (!parsed?.lines?.length) return null;
  return {
    synced: true,
    wordSynced: parsed.wordSynced,
    provider: 'Apple Music (lrc.red)',
    songwriters: parsed.songwriters || '',
    lines: parsed.lines
  };
}

/* ---------- Provider 2: LyricsPlus / KPoe (Apple Music + Musixmatch word-sync + romanization) ---------- */
function parseKpoePayload(payload, durationMs = 0) {
  const rawLyrics = Array.isArray(payload?.lyrics)
    ? payload.lyrics
    : Array.isArray(payload?.data?.lyrics)
      ? payload.data.lyrics
      : Array.isArray(payload?.data)
        ? payload.data
        : null;
  if (!rawLyrics || !rawLyrics.length) return null;

  const isLineType = payload.type === 'Line' || payload.type === 'line';
  const agentTypes = {};
  if (payload.metadata?.agents && typeof payload.metadata.agents === 'object') {
    for (const [k, agent] of Object.entries(payload.metadata.agents)) {
      if (agent?.type) agentTypes[agent.alias || k] = String(agent.type).toLowerCase();
    }
  }

  const lines = [];
  let hasWordSync = false;
  let currentLeft = true;
  let lastSinger = null;
  let rightCount = 0;

  for (const entry of rawLyrics) {
    if (!entry || lines.length >= MAX_LYRIC_LINES) continue;
    const timeMs = toMsFlexible(entry.time, 0);
    const dur = toMsFlexible(entry.duration, 0);
    const explicitEnd = toMsFlexible(entry.endTime, 0);
    const endMs = explicitEnd || (dur > 0 ? timeMs + dur : timeMs + 3000);
    if (durationMs > 0 && timeMs > durationMs + 10000) continue;

    const syllabus = Array.isArray(entry.syllabus)
      ? entry.syllabus
      : Array.isArray(entry.words)
        ? entry.words
        : [];

    const words = [];
    const bgWords = [];
    if (!isLineType && syllabus.length > 0) {
      for (const syl of syllabus) {
        if (!syl) continue;
        const ws = toMsFlexible(syl.time, timeMs);
        const sd = toMsFlexible(syl.duration, 0);
        const we = sd === 0 && syllabus.length === 1 ? endMs : ws + sd;
        const item = {
          text: typeof syl.text === 'string' ? syl.text : '',
          startMs: ws,
          endMs: Math.max(ws, we),
          part: Boolean(syl.part)
        };
        if (syl.isBackground) bgWords.push(item);
        else words.push(item);
      }
    }

    const lineText = typeof entry.text === 'string' && entry.text.trim()
      ? entry.text.trim()
      : words.map((w) => w.text).join('').replace(/\s+/g, ' ').trim();
    const bgText = bgWords.length
      ? bgWords.map((w) => w.text).join('').replace(/\s+/g, ' ').trim()
      : '';

    if (!lineText && !bgText) continue;
    if (!isLineType && words.length >= 1) hasWordSync = true;

    const singer = entry.element?.singer;
    let opposite = Boolean(entry.element?.oppositeTurn);
    if (singer) {
      const type = agentTypes[singer] || (singer === 'v1000' ? 'group' : singer === 'v2000' ? 'other' : 'person');
      if (type === 'group') {
        opposite = false;
      } else {
        if (lastSinger === null) currentLeft = type !== 'other';
        else if (singer !== lastSinger) currentLeft = !currentLeft;
        opposite = !currentLeft;
        lastSinger = singer;
      }
    }
    if (opposite) rightCount++;

    const romanized = typeof entry.transliteration?.text === 'string' && entry.transliteration.text.trim()
      ? entry.transliteration.text.trim()
      : undefined;

    lines.push({
      timeMs,
      endMs: Math.max(timeMs, endMs),
      text: lineText || bgText,
      words: !isLineType && words.length >= 1 ? words : undefined,
      bgText: bgText || undefined,
      bgWords: !isLineType && bgWords.length >= 1 ? bgWords : undefined,
      opposite: opposite || undefined,
      romanized
    });
  }

  if (!lines.length) return null;
  if (rightCount / lines.length >= 0.85) {
    for (const l of lines) l.opposite = !l.opposite;
  }

  const rawSource = payload?.metadata?.source || payload?.metadata?.provider || 'LyricsPlus';
  const songwriters = Array.isArray(payload?.metadata?.songwriters)
    ? payload.metadata.songwriters.join(', ')
    : typeof payload?.metadata?.songwriters === 'string'
      ? payload.metadata.songwriters
      : '';

  return {
    synced: true,
    wordSynced: hasWordSync,
    provider: `LyricsPlus (${rawSource})`,
    songwriters,
    lines
  };
}

async function fetchLyricsPlus({ title, artist, duration, durationMs }) {
  if (!title || !artist) return null;
  const params = new URLSearchParams({ title, artist });
  if (duration > 0) params.set('duration', String(Math.round(duration)));

  try {
    return await Promise.any(
      KPOE_SERVERS.map(async (base) => {
        const data = await httpJson(`${base}/v2/lyrics/get?${params.toString()}`, {
          headers: { 'User-Agent': 'NeyhraMusic/1.0' },
          timeout: 6500,
          tag: 'lyricsplus'
        });
        const parsed = parseKpoePayload(data, durationMs);
        if (parsed?.lines?.length) return parsed;
        throw new Error('empty');
      })
    );
  } catch {
    return null;
  }
}

async function fetchBiniLyrics({ title, artist, duration, durationMs }) {
  if (!title || !artist) return null;
  const params = new URLSearchParams({ track: title, artist });
  if (duration > 0) params.set('duration', String(Math.round(duration)));

  const data = await httpJson(`https://lyrics-api.binimum.org/?${params.toString()}`, {
    headers: { 'User-Agent': 'NeyhraMusic/1.0' },
    timeout: 6000,
    tag: 'binilyrics-search'
  });
  const results = Array.isArray(data?.results) ? data.results : [];
  const best = results.find((r) => r?.timing_type === 'word' && r?.lyricsUrl) || results.find((r) => r?.lyricsUrl);
  if (!best?.lyricsUrl) return null;

  const ttmlText = await httpText(best.lyricsUrl, {
    headers: { 'User-Agent': 'NeyhraMusic/1.0' },
    timeout: 6000,
    tag: 'binilyrics-ttml'
  });
  const parsed = parseTtml(ttmlText, durationMs);
  if (!parsed?.lines?.length) return null;
  return {
    synced: true,
    wordSynced: parsed.wordSynced,
    provider: 'Apple Music (BiniLyrics)',
    songwriters: parsed.songwriters || '',
    lines: parsed.lines
  };
}

/* ---------- Provider 3: Unison (Community TTML / LRC) ---------- */
async function fetchUnison({ title, artist, album, duration, durationMs }) {
  if (!title || !artist) return null;
  const params = new URLSearchParams({ song: title, artist });
  if (album) params.set('album', album);
  if (duration > 0) params.set('duration', String(Math.round(duration)));

  const data = await httpJson(`https://unison.boidu.dev/lyrics?${params.toString()}`, {
    headers: { 'User-Agent': 'NeyhraMusic/1.0' },
    timeout: 4500,
    tag: 'unison'
  });
  if (!data?.success || !data?.data?.lyrics) return null;

  const format = String(data.data.format || 'lrc').toLowerCase();
  const syncType = String(data.data.syncType || 'linesync').toLowerCase();
  const text = String(data.data.lyrics);

  if (format === 'ttml') {
    const parsed = parseTtml(text, durationMs);
    if (parsed?.lines?.length) {
      return {
        synced: true,
        wordSynced: parsed.wordSynced,
        provider: 'Unison',
        songwriters: parsed.songwriters || '',
        lines: parsed.lines
      };
    }
  }

  if (syncType === 'plain') {
    const lines = parsePlainLines(text);
    if (lines.length) {
      return { synced: false, wordSynced: false, provider: 'Unison', songwriters: '', lines };
    }
  } else {
    const lines = parseLrc(text, durationMs);
    if (lines.length) {
      return { synced: true, wordSynced: false, provider: 'Unison', songwriters: '', lines };
    }
  }
  return null;
}

/* ---------- Provider 4: LRCLIB ---------- */
async function fetchLrclibExact({ title, artist, album, duration }) {
  const params = new URLSearchParams({ track_name: title, artist_name: artist });
  if (album) params.set('album_name', album);
  if (duration > 0) params.set('duration', String(Math.round(duration)));
  return httpJson(`https://lrclib.net/api/get?${params.toString()}`, {
    headers: { 'User-Agent': 'NeyhraMusic/1.0' },
    timeout: 5500,
    tag: 'lrclib-get'
  });
}

async function fetchLrclibSearch({ title, artist, duration }) {
  const params = new URLSearchParams({ track_name: title });
  if (artist) params.set('artist_name', artist);
  const list = await httpJson(`https://lrclib.net/api/search?${params.toString()}`, {
    headers: { 'User-Agent': 'NeyhraMusic/1.0' },
    timeout: 5500,
    tag: 'lrclib-search'
  });
  if (!Array.isArray(list) || !list.length) return null;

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

async function fetchLrclib({ title, artist, album, duration, durationMs }) {
  if (!title) return null;
  const [exactRec, searchRec] = await Promise.all([
    artist ? fetchLrclibExact({ title, artist, album, duration }).catch(() => null) : Promise.resolve(null),
    fetchLrclibSearch({ title, artist, duration }).catch(() => null)
  ]);

  let rec = null;
  if (exactRec?.syncedLyrics) rec = exactRec;
  else if (searchRec?.syncedLyrics) rec = searchRec;
  else if (exactRec?.plainLyrics) rec = exactRec;
  else if (searchRec?.plainLyrics) rec = searchRec;
  if (!rec) return null;

  if (rec.syncedLyrics) {
    const lines = parseLrc(rec.syncedLyrics, durationMs);
    if (lines.length) {
      return { synced: true, wordSynced: false, provider: 'LRCLIB', songwriters: '', lines };
    }
  }
  if (rec.plainLyrics) {
    const lines = parsePlainLines(rec.plainLyrics);
    if (lines.length) {
      return { synced: false, wordSynced: false, provider: 'LRCLIB', songwriters: '', lines };
    }
  }
  return null;
}

/* ---------- Main Orchestrator ---------- */
export async function getSyncedLyrics({ id = '', title = '', artist = '', album = '', duration = 0, source = 'auto' }) {
  const src = normalizeLyricsSource(source);
  const cleanT = cleanTitle(title);
  const primaryArtist = cleanArtist(artist);
  const durationMs = duration > 0 ? duration * 1000 : 0;
  const query = { title: cleanT, artist: primaryArtist, album, duration, durationMs };

  let upNext = [];
  let related = [];
  let ytResult = null;

  const ytPromise = id
    ? musicSong(id, true)
        .then((song) => {
          upNext = song?.upNext || [];
          related = song?.related || [];
          if (song?.lyrics?.text) {
            const lines = parsePlainLines(song.lyrics.text);
            if (lines.length) {
              ytResult = {
                synced: false,
                wordSynced: false,
                provider: song.lyrics.source || 'YouTube Music',
                songwriters: '',
                lines
              };
            }
          }
        })
        .catch(() => {})
    : Promise.resolve();

  const attachMeta = (res) => ({
    synced: Boolean(res?.synced),
    wordSynced: Boolean(res?.wordSynced),
    provider: res?.provider || '',
    songwriters: res?.songwriters || '',
    lines: res?.lines || [],
    upNext,
    related
  });

  if (src === 'ytmusic') {
    await ytPromise;
    if (ytResult) return attachMeta(ytResult);
    const lrcFallback = await fetchLrclib(query).catch(() => null);
    return attachMeta(lrcFallback);
  }

  if (src === 'lrclib') {
    const [lrcRes] = await Promise.all([fetchLrclib(query).catch(() => null), ytPromise]);
    if (lrcRes) return attachMeta(lrcRes);
    if (ytResult) return attachMeta(ytResult);
    return attachMeta(null);
  }

  if (src === 'unison') {
    const [uniRes, lrcRes] = await Promise.all([
      fetchUnison(query).catch(() => null),
      fetchLrclib(query).catch(() => null),
      ytPromise
    ]);
    if (uniRes) return attachMeta(uniRes);
    if (lrcRes) return attachMeta(lrcRes);
    if (ytResult) return attachMeta(ytResult);
    return attachMeta(null);
  }

  /* 'auto' or 'apple': fire all providers in parallel, but return IMMEDIATELY as soon as the first word-synced provider wins! */
  const pLrcRed = fetchLrcRed(query).catch(() => null);
  const pBini = fetchBiniLyrics(query).catch(() => null);
  const pKpoe = fetchLyricsPlus(query).catch(() => null);
  const pLrc = fetchLrclib(query).catch(() => null);

  const fastWordWinner = await new Promise((resolve) => {
    const racers = [pLrcRed, pBini, pKpoe];
    let pending = racers.length;
    let settled = false;
    racers.forEach((pr) => {
      pr.then((res) => {
        if (!settled && res?.wordSynced && res.lines?.length > 0) {
          settled = true;
          resolve(res);
          return;
        }
        pending -= 1;
        if (!settled && pending === 0) resolve(null);
      });
    });
  });

  if (fastWordWinner) {
    /* Give ytPromise a brief 350ms window to attach upNext/related if already near-ready, without blocking lyrics */
    await Promise.race([ytPromise, new Promise((r) => setTimeout(r, 350))]);
    return attachMeta(fastWordWinner);
  }

  /* No word-synced winner — collect remaining results */
  const [lrcRedRes, biniRes, kpoeRes, lrcRes] = await Promise.all([pLrcRed, pBini, pKpoe, pLrc, ytPromise]);
  const candidates = [lrcRedRes, biniRes, kpoeRes, lrcRes].filter(Boolean);
  const syncWinner = candidates.find((c) => c.synced && c.lines.length > 0);
  if (syncWinner) return attachMeta(syncWinner);

  /* Last-resort Unison check if neither Apple/KPoe nor LRCLIB had synced lyrics */
  const uniRes = await fetchUnison(query).catch(() => null);
  if (uniRes?.synced) return attachMeta(uniRes);

  const plainWinner = [lrcRes, uniRes, ytResult].find((c) => c?.lines?.length > 0);
  return attachMeta(plainWinner || null);
}

/* ---------- Batch Translator (DeepL Mobile + Google fallback) ---------- */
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
