import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { TtlCache } from './lib/cache.js';
import { HttpError, extractVideoId } from './lib/http.js';
import { mountAuthRoutes, getSessionUser, refreshSessionCookie } from './lib/auth.js';
import {
  createRealtimeToken,
  getSocialOverview,
  searchUsersForFollow,
  getRelationStatus,
  followUser,
  unfollowUser,
  getMessages,
  sendMessage,
  deleteMessages,
  reactMessage,
  markRoomSeen,
  setMyNote
} from './lib/friends.js';
import { recordListeningHeartbeat, getUserListeningStats, getPublicUserListeningStats, getListeningLeaderboard, syncUserProfileInStats } from './lib/stats.js';
import { recordPresenceHeartbeat, redisGetJson, redisSetJson, redisDel, isVpsCacheConfigured } from './lib/redis.js';
import {
  listPublicPlaylists,
  getPublicPlaylist,
  publishPublicPlaylist,
  unpublishPublicPlaylist,
  recordPlaylistViewer,
  getPublicProfile,
  upsertPublicProfile,
  isCreatorAccount,
  syncOwnerProfileInPublicPlaylists
} from './lib/public-playlists.js';
import * as music from './scrapers/music.js';
import { getSyncedLyrics, normalizeLyricsSource, translateLyricLines } from './scrapers/lyrics.js';
import { getSongChords } from './scrapers/chords.js';
import { upsertTracksCatalog, findTracksInDb, normalizeTrackTitle, getUserById, syncUserData, getDb } from './lib/db.js';
import { resolveVerifiedAudio, fetchFromCachedCandidate } from './scrapers/stream-resolver.js';
import { importExternalPlaylist } from './scrapers/playlist-import.js';
import {
  createOrEnableCollabPlaylist,
  getCollabPlaylist,
  listUserCollabPlaylists,
  joinCollabPlaylist,
  mutateCollabTracks,
  deleteCollabPlaylist,
  syncUserProfileInCollabPlaylists
} from './lib/collab-playlists.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 3000;

const cache = new TtlCache(4000);
const TTL_MS = 15 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const SEVEN_DAYS_SEC = 7 * 24 * 3600;
const VPS_API_BASE = (process.env.MUSIC_API_BASE || 'https://api.neyhraplayground.my.id').replace(/\/+$/, '');
const VPS_API_KEY = String(process.env.MUSIC_API_KEY || '').trim();

async function vpsCacheGet(key, { touch = true } = {}) {
  if (!VPS_API_KEY) return undefined;
  try {
    const touchQ = touch ? '' : '&touch=0';
    const r = await fetch(`${VPS_API_BASE}/api/music/cache?key=${encodeURIComponent(key)}${touchQ}`, {
      headers: { 'X-Music-Key': VPS_API_KEY },
      signal: AbortSignal.timeout(1500)
    });
    if (!r.ok) return undefined;
    const data = await r.json().catch(() => null);
    return data && data.hit ? data.value : undefined;
  } catch {
    return undefined;
  }
}

function vpsCacheSet(key, value, ttlSeconds = SEVEN_DAYS_SEC) {
  if (!VPS_API_KEY) return;
  fetch(`${VPS_API_BASE}/api/music/cache`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Music-Key': VPS_API_KEY },
    body: JSON.stringify({ key, value, ttlSeconds }),
    signal: AbortSignal.timeout(4000)
  }).catch(() => {});
}

function vpsCacheTouch(key, ttlSeconds = SEVEN_DAYS_SEC) {
  if (!VPS_API_KEY) return;
  fetch(`${VPS_API_BASE}/api/music/cache?key=${encodeURIComponent(key)}&touch=1&touchOnly=1&ttlSeconds=${ttlSeconds}`, {
    headers: { 'X-Music-Key': VPS_API_KEY },
    signal: AbortSignal.timeout(1500)
  }).catch(() => {});
}

function setEdgeCache(res, sMaxAge, swr = sMaxAge * 4, browserMaxAge = Math.min(300, Math.floor(sMaxAge / 3))) {
  const bAge = Math.max(0, Math.floor(Number(browserMaxAge) || 0));
  res.setHeader('Cache-Control', `public, max-age=${bAge}, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`);
  res.setHeader('CDN-Cache-Control', `public, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`);
  res.setHeader('Vercel-CDN-Cache-Control', `public, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`);
}

function cachedFn(keyFn, resolver, ttl = TTL_MS, vpsTtlSec = 0, redisTtlSec = 0) {
  return async (...args) => {
    const key = keyFn(...args);
    return cache.getOrSet(key, ttl, async () => {
      const useVps = isVpsCacheConfigured();
      const l2TtlSec = Math.max(vpsTtlSec || 0, redisTtlSec || 0);
      if (useVps) {
        if (l2TtlSec > 0) {
          const vpsHit = await vpsCacheGet(key, { touch: l2TtlSec > 3600 });
          if (vpsHit !== undefined) return vpsHit;
        }
      } else {
        if (redisTtlSec > 0) {
          const rHit = await redisGetJson(`nm:api:${key}`, 1000);
          if (rHit !== undefined) return rHit;
        }
        if (vpsTtlSec > 0) {
          const vpsHit = await vpsCacheGet(key);
          if (vpsHit !== undefined) {
            if (redisTtlSec > 0) redisSetJson(`nm:api:${key}`, vpsHit, redisTtlSec);
            return vpsHit;
          }
        }
      }
      const value = await resolver(...args);
      if (useVps) {
        if (l2TtlSec > 0) vpsCacheSet(key, value, l2TtlSec);
      } else {
        if (redisTtlSec > 0) redisSetJson(`nm:api:${key}`, value, redisTtlSec);
        if (vpsTtlSec > 0) vpsCacheSet(key, value, vpsTtlSec);
      }
      return value;
    });
  };
}

const cachedHome = cachedFn(() => 'mhome', () => music.musicHome(), 30 * 60 * 1000, 2 * 3600, 3600);
const cachedExplore = cachedFn(() => 'mexplore', () => music.musicExplore(), 30 * 60 * 1000, 2 * 3600, 3600);
const cachedCharts = cachedFn(() => 'mcharts', () => music.musicCharts(), 60 * 60 * 1000, 4 * 3600, 2 * 3600);
const cachedMoods = cachedFn(() => 'mmoods', () => music.musicMoods(), 6 * 3600 * 1000, 24 * 3600, 12 * 3600);
const cachedMood = cachedFn((b, p) => `mmood|${b}|${p}`, (b, p) => music.musicMoodPlaylists(b, p), 60 * 60 * 1000, 6 * 3600, 3 * 3600);
const cachedSearch = cachedFn(
  (q, f, t) => `msearch|${String(q || '').trim().toLowerCase()}|${f}|${t || ''}`,
  (q, f, t) => music.musicSearch(q, f, 1, t),
  15 * 60 * 1000,
  0,
  1800
);
const cachedSuggestions = cachedFn(
  (q) => `msugg|${String(q || '').trim().toLowerCase()}`,
  (q) => music.musicSuggestions(q),
  30 * 60 * 1000,
  0,
  3600
);
const cachedArtist = cachedFn((id) => `martist|${id}`, (id) => music.musicArtist(id), 2 * 3600 * 1000, 12 * 3600, 6 * 3600);
const cachedAlbum = cachedFn((id, t) => `malbum|${id}|${t || ''}`, (id, t) => music.musicAlbum(id, 1, t), 4 * 3600 * 1000, 24 * 3600, 12 * 3600);
const cachedPlaylist = cachedFn((id, t) => `mplaylist|${id}|${t || ''}`, (id, t) => music.musicPlaylist(id, 1, t), 60 * 60 * 1000, 4 * 3600, 2 * 3600);
const cachedSong = cachedFn((id, ly) => `msong|${id}|${ly}`, (id, ly) => music.musicSong(id, ly), 6 * 3600 * 1000, 48 * 3600, 24 * 3600);
const lyricsInFlight = new Map();
async function resolveLyricsCached({ id, title, artist, album, duration, source = 'auto', refresh = false }) {
  const src = normalizeLyricsSource(source);
  const key = `mlyrics|v3|${src}|${id || `${title.toLowerCase()}|${artist.toLowerCase()}`}|${duration || 0}`;
  if (refresh) {
    cache.delete(key);
  } else {
    const hit = cache.get(key);
    if (hit !== undefined && (hit.lines?.length > 0 || hit._emptyFresh)) {
      if (hit.lines?.length > 0) {
        // Sliding 7-day TTL: perpanjang masa cache L1 & VPS saat lirik diakses
        cache.set(key, hit, SEVEN_DAYS_MS);
        vpsCacheTouch(key, SEVEN_DAYS_SEC);
      }
      return hit;
    }
    if (lyricsInFlight.has(key)) return lyricsInFlight.get(key);
  }

  const job = (async () => {
    const useVps = isVpsCacheConfigured();
    if (!refresh) {
      if (!useVps) {
        const rHit = await redisGetJson(`nm:lyr:${key}`, 1000);
        if (rHit && Array.isArray(rHit.lines) && rHit.lines.length > 0) {
          cache.set(key, rHit, SEVEN_DAYS_MS);
          return rHit;
        }
      }
      const vpsHit = await vpsCacheGet(key);
      if (vpsHit && Array.isArray(vpsHit.lines) && vpsHit.lines.length > 0) {
        cache.set(key, vpsHit, SEVEN_DAYS_MS);
        if (!useVps) redisSetJson(`nm:lyr:${key}`, vpsHit, 24 * 3600);
        return vpsHit;
      }
    }
    const result = await getSyncedLyrics({ id, title, artist, album, duration, source: src });
    if (result?.lines?.length > 0) {
      cache.set(key, result, SEVEN_DAYS_MS);
      if (!useVps) redisSetJson(`nm:lyr:${key}`, result, 24 * 3600);
      vpsCacheSet(key, result, SEVEN_DAYS_SEC);
    } else {
      // Cache empty results only briefly (60s) in L1 so transient LRCLIB/YT hiccups never poison cache for 7 days
      cache.set(key, { ...result, _emptyFresh: true }, 60 * 1000);
    }
    return result;
  })().finally(() => {
    if (lyricsInFlight.get(key) === job) lyricsInFlight.delete(key);
  });

  if (!refresh) lyricsInFlight.set(key, job);
  return job;
}

const chordsInFlight = new Map();
async function resolveChordsCached({ title, artist, refresh = false }) {
  const normT = String(title || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const normA = String(artist || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const key = `mchords|v1|${normT}|${normA}`;
  if (refresh) {
    cache.delete(key);
  } else {
    const hit = cache.get(key);
    if (hit !== undefined && (hit.content || hit._emptyFresh)) {
      if (hit.content) {
        cache.set(key, hit, SEVEN_DAYS_MS);
        vpsCacheTouch(key, SEVEN_DAYS_SEC);
      }
      return hit;
    }
    if (chordsInFlight.has(key)) return chordsInFlight.get(key);
  }

  const job = (async () => {
    const useVps = isVpsCacheConfigured();
    if (!refresh) {
      if (!useVps) {
        const rHit = await redisGetJson(`nm:ch:${key}`, 1000);
        if (rHit && rHit.content) {
          cache.set(key, rHit, SEVEN_DAYS_MS);
          return rHit;
        }
      }
      const vpsHit = await vpsCacheGet(key);
      if (vpsHit && vpsHit.content) {
        cache.set(key, vpsHit, SEVEN_DAYS_MS);
        if (!useVps) redisSetJson(`nm:ch:${key}`, vpsHit, 24 * 3600);
        return vpsHit;
      }
    }
    const result = await getSongChords({ title, artist });
    if (result?.content) {
      cache.set(key, result, SEVEN_DAYS_MS);
      if (!useVps) redisSetJson(`nm:ch:${key}`, result, 24 * 3600);
      vpsCacheSet(key, result, SEVEN_DAYS_SEC);
    } else {
      cache.set(key, { ...result, _emptyFresh: true }, 60 * 1000);
    }
    return result;
  })().finally(() => {
    if (chordsInFlight.get(key) === job) chordsInFlight.delete(key);
  });

  if (!refresh) chordsInFlight.set(key, job);
  return job;
}
const cachedStream = cachedFn((id) => `mstream|${id}`, (id) => music.musicStream(id), 45 * 60 * 1000);

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function requireQuery(value, name) {
  if (!value || !String(value).trim()) {
    throw new HttpError(`Parameter '${name}' wajib diisi`, 400);
  }
  return String(value).trim();
}

const app = express();
app.disable('x-powered-by');
app.use(compression());
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(express.json({ limit: '4mb' }));

/* ---------- Built-in Music API ---------- */
const api = express.Router();

api.get('/health', (req, res) => {
  res.json({
    success: true,
    name: 'NeyhraMusic',
    uptime: Math.floor(process.uptime()),
    node: process.version,
    localAudioFallback: !LOCAL_AUDIO_FALLBACK_DISABLED,
    cache: cache.stats()
  });
});

mountAuthRoutes(api);

api.post('/presence/heartbeat', asyncHandler(async (req, res) => {
  const sessionId = String(req.body?.sessionId || '').trim();
  const playing = Boolean(req.body?.playing);
  const stats = await recordPresenceHeartbeat({ sessionId, playing });
  res.json({ success: true, ...stats });
}));

/* Community Public Playlists & Viewer Tracking */
api.get('/playlists/public', asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const playlists = await listPublicPlaylists(q);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, playlists });
}));

