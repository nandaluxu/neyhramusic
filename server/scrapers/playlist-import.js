import { HttpError } from '../lib/http.js';
import * as music from './music.js';

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const MAX_TEXT_TRACKS = 500;
const MAX_IMPORT_TRACKS = 1000;
const MAX_YT_TRACKS = 300;
const DEFAULT_BATCH_SIZE = 25;
const MAX_BATCH_SIZE = 35;

async function resolveShortUrl(rawUrl) {
  try {
    const res = await fetch(rawUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': DESKTOP_UA },
      signal: AbortSignal.timeout(8000)
    });
    return res.url || rawUrl;
  } catch (e) {
    return rawUrl;
  }
}

function parseSpotifyUrl(urlStr) {
  const m = urlStr.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|track|artist)\/([A-Za-z0-9]+)/i);
  if (!m) return null;
  return { kind: m[1].toLowerCase(), id: m[2] };
}

async function fetchSpotifyViaApi(kind, id) {
  const apiKey = String(process.env.MUSIC_API_KEY || '').trim();
  if (!apiKey) return null;
  const apiBase = String(process.env.MUSIC_API_BASE || 'https://api.neyhraplayground.my.id').trim().replace(/\/+$/, '');
  const spUrl = `https://open.spotify.com/${kind}/${encodeURIComponent(id)}`;
  try {
    const res = await fetch(`${apiBase}/api/music/spotify/detail?url=${encodeURIComponent(spUrl)}&maxTracks=${MAX_IMPORT_TRACKS}`, {
      headers: { 'X-Music-Key': apiKey },
      signal: AbortSignal.timeout(25000)
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data || !data.success) return null;

    const title = data.title || data.name || 'Playlist Spotify';
    const cover = data.cover || data.image || '';
    let list = [];
    if (kind === 'track') {
      list = [{
        title: String(data.title || '').trim(),
        artist: String(data.artist || (Array.isArray(data.artists) ? data.artists.join(', ') : '') || '').trim()
      }];
    } else if (kind === 'artist') {
      list = (data.topTracks || []).map((tr) => ({
        title: String(tr.title || '').trim(),
        artist: String(tr.artist || data.name || '').trim()
      }));
    } else {
      const items = Array.isArray(data.tracks) && data.tracks.length ? data.tracks : (data.trackList || []);
      list = items.map((tr) => ({
        title: String(tr.title || '').trim(),
        artist: String(tr.artist || tr.subtitle || '').replace(/\u00A0/g, ' ').trim()
      }));
    }

    const rawTracks = list.filter((t) => t.title);
    if (!rawTracks.length) return null;
    return { source: data.fallback === 'embed' ? 'Spotify (Embed)' : 'Spotify (API)', title, cover, rawTracks };
  } catch {
    return null;
  }
}

function parseYouTubePlaylistId(urlStr) {
  try {
    const u = new URL(urlStr);
    const list = u.searchParams.get('list');
    if (list && list.length >= 6) return list;
  } catch (e) {}
  const m = urlStr.match(/[?&]list=([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

async function fetchSpotifyEmbed(kind, id) {
  const embedUrl = `https://open.spotify.com/embed/${kind}/${encodeURIComponent(id)}`;
  const res = await fetch(embedUrl, {
    headers: {
      'User-Agent': DESKTOP_UA,
      'Accept-Language': 'en-US,en;q=0.9'
    },
    signal: AbortSignal.timeout(12000)
  });
  if (!res.ok) {
    throw new HttpError(`Gagal mengambil data Spotify (HTTP ${res.status}). Pastikan playlist bersifat publik.`, 502);
  }
  const html = await res.text();
  const nextDataMatch = html.match(/<script\s+id="__NEXT_DATA__"\s+type="application\/json">([\s\S]*?)<\/script>/i);
  if (!nextDataMatch) {
    throw new HttpError('Struktur halaman embed Spotify tidak dikenali atau playlist bersifat privat.', 502);
  }
  let parsed;
  try {
    parsed = JSON.parse(nextDataMatch[1]);
  } catch (e) {
    throw new HttpError('Gagal membaca metadata playlist Spotify.', 502);
  }

  const entity = parsed?.props?.pageProps?.state?.data?.entity;
  if (!entity) {
    throw new HttpError('Playlist Spotify tidak ditemukan atau bersifat privat.', 404);
  }

  const title = entity.name || entity.title || 'Playlist Spotify';
  const coverSources =
    entity.coverArt?.sources ||
    entity.visualIdentity?.image ||
    entity.images ||
    [];
  const cover = coverSources[0]?.url || '';

  let rawTracks = [];
  if (kind === 'track') {
    const artistNames = (entity.artists || []).map((a) => a.name).filter(Boolean).join(', ');
    rawTracks = [{ title: entity.name || entity.title || '', artist: artistNames || entity.subtitle || '' }];
  } else if (Array.isArray(entity.trackList)) {
    rawTracks = entity.trackList.map((tr) => ({
      title: String(tr.title || '').trim(),
      artist: String(tr.subtitle || '').replace(/\u00A0/g, ' ').trim()
    }));
  }

  rawTracks = rawTracks.filter((t) => t.title);
  if (!rawTracks.length) {
    throw new HttpError('Playlist Spotify kosong atau tidak dapat dibaca.', 404);
  }

  return { source: 'Spotify', title, cover, rawTracks };
}

function parsePlainTextTracks(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*\d+[\.\)]\s*/, '').trim())
    .filter((l) => l.length >= 2 && !l.startsWith('#'));

  return lines.slice(0, MAX_TEXT_TRACKS).map((line) => {
    const parts = line.split(/\s+[-–|]\s+/);
    if (parts.length >= 2) {
      return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
    }
    return { artist: '', title: line };
  });
}

function cleanTrackTitle(raw) {
  return String(raw || '')
    .replace(/\s*[\(\[](?:feat\.?|ft\.?|with|remaster(?:ed)?|official|audio|video|lyric|ver\.?|version|edit|mix|radio|live)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s+-\s+(?:remaster(?:ed)?|single|radio|acoustic|live|from\s+).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function primaryArtistOf(raw) {
  return String(raw || '')
    .split(/,|&|\bfeat\.?\b|\bft\.?\b|×|;/i)[0]
    .trim();
}

async function searchFirstHit(query, filter = 'songs') {
  if (!query) return null;
  try {
    const res = await music.musicSearch(query, filter);
    return (res?.results || []).find((r) => r && r.id) || null;
  } catch (e) {
    return null;
  }
}

async function matchSingleTrack(item, retryMode = false) {
  const title = String(item?.title || '').trim();
  const artist = String(item?.artist || '').trim();
  if (!title && !artist) return { ok: false, item };

  const cleanTitle = cleanTrackTitle(title) || title;
  const mainArtist = primaryArtistOf(artist);

  if (!retryMode) {
    const q1 = [title, artist].filter(Boolean).join(' ').trim();
    const hit1 = await searchFirstHit(q1, 'songs');
    if (hit1) return { ok: true, hit: hit1 };

    const q2 = [cleanTitle, mainArtist].filter(Boolean).join(' ').trim();
    if (q2 && q2 !== q1) {
      const hit2 = await searchFirstHit(q2, 'songs');
      if (hit2) return { ok: true, hit: hit2 };
    }

    if (cleanTitle && cleanTitle !== q1 && cleanTitle !== q2) {
      const hit3 = await searchFirstHit(cleanTitle, 'songs');
      if (hit3) return { ok: true, hit: hit3 };
    }

    return { ok: false, item: { title, artist } };
  }

  // Retry pass: broader matching across cleaned queries and YT Music videos
  const retryQueries = [
    [cleanTitle, mainArtist].filter(Boolean).join(' ').trim(),
    cleanTitle,
    [title, mainArtist].filter(Boolean).join(' ').trim()
  ].filter(Boolean);
  const seen = new Set();

  for (const q of retryQueries) {
    if (seen.has(q)) continue;
    seen.add(q);
    const hitSong = await searchFirstHit(q, 'songs');
    if (hitSong) return { ok: true, hit: hitSong };
    const hitVideo = await searchFirstHit(q, 'videos');
    if (hitVideo) return { ok: true, hit: hitVideo };
  }

  return { ok: false, item: { title, artist } };
}

async function matchTracksBatch(rawTracks, { offset = 0, limit = DEFAULT_BATCH_SIZE, retryMode = false } = {}) {
  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeLimit = Math.min(MAX_BATCH_SIZE, Math.max(1, Number(limit) || DEFAULT_BATCH_SIZE));
  const slice = rawTracks.slice(safeOffset, safeOffset + safeLimit);
  const matched = [];
  const unmatched = [];
  const concurrency = retryMode ? 4 : 6;

  for (let i = 0; i < slice.length; i += concurrency) {
    const chunk = slice.slice(i, i + concurrency);
    const results = await Promise.all(chunk.map((item) => matchSingleTrack(item, retryMode)));
    for (const r of results) {
      if (r.ok && r.hit) matched.push(r.hit);
      else unmatched.push(r.item);
    }
  }

  const nextOffset = safeOffset + slice.length < rawTracks.length ? safeOffset + slice.length : null;
  return { matched, unmatched, nextOffset };
}

async function fetchYouTubePlaylistTracks(ytListId) {
  const pl = await music.musicPlaylist(ytListId);
  const all = [];
  const seenIds = new Set();
  const pushTracks = (list) => {
    for (const t of list || []) {
      if (t && t.id && !seenIds.has(t.id) && all.length < MAX_YT_TRACKS) {
        seenIds.add(t.id);
        all.push(t);
      }
    }
  };

  pushTracks(pl?.tracks);
  let token = pl?.continuation || null;
  let page = 2;
  while (token && all.length < MAX_YT_TRACKS && page <= 4) {
    try {
      const next = await music.musicPlaylist(ytListId, page, token);
      pushTracks(next?.tracks);
      token = next?.continuation || null;
      page += 1;
    } catch (e) {
      break;
    }
  }
  return { pl, tracks: all };
}

export async function importExternalPlaylist({
  url = '',
  text = '',
  rawTracks: incomingRawTracks = null,
  offset = 0,
  limit = DEFAULT_BATCH_SIZE,
  retryMode = false
} = {}) {
  // Follow-up batch or retry pass directly from client-supplied rawTracks
  if (Array.isArray(incomingRawTracks) && incomingRawTracks.length) {
    const sanitized = incomingRawTracks
      .slice(0, MAX_IMPORT_TRACKS)
      .map((t) => ({
        title: String(t?.title || '').trim(),
        artist: String(t?.artist || '').trim()
      }))
      .filter((t) => t.title || t.artist);

    const { matched, unmatched, nextOffset } = await matchTracksBatch(sanitized, {
      offset,
      limit,
      retryMode: Boolean(retryMode)
    });
    return {
      tracks: matched,
      unmatched,
      matchedCount: matched.length,
      unmatchedCount: unmatched.length,
      totalSource: sanitized.length,
      nextOffset
    };
  }

  let cleanUrl = String(url || '').trim();
  const cleanText = String(text || '').trim();

  if (!cleanUrl && !cleanText) {
    throw new HttpError('Masukkan link playlist Spotify / YouTube Music atau daftar lagu.', 400);
  }

  if (cleanUrl) {
    if (/spotify\.link|spoti\.fi/i.test(cleanUrl)) {
      cleanUrl = await resolveShortUrl(cleanUrl);
    }

    const spotify = parseSpotifyUrl(cleanUrl);
    if (spotify) {
      const sp = (await fetchSpotifyViaApi(spotify.kind, spotify.id))
        || (spotify.kind !== 'artist' ? await fetchSpotifyEmbed(spotify.kind, spotify.id) : null);
      if (!sp) {
        throw new HttpError('Gagal mengambil data Spotify. Pastikan link bersifat publik.', 502);
      }
      const { matched, unmatched, nextOffset } = await matchTracksBatch(sp.rawTracks, {
        offset: 0,
        limit,
        retryMode: false
      });
      return {
        source: sp.source,
        title: sp.title,
        cover: sp.cover,
        totalSource: sp.rawTracks.length,
        matchedCount: matched.length,
        tracks: matched,
        unmatched,
        unmatchedCount: unmatched.length,
        rawTracks: sp.rawTracks,
        nextOffset
      };
    }

    const ytListId = parseYouTubePlaylistId(cleanUrl);
    if (ytListId) {
      const { pl, tracks } = await fetchYouTubePlaylistTracks(ytListId);
      if (!tracks.length) {
        throw new HttpError('Playlist YouTube Music kosong atau tidak dapat diakses.', 404);
      }
      const cover = pl?.thumbnails?.[pl.thumbnails.length - 1]?.url || '';
      return {
        source: 'YouTube Music',
        title: pl?.title || 'Playlist YouTube Music',
        cover,
        totalSource: tracks.length,
        matchedCount: tracks.length,
        tracks,
        unmatched: [],
        unmatchedCount: 0,
        rawTracks: [],
        nextOffset: null
      };
    }

    throw new HttpError(
      'Link belum didukung. Gunakan link publik Spotify (open.spotify.com/playlist/...) atau YouTube Music (list=...).',
      400
    );
  }

  const rawTracks = parsePlainTextTracks(cleanText);
  if (!rawTracks.length) {
    throw new HttpError('Daftar lagu kosong. Tulis satu lagu per baris (contoh: Artis - Judul Lagu).', 400);
  }
  const { matched, unmatched, nextOffset } = await matchTracksBatch(rawTracks, {
    offset: 0,
    limit,
    retryMode: false
  });
  return {
    source: 'Daftar Teks',
    title: 'Playlist Impor',
    cover: '',
    totalSource: rawTracks.length,
    matchedCount: matched.length,
    tracks: matched,
    unmatched,
    unmatchedCount: unmatched.length,
    rawTracks,
    nextOffset
  };
}
