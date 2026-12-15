import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';
import { isMongoConfigured } from './db.js';
import { recordPlaylistViewRedis, getPlaylistViewsRedis } from './redis.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const LOCAL_FILE = path.join(DATA_DIR, 'public-playlists.json');

let memoryStore = null;

async function getMongoDb() {
  if (!isMongoConfigured()) return null;
  if (!globalThis.__nmMongoPromise) {
    const client = new MongoClient(process.env.MONGODB_URI.trim(), {
      maxPoolSize: 8,
      serverSelectionTimeoutMS: 6000
    });
    globalThis.__nmMongoPromise = client.connect().catch((err) => {
      globalThis.__nmMongoPromise = null;
      throw err;
    });
  }
  const client = await globalThis.__nmMongoPromise;
  const dbName = (process.env.MONGODB_DB || 'neyhramusic').trim();
  return client.db(dbName);
}

async function getMongoCollection() {
  const db = await getMongoDb();
  return db ? db.collection('public_playlists') : null;
}

async function getProfilesCollection() {
  const db = await getMongoDb();
  return db ? db.collection('public_profiles') : null;
}

function loadLocalStore() {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(LOCAL_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        memoryStore = parsed;
        return memoryStore;
      }
    }
  } catch (e) {}
  memoryStore = {};
  return memoryStore;
}