api.get('/playlists/public/:id', asyncHandler(async (req, res) => {
  const playlist = await getPublicPlaylist(req.params.id);
  if (!playlist) throw new HttpError('Playlist publik tidak ditemukan', 404);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, playlist });
}));

api.post('/playlists/public', asyncHandler(async (req, res) => {
  const sess = getSessionUser(req);
  const caller = sess
    ? { uid: sess.uid, accountId: sess.accountId, handle: sess.name }
    : {};
  const saved = await publishPublicPlaylist(req.body || {}, caller);
  if (saved?.forbidden) {
    throw new HttpError('Kamu tidak memiliki izin untuk mengubah playlist milik orang lain.', 403);
  }
  if (!saved) throw new HttpError('Data playlist tidak valid', 400);
  res.json({ success: true, playlist: saved });
}));

async function resolveFreshSessionUser(req) {
  const sess = getSessionUser(req);
  if (!sess?.uid) return null;
  const cloud = await getUserById(sess.uid).catch(() => null);
  return {
    ...sess,
    accountId: cloud?.accountId || sess.accountId || '',
    name: cloud?.name || sess.name || 'Pengguna',
    avatar: typeof cloud?.avatar === 'string' ? cloud.avatar : (sess.avatar || '')
  };
}

/* ---------- Collaborative Playlists (MongoDB + fallback) ---------- */
api.post('/playlists/collab', asyncHandler(async (req, res) => {
  const sess = await resolveFreshSessionUser(req);
  if (!sess?.uid) throw new HttpError('Silakan masuk akun untuk membuat playlist kolaboratif.', 401);
  const { playlistId = '', name = '', description = '', tracks = [] } = req.body || {};
  if (playlistId) {
    const existingPub = await getPublicPlaylist(playlistId).catch(() => null);
    if (existingPub) {
      const pubAid = String(existingPub.ownerAccountId || '').trim().toUpperCase();
      const myAid = String(sess.accountId || '').trim().toUpperCase();
      const pubHandle = String(existingPub.ownerHandle || existingPub.ownerName || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
      const myHandle = String(sess.name || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
      const isCreator = isCreatorAccount({ uid: sess.uid, accountId: myAid, handle: myHandle });
      const ownsByAid = Boolean(pubAid && myAid && pubAid === myAid);
      const ownsByHandle = Boolean(!pubAid && pubHandle && myHandle && pubHandle === myHandle);
      if (!isCreator && !ownsByAid && !ownsByHandle) {
        throw new HttpError('Hanya pemilik playlist yang dapat mengaktifkan mode kolaboratif.', 403);
      }
    }
  }
  const playlist = await createOrEnableCollabPlaylist({
    owner: { uid: sess.uid, name: sess.name || 'Pengguna', avatar: sess.avatar || '' },
    playlistId,
    name,
    description,
    tracks
  });
  if (!playlist) throw new HttpError('Gagal membuat playlist kolaboratif.', 400);
  res.json({ success: true, token: playlist.token, playlist });
}));

api.get('/playlists/collab/mine', asyncHandler(async (req, res) => {
  const sess = getSessionUser(req);
  if (!sess?.uid) return res.json({ success: true, playlists: [] });
  const playlists = await listUserCollabPlaylists(sess.uid);
  res.json({ success: true, playlists });
}));

api.get('/playlists/collab/:token', asyncHandler(async (req, res) => {
  const playlist = await getCollabPlaylist(req.params.token);
  if (!playlist) throw new HttpError('Playlist kolaboratif tidak ditemukan.', 404);
  res.json({ success: true, playlist });
}));

api.post('/playlists/collab/:token/join', asyncHandler(async (req, res) => {
  const sess = await resolveFreshSessionUser(req);
  if (!sess?.uid) throw new HttpError('Silakan masuk akun untuk bergabung sebagai kolaborator.', 401);
  const playlist = await joinCollabPlaylist(req.params.token, {
    uid: sess.uid,
    name: sess.name || 'Pengguna',
    avatar: sess.avatar || ''
  });
  if (!playlist) throw new HttpError('Playlist kolaboratif tidak ditemukan.', 404);
  res.json({ success: true, playlist });
}));

api.post('/playlists/collab/:token/tracks', asyncHandler(async (req, res) => {
  const sess = await resolveFreshSessionUser(req);
  if (!sess?.uid) throw new HttpError('Silakan masuk akun untuk mengubah lagu di playlist kolaboratif.', 401);
  const result = await mutateCollabTracks(req.params.token, {
    uid: sess.uid,
    name: sess.name || 'Pengguna',
    avatar: sess.avatar || ''
  }, req.body || {});
  if (result.error === 'not_found') throw new HttpError('Playlist kolaboratif tidak ditemukan.', 404);
  if (result.error === 'forbidden') throw new HttpError('Kamu belum bergabung sebagai kolaborator playlist ini.', 403);
  if (result.error) throw new HttpError('Gagal memperbarui lagu playlist kolaboratif.', 400);
  res.json({ success: true, playlist: result.playlist });
}));

api.delete('/playlists/collab/:token', asyncHandler(async (req, res) => {
  const sess = getSessionUser(req);
  if (!sess?.uid) throw new HttpError('Silakan masuk akun terlebih dahulu.', 401);
  const result = await deleteCollabPlaylist(req.params.token, sess.uid);
  if (result.error === 'not_found') throw new HttpError('Playlist kolaboratif tidak ditemukan.', 404);
  if (result.error === 'forbidden') throw new HttpError('Hanya pemilik yang dapat menonaktifkan mode kolaboratif.', 403);
  res.json({ success: true, deleted: true });
}));

api.delete('/playlists/public/:id', asyncHandler(async (req, res) => {
  const isAdminReq = String(req.query.admin || '') === '1';
  if (isAdminReq) {
    const sess = getSessionUser(req);
    const hdrAccountId = String(req.headers['x-nm-account-id'] || '').trim();
    const hdrHandle = String(req.headers['x-nm-handle'] || '').trim();
    const allowedBySession = sess
      ? isCreatorAccount({ uid: sess.uid, accountId: sess.accountId, handle: sess.name })
      : false;
    const allowedByHeader = isCreatorAccount({ accountId: hdrAccountId, handle: hdrHandle });
    if (!allowedBySession && !allowedByHeader) {
      throw new HttpError('Hanya akun kreator terverifikasi yang dapat menghapus playlist orang lain.', 403);
    }
    const deletedBy = sess?.name || hdrHandle || hdrAccountId || 'verified-creator';
    await unpublishPublicPlaylist(req.params.id, { moderated: true, deletedBy });
    return res.json({ success: true, moderated: true });
  }
  await unpublishPublicPlaylist(req.params.id);
  res.json({ success: true });
}));

api.post('/playlists/public/:id/view', asyncHandler(async (req, res) => {
  const result = await recordPlaylistViewer(req.params.id, req.body || {});
  if (!result) return res.json({ success: true, views: 0, viewers: [] });
  res.json({ success: true, ...result });
}));

/* Public User Profiles (viewable by everyone, with Verified badge for Neyhra) */
api.get('/users/:handle', asyncHandler(async (req, res) => {
  const data = await getPublicProfile(req.params.handle);
  if (!data) throw new HttpError('Profil pengguna tidak ditemukan', 404);
  setEdgeCache(res, 60, 300, 20);
  res.json({ success: true, ...data });
}));

api.post('/users/profile', asyncHandler(async (req, res) => {
  const sess = getSessionUser(req);
  const body = req.body || {};
  const mergedPayload = {
    ...body,
    uid: sess?.uid || body.uid || '',
    accountId: sess?.accountId || body.accountId || ''
  };
  const profile = await upsertPublicProfile(mergedPayload);
  if (!profile) throw new HttpError('Data profil tidak valid', 400);

  const verified = Boolean(
    profile.verified ||
      sess?.verified ||
      isCreatorAccount({
        uid: profile.uid || sess?.uid || '',
        accountId: profile.accountId || sess?.accountId || '',
        handle: body.oldHandle || profile.handle || profile.name
      })
  );
  profile.verified = verified;

  const jobs = [
    syncUserProfileInStats({
      userKey: sess?.uid || '',
      accountId: profile.accountId || '',
      handle: profile.handle || '',
      name: profile.name,
      avatar: typeof body.avatar === 'string' ? profile.avatar : undefined,
      verified,
      publicStats: typeof body.publicStats === 'boolean' ? body.publicStats : undefined
    }),
    syncOwnerProfileInPublicPlaylists({
      accountId: profile.accountId || '',
      oldHandle: body.oldHandle || sess?.name || '',
      handle: profile.handle || profile.name,
      name: profile.name,
      avatar: typeof body.avatar === 'string' ? profile.avatar : undefined
    })
  ];

  if (sess?.uid) {
    const cloudPatch = { name: profile.name };
    if (typeof body.avatar === 'string') cloudPatch.avatar = profile.avatar;
    jobs.push(syncUserData(sess.uid, cloudPatch));
    jobs.push(
      syncUserProfileInCollabPlaylists({
        uid: sess.uid,
        name: profile.name,
        avatar: typeof body.avatar === 'string' ? profile.avatar : undefined
      })
    );
    refreshSessionCookie(req, res, {
      name: profile.name,
      avatar: typeof body.avatar === 'string' ? profile.avatar : sess.avatar,
      accountId: profile.accountId || sess.accountId || '',
      verified
    });
  }

  await Promise.allSettled(jobs);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, profile });
}));

