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
        views: vStats.views || Number(p.views || 0),
        viewerCount: vStats.viewers?.length || 0,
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
  return { ...doc, views: vStats.views, viewers: vStats.viewers };
}

export async function publishPublicPlaylist(payload) {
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

  const now = Date.now();
  const col = await getMongoCollection().catch(() => null);

  if (col) {
    const existingDoc = await col.findOne({ _id: id }, { projection: { moderated: 1 } }).catch(() => null);
    if (existingDoc?.moderated) return null;
    await col.updateOne(
      { _id: id },
      {
        $set: {
          id,
          name: name.slice(0, 60),
          desc: String(payload.desc || '').slice(0, 200),
          cover: String(payload.cover || '').slice(0, 250000),
          ownerName: String(payload.ownerName || 'Pengguna Neyhra').slice(0, 40),
          ownerAvatar: String(payload.ownerAvatar || '').slice(0, 250000),
          tracks,
          updatedAt: now
        },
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
  const existing = store[id] || { views: 0, viewers: [], createdAt: now };
  store[id] = {
    ...existing,
    id,
    name: name.slice(0, 60),
    desc: String(payload.desc || '').slice(0, 200),
    cover: String(payload.cover || '').slice(0, 250000),
    ownerName: String(payload.ownerName || 'Pengguna Neyhra').slice(0, 40),
    ownerAvatar: String(payload.ownerAvatar || '').slice(0, 250000),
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
  return recordPlaylistViewRedis(id, viewer);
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
  const profile = {
    handle,
    uid,
    accountId,
    name: name || handle,
    avatar: String(payload.avatar || '').slice(0, 250000),
    bio: String(payload.bio || (isCreator ? 'Kreator & kurator NeyhraMusic' : 'Pendengar NeyhraMusic')).slice(0, 160),
    verified: isCreator,
    following: Array.isArray(payload.following) ? payload.following.slice(0, 40) : [],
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
    if (creatorAlias) {
      await col.updateOne({ _id: 'neyhra' }, { $set: { ...creatorAlias, _id: 'neyhra' } }, { upsert: true }).catch(() => {});
    }
  }

  const map = loadProfilesLocal();
  map[handle] = profile;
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
  const handle = normalizeHandle(rawHandle);
  const rawAccountId = String(rawHandle || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (!handle) return null;

  let prof = null;
  const col = await getProfilesCollection().catch(() => null);
  if (col) {
    prof = await col.findOne({ _id: handle }).catch(() => null);
    if (!prof && rawAccountId.length === 6) {
      prof = await col.findOne({ accountId: rawAccountId }).catch(() => null);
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
    const matched = allPl.find((p) => normalizeHandle(p.ownerName) === handle);
    if (!matched) return null;
    prof = {
      handle,
      name: matched.ownerName,
      avatar: matched.ownerAvatar || '',
      bio: 'Pendengar NeyhraMusic',
      verified: isCreatorAccount({ handle }),
      following: [],
      updatedAt: matched.updatedAt || Date.now()
    };
  }

  const allPlaylists = await listPublicPlaylists('');
  const targetHandle = normalizeHandle(prof.handle || handle);
  const targetNameHandle = normalizeHandle(prof.name || '');
  const playlists = allPlaylists.filter((p) => {
    const ownerH = normalizeHandle(p.ownerName);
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
    profile: { ...prof, verified: isVer },
    playlists
  };
}