function saveLocalStore(store) {
  memoryStore = store;
  if (process.env.VERCEL) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(LOCAL_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch (e) {}
}

function mergeViewersList(primary = [], secondary = []) {
  const byKey = new Map();
  for (const list of [primary, secondary]) {
    if (!Array.isArray(list)) continue;
    for (const v of list) {
      if (!v || !v.name) continue;
      const k = String(v.key || v.name.toLowerCase()).trim();
      const prev = byKey.get(k);
      if (!prev || Number(v.viewedAt || 0) >= Number(prev.viewedAt || 0)) {
        byKey.set(k, v);
      }
    }
  }
  return Array.from(byKey.values())
    .sort((a, b) => Number(b.viewedAt || 0) - Number(a.viewedAt || 0))
    .slice(0, 50);
}

export async function listPublicPlaylists(q = '') {
  const query = String(q || '').trim().toLowerCase();
  const col = await getMongoCollection().catch(() => null);
  let items = [];

  if (col) {
    const baseFilter = { moderated: { $ne: true } };
    const filter = query
      ? {
          ...baseFilter,
          $or: [
            { name: { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
            { ownerName: { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
            { desc: { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }
          ]
        }
      : baseFilter;
    items = await col.find(filter).sort({ updatedAt: -1 }).limit(40).toArray();
  } else {
    const store = loadLocalStore();
    items = Object.values(store).filter((p) => p && !p.moderated).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (query) {
      items = items.filter(
        (p) =>
          (p.name || '').toLowerCase().includes(query) ||
          (p.ownerName || '').toLowerCase().includes(query) ||
          (p.desc || '').toLowerCase().includes(query)
      );
    }
    items = items.slice(0, 40);
  }

  return Promise.all(
    items.map(async (p) => {
      const id = p.id || p._id;
      const vStats = await getPlaylistViewsRedis(id).catch(() => ({ views: 0, viewers: [] }));
      return {
        id,
        name: p.name || 'Playlist',
        desc: p.desc || '',
        cover: p.cover || '',
        ownerName: p.ownerName || 'Pengguna Neyhra',
        ownerAvatar: p.ownerAvatar || '',
        trackCount: Array.isArray(p.tracks) ? p.tracks.length : 0,
        previewImg: p.cover || (Array.isArray(p.tracks) ? p.tracks.find((t) => t?.img)?.img || '' : ''),
        views: Math.max(Number(p.views || 0), Number(vStats.views || 0)),
        viewerCount: mergeViewersList(p.viewers, vStats.viewers).length,
        updatedAt: p.updatedAt || 0
      };
    })
  );
}

export async function getPublicPlaylist(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;
  const col = await getMongoCollection().catch(() => null);
  const doc = col ? await col.findOne({ _id: cleanId }) : loadLocalStore()[cleanId] || null;
  if (!doc || doc.moderated) return null;
  const vStats = await getPlaylistViewsRedis(cleanId).catch(() => ({ views: 0, viewers: [] }));
  const mergedViews = Math.max(Number(doc.views || 0), Number(vStats.views || 0));
  const mergedViewers = mergeViewersList(doc.viewers, vStats.viewers);
  return { ...doc, views: mergedViews, viewers: mergedViewers };
}

function isSamePlaylistOwner(existing, incoming, caller = {}) {
  if (!existing) return true;
  if (isCreatorAccount({ uid: caller.uid, accountId: caller.accountId || incoming.ownerAccountId, handle: caller.handle || incoming.ownerHandle || incoming.ownerName })) {
    return true;
  }
  const exAcc = String(existing.ownerAccountId || '').trim().toLowerCase();
  const inAcc = String(caller.accountId || incoming.ownerAccountId || '').trim().toLowerCase();
  if (exAcc) {
    return Boolean(inAcc && exAcc === inAcc);
  }
  const exHandle = normalizeHandle(existing.ownerHandle || existing.ownerName || '');
  const inHandle = normalizeHandle(caller.handle || incoming.ownerHandle || incoming.ownerName || '');
  if (exHandle && exHandle !== 'penggunaneyhra') {
    return Boolean(inHandle && exHandle === inHandle);
  }
  return true;
}

export async function publishPublicPlaylist(payload, caller = {}) {
  const id = String(payload?.id || '').trim();
  const name = String(payload?.name || '').trim();
  if (!id || !name) return null;

  const tracks = Array.isArray(payload.tracks)
    ? payload.tracks.slice(0, 300).map((t) => ({
        id: String(t?.id || ''),
        t: String(t?.t || ''),
        a: String(t?.a || 'NeyhraMusic'),
        artistId: String(t?.artistId || ''),
        d: Number(t?.d || 0),
        img: String(t?.img || '')
      }))
    : [];

  const ownerAccountId = String(caller.accountId || payload.ownerAccountId || '').trim().slice(0, 80);
  const ownerHandle = normalizeHandle(caller.handle || payload.ownerHandle || payload.ownerName || '');
  const now = Date.now();
  const col = await getMongoCollection().catch(() => null);

  if (col) {
    const existingDoc = await col.findOne(
      { _id: id },
      { projection: { moderated: 1, ownerAccountId: 1, ownerHandle: 1, ownerName: 1 } }
    ).catch(() => null);
    if (existingDoc?.moderated) return null;
    if (existingDoc && !isSamePlaylistOwner(existingDoc, payload, caller)) {
      return { forbidden: true };
    }
    const setFields = {
      id,
      name: name.slice(0, 60),
      desc: String(payload.desc || '').slice(0, 200),
      cover: String(payload.cover || '').slice(0, 250000),
      ownerName: String(payload.ownerName || 'Pengguna Neyhra').slice(0, 40),
      ownerAvatar: String(payload.ownerAvatar || '').slice(0, 250000),
      tracks,
      updatedAt: now
    };
    if (!existingDoc?.ownerAccountId && ownerAccountId) setFields.ownerAccountId = ownerAccountId;
    if (!existingDoc?.ownerHandle && ownerHandle) setFields.ownerHandle = ownerHandle;
    await col.updateOne(
      { _id: id },
      {
        $set: setFields,
        $setOnInsert: {
          _id: id,
          views: 0,
          viewers: [],
          createdAt: now
        }
      },
      { upsert: true }
    );
    return col.findOne({ _id: id });
  }

  const store = loadLocalStore();
  if (store[id]?.moderated) return null;
  if (store[id] && !isSamePlaylistOwner(store[id], payload, caller)) {
    return { forbidden: true };
  }
  const existing = store[id] || { views: 0, viewers: [], createdAt: now };
  store[id] = {
    ...existing,
    id,
    name: name.slice(0, 60),
    desc: String(payload.desc || '').slice(0, 200),
    cover: String(payload.cover || '').slice(0, 250000),
    ownerName: String(payload.ownerName || 'Pengguna Neyhra').slice(0, 40),
    ownerAvatar: String(payload.ownerAvatar || '').slice(0, 250000),
    ownerAccountId: existing.ownerAccountId || ownerAccountId,
    ownerHandle: existing.ownerHandle || ownerHandle,
    tracks,
    updatedAt: now
  };
  saveLocalStore(store);
  return store[id];
}

export async function unpublishPublicPlaylist(id, { moderated = false, deletedBy = '' } = {}) {
  const cleanId = String(id || '').trim();
  if (!cleanId) return;
  const col = await getMongoCollection().catch(() => null);
  if (moderated) {
    const tombstone = {
      _id: cleanId,
      id: cleanId,
      moderated: true,
      deletedAt: Date.now(),
      deletedBy: String(deletedBy || 'creator').slice(0, 60)
    };
    if (col) {
      await col.replaceOne({ _id: cleanId }, tombstone, { upsert: true });
    }
    const store = loadLocalStore();
    store[cleanId] = tombstone;
    saveLocalStore(store);
    return;
  }
  if (col) {
    await col.deleteOne({ _id: cleanId });
    return;
  }
  const store = loadLocalStore();
  if (store[cleanId]) {
    delete store[cleanId];
    saveLocalStore(store);
  }
}

export async function recordPlaylistViewer(id, viewer = {}) {
  const cleanId = String(id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  if (!cleanId) return { views: 0, viewers: [], backend: 'memory' };
  const viewerName = String(viewer.name || 'Tamu').trim().slice(0, 40) || 'Tamu';
  const viewerAvatar = String(viewer.avatar || '').slice(0, 120000);
  const viewerKey = String(viewer.key || viewerName.toLowerCase()).replace(/[^A-Za-z0-9_:@.-]/g, '').slice(0, 64);
  const entry = { key: viewerKey, name: viewerName, avatar: viewerAvatar, viewedAt: Date.now() };

  // Simpan permanen di MongoDB agar jumlah pengunjung TIDAK pernah reset saat deploy/cold-start
  const [col, redisStats] = await Promise.all([
    getMongoCollection().catch(() => null),
    recordPlaylistViewRedis(cleanId, viewer).catch(() => ({ views: 0, viewers: [] }))
  ]);

  if (col) {
    try {
      const doc = await col.findOne({ _id: cleanId }, { projection: { views: 1, viewers: 1 } });
      if (doc) {
        const nextViews = Math.max(Number(doc.views || 0) + 1, Number(redisStats.views || 0));
        const nextViewers = mergeViewersList([entry], mergeViewersList(doc.viewers, redisStats.viewers));
        await col.updateOne(
          { _id: cleanId },
          { $set: { views: nextViews, viewers: nextViewers } }
        );
        return { views: nextViews, viewers: nextViewers, backend: 'mongodb' };
      }
    } catch {}
  }

  return redisStats;
}


/* ---------- Public Viewable User Profiles (with Verified Badge from .env) ---------- */
const PROFILES_FILE = path.join(DATA_DIR, 'public-profiles.json');
let profileMemory = null;

function getCreatorSets() {
  const envHandles = String(process.env.CREATOR_HANDLES || 'neyhra')
    .split(',')
    .map((s) => normalizeHandle(s))
    .filter(Boolean);
  const envIds = String(process.env.CREATOR_USER_IDS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return {
    handles: new Set(['neyhra', 'nanda', 'nandaluxu1', ...envHandles]),
    ids: new Set(envIds)
  };
}

export function isCreatorAccount({ handle = '', uid = '', accountId = '' } = {}) {
  const sets = getCreatorSets();
  const h = normalizeHandle(handle);
  const u = String(uid || '').trim().toLowerCase();
  const aid = String(accountId || '').trim().toLowerCase();
  return Boolean((h && sets.handles.has(h)) || (u && sets.ids.has(u)) || (aid && sets.ids.has(aid)));
}

function normalizeHandle(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 32);
}

function defaultNeyhraProfile() {
  return {
    handle: 'neyhra',
    name: 'Neyhra',
    avatar: '/assets/logo.png',
    bio: 'Kreator & kurator NeyhraMusic',
    verified: true,
    following: [],
    updatedAt: Date.now()
  };
}

function loadProfilesLocal() {
  if (profileMemory) return profileMemory;
  try {
    if (fs.existsSync(PROFILES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PROFILES_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        profileMemory = parsed;
        if (!profileMemory.neyhra) profileMemory.neyhra = defaultNeyhraProfile();
        return profileMemory;
      }
    }
  } catch (e) {}
  profileMemory = { neyhra: defaultNeyhraProfile() };
  return profileMemory;
}

function saveProfilesLocal(map) {
  profileMemory = map;
  if (process.env.VERCEL) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(PROFILES_FILE, JSON.stringify(map, null, 2), 'utf8');
  } catch (e) {}
}

export async function upsertPublicProfile(payload = {}) {
  const name = String(payload.name || '').trim().slice(0, 40);
  const handle = normalizeHandle(payload.handle || name);
  const uid = String(payload.uid || '').trim();
  const accountId = String(payload.accountId || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (!handle) return null;

  const isCreator = isCreatorAccount({ handle, uid, accountId });
  const hasPublicStats = typeof payload.publicStats === 'boolean';
  const profile = {
    handle,
    uid,
    accountId,
    name: name || handle,
    avatar: String(payload.avatar || '').slice(0, 250000),
    bio: String(payload.bio || (isCreator ? 'Kreator & kurator NeyhraMusic' : 'Pendengar NeyhraMusic')).slice(0, 160),
    verified: isCreator,
    following: Array.isArray(payload.following) ? payload.following.slice(0, 40) : [],
    ...(hasPublicStats ? { publicStats: payload.publicStats } : {}),
    updatedAt: Date.now()
  };

  const creatorAlias = isCreator
    ? {
        ...defaultNeyhraProfile(),
        handle: 'neyhra',
        uid: profile.uid,
        accountId: profile.accountId,
        name: profile.name || 'Neyhra',
        avatar: profile.avatar || '/assets/logo.png',
        bio: profile.bio || 'Kreator & kurator NeyhraMusic',
        following: profile.following,
        verified: true,
        updatedAt: Date.now()
      }
    : null;

  const col = await getProfilesCollection().catch(() => null);
  if (col) {
    await col.updateOne({ _id: handle }, { $set: { ...profile, _id: handle } }, { upsert: true }).catch(() => {});
    // Keep any previous handle docs for the same account in sync so old links/lookups never show stale name/avatar
    const sameUserOr = [];
    if (uid) sameUserOr.push({ uid });
    if (accountId) sameUserOr.push({ accountId });
    if (sameUserOr.length) {
      await col
        .updateMany(
          { $or: sameUserOr, _id: { $ne: handle } },
          {
            $set: {
              name: profile.name,
              avatar: profile.avatar,
              bio: profile.bio,
              verified: profile.verified,
              ...(hasPublicStats ? { publicStats: profile.publicStats } : {}),
              updatedAt: profile.updatedAt
            }
          }
        )
        .catch(() => {});
    }
    if (creatorAlias) {
      await col.updateOne({ _id: 'neyhra' }, { $set: { ...creatorAlias, _id: 'neyhra' } }, { upsert: true }).catch(() => {});
    }
  }

  const map = loadProfilesLocal();
  for (const [k, existingProf] of Object.entries(map)) {
    if (!existingProf || k === handle) continue;
    if ((uid && existingProf.uid === uid) || (accountId && existingProf.accountId === accountId)) {
      map[k] = {
        ...existingProf,
        name: profile.name,
        avatar: profile.avatar,
        bio: profile.bio,
        verified: profile.verified,
        ...(hasPublicStats ? { publicStats: profile.publicStats } : {}),
        updatedAt: profile.updatedAt
      };
    }
  }
  map[handle] = { publicStats: map[handle]?.publicStats !== false, ...profile };
  if (creatorAlias) {
    map.neyhra = {
      ...defaultNeyhraProfile(),
      ...map.neyhra,
      ...creatorAlias,
      following: profile.following.length ? profile.following : map.neyhra?.following || []
    };
  }
  saveProfilesLocal(map);
  return profile;
}

export async function getPublicProfile(rawHandle) {
  const rawStr = String(rawHandle || '').trim();
  const handle = normalizeHandle(rawStr);
  const rawAccountId = rawStr.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (!handle && rawAccountId.length !== 6) return null;

  let prof = null;
  const db = await getMongoDb().catch(() => null);
  const col = db ? db.collection('public_profiles') : null;
  if (col) {
    const orQuery = [];
    if (handle) orQuery.push({ _id: handle }, { handle });
    if (rawAccountId.length === 6) orQuery.push({ accountId: rawAccountId });
    if (rawStr) orQuery.push({ uid: rawStr });
    if (orQuery.length) {
      prof = await col.findOne({ $or: orQuery }, { sort: { updatedAt: -1 } }).catch(() => null);
    }
  }

  // Fallback to users & listening_stats collections (e.g. leaderboard users who haven't visited /profil yet)
  if (!prof && db) {
    const userOr = [];
    if (rawAccountId.length === 6) userOr.push({ accountId: rawAccountId });
    if (rawStr) userOr.push({ _id: rawStr }, { uid: rawStr });
    const userDoc = userOr.length
      ? await db.collection('users').findOne({ $or: userOr }).catch(() => null)
      : null;

    const statsOr = [];
    if (userDoc?.uid || userDoc?._id) {
      const uKey = String(userDoc.uid || userDoc._id);
      statsOr.push({ _id: uKey }, { userKey: uKey });
    }
    if (rawAccountId.length === 6) {
      statsOr.push({ accountId: rawAccountId }, { _id: `acct:${rawAccountId}` });
    }
    if (rawStr) statsOr.push({ _id: rawStr }, { userKey: rawStr });
    if (handle) statsOr.push({ handle });
    const statsDoc = statsOr.length
      ? await db.collection('listening_stats').findOne({ $or: statsOr }, { sort: { totalSeconds: -1 } }).catch(() => null)
      : null;

    // If we resolved a uid from users/listening_stats, check public_profiles by uid too
    const resolvedUid = String(userDoc?.uid || userDoc?._id || (statsDoc?._id && !String(statsDoc._id).startsWith('acct:') ? statsDoc._id : '') || '').trim();
    if (resolvedUid && col) {
      prof = await col.findOne({ uid: resolvedUid }, { sort: { updatedAt: -1 } }).catch(() => null);
    }

    if (!prof && (userDoc || statsDoc)) {
      const resolvedAid = String(userDoc?.accountId || statsDoc?.accountId || (rawAccountId.length === 6 ? rawAccountId : '')).trim().toUpperCase();
      const resolvedName = String(userDoc?.name || statsDoc?.name || 'Pengguna Neyhra').trim().slice(0, 40);
      const resolvedHandle = normalizeHandle(statsDoc?.handle || resolvedName || resolvedAid || handle);
      const resolvedAvatar = typeof userDoc?.avatar === 'string' && userDoc.avatar
        ? userDoc.avatar
        : (typeof statsDoc?.avatar === 'string' ? statsDoc.avatar : '');
      const rawFollowing = userDoc?.following && typeof userDoc.following === 'object'
        ? (Array.isArray(userDoc.following) ? userDoc.following : Object.values(userDoc.following))
        : [];
      const following = rawFollowing
        .filter((f) => f && typeof f === 'object' && f.name)
        .slice(0, 40)
        .map((f) => ({ id: f.id || '', name: f.name, img: f.img || '' }));

      prof = {
        handle: resolvedHandle || handle,
        uid: resolvedUid,
        accountId: resolvedAid,
        name: resolvedName,
        avatar: resolvedAvatar,
        bio: isCreatorAccount({ handle: resolvedHandle, uid: resolvedUid, accountId: resolvedAid })
          ? 'Kreator & kurator NeyhraMusic'
          : 'Pendengar NeyhraMusic',
        verified: Boolean(statsDoc?.verified || isCreatorAccount({ handle: resolvedHandle, uid: resolvedUid, accountId: resolvedAid })),
        following,
        publicStats: statsDoc?.publicStats !== false,
        updatedAt: Date.now()
      };
    }
  }

  if (!prof) {
    const map = loadProfilesLocal();
    prof = map[handle] || (rawAccountId.length === 6 ? Object.values(map).find((p) => p?.accountId === rawAccountId) : null);
  }
  if (!prof && handle === 'neyhra') {
    prof = defaultNeyhraProfile();
  }
  if (!prof) {
    const allPl = await listPublicPlaylists('');
    const matched = allPl.find(
      (p) =>
        normalizeHandle(p.ownerName) === handle ||
        (rawAccountId.length === 6 && String(p.ownerAccountId || '').toUpperCase() === rawAccountId)
    );
    if (!matched) return null;
    prof = {
      handle: normalizeHandle(matched.ownerName) || handle,
      accountId: String(matched.ownerAccountId || '').toUpperCase(),
      name: matched.ownerName,
      avatar: matched.ownerAvatar || '',
      bio: 'Pendengar NeyhraMusic',
      verified: isCreatorAccount({ handle, accountId: matched.ownerAccountId }),
      following: [],
      updatedAt: matched.updatedAt || Date.now()
    };
  }

  const allPlaylists = await listPublicPlaylists('');
  const targetHandle = normalizeHandle(prof.handle || handle);
  const targetNameHandle = normalizeHandle(prof.name || '');
  const targetAid = String(prof.accountId || '').trim().toUpperCase();
  const playlists = allPlaylists.filter((p) => {
    const ownerH = normalizeHandle(p.ownerName);
    const ownerAid = String(p.ownerAccountId || '').trim().toUpperCase();
    if (targetAid && ownerAid && ownerAid === targetAid) return true;
    if (handle === 'neyhra') {
      return isCreatorAccount({ handle: ownerH }) || ownerH === targetHandle || (targetNameHandle && ownerH === targetNameHandle) || ownerH === 'penggunaneyhra';
    }
    return ownerH === targetHandle || (targetNameHandle && ownerH === targetNameHandle);
  });

  const isVer = Boolean(
    prof.verified ||
      isCreatorAccount({ handle: prof.handle || handle, uid: prof.uid, accountId: prof.accountId })
  );

  return {
    profile: { ...prof, verified: isVer, publicStats: prof.publicStats !== false },
    playlists
  };
}

export async function syncOwnerProfileInPublicPlaylists({ accountId = '', oldHandle = '', handle = '', name = '', avatar } = {}) {
  const cleanAid = String(accountId || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const cleanName = String(name || '').trim().slice(0, 40);
  const cleanHandle = normalizeHandle(handle || cleanName);
  const cleanOldHandle = normalizeHandle(oldHandle || '');
  if (!cleanName && typeof avatar !== 'string') return { updated: 0 };
  if (!cleanAid && !cleanOldHandle && !cleanHandle) return { updated: 0 };

  const setFields = {};
  if (cleanName) setFields.ownerName = cleanName;
  if (cleanHandle) setFields.ownerHandle = cleanHandle;
  if (typeof avatar === 'string') setFields.ownerAvatar = avatar.slice(0, 250000);

  let updated = 0;
  const col = await getMongoCollection().catch(() => null);
  if (col) {
    const or = [];
    if (cleanAid) {
      or.push({ ownerAccountId: cleanAid });
      or.push({ ownerAccountId: cleanAid.toLowerCase() });
    }
    if (!cleanAid && cleanOldHandle && cleanOldHandle !== 'penggunaneyhra') {
      or.push({ ownerHandle: cleanOldHandle });
    }
    if (or.length) {
      const res = await col.updateMany({ $or: or, moderated: { $ne: true } }, { $set: setFields }).catch(() => null);
      if (res?.modifiedCount) updated = res.modifiedCount;
    }
  }

  const store = loadLocalStore();
  let localChanged = false;
  for (const [k, pl] of Object.entries(store)) {
    if (!pl || pl.moderated) continue;
    const plAid = String(pl.ownerAccountId || '').trim().toUpperCase();
    const plH = normalizeHandle(pl.ownerHandle || pl.ownerName || '');
    const matchByAid = cleanAid && plAid === cleanAid;
    const matchByHandle = !cleanAid && cleanOldHandle && cleanOldHandle !== 'penggunaneyhra' && plH === cleanOldHandle;
    if (matchByAid || matchByHandle) {
      store[k] = { ...pl, ...setFields };
      localChanged = true;
      updated++;
    }
  }
  if (localChanged) saveLocalStore(store);
  return { updated };
}