/* Verified Creator Moderation: update another user's display name and/or avatar everywhere */
api.post('/admin/users/moderate', asyncHandler(async (req, res) => {
  const sess = getSessionUser(req);
  const hdrAccountId = String(req.headers['x-nm-account-id'] || '').trim();
  const hdrHandle = String(req.headers['x-nm-handle'] || '').trim();
  const allowedBySession = sess
    ? isCreatorAccount({ uid: sess.uid, accountId: sess.accountId, handle: sess.name })
    : false;
  const allowedByHeader = isCreatorAccount({ accountId: hdrAccountId, handle: hdrHandle });
  if (!allowedBySession && !allowedByHeader) {
    throw new HttpError('Hanya akun kreator terverifikasi yang dapat memoderasi profil pengguna lain.', 403);
  }

  const body = req.body || {};
  let targetUid = String(body.targetUid || '').trim();
  let targetAccountId = String(body.targetAccountId || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  let targetHandle = String(body.targetHandle || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32);
  const nextName = typeof body.name === 'string' ? body.name.trim().slice(0, 40) : '';
  const hasAvatar = typeof body.avatar === 'string';
  const nextAvatar = hasAvatar ? body.avatar.slice(0, 250000) : undefined;

  if (!targetUid && !targetAccountId && !targetHandle) {
    throw new HttpError('Target pengguna tidak valid.', 400);
  }
  if (!nextName && !hasAvatar) {
    throw new HttpError('Isi nama baru atau perubahan foto profil.', 400);
  }

  const db = await getDb().catch(() => null);
  let existingUser = null;
  let existingProf = null;
  let existingStats = null;

  if (db) {
    const orUser = [];
    if (targetUid) orUser.push({ _id: targetUid });
    if (targetAccountId) orUser.push({ accountId: targetAccountId });
    if (orUser.length) {
      existingUser = await db.collection('users').findOne({ $or: orUser }).catch(() => null);
    }

    const orProf = [];
    if (targetUid || existingUser?.uid) orProf.push({ uid: targetUid || existingUser.uid });
    if (targetAccountId || existingUser?.accountId) orProf.push({ accountId: targetAccountId || existingUser.accountId });
    if (targetHandle) orProf.push({ _id: targetHandle });
    if (orProf.length) {
      existingProf = await db.collection('public_profiles').findOne({ $or: orProf }, { sort: { updatedAt: -1 } }).catch(() => null);
    }

    const orStats = [];
    if (targetUid || existingUser?.uid) orStats.push({ _id: targetUid || existingUser.uid });
    if (targetAccountId || existingUser?.accountId) {
      const aid = targetAccountId || existingUser.accountId;
      orStats.push({ _id: `acct:${aid}` }, { accountId: aid });
    }
    if (orStats.length) {
      existingStats = await db.collection('listening_stats').findOne({ $or: orStats }).catch(() => null);
    }
  }

  targetUid = targetUid || existingUser?.uid || existingProf?.uid || (existingStats?._id && !String(existingStats._id).startsWith('acct:') ? String(existingStats._id) : '');
  targetAccountId = targetAccountId || existingUser?.accountId || existingProf?.accountId || existingStats?.accountId || '';
  const oldHandle = targetHandle || existingProf?.handle || existingStats?.handle || existingUser?.name || '';

  const resolvedName = nextName || existingProf?.name || existingUser?.name || existingStats?.name || 'Pengguna Neyhra';
  const resolvedAvatar = hasAvatar
    ? nextAvatar
    : (typeof existingProf?.avatar === 'string' ? existingProf.avatar : (existingUser?.avatar || existingStats?.avatar || ''));
  const resolvedHandle = resolvedName.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32) || oldHandle || targetAccountId.toLowerCase() || 'pengguna';

  const profile = await upsertPublicProfile({
    uid: targetUid,
    accountId: targetAccountId,
    handle: resolvedHandle,
    name: resolvedName,
    avatar: resolvedAvatar,
    bio: existingProf?.bio || 'Pendengar NeyhraMusic',
    following: Array.isArray(existingProf?.following) ? existingProf.following : []
  });

  const jobs = [
    syncUserProfileInStats({
      userKey: targetUid,
      accountId: targetAccountId,
      handle: resolvedHandle,
      name: resolvedName,
      avatar: hasAvatar ? nextAvatar : undefined
    }),
    syncOwnerProfileInPublicPlaylists({
      accountId: targetAccountId,
      oldHandle,
      handle: resolvedHandle,
      name: resolvedName,
      avatar: hasAvatar ? nextAvatar : undefined
    })
  ];

  if (targetUid) {
    const cloudPatch = {};
    if (nextName) cloudPatch.name = resolvedName;
    if (hasAvatar) cloudPatch.avatar = nextAvatar;
    if (Object.keys(cloudPatch).length) {
      jobs.push(syncUserData(targetUid, cloudPatch));
    }
    jobs.push(
      syncUserProfileInCollabPlaylists({
        uid: targetUid,
        name: resolvedName,
        avatar: hasAvatar ? nextAvatar : undefined
      })
    );
  }

  await Promise.allSettled(jobs);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    success: true,
    profile: {
      ...(profile || {}),
      uid: targetUid,
      accountId: targetAccountId,
      handle: resolvedHandle,
      name: resolvedName,
      avatar: resolvedAvatar
    }
  });
}));

api.get('/music/home', asyncHandler(async (req, res) => {
  setEdgeCache(res, 1800, 86400, 300);
  res.json({ success: true, ...(await cachedHome()) });
}));

api.get('/music/explore', asyncHandler(async (req, res) => {
  setEdgeCache(res, 1800, 86400, 300);
  res.json({ success: true, ...(await cachedExplore()) });
}));

api.get('/music/charts', asyncHandler(async (req, res) => {
  setEdgeCache(res, 3600, 86400, 600);
  res.json({ success: true, ...(await cachedCharts()) });
}));

api.get('/music/moods', asyncHandler(async (req, res) => {
  setEdgeCache(res, 21600, 604800, 3600);
  res.json({ success: true, ...(await cachedMoods()) });
}));

api.get('/music/mood', asyncHandler(async (req, res) => {
  const browseId = requireQuery(req.query.browseId, 'browseId');
  const params = requireQuery(req.query.params, 'params');
  setEdgeCache(res, 3600, 86400, 600);
  res.json({ success: true, ...(await cachedMood(browseId, params)) });
}));

api.get('/music/search', asyncHandler(async (req, res) => {
  const q = requireQuery(req.query.q || req.query.query, 'q');
  const filter = req.query.filter ? String(req.query.filter) : 'all';
  const token = req.query.continuation ? String(req.query.continuation) : '';
  const data = token
    ? await music.musicSearch(q, filter, 1, token)
    : await cachedSearch(q, filter, '');
  if (!token) setEdgeCache(res, 900, 7200, 180);
  res.json({ success: true, ...data });
}));

api.get('/music/suggestions', asyncHandler(async (req, res) => {
  const q = requireQuery(req.query.q || req.query.query, 'q');
  setEdgeCache(res, 1800, 14400, 300);
  res.json({ success: true, ...(await cachedSuggestions(q)) });
}));

async function resolveStatsUser(req) {
  const sess = getSessionUser(req);
  if (sess && sess.uid) {
    const cloud = await getUserById(sess.uid).catch(() => null);
    const resolvedName = String(cloud?.name || sess.name || 'Pengguna Neyhra').trim().slice(0, 60);
    const resolvedAccountId = String(cloud?.accountId || sess.accountId || '').trim().toUpperCase();
    const resolvedAvatar = typeof cloud?.avatar === 'string' ? cloud.avatar : String(sess.avatar || '');
    return {
      userKey: String(sess.uid),
      accountId: resolvedAccountId,
      name: resolvedName,
      handle: String(sess.handle || resolvedName || '').trim().slice(0, 60),
      avatar: resolvedAvatar,
      avatarExplicit: typeof cloud?.avatar === 'string',
      verified: Boolean(sess.verified || isCreatorAccount({ uid: sess.uid, accountId: resolvedAccountId, handle: resolvedName }))
    };
  }
  const acct = String(req.headers['x-nm-account-id'] || req.body?.accountId || '').trim().toUpperCase();
  const handle = String(req.headers['x-nm-handle'] || req.body?.handle || '').trim().slice(0, 60);
  const name = String(req.headers['x-nm-name'] || req.body?.name || handle).trim().slice(0, 60);
  const hasBodyAvatar = typeof req.body?.avatar === 'string';
  const avatar = hasBodyAvatar ? String(req.body.avatar).slice(0, 250000) : '';
  if (/^[A-Z0-9]{6}$/.test(acct) && handle) {
    return {
      userKey: `acct:${acct}`,
      accountId: acct,
      name: name || handle,
      handle,
      avatar,
      avatarExplicit: hasBodyAvatar,
      verified: false
    };
  }
  return null;
}

api.post('/stats/heartbeat', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) {
    return res.status(401).json({ success: false, tracked: false, reason: 'login_required' });
  }
  const result = await recordListeningHeartbeat(user, req.body || {});
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, ...result });
}));

api.get('/stats/me', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) {
    return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu untuk melihat statistik pribadi.' });
  }
  const stats = await getUserListeningStats(user);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, stats });
}));

api.get('/stats/user/:identifier', asyncHandler(async (req, res) => {
  const result = await getPublicUserListeningStats(req.params.identifier);
  if (!result) {
    return res.status(404).json({ success: false, error: 'Statistik pengguna tidak ditemukan.' });
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, ...result });
}));

api.get('/stats/leaderboard', asyncHandler(async (req, res) => {
  const sort = String(req.query.sort || 'time').toLowerCase();
  const limit = Number(req.query.limit) || 25;
  const fresh = String(req.query.fresh || '') === '1';
  const lbKey = `mlb|${sort}|${limit}`;
  let leaderboard;
  if (fresh) {
    leaderboard = await getListeningLeaderboard({ sort, limit });
    cache.set(lbKey, leaderboard, 30 * 1000);
    res.setHeader('Cache-Control', 'no-store');
  } else {
    leaderboard = await cache.getOrSet(lbKey, 30 * 1000, () => getListeningLeaderboard({ sort, limit }));
    setEdgeCache(res, 45, 120, 15);
  }
  res.json({ success: true, sort, leaderboard });
}));

api.get('/music/song', asyncHandler(async (req, res) => {
  const id = extractVideoId(requireQuery(req.query.id || req.query.v, 'id'));
  if (!id) throw new HttpError('ID lagu tidak valid', 400);
  const withLyrics = !['false', '0', 'no'].includes(String(req.query.lyrics ?? 'true').toLowerCase());
  const song = await cachedSong(id, withLyrics);
  setEdgeCache(res, 21600, 604800, 3600);
  res.json({ success: true, song });
}));

api.get('/music/lyrics', asyncHandler(async (req, res) => {
  const id = req.query.id ? (extractVideoId(String(req.query.id)) || '') : '';
  const title = req.query.title ? String(req.query.title).trim() : '';
  const artist = req.query.artist ? String(req.query.artist).trim() : '';
  const album = req.query.album ? String(req.query.album).trim() : '';
  const duration = Number(req.query.duration) || 0;
  const source = normalizeLyricsSource(req.query.source ? String(req.query.source) : 'auto');
  const refresh = req.query.refresh === '1';
  if (!id && !title) throw new HttpError("Parameter 'id' atau 'title' wajib diisi", 400);
  const lyrics = await resolveLyricsCached({ id, title, artist, album, duration, source, refresh });
  if (refresh) {
    res.setHeader('Cache-Control', 'no-store');
  } else if (lyrics?.lines?.length > 0) {
    setEdgeCache(res, SEVEN_DAYS_SEC, 2592000);
  } else {
    setEdgeCache(res, 60, 120);
  }
  const cleanLyrics = lyrics && '_emptyFresh' in lyrics
    ? { synced: lyrics.synced, wordSynced: Boolean(lyrics.wordSynced), provider: lyrics.provider, songwriters: lyrics.songwriters || '', lines: lyrics.lines, upNext: lyrics.upNext, related: lyrics.related }
    : lyrics;
  res.json({ success: true, lyrics: cleanLyrics });
}));

api.get('/music/chords', asyncHandler(async (req, res) => {
  const title = req.query.title ? String(req.query.title).trim() : '';
  const artist = req.query.artist ? String(req.query.artist).trim() : '';
  const refresh = req.query.refresh === '1';
  if (!title) throw new HttpError("Parameter 'title' wajib diisi", 400);
  const chords = await resolveChordsCached({ title, artist, refresh });
  if (refresh) {
    res.setHeader('Cache-Control', 'no-store');
  } else if (chords?.content) {
    setEdgeCache(res, SEVEN_DAYS_SEC, 2592000);
  } else {
    setEdgeCache(res, 60, 120);
  }
  const clean = chords && '_emptyFresh' in chords
    ? { found: false, provider: chords.provider || 'none', title: chords.title || title, artist: chords.artist || artist, content: '' }
    : chords;
  res.json({ success: true, chords: clean });
}));

/* ---------- Global Persistent Track Identity Registry (L1 + External VPS KV + MongoDB) ---------- */
const THIRTY_DAYS_SEC = 30 * 24 * 3600;
const THIRTY_DAYS_MS = THIRTY_DAYS_SEC * 1000;

function sanitizeVaultTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim().slice(0, 80);
  const t = String(raw.t || raw.title || '').trim().slice(0, 180);
  const a = String(raw.a || raw.artist || (Array.isArray(raw.artists) ? raw.artists.map((x) => x.name).join(', ') : '') || '').trim().slice(0, 160);
  let img = String(raw.img || '').trim().slice(0, 500);
  if (!img && Array.isArray(raw.thumbnails) && raw.thumbnails.length) {
    const sorted = [...raw.thumbnails].sort((x, y) => (y.width || 0) - (x.width || 0));
    img = String(sorted[0]?.url || '').slice(0, 500);
  }
  if (!id || !t || !a || a === 'NeyhraMusic') return null;
  return {
    id,
    t,
    a,
    artistId: String(raw.artistId || raw.artists?.[0]?.id || raw.channelId || '').slice(0, 120),
    al: String(raw.al || raw.album?.name || '').slice(0, 160),
    albumId: String(raw.albumId || raw.album?.id || '').slice(0, 120),
    d: Number(raw.d || raw.durationSeconds || 0),
    e: raw.e || raw.explicit ? 1 : 0,
    img
  };
}

function saveTracksToVaultAsync(list = []) {
  const valid = [];
  const seen = new Set();
  for (const raw of list) {
    const clean = sanitizeVaultTrack(raw);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    valid.push(clean);
    const idKey = `mtrack|id|${clean.id}`;
    const titleKey = `mtrack|t|${normalizeTrackTitle(clean.t)}`;
    cache.set(idKey, clean, THIRTY_DAYS_MS);
    cache.set(titleKey, clean, THIRTY_DAYS_MS);
    vpsCacheSet(idKey, clean, THIRTY_DAYS_SEC);
    vpsCacheSet(titleKey, clean, THIRTY_DAYS_SEC);
  }
  if (valid.length) {
    upsertTracksCatalog(valid).catch(() => {});
  }
  return valid.length;
}

api.post('/music/tracks/register', asyncHandler(async (req, res) => {
  const list = Array.isArray(req.body?.tracks) ? req.body.tracks.slice(0, 80) : [];
  const saved = saveTracksToVaultAsync(list);
  res.json({ success: true, saved });
}));

api.post('/music/tracks/resolve', asyncHandler(async (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 25) : [];
  if (!items.length) return res.json({ success: true, resolved: {} });

  const resolved = {};
  const needDbIds = [];
  const needDbTitles = [];
  const pending = [];

  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id || '').trim();
    const t = String(raw.t || '').trim();
    const key = id || t;
    if (!key) continue;

    // 1. Check L1 RAM cache
    let hit = (id && cache.get(`mtrack|id|${id}`)) || (t && cache.get(`mtrack|t|${normalizeTrackTitle(t)}`));
    if (hit && hit.id && hit.a && hit.a !== 'NeyhraMusic') {
      resolved[key] = hit;
      continue;
    }

    // 2. Check External VPS KV cache
    if (id) {
      hit = await vpsCacheGet(`mtrack|id|${id}`).catch(() => null);
    }
    if (!hit && t) {
      hit = await vpsCacheGet(`mtrack|t|${normalizeTrackTitle(t)}`).catch(() => null);
    }
    if (hit && hit.id && hit.a && hit.a !== 'NeyhraMusic') {
      cache.set(`mtrack|id|${hit.id}`, hit, THIRTY_DAYS_MS);
      cache.set(`mtrack|t|${normalizeTrackTitle(hit.t)}`, hit, THIRTY_DAYS_MS);
      resolved[key] = hit;
      continue;
    }

    if (id) needDbIds.push(id);
    if (t) needDbTitles.push(t);
    pending.push({ key, id, t, a: String(raw.a || '').trim() });
  }

  // 3. Check MongoDB permanent tracks collection
  if (pending.length) {
    const dbRows = await findTracksInDb({ ids: needDbIds, titles: needDbTitles });
    const byId = new Map();
    const byTitle = new Map();
    for (const row of dbRows) {
      const clean = sanitizeVaultTrack(row);
      if (!clean) continue;
      byId.set(clean.id, clean);
      byTitle.set(normalizeTrackTitle(clean.t), clean);
    }
    const stillMissing = [];
    for (const item of pending) {
      const hit = (item.id && byId.get(item.id)) || (item.t && byTitle.get(normalizeTrackTitle(item.t)));
      if (hit) {
        resolved[item.key] = hit;
        cache.set(`mtrack|id|${hit.id}`, hit, THIRTY_DAYS_MS);
        cache.set(`mtrack|t|${normalizeTrackTitle(hit.t)}`, hit, THIRTY_DAYS_MS);
        vpsCacheSet(`mtrack|id|${hit.id}`, hit, THIRTY_DAYS_SEC);
        vpsCacheSet(`mtrack|t|${normalizeTrackTitle(hit.t)}`, hit, THIRTY_DAYS_SEC);
      } else {
        stillMissing.push(item);
      }
    }

    // 4. Live YouTube Music self-healing for tracks missing from DB/KV (max 8 per call to stay fast)
    const toHeal = stillMissing.slice(0, 8);
    await Promise.all(
      toHeal.map(async (item) => {
        try {
          if (item.id) {
            const song = await cachedSong(item.id, false).catch(() => null);
            const clean = sanitizeVaultTrack(song);
            if (clean) {
              resolved[item.key] = clean;
              saveTracksToVaultAsync([clean]);
              return;
            }
          }
          if (item.t) {
            const q = item.a && item.a !== 'NeyhraMusic' ? `${item.t} ${item.a}` : item.t;
            const sr = await music.musicSearch(q, 'songs').catch(() => null);
            const first = (sr?.results || []).find((r) => r && r.id && r.title);
            const clean = sanitizeVaultTrack(first);
            if (clean) {
              resolved[item.key] = clean;
              saveTracksToVaultAsync([clean]);
            }
          }
        } catch {}
      })
    );
  }

  res.json({ success: true, resolved });
}));

const translateInFlight = new Map();
api.post('/music/translate', asyncHandler(async (req, res) => {
  const lines = Array.isArray(req.body?.lines) ? req.body.lines : [];
  const target = req.body?.target ? String(req.body.target) : 'id';
  if (!lines.length) throw new HttpError("Body 'lines' wajib berupa array teks", 400);
  const hash = crypto.createHash('sha256').update(`${target}\n${lines.join('\n')}`).digest('hex').slice(0, 24);
  const key = `mtrans|${target}|${hash}`;

  let result = cache.get(key);
  if (result && Array.isArray(result.translations) && result.translations.length > 0) {
    // Sliding 7-day TTL: perpanjang L1 & VPS saat terjemahan diakses
    cache.set(key, result, SEVEN_DAYS_MS);
    vpsCacheTouch(key, SEVEN_DAYS_SEC);
    return res.json({ success: true, ...result });
  }

  let job = translateInFlight.get(key);
  if (!job) {
    job = (async () => {
      const vpsHit = await vpsCacheGet(key);
      if (vpsHit && Array.isArray(vpsHit.translations) && vpsHit.translations.length > 0) {
        cache.set(key, vpsHit, SEVEN_DAYS_MS);
        return vpsHit;
      }
      const fresh = await translateLyricLines(lines, target);
      if (fresh && Array.isArray(fresh.translations) && fresh.translations.length > 0) {
        cache.set(key, fresh, SEVEN_DAYS_MS);
        vpsCacheSet(key, fresh, SEVEN_DAYS_SEC);
      }
      return fresh;
    })().finally(() => {
      if (translateInFlight.get(key) === job) translateInFlight.delete(key);
    });
    translateInFlight.set(key, job);
  }
  result = await job;
  res.json({ success: true, ...result });
}));

/* Personalized recommendations driven by user's TasteProfile (recent/liked seed IDs + top artists) */
api.post('/music/for-you', asyncHandler(async (req, res) => {
  const rawSeeds = Array.isArray(req.body?.seedIds) ? req.body.seedIds : [];
  const rawArtists = Array.isArray(req.body?.topArtists) ? req.body.topArtists : [];
  const artistIdsMap = req.body?.artistIds && typeof req.body.artistIds === 'object' ? req.body.artistIds : {};
  const seedIds = rawSeeds.map((id) => extractVideoId(String(id))).filter(Boolean).slice(0, 2);
  const topArtists = rawArtists.map((a) => String(a || '').trim()).filter(Boolean).slice(0, 3);

  if (!seedIds.length && !topArtists.length) {
    const home = await cachedHome();
    return res.json({ success: true, personalized: false, sections: home.sections || [] });
  }

  const cacheKey = `mforyou2|${seedIds.join(',')}|${topArtists.join(',')}`;
  const hit = cache.get(cacheKey);
  if (hit) return res.json({ success: true, ...hit });
  const rFyHit = await redisGetJson(`nm:fy:${cacheKey}`, 1000);
  if (rFyHit) {
    cache.set(cacheKey, rFyHit, 30 * 60 * 1000);
    return res.json({ success: true, ...rFyHit });
  }

  const jobs = [];
  for (const sid of seedIds) {
    jobs.push(cachedSong(sid, false).then((song) => ({ kind: 'song', song })).catch(() => null));
  }
  for (const artist of topArtists.slice(0, 2)) {
    jobs.push(cachedSearch(artist, 'songs', '').then((r) => ({ kind: 'artist-songs', artist, results: r.results || [] })).catch(() => null));
    jobs.push(cachedSearch(artist, 'albums', '').then((r) => ({ kind: 'artist-alb', artist, results: r.results || [] })).catch(() => null));
  }

  // Pre-warm primary artist profile in 30-min cache for instant "Lainnya dari <Artis>" & "Lihat selengkapnya"
  const primaryArtistName = topArtists[0] || '';
  const showcaseJob = (async () => {
    if (!primaryArtistName) return null;
    let aid = String(artistIdsMap[primaryArtistName] || '').trim();
    if (!aid) {
      try {
        const sr = await cachedSearch(primaryArtistName, 'artists', '');
        aid = (sr.results || [])[0]?.id || '';
      } catch (e) {}
    }
    if (!aid) return null;
    try {
      const profile = await cachedArtist(aid);
      const showcaseTracks = [];
      const seenSh = new Set();
      for (const sec of profile?.sections || []) {
        for (const it of sec.items || []) {
          if ((it.type === 'song' || it.type === 'video') && it.id && !seenSh.has(it.id)) {
            seenSh.add(it.id);
            showcaseTracks.push(it);
          }
        }
      }
      if (!showcaseTracks.length) return null;
      return {
        id: aid,
        name: profile?.name || primaryArtistName,
        tracks: showcaseTracks.slice(0, 12)
      };
    } catch (e) {
      return null;
    }
  })();

  const [settledRaw, artistShowcase] = await Promise.all([Promise.all(jobs), showcaseJob]);
  const settled = settledRaw.filter(Boolean);
  const tracks = [];
  const collections = [];
  const seenTrack = new Set(seedIds);
  const seenCol = new Set();

  const pushTrack = (item) => {
    if (!item || !item.id || seenTrack.has(item.id)) return;
    seenTrack.add(item.id);
    tracks.push(item);
  };
  const pushCol = (item) => {
    if (!item || !item.id || seenCol.has(item.id)) return;
    seenCol.add(item.id);
    collections.push(item);
  };

  for (const resItem of settled) {
    if (resItem.kind === 'song' && resItem.song) {
      for (const u of resItem.song.upNext || []) pushTrack(u);
      for (const r of resItem.song.related || []) {
        if (r.type === 'song' || r.type === 'video') pushTrack(r);
        else if (['album', 'ep', 'single', 'artist'].includes(r.type)) pushCol(r);
      }
    } else if (resItem.kind === 'artist-songs') {
      for (const s of resItem.results.slice(0, 6)) pushTrack(s);
    } else if (resItem.kind === 'artist-alb') {
      for (const p of resItem.results.slice(0, 4)) pushCol(p);
    }
  }

  const payload = {
    personalized: true,
    basisArtists: topArtists,
    tracks: tracks.slice(0, 16),
    collections: collections.slice(0, 12),
    artistShowcase
  };
  cache.set(cacheKey, payload, 30 * 60 * 1000);
  redisSetJson(`nm:fy:${cacheKey}`, payload, 45 * 60);
  res.json({ success: true, ...payload });
}));

api.post('/music/import-playlist', asyncHandler(async (req, res) => {
  const url = String(req.body?.url || '').trim();
  const text = String(req.body?.text || '').trim();
  const rawTracks = Array.isArray(req.body?.rawTracks) ? req.body.rawTracks : null;
  const offset = Number(req.body?.offset) || 0;
  const limit = Number(req.body?.limit) || 25;
  const retryMode = Boolean(req.body?.retryMode);
  const data = await importExternalPlaylist({ url, text, rawTracks, offset, limit, retryMode });
  if (Array.isArray(data?.tracks) && data.tracks.length) {
    saveTracksToVaultAsync(data.tracks);
  }
  res.json({ success: true, ...data });
}));

