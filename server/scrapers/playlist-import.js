import { HttpError } from '../lib/http.js';
import * as music from './music.js';

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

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
  const m = urlStr.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|track)\/([A-Za-z0-9]+)/i);
  if (!m) return null;
  return { kind: m[1].toLowerCase(), id: m[2] };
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

  return lines.slice(0, 35).map((line) => {
    const parts = line.split(/\s+[-–|]\s+/);
    if (parts.length >= 2) {
      return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
    }
    return { artist: '', title: line };
  });
}

async function matchTracksOnYouTube(rawTracks, maxCount = 35) {
  const slice = rawTracks.slice(0, maxCount);
  const matched = [];
  const unmatched = [];
  const concurrency = 5;

  for (let i = 0; i < slice.length; i += concurrency) {
    const chunk = slice.slice(i, i + concurrency);
    const results = await Promise.all(
      chunk.map(async (item) => {
        const query = [item.title, item.artist].filter(Boolean).join(' ').trim();
        if (!query) return { ok: false, item };
        try {
          const searchRes = await music.musicSearch(query, 'songs');
          const hit = (searchRes?.results || []).find((r) => r && r.id);
          if (hit) return { ok: true, hit };
          const fallback = await music.musicSearch(item.title, 'songs');
          const hit2 = (fallback?.results || []).find((r) => r && r.id);
          if (hit2) return { ok: true, hit: hit2 };
        } catch (e) {}
        return { ok: false, item };
      })
    );

    for (const r of results) {
      if (r.ok && r.hit) matched.push(r.hit);
      else unmatched.push(r.item);
    }
  }

  return { matched, unmatched };
}

export async function importExternalPlaylist({ url = '', text = '' }) {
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
      const sp = await fetchSpotifyEmbed(spotify.kind, spotify.id);
      const { matched, unmatched } = await matchTracksOnYouTube(sp.rawTracks, 35);
      return {
        source: sp.source,
        title: sp.title,
        cover: sp.cover,
        totalSource: sp.rawTracks.length,
        matchedCount: matched.length,
        tracks: matched,
        unmatchedCount: unmatched.length
      };
    }

    const ytListId = parseYouTubePlaylistId(cleanUrl);
    if (ytListId) {
      const pl = await music.musicPlaylist(ytListId);
      const tracks = (pl?.tracks || []).filter((t) => t && t.id).slice(0, 50);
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
        unmatchedCount: 0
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
  const { matched, unmatched } = await matchTracksOnYouTube(rawTracks, 35);
  return {
    source: 'Daftar Teks',
    title: 'Playlist Impor',
    cover: '',
    totalSource: rawTracks.length,
    matchedCount: matched.length,
    tracks: matched,
    unmatchedCount: unmatched.length
  };
}