api.get('/music/artist', asyncHandler(async (req, res) => {
  const id = requireQuery(req.query.id, 'id');
  const artist = await cachedArtist(id);
  setEdgeCache(res, 7200, 172800, 900);
  res.json({ success: true, artist });
}));

api.get('/music/album', asyncHandler(async (req, res) => {
  const id = requireQuery(req.query.id, 'id');
  const token = req.query.continuation ? String(req.query.continuation) : '';
  const album = token ? await music.musicAlbum(id, 1, token) : await cachedAlbum(id, '');
  if (!token) setEdgeCache(res, 14400, 604800, 1800);
  res.json({ success: true, album });
}));

api.get('/music/playlist', asyncHandler(async (req, res) => {
  const id = requireQuery(req.query.id, 'id');
  const token = req.query.continuation ? String(req.query.continuation) : '';
  const playlist = token ? await music.musicPlaylist(id, 1, token) : await cachedPlaylist(id, '');
  if (!token) setEdgeCache(res, 3600, 86400, 600);
  res.json({ success: true, playlist });
}));

const MUSIC_API_BASE = (process.env.MUSIC_API_BASE || 'https://api.neyhraplayground.my.id').replace(/\/+$/, '');
const MUSIC_API_KEY = String(process.env.MUSIC_API_KEY || '').trim();
const LOCAL_AUDIO_FALLBACK_DISABLED = /^(1|true|yes|on)$/i.test(
  String(process.env.DISABLE_LOCAL_AUDIO_FALLBACK || '').trim()
);

const AUDIO_EXT_L1_MS = 60 * 60 * 1000;
const AUDIO_EXT_L2_SEC = 50 * 60;
const AUDIO_RES_L1_MS = 45 * 60 * 1000;
const AUDIO_RES_L2_SEC = 40 * 60;
const audioInFlight = new Map();

/* ---------- F3: Anggaran waktu (deadline budget) ----------
 * Satu deadline absolut per-request dipakai seluruh rantai (VPS -> fallback lokal)
 * supaya fallback lokal SELALU sempat jalan sebelum maxDuration 30s.
 * Fase VPS maksimal ~15s (8s + 350ms backoff + 6s) supaya fallback mulai <= ~15s. */
const VPS_ATTEMPT1_MS = 8_000;
const VPS_RETRY_MS = 6_000;
const VPS_RETRY_BACKOFF_MS = 350;
const VPS_PHASE_BUDGET_MS = 15_000;
// Total 26s menyisakan ruang fallback ~11s setelah fase VPS terburuk + margin ~4s
// untuk serialisasi respons sebelum maxDuration 30s (504 Vercel).
const AUDIO_TOTAL_BUDGET_MS = 26_000;

/* ---------- F3: Circuit breaker half-open ----------
 * Dulu: gagal 1x -> blok SEMUA lagu 45 detik penuh walau VPS sudah pulih.
 * Sekarang: state OPEN hanya melepas 1 probe tiap 10 detik; probe sukses =
 * breaker langsung CLOSED, semua lagu kembali lewat VPS. */
const VPS_BREAKER_PROBE_INTERVAL_MS = 10_000;
const vpsAudioBreaker = { open: false, openedAt: 0, lastProbeAt: 0, failReason: '' };

function breakerAllowsProbe() {
  if (!vpsAudioBreaker.open) return true; // CLOSED: semua lewat
  if (Date.now() - vpsAudioBreaker.lastProbeAt >= VPS_BREAKER_PROBE_INTERVAL_MS) {
    vpsAudioBreaker.lastProbeAt = Date.now(); // request ini menjadi probe
    return true;
  }
  return false;
}
function breakerMarkSuccess() {
  if (vpsAudioBreaker.open) {
    console.log(`[vps-audio] breaker OPEN->CLOSED (probe sukses) setelah ${Math.round((Date.now() - vpsAudioBreaker.openedAt) / 1000)}s, penyebab sebelumnya: ${vpsAudioBreaker.failReason}`);
    vpsAudioBreaker.open = false;
    vpsAudioBreaker.openedAt = 0;
    vpsAudioBreaker.lastProbeAt = 0;
    vpsAudioBreaker.failReason = '';
  }
}
function breakerMarkOpen(reason) {
  const dur = vpsAudioBreaker.open ? Math.round((Date.now() - vpsAudioBreaker.openedAt) / 1000) : 0;
  if (!vpsAudioBreaker.open) {
    console.log(`[vps-audio] breaker CLOSED->OPEN — penyebab: ${reason}`);
    vpsAudioBreaker.open = true;
    vpsAudioBreaker.openedAt = Date.now();
  }
  vpsAudioBreaker.failReason = String(reason || 'unknown');
  return dur;
}

async function fetchExternalAudioOnce(id, refresh = false, timeoutMs = VPS_ATTEMPT1_MS) {
  const url = `${MUSIC_API_BASE}/api/music/audio?id=${encodeURIComponent(id)}${refresh ? '&refresh=1' : ''}`;
  const res = await fetch(url, {
    headers: { 'X-Music-Key': MUSIC_API_KEY },
    signal: AbortSignal.timeout(timeoutMs)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success || !data.track?.streamUrl) {
    throw new HttpError(data.error || `Gagal mengambil stream dari music API (HTTP ${res.status})`, 502);
  }
  return {
    id,
    engine: data.track.engine || 'external',
    mimeType: data.track.mimeType || 'audio/mp4',
    durationSeconds: Number(data.track.durationSeconds) || 0,
    cached: Boolean(data.track.cached || data.cached),
    streamUrl: data.track.streamUrl,
    proxyUrl: data.track.streamUrl
  };
}

async function resolveExternalAudio(id, refresh = false, opts = {}) {
  const cacheKey = `mext|${id}`;
  const redisKey = `nm:audio:ext:${id}`;
  const flightKey = `ext|${id}`;

  if (refresh) {
    cache.delete(cacheKey);
    redisDel(redisKey);
  } else {
    const hit = cache.get(cacheKey);
    if (hit) return hit;
    if (audioInFlight.has(flightKey)) return audioInFlight.get(flightKey);
    // F3: breaker dicek SETELAH cache lokal — L1/in-flight tidak menambah beban VPS,
    // tetap boleh dilayani selama breaker OPEN.
    if (!breakerAllowsProbe()) {
      throw new HttpError('VPS music API sedang gangguan sementara (circuit breaker aktif)', 502);
    }
  }

  const job = (async () => {
    if (!refresh) {
      const rHit = await redisGetJson(redisKey, 900);
      if (rHit && rHit.streamUrl) {
        cache.set(cacheKey, rHit, AUDIO_EXT_L1_MS);
        return rHit;
      }
    }
    let track;
    try {
      // F3: fase VPS dibatasi anggaran; timeout per attempt dihitung dari SISA waktu,
      // bukan angka statis, supaya fallback lokal selalu sempat jalan (maxDuration 30s).
      const vpsDeadline = Math.min(Number(opts.deadlineAt) || Infinity, Date.now() + VPS_PHASE_BUDGET_MS);
      track = await fetchExternalAudioOnce(id, refresh, Math.min(VPS_ATTEMPT1_MS, Math.max(1000, vpsDeadline - Date.now())));
      breakerMarkSuccess();
    } catch (firstErr) {
      const vpsDeadline = Math.min(Number(opts.deadlineAt) || Infinity, Date.now() + VPS_PHASE_BUDGET_MS);
      if (vpsDeadline - (Date.now() + VPS_RETRY_BACKOFF_MS) < 1000) {
        // Sisa waktu tidak cukup untuk retry — langsung gagal supaya fallback mulai <= ~15s
        breakerMarkOpen(firstErr?.message || 'VPS attempt 1 gagal (budget habis)');
        throw firstErr;
      }
      // F2: retry otomatis TANPA refresh=1 — refresh memaksa re-resolve mahal di VPS
      // dan dulu bersifat destruktif (menghapus disk cache). refresh=1 hanya boleh
      // berasal dari permintaan eksplisit (hard recovery player setelah soft gagal).
      await new Promise((r) => setTimeout(r, VPS_RETRY_BACKOFF_MS));
      try {
        track = await fetchExternalAudioOnce(id, refresh, Math.min(VPS_RETRY_MS, Math.max(1000, vpsDeadline - Date.now())));
        breakerMarkSuccess();
      } catch (secondErr) {
        breakerMarkOpen(secondErr?.message || 'VPS retry gagal');
        throw secondErr;
      }
    }
    cache.set(cacheKey, track, AUDIO_EXT_L1_MS);
    redisSetJson(redisKey, track, AUDIO_EXT_L2_SEC);
    return track;
  })().finally(() => {
    if (audioInFlight.get(flightKey) === job) audioInFlight.delete(flightKey);
  });

  if (!refresh) audioInFlight.set(flightKey, job);
  return job;
}

async function resolveLocalCandidate(id, refresh = false, opts = {}) {
  const cacheKey = `mresolved|${id}`;
  const redisKey = `nm:audio:res:${id}`;
  const flightKey = `res|${id}`;

  if (refresh) {
    cache.delete(cacheKey);
    redisDel(redisKey);
  } else {
    const hit = cache.get(cacheKey);
    if (hit) return hit;
    if (audioInFlight.has(flightKey)) return audioInFlight.get(flightKey);
  }

  const job = (async () => {
    if (!refresh) {
      const rHit = await redisGetJson(redisKey);
      if (rHit && rHit.url) {
        cache.set(cacheKey, rHit, AUDIO_RES_L1_MS);
        return rHit;
      }
    }
    const resolved = await resolveVerifiedAudio(id, 'bytes=0-1023', { deadlineAt: opts.deadlineAt });
    resolved.upstream.body?.cancel().catch(() => {});
    const candidate = resolved.candidate;
    cache.set(cacheKey, candidate, AUDIO_RES_L1_MS);
    redisSetJson(redisKey, candidate, AUDIO_RES_L2_SEC);
    return candidate;
  })().finally(() => {
    if (audioInFlight.get(flightKey) === job) audioInFlight.delete(flightKey);
  });

  if (!refresh) audioInFlight.set(flightKey, job);
  return job;
}

/* Permanent Media Upload & Replace/Delete -> VPS Music API */
api.post('/media/upload', asyncHandler(async (req, res) => {
  const dataUrl = String(req.body?.dataUrl || '').trim();
  const oldUrl = String(req.body?.oldUrl || '').trim();
  const kind = String(req.body?.kind || 'img').trim();
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    throw new HttpError('File gambar tidak valid.', 400);
  }
  if (!MUSIC_API_KEY) {
    return res.json({ success: true, url: dataUrl, storage: 'inline' });
  }
  const r = await fetch(`${MUSIC_API_BASE}/api/music/upload`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Music-Key': MUSIC_API_KEY
    },
    body: JSON.stringify({ dataUrl, oldUrl, kind }),
    signal: AbortSignal.timeout(25000)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.success || !data.url) {
    throw new HttpError(data.error || `Gagal mengunggah gambar (HTTP ${r.status})`, 502);
  }
  res.json({ success: true, url: data.url, storage: 'vps' });
}));

api.post('/media/delete', asyncHandler(async (req, res) => {
  const urls = Array.isArray(req.body?.urls) ? req.body.urls.filter(Boolean) : [];
  if (!urls.length || !MUSIC_API_KEY) {
    return res.json({ success: true, deleted: 0 });
  }
  try {
    const r = await fetch(`${MUSIC_API_BASE}/api/music/upload`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'X-Music-Key': MUSIC_API_KEY
      },
      body: JSON.stringify({ urls }),
      signal: AbortSignal.timeout(10000)
    });
    const data = await r.json().catch(() => ({}));
    return res.json({ success: true, deleted: Number(data.deleted) || 0 });
  } catch {
    return res.json({ success: true, deleted: 0 });
  }
}));


/* ---------- Spotify Track Resolver & Web-Native Feed Routes ---------- */
const SP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
let spSearchHash = 'dd4baf2c2759133c5422531bda654eadd8363589991778e0496abb8b9d9a40bc';

function extractSpotifyTrackId(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^sp_([A-Za-z0-9]{16,32})$/);
  if (m) return m[1];
  const m2 = s.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{16,32})/i);
  if (m2) return m2[1];
  return '';
}

function normTrackDedupeKey(title, artist = '') {
  const cleanTitle = String(title || '')
    .toLowerCase()
    .replace(/\([^)]*(official|video|lyrics|audio|mv|hd|remaster|live|feat\.|ft\.)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*(official|video|lyrics|audio|mv|hd|remaster|live|feat\.|ft\.)[^\]]*\]/gi, ' ')
    .replace(/\b(feat\.|ft\.|featuring)\b.*$/i, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const primaryArtist = String(artist || '')
    .split(/[,&•\/]|feat\.|ft\./i)[0]
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${cleanTitle}::${primaryArtist}`;
}

function parseDurationToSeconds(dur) {
  if (typeof dur === 'number' && Number.isFinite(dur)) return Math.round(dur > 10000 ? dur / 1000 : dur);
  const s = String(dur || '').trim();
  const parts = s.split(':').map((n) => Number(n));
  if (parts.length === 2 && parts.every(Number.isFinite)) return parts[0] * 60 + parts[1];
  if (parts.length === 3 && parts.every(Number.isFinite)) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

async function fetchSpotifyEmbedMetaLocal(spId) {
  const cacheKey = `msp_embed|${spId}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;

  const r = await fetch(`https://open.spotify.com/embed/track/${encodeURIComponent(spId)}`, {
    headers: { 'User-Agent': SP_UA },
    signal: AbortSignal.timeout(9000)
  });
  if (!r.ok) throw new Error(`Spotify embed HTTP ${r.status}`);
  const html = await r.text();
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('Spotify embed __NEXT_DATA__ tidak ditemukan');
  const nextData = JSON.parse(m[1]);
  const state = nextData?.props?.pageProps?.state || {};
  const entity = state?.data?.entity || {};
  const token = state?.settings?.session?.accessToken || '';
  if (token) {
    cache.set('msp_guest_token', token, 45 * 60 * 1000);
  }
  const coverSources = entity?.visualIdentity?.image || entity?.coverArt?.sources || [];
  const cover = coverSources.length ? coverSources[0].url : '';
  const meta = {
    id: spId,
    title: String(entity.name || entity.title || '').trim(),
    artist: (entity.artists || []).map((a) => a?.name).filter(Boolean).join(', '),
    durationSeconds: entity.duration ? Math.round(Number(entity.duration) / 1000) : 0,
    cover,
    previewUrl: entity?.audioPreview?.url || '',
    token
  };
  cache.set(cacheKey, meta, 12 * 60 * 60 * 1000);
  return meta;
}

async function getSpotifyGuestTokenLocal() {
  const cached = cache.get('msp_guest_token');
  if (cached) return cached;
  const meta = await fetchSpotifyEmbedMetaLocal('4cOdK2wGLETKBW3PvgPWqT');
  if (!meta.token) throw new Error('Token guest Spotify tidak tersedia');
  return meta.token;
}

async function refreshSpotifySearchHashLocal() {
  const page = await fetch('https://open.spotify.com/search/spotify', {
    headers: { 'User-Agent': SP_UA },
    signal: AbortSignal.timeout(9000)
  });
  if (!page.ok) throw new Error(`HTTP ${page.status}`);
  const html = await page.text();
  const bundle = (html.match(/https:\/\/open\.spotifycdn\.com\/cdn\/build\/web-player\/web-player\.[^"]+\.js/) || [])[0];
  if (!bundle) throw new Error('Bundle Spotify tidak ditemukan');
  const mainJs = await (await fetch(bundle, { headers: { 'User-Agent': SP_UA }, signal: AbortSignal.timeout(9000) })).text();
  const seg = mainJs.slice(mainJs.indexOf('u.u='));
  const nameMatch = seg.match(/(\d+):"xpui-routes-search"/);
  if (!nameMatch) throw new Error('Chunk search Spotify tidak ditemukan');
  const hashMatch = seg.match(new RegExp(`${nameMatch[1]}:"([a-f0-9]{8})"`, 'g'));
  const fileHash = hashMatch && hashMatch.map((x) => x.match(/"([a-f0-9]{8})"/)[1]).find((h) => h !== 'xpui-rou');
  if (!fileHash) throw new Error('Hash chunk Spotify tidak ditemukan');
  const chunk = await (await fetch(`https://open.spotifycdn.com/cdn/build/web-player/xpui-routes-search.${fileHash}.js`, {
    headers: { 'User-Agent': SP_UA },
    signal: AbortSignal.timeout(9000)
  })).text();
  const op = chunk.match(/"searchDesktop","query","([a-f0-9]{64})"/);
  if (!op) throw new Error('Hash searchDesktop tidak ditemukan');
  spSearchHash = op[1];
  return spSearchHash;
}

async function fetchSpotifySearchLocal(query) {
  const token = await getSpotifyGuestTokenLocal();
  const runQuery = async (hash) => {
    const variables = {
      searchTerm: query,
      offset: 0,
      limit: 14,
      numberOfTopResults: 5,
      includeAudiobooks: false,
      includeArtistHasConcertsField: false,
      includePreReleases: true,
      includeLocalConcertsField: false,
      includeAuthors: false
    };
    const extensions = { persistedQuery: { version: 1, sha256Hash: hash } };
    const url = 'https://api-partner.spotify.com/pathfinder/v1/query?' + new URLSearchParams({
      operationName: 'searchDesktop',
      variables: JSON.stringify(variables),
      extensions: JSON.stringify(extensions)
    });
    const r = await fetch(url, {
      headers: { 'User-Agent': SP_UA, Authorization: `Bearer ${token}`, 'app-platform': 'WebPlayer' },
      signal: AbortSignal.timeout(9000)
    });
    const data = await r.json().catch(() => null);
    return { status: r.status, data };
  };

  let res = await runQuery(spSearchHash);
  if (res.status >= 400 || res.data?.errors) {
    try {
      await refreshSpotifySearchHashLocal();
      res = await runQuery(spSearchHash);
    } catch (_) {}
  }
  const s = res?.data?.data?.searchV2;
  if (!s) throw new Error(`Spotify search gagal (HTTP ${res.status})`);

  const bestCover = (sources) => {
    if (!Array.isArray(sources) || !sources.length) return '';
    return sources.slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0]?.url || '';
  };
  const uriId = (u) => String(u || '').split(':').pop() || '';

  const tracks = ((s.tracksV2 && s.tracksV2.items) || [])
    .map((x) => x?.item?.data)
    .filter(Boolean)
    .map((t) => ({
      id: t.id || uriId(t.uri),
      title: t.name,
      artist: ((t.artists && t.artists.items) || []).map((a) => a?.profile?.name).filter(Boolean).join(', '),
      album: t.albumOfTrack?.name || '',
      duration_ms: t.duration?.totalMilliseconds || 0,
      explicit: Boolean(t.contentRating?.label && t.contentRating.label !== 'NONE'),
      cover: bestCover(t.albumOfTrack?.coverArt?.sources),
      url: `https://open.spotify.com/track/${t.id || uriId(t.uri)}`
    }));

  const artists = ((s.artists && s.artists.items) || [])
    .map((x) => x?.data)
    .filter(Boolean)
    .map((a) => ({
      id: uriId(a.uri),
      name: a.profile?.name || '',
      image: bestCover(a.visuals?.avatarImage?.sources),
      url: `https://open.spotify.com/artist/${uriId(a.uri)}`
    }));

  const albums = ((s.albumsV2 && s.albumsV2.items) || [])
    .map((x) => x?.data)
    .filter(Boolean)
    .map((a) => ({
      id: uriId(a.uri),
      title: a.name || '',
      artist: ((a.artists && a.artists.items) || []).map((ar) => ar?.profile?.name).filter(Boolean).join(', '),
      cover: bestCover(a.coverArt?.sources),
      url: `https://open.spotify.com/album/${uriId(a.uri)}`
    }));

  return { tracks, artists, albums };
}

function mapSpotifyTrackItem(t) {
  if (!t || !t.id || !t.title) return null;
  return {
    id: `sp_${t.id}`,
    t: String(t.title || '').trim(),
    a: String(t.artist || 'Spotify Artist').trim(),
    al: String(t.album || '').trim(),
    d: t.duration_ms ? Math.round(Number(t.duration_ms) / 1000) : parseDurationToSeconds(t.duration),
    e: Boolean(t.explicit),
    img: String(t.cover || '').trim(),
    source: 'spotify',
    spId: t.id,
    spUrl: t.url || `https://open.spotify.com/track/${t.id}`
  };
}

function dedupeTrackItems(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!item || !item.t) continue;
    const key = normTrackDedupeKey(item.t, item.a);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

async function resolveSpotifyAudio(spId, refresh = false) {
  const cacheKey = `msp_audio|${spId}`;
  const redisKey = `nm:audio:sp:${spId}`;
  if (refresh) {
    cache.delete(cacheKey);
    redisDel(redisKey);
  } else {
    const hit = cache.get(cacheKey);
    if (hit) return hit;
    const rHit = await redisGetJson(redisKey, 1800);
    if (rHit && rHit.streamUrl) {
      cache.set(cacheKey, rHit, 25 * 60 * 1000);
      return rHit;
    }
  }

  let track = null;

  // Tier 1: Direct Spotify MP3 download via VPS API (full track)
  if (MUSIC_API_KEY) {
    try {
      const dlRes = await fetch(`${MUSIC_API_BASE}/api/music/spotify/download?id=${encodeURIComponent(spId)}`, {
        headers: { 'X-Music-Key': MUSIC_API_KEY },
        signal: AbortSignal.timeout(14000)
      });
      const dlJson = await dlRes.json().catch(() => ({}));
      const d = dlJson?.data || dlJson;
      const mp3 = d?.download_mp3 || d?.mp3 || '';
      if (dlRes.ok && mp3) {
        track = {
          id: `sp_${spId}`,
          source: 'spotify',
          engine: 'spotify-download',
          mimeType: 'audio/mpeg',
          durationSeconds: parseDurationToSeconds(d.duration),
          cached: false,
          streamUrl: mp3,
          proxyUrl: mp3
        };
      }
    } catch (_) {}
  }

  // Fetch lightweight Spotify embed metadata directly on Web server (for Tier 2 full-length match & Tier 3 fallback)
  let meta = null;
  if (!track) {
    meta = await fetchSpotifyEmbedMetaLocal(spId).catch(() => null);
  }

  // Tier 2: Full-Length Audio Match via YouTube Music (prevents 30-second preview!)
  if (!track && meta && meta.title) {
    try {
      const searchQ = meta.artist ? `${meta.title} ${meta.artist}` : meta.title;
      const sr = await cachedSearch(searchQ, 'songs', '').catch(() => null);
      const candidates = (sr?.results || []).filter((r) => r && r.id && r.title);
      if (candidates.length) {
        const targetDur = meta.durationSeconds || 0;
        let best = candidates[0];
        if (targetDur > 40) {
          let bestDiff = Infinity;
          for (const c of candidates.slice(0, 5)) {
            const cDur = Number(c.durationSeconds) || 0;
            if (!cDur) continue;
            const diff = Math.abs(cDur - targetDur);
            if (diff < bestDiff) {
              bestDiff = diff;
              best = c;
            }
          }
        }
        const ytId = extractVideoId(best.id);
        if (ytId) {
          if (MUSIC_API_KEY) {
            const ytAudio = await resolveExternalAudio(ytId, refresh).catch(() => null);
            if (ytAudio && ytAudio.streamUrl) {
              track = {
                ...ytAudio,
                id: `sp_${spId}`,
                source: 'spotify',
                engine: 'spotify-yt-full',
                matchedYtId: ytId,
                durationSeconds: ytAudio.durationSeconds || targetDur || Number(best.durationSeconds) || 0
              };
            }
          }
          if (!track && !LOCAL_AUDIO_FALLBACK_DISABLED) {
            const cand = await resolveLocalCandidate(ytId, refresh).catch(() => null);
            if (cand && cand.url) {
              track = {
                id: `sp_${spId}`,
                source: 'spotify',
                engine: 'spotify-yt-local',
                matchedYtId: ytId,
                mimeType: cand.mimeType || 'audio/mp4',
                durationSeconds: cand.durationSeconds || targetDur || 0,
                streamUrl: `/api/music/play?id=${encodeURIComponent(ytId)}`,
                proxyUrl: `/api/music/play?id=${encodeURIComponent(ytId)}`
              };
            }
          }
        }
      }
    } catch (_) {}
  }

  // Tier 3 (Last Resort Only): 30-second Spotify preview directly from embed
  if (!track && meta?.previewUrl) {
    track = {
      id: `sp_${spId}`,
      source: 'spotify',
      engine: 'spotify-preview',
      mimeType: 'audio/mpeg',
      durationSeconds: 30,
      cached: false,
      streamUrl: meta.previewUrl,
      proxyUrl: meta.previewUrl
    };
  }

  if (!track) {
    throw new HttpError('Gagal mengambil audio penuh untuk lagu Spotify ini.', 502);
  }

  cache.set(cacheKey, track, 25 * 60 * 1000);
  redisSetJson(redisKey, track, 1800);
  return track;
}

api.get('/music/spotify/feed', asyncHandler(async (req, res) => {
  const rawQ = String(req.query.q || '').trim();
  const defaultQueries = ['Top Hits Indonesia', 'Indie Indonesia', 'Viral Hits'];
  const q = rawQ || defaultQueries[Math.floor(Date.now() / (1000 * 60 * 30)) % defaultQueries.length];
  const cacheKey = `msp_feed_v2|${q.toLowerCase()}`;
  const tracks = await cache.getOrSet(cacheKey, 20 * 60 * 1000, async () => {
    // 1. Primary: Web-native direct Spotify search (does NOT hit VPS API!)
    try {
      const local = await fetchSpotifySearchLocal(q);
      const mapped = dedupeTrackItems((local.tracks || []).map(mapSpotifyTrackItem).filter(Boolean)).slice(0, 14);
      if (mapped.length) return mapped;
    } catch (_) {}
    // 2. Fallback: VPS API proxy if configured
    if (MUSIC_API_KEY) {
      const r = await fetch(`${MUSIC_API_BASE}/api/music/spotify/search?q=${encodeURIComponent(q)}`, {
        headers: { 'X-Music-Key': MUSIC_API_KEY },
        signal: AbortSignal.timeout(10000)
      });
      const j = await r.json().catch(() => ({}));
      const list = j?.data?.tracks || j?.tracks || [];
      return dedupeTrackItems(list.map(mapSpotifyTrackItem).filter(Boolean)).slice(0, 14);
    }
    return [];
  });
  setEdgeCache(res, 180, 900, 120);
  res.json({ success: true, query: q, source: 'web-direct', tracks });
}));

api.get('/music/spotify/search', asyncHandler(async (req, res) => {
  const q = requireQuery(req.query.q || req.query.query, 'q');
  const cacheKey = `msp_search_v2|${q.toLowerCase()}`;
  const data = await cache.getOrSet(cacheKey, 15 * 60 * 1000, async () => {
    try {
      const local = await fetchSpotifySearchLocal(q);
      if ((local.tracks || []).length) {
        return {
          tracks: dedupeTrackItems(local.tracks.map(mapSpotifyTrackItem).filter(Boolean)),
          artists: local.artists || [],
          albums: local.albums || []
        };
      }
    } catch (_) {}
    if (!MUSIC_API_KEY) throw new HttpError('Gagal mencari di Spotify.', 502);
    const r = await fetch(`${MUSIC_API_BASE}/api/music/spotify/search?q=${encodeURIComponent(q)}`, {
      headers: { 'X-Music-Key': MUSIC_API_KEY },
      signal: AbortSignal.timeout(10000)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.success === false) {
      throw new HttpError(j.error || `Gagal mencari di Spotify (HTTP ${r.status})`, 502);
    }
    const payload = j.data || j;
    return {
      tracks: dedupeTrackItems((payload.tracks || []).map(mapSpotifyTrackItem).filter(Boolean)),
      artists: payload.artists || [],
      albums: payload.albums || []
    };
  });
  setEdgeCache(res, 120, 600, 60);
  res.json({ success: true, query: q, ...data });
}));

api.get('/music/spotify/download', asyncHandler(async (req, res) => {
  const raw = requireQuery(req.query.id || req.query.url, 'id');
  const spId = extractSpotifyTrackId(raw) || (/^[A-Za-z0-9]{16,32}$/.test(raw.trim()) ? raw.trim() : '');
  if (!spId) throw new HttpError('ID atau URL track Spotify tidak valid', 400);
  const track = await resolveSpotifyAudio(spId, req.query.refresh === '1');
  res.setHeader('Cache-Control', 'private, max-age=180');
  res.json({ success: true, track });
}));

api.get('/music/audio', asyncHandler(async (req, res) => {
  const rawAudioId = requireQuery(req.query.id || req.query.v, 'id');
  const refresh = req.query.refresh === '1';
  const spAudioId = extractSpotifyTrackId(rawAudioId);
  if (spAudioId) {
    const spTrack = await resolveSpotifyAudio(spAudioId, refresh);
    res.setHeader('Cache-Control', refresh ? 'no-store' : 'public, max-age=60, s-maxage=120, stale-while-revalidate=600');
    return res.json({ success: true, track: spTrack });
  }
  const id = extractVideoId(rawAudioId);
  if (!id) throw new HttpError('ID lagu tidak valid', 400);

  // F3: satu deadline absolut untuk seluruh rantai (fase VPS <= 15s, sisanya fallback lokal)
  const deadlineAt = Date.now() + AUDIO_TOTAL_BUDGET_MS;

  if (MUSIC_API_KEY) {
    try {
      const track = await resolveExternalAudio(id, refresh, { deadlineAt });
      // F5: s-maxage pendek untuk jalur VPS non-refresh — lagu populer yang diminta
      // banyak pemakai dalam 2 menit berbagi respons edge yang sama (hemat resolve VPS;
      // signed URL di dalamnya valid 2 jam sehingga aman). refresh tetap no-store.
      res.setHeader('Cache-Control', refresh ? 'no-store' : 'public, max-age=60, s-maxage=120, stale-while-revalidate=600');
      return res.json({ success: true, track });
    } catch (err) {
      if (LOCAL_AUDIO_FALLBACK_DISABLED) {
        throw err instanceof HttpError ? err : new HttpError(err?.message || 'VPS music API sedang tidak dapat diakses.', 502);
      }
      // VPS 502/down -> otomatis fallback ke multi-engine resolver lokal agar lagu tetap bisa diputar
    }
  } else if (LOCAL_AUDIO_FALLBACK_DISABLED) {
    throw new HttpError('MUSIC_API_KEY belum diatur dan downloader lokal dinonaktifkan (DISABLE_LOCAL_AUDIO_FALLBACK=1).', 503);
  }

  const candidate = await resolveLocalCandidate(id, refresh, { deadlineAt });
  res.setHeader('Cache-Control', refresh ? 'no-store' : 'private, max-age=300');
  res.json({
    success: true,
    track: {
      id,
      engine: candidate.engine,
      mimeType: candidate.mimeType,
      durationSeconds: candidate.durationSeconds,
      proxyUrl: `/api/music/play?id=${encodeURIComponent(id)}${refresh ? '&refresh=1' : ''}`
    }
  });
}));

/* Same-origin 2MB chunked audio proxy for Offline Web Download (bypasses CORS & Vercel 4.5MB body cap) */
api.get('/music/offline-chunk', asyncHandler(async (req, res) => {
  const rawOffId = requireQuery(req.query.id || req.query.v, 'id');
  const spOffId = extractSpotifyTrackId(rawOffId);
  const id = spOffId ? `sp_${spOffId}` : extractVideoId(rawOffId);
  if (!id) throw new HttpError('ID lagu tidak valid', 400);
  const start = Math.max(0, Number(req.query.start) || 0);
  const MAX_CHUNK = 2 * 1024 * 1024; // 2 MB per chunk (well below Vercel 4.5MB limit)
  const reqEnd = Number(req.query.end);
  const end = Number.isFinite(reqEnd) && reqEnd >= start
    ? Math.min(start + MAX_CHUNK - 1, reqEnd)
    : start + MAX_CHUNK - 1;

  let targetUrl = '';
  let fallbackMime = 'audio/mp4';
  if (spOffId) {
    const spTrack = await resolveSpotifyAudio(spOffId, req.query.refresh === '1');
    targetUrl = spTrack.streamUrl;
    fallbackMime = spTrack.mimeType || 'audio/mpeg';
  } else if (MUSIC_API_KEY) {
    try {
      const track = await resolveExternalAudio(id, req.query.refresh === '1');
      targetUrl = track.streamUrl;
      fallbackMime = track.mimeType || 'audio/mp4';
    } catch (err) {
      if (LOCAL_AUDIO_FALLBACK_DISABLED) {
        throw err instanceof HttpError ? err : new HttpError(err?.message || 'VPS music API sedang tidak dapat diakses.', 502);
      }
    }
  } else if (LOCAL_AUDIO_FALLBACK_DISABLED) {
    throw new HttpError('MUSIC_API_KEY belum diatur dan downloader lokal dinonaktifkan (DISABLE_LOCAL_AUDIO_FALLBACK=1).', 503);
  }
  if (!targetUrl) {
    if (LOCAL_AUDIO_FALLBACK_DISABLED) {
      throw new HttpError('Stream audio dari VPS music API tidak tersedia.', 502);
    }
    const candidate = await resolveLocalCandidate(id, req.query.refresh === '1');
    targetUrl = candidate.url;
    fallbackMime = candidate.mimeType || 'audio/mp4';
  }
  if (!targetUrl) throw new HttpError('Stream audio tidak ditemukan', 404);

  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  const fetchChunkUpstream = async (urlToFetch, useRange) => {
    const hdrs = { 'User-Agent': ua };
    if (useRange) hdrs.Range = `bytes=${start}-${end}`;
    return fetch(urlToFetch, { headers: hdrs, redirect: 'follow', signal: AbortSignal.timeout(25000) });
  };

  let upstream = await fetchChunkUpstream(targetUrl, true).catch(() => null);
  // If Range rejected (e.g. cold VPS stream / 416 / 403 / 5xx), retry without Range header
  if (!upstream || (!upstream.ok && upstream.status !== 206)) {
    upstream = await fetchChunkUpstream(targetUrl, false).catch(() => null);
  }
  // If still failing, force-refresh stream URL once (handles expired signed URL or cold VPS cache)
  if (!upstream || (!upstream.ok && upstream.status !== 206)) {
    let freshUrl = '';
    if (MUSIC_API_KEY) {
      try {
        const fresh = await resolveExternalAudio(id, true);
        freshUrl = fresh.streamUrl;
        fallbackMime = fresh.mimeType || fallbackMime;
      } catch {}
    }
    if (!freshUrl && !LOCAL_AUDIO_FALLBACK_DISABLED) {
      const fresh = await resolveLocalCandidate(id, true);
      freshUrl = fresh.url;
      fallbackMime = fresh.mimeType || fallbackMime;
    }
    if (!freshUrl) {
      throw new HttpError('Upstream audio VPS gagal di-refresh.', 502);
    }
    targetUrl = freshUrl;
    upstream = await fetchChunkUpstream(targetUrl, true).catch(() => null);
    if (!upstream || (!upstream.ok && upstream.status !== 206)) {
      upstream = await fetchChunkUpstream(targetUrl, false).catch(() => null);
    }
  }
  if (!upstream || (!upstream.ok && upstream.status !== 206)) {
    throw new HttpError(`Upstream audio gagal (HTTP ${upstream?.status || 502})`, 502);
  }

  const ct = (upstream.headers.get('content-type') || fallbackMime || 'audio/mp4').split(';')[0].trim();
  const contentRange = upstream.headers.get('content-range') || '';
  const contentLen = Number(upstream.headers.get('content-length') || 0);

  let totalBytes = 0;
  let chunkEnd = start + Math.max(0, contentLen - 1);
  const m = contentRange.match(/bytes\s+(\d+)-(\d+)\/(\d+|\*)/i);
  if (m) {
    chunkEnd = Number(m[2]);
    totalBytes = m[3] === '*' ? 0 : Number(m[3]);
  } else if (upstream.status === 200 && contentLen > 0) {
    totalBytes = contentLen;
  }

  const arrBuf = await upstream.arrayBuffer();
  const buf = Buffer.from(arrBuf);
  if (buf.length > 4 * 1024 * 1024) {
    // Safety slice if upstream ignored Range header on a large file
    const sliced = buf.subarray(start, Math.min(buf.length, end + 1));
    res.setHeader('Content-Type', ct);
    res.setHeader('X-Total-Bytes', String(buf.length));
    res.setHeader('X-Chunk-Start', String(start));
    res.setHeader('X-Chunk-End', String(start + sliced.length - 1));
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(sliced);
  }

  res.setHeader('Content-Type', ct);
  res.setHeader('X-Total-Bytes', String(totalBytes || (start + buf.length)));
  res.setHeader('X-Chunk-Start', String(start));
  res.setHeader('X-Chunk-End', String(m ? chunkEnd : (start + buf.length - 1)));
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(buf);
}));

/* Multi-engine verified Range-aware audio proxy (or 302 redirect to VPS music API to bypass Vercel 4.5MB limit) */
api.get('/music/play', asyncHandler(async (req, res) => {
  const rawPlayId = requireQuery(req.query.id || req.query.v, 'id');
  const refresh = req.query.refresh === '1';
  const spPlayId = extractSpotifyTrackId(rawPlayId);
  if (spPlayId) {
    const spTrack = await resolveSpotifyAudio(spPlayId, refresh);
    res.setHeader('Cache-Control', 'no-store');
    return res.redirect(302, spTrack.streamUrl);
  }
  const id = extractVideoId(rawPlayId);
  if (!id) throw new HttpError('ID lagu tidak valid', 400);
  const playDeadlineAt = Date.now() + AUDIO_TOTAL_BUDGET_MS; // F3: batasi juga fase resolve di /music/play

  if (MUSIC_API_KEY) {
    try {
      const track = await resolveExternalAudio(id, refresh, { deadlineAt: playDeadlineAt });
      res.setHeader('Cache-Control', 'no-store');
      return res.redirect(302, track.streamUrl);
    } catch (err) {
      if (LOCAL_AUDIO_FALLBACK_DISABLED) {
        throw err instanceof HttpError ? err : new HttpError(err?.message || 'VPS music API sedang tidak dapat diakses.', 502);
      }
      // VPS 502/down -> otomatis lanjut ke Range-aware local proxy di bawah
    }
  } else if (LOCAL_AUDIO_FALLBACK_DISABLED) {
    throw new HttpError('MUSIC_API_KEY belum diatur dan downloader lokal dinonaktifkan (DISABLE_LOCAL_AUDIO_FALLBACK=1).', 503);
  }

  const range = req.headers.range || '';
  const cacheKey = `mresolved|${id}`;
  const redisKey = `nm:audio:res:${id}`;
  if (refresh) {
    cache.delete(cacheKey);
    redisDel(redisKey);
  }

  let candidate = cache.get(cacheKey);
  if (!candidate && !refresh) {
    const rHit = await redisGetJson(redisKey);
    if (rHit && rHit.url) {
      candidate = rHit;
      cache.set(cacheKey, candidate, AUDIO_RES_L1_MS);
    }
  }

  let upstream = null;
  if (candidate) {
    upstream = await fetchFromCachedCandidate(candidate, range);
    if (!upstream) {
      cache.delete(cacheKey);
      redisDel(redisKey);
      candidate = null;
    }
  }

  if (!upstream) {
    const resolved = await resolveVerifiedAudio(id, range, { deadlineAt: playDeadlineAt });
    candidate = resolved.candidate;
    upstream = resolved.upstream;
    cache.set(cacheKey, candidate, AUDIO_RES_L1_MS);
    redisSetJson(redisKey, candidate, AUDIO_RES_L2_SEC);
  }

  res.status(upstream.status);
  for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const val = upstream.headers.get(h);
    if (val) res.setHeader(h, val);
  }
  if (!res.getHeader('content-type') && candidate.mimeType) {
    res.setHeader('content-type', candidate.mimeType);
  }
  if (!res.getHeader('accept-ranges')) res.setHeader('accept-ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, max-age=1800');

  if (upstream.body) {
    const nodeStream = Readable.fromWeb(upstream.body);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502).end();
      else res.end();
    });
    req.on('close', () => nodeStream.destroy());
    nodeStream.pipe(res);
  } else {
    res.end();
  }
}));

/* ---------- Friends, Mutual Follow, Notes & Real-Time Chat ---------- */
api.get('/friends/ws-token', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu.' });
  const tok = createRealtimeToken(user);
  res.setHeader('Cache-Control', 'no-store');
  if (!tok) return res.json({ success: true, wsUrl: '', token: '', realtime: false });
  res.json({ success: true, ...tok, realtime: true });
}));

api.get('/friends/overview', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu untuk melihat daftar teman.' });
  const data = await getSocialOverview(user);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, ...data });
}));

api.get('/friends/search', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu.' });
  const q = String(req.query.q || '').trim();
  const users = await searchUsersForFollow(user, q);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, users });
}));

api.get('/friends/status/:identifier', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu.' });
  const status = await getRelationStatus(user, req.params.identifier);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, ...status });
}));

api.post('/friends/follow', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu untuk mengikuti pengguna.' });
  const identifier = req.body?.targetKey || req.body?.identifier || '';
  const result = await followUser(user, identifier);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, ...result });
}));

api.post('/friends/unfollow', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu.' });
  const identifier = req.body?.targetKey || req.body?.identifier || '';
  const result = await unfollowUser(user, identifier);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, ...result });
}));

api.get('/friends/messages/:friendKey', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu.' });
  const data = await getMessages(user, decodeURIComponent(req.params.friendKey), {
    limit: req.query.limit,
    before: req.query.before
  });
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, ...data });
}));

api.post('/friends/messages/:friendKey', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu.' });
  const message = await sendMessage(user, decodeURIComponent(req.params.friendKey), req.body || {});
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, message });
}));

api.post('/friends/messages/:friendKey/delete', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu.' });
  const result = await deleteMessages(user, decodeURIComponent(req.params.friendKey), req.body?.messageIds || []);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, ...result });
}));

api.post('/friends/messages/:friendKey/react', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu.' });
  const result = await reactMessage(user, decodeURIComponent(req.params.friendKey), req.body || {});
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, ...result });
}));

api.post('/friends/seen/:friendKey', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu.' });
  const result = await markRoomSeen(user, decodeURIComponent(req.params.friendKey));
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, ...result });
}));

api.post('/friends/note', asyncHandler(async (req, res) => {
  const user = await resolveStatsUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Masuk terlebih dahulu.' });
  const body = req.body || {};
  let cachedLyrics = body.lyrics || null;
  if (body.track && (body.track.id || body.track.t) && !cachedLyrics) {
    try {
      const lyr = await resolveLyricsCached({
        id: body.track.id ? (extractVideoId(String(body.track.id)) || String(body.track.id)) : '',
        title: String(body.track.t || body.track.title || '').trim(),
        artist: String(body.track.a || body.track.artist || '').trim(),
        duration: Number(body.track.d || 0) || 0,
        source: 'auto',
        refresh: false
      });
      if (lyr && lyr.synced && Array.isArray(lyr.lines) && lyr.lines.length) {
        const syncedLines = lyr.lines
          .map((ln) => ({
            ms: Number(ln.timeMs ?? ln.ms ?? ln.startTimeMs ?? ln.time ?? 0) || 0,
            endMs: Number(ln.endMs ?? ln.endTimeMs ?? 0) || 0,
            text: String(ln.text || '').trim(),
            ...(Array.isArray(ln.words) && ln.words.length
              ? {
                  words: ln.words.map((w) => ({
                    text: String(w.text ?? w.t ?? ''),
                    startMs: Number(w.startMs ?? w.ms ?? 0) || 0,
                    endMs: Number(w.endMs ?? w.startMs ?? w.ms ?? 0) || 0
                  }))
                }
              : {})
          }))
          .filter((ln) => ln.text);
        const hasRealTs = syncedLines.some((ln) => ln.ms > 0);
        if (hasRealTs) {
          const startMs = Math.max(0, (Number(body.track.clipStart || 0) || 0) * 1000);
          const clipMs = (Number(body.track.clipDuration || 30) <= 15 ? 15 : 30) * 1000;
          const endMs = startMs + clipMs + 1200;
          let leadIdx = -1;
          for (let i = 0; i < syncedLines.length; i++) {
            if (syncedLines[i].ms <= startMs) leadIdx = i;
            else break;
          }
          const inWin = syncedLines.filter((ln, i) => {
            if (i === leadIdx && startMs - ln.ms <= 10000) return true;
            return ln.ms >= startMs && ln.ms <= endMs;
          });
          if (inWin.length) {
            cachedLyrics = {
              synced: true,
              wordSynced: Boolean(lyr.wordSynced || inWin.some((l) => Array.isArray(l.words) && l.words.length)),
              lines: inWin
            };
          }
        }
      }
    } catch {}
  }
  const result = await setMyNote(user, { ...body, lyrics: cachedLyrics });
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, ...result });
}));

api.get('/', (req, res) => {
  res.json({ success: true, name: 'NeyhraMusic API', health: '/api/health' });
});

api.use((req, res) => {
  res.status(404).json({ success: false, error: 'Endpoint API tidak ditemukan' });
});

app.use('/api', api);

/* ---------- Serve NeyhraMusic Frontend (Clean URLs, no .html) ---------- */
app.use((req, res, next) => {
  if (/^\/(server|node_modules|package(-lock)?\.json|\.git)/i.test(req.path)) {
    return res.status(404).end();
  }
  if (req.method === 'GET' || req.method === 'HEAD') {
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    if (/^\/index\.html$/i.test(req.path)) {
      return res.redirect(301, '/' + qs);
    }
    const cleanMatch = req.path.match(/^\/(cari|artis|playlist|pengaturan|profil|terbaru|embed|statistik|changelog|teman)\.html$/i);
    if (cleanMatch) {
      return res.redirect(301, '/' + cleanMatch[1].toLowerCase() + qs);
    }
  }
  next();
});
app.use(
  '/assets',
  express.static(path.join(ROOT_DIR, 'assets'), { maxAge: '1d' })
);
const HTML_PAGES = new Map([
  ['/', 'index.html'],
  ['/cari', 'cari.html'],
  ['/artis', 'artis.html'],
  ['/playlist', 'playlist.html'],
  ['/pengaturan', 'pengaturan.html'],
  ['/profil', 'profil.html'],
  ['/statistik', 'statistik.html'],
  ['/terbaru', 'terbaru.html'],
  ['/embed', 'embed.html'],
  ['/changelog', 'changelog.html'],
  ['/teman', 'teman.html']
]);

const htmlTemplateCache = new Map();
app.get(Array.from(HTML_PAGES.keys()), (req, res, next) => {
  const fileName = HTML_PAGES.get(req.path.toLowerCase());
  if (!fileName) return next();
  const fullPath = path.join(ROOT_DIR, fileName);
  try {
    let html = htmlTemplateCache.get(fileName);
    if (!html) {
      html = fs.readFileSync(fullPath, 'utf8');
      htmlTemplateCache.set(fileName, html);
    }
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
    const origin = (process.env.APP_URL || (host ? `${proto}://${host}` : 'https://music.neyhraplayground.my.id')).replace(/\/+$/, '');
    if (origin && origin !== 'https://music.neyhraplayground.my.id') {
      html = html.replaceAll('https://music.neyhraplayground.my.id', origin);
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600');
    res.send(html);
  } catch (err) {
    next(err);
  }
});

app.use(express.static(ROOT_DIR, { index: 'index.html', extensions: ['html'] }));

app.use((err, req, res, next) => {
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json({
    success: false,
    error: err.message || 'Terjadi kesalahan pada server'
  });
});

process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err));
process.on('uncaughtException', (err) => console.error('Uncaught exception:', err));

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`NeyhraMusic berjalan di http://localhost:${PORT}`);
  });
}

export default app;
