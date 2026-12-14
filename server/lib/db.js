import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';

const ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
export function generateAccountId() {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) out += ID_CHARS[bytes[i] % ID_CHARS.length];
  return out;
}

export function isMongoConfigured() {
  return Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim());
}

export async function getDb() {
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

export async function upsertOAuthUser({ provider, providerId, email, name, avatar }) {
  const uid = `${provider}:${providerId}`;
  const accountId = generateAccountId();
  const fallbackDoc = {
    uid,
    accountId,
    provider,
    email: email || '',
    name: name || 'Pengguna Neyhra',
    avatar: avatar || '',
    playlists: null,
    liked: null,
    likedItems: null,
    following: null,
    history: null,
    taste: null,
    prefs: null
  };
  const db = await getDb();
  if (!db) return fallbackDoc;

  const col = db.collection('users');
  const now = new Date();
  await col.updateOne(
    { _id: uid },
    {
      $set: {
        provider,
        email: email || '',
        lastLoginAt: now,
        updatedAt: now
      },
      $setOnInsert: {
        _id: uid,
        uid,
        accountId,
        name: name || 'Pengguna Neyhra',
        avatar: avatar || '',
        createdAt: now,
        playlists: null,
        liked: null,
        likedItems: null,
        following: null,
        history: null,
        taste: null,
        prefs: null
      }
    },
    { upsert: true }
  );
  const doc = await col.findOne({ _id: uid });
  return doc || fallbackDoc;
}

export async function getUserById(uid) {
  if (!uid) return null;
  const db = await getDb();
  if (!db) return null;
  return db.collection('users').findOne({ _id: uid });
}

export async function syncUserData(uid, patch = {}) {
  if (!uid) return { saved: false };
  const db = await getDb();
  if (!db) return { saved: false, reason: 'mongodb_not_configured' };

  const allowed = {};
  if (typeof patch.name === 'string' && patch.name.trim()) allowed.name = patch.name.trim().slice(0, 60);
  if (typeof patch.avatar === 'string') allowed.avatar = patch.avatar.slice(0, 250000);
  if (Array.isArray(patch.playlists)) allowed.playlists = patch.playlists.slice(0, 60);
  if (patch.liked && typeof patch.liked === 'object') allowed.liked = patch.liked;
  if (patch.likedItems && typeof patch.likedItems === 'object') {
    const cleanItems = {};
    for (const [k, v] of Object.entries(patch.likedItems).slice(0, 500)) {
      if (!k || !v || typeof v !== 'object') continue;
      const t = String(v.t || k).trim().slice(0, 180);
      const a = String(v.a || '').trim().slice(0, 160);
      if (!t) continue;
      cleanItems[String(k).slice(0, 180)] = {
        id: String(v.id || '').slice(0, 80),
        t,
        a: a || 'NeyhraMusic',
        artistId: String(v.artistId || '').slice(0, 120),
        al: String(v.al || '').slice(0, 160),
        d: Number(v.d || 0),
        img: String(v.img || '').slice(0, 500)
      };
    }
    allowed.likedItems = cleanItems;
  }
  if (patch.following && typeof patch.following === 'object') allowed.following = patch.following;
  if (Array.isArray(patch.history)) allowed.history = patch.history.slice(0, 120);
  if (patch.taste && typeof patch.taste === 'object') {
    const rawScores = patch.taste.artistScores && typeof patch.taste.artistScores === 'object' ? patch.taste.artistScores : {};
    const topEntries = Object.entries(rawScores)
      .filter(([k, v]) => k && Number.isFinite(Number(v)) && Number(v) > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 80);
    const artistScores = Object.fromEntries(topEntries.map(([k, v]) => [String(k).slice(0, 120), Number(v)]));
    const rawIds = patch.taste.artistIds && typeof patch.taste.artistIds === 'object' ? patch.taste.artistIds : {};
    const artistIds = {};
    for (const [k] of topEntries) {
      if (rawIds[k]) artistIds[k] = String(rawIds[k]).slice(0, 120);
    }
    const recent = Array.isArray(patch.taste.recent)
      ? patch.taste.recent
          .filter((r) => r && r.id && r.t)
          .slice(0, 20)
          .map((r) => ({
            id: String(r.id).slice(0, 80),
            t: String(r.t).slice(0, 160),
            a: String(r.a || '').slice(0, 160),
            artistId: String(r.artistId || '').slice(0, 120),
            al: String(r.al || '').slice(0, 160),
            d: Number(r.d || 0),
            img: String(r.img || '').slice(0, 500)
          }))
      : [];
    allowed.taste = { artistScores, artistIds, recent };
  }
  if (patch.prefs && typeof patch.prefs === 'object') allowed.prefs = patch.prefs;
  allowed.updatedAt = new Date();

  await db.collection('users').updateOne({ _id: uid }, { $set: allowed }, { upsert: true });
  return { saved: true };
}


export function normalizeTrackTitle(t = '') {
  return String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function upsertTracksCatalog(tracks = []) {
  if (!Array.isArray(tracks) || !tracks.length) return { saved: 0 };
  const db = await getDb();
  if (!db) return { saved: 0 };
  const now = new Date();
  const ops = [];
  for (const raw of tracks.slice(0, 100)) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id || '').trim().slice(0, 80);
    const t = String(raw.t || raw.title || '').trim().slice(0, 180);
    const a = String(raw.a || raw.artist || '').trim().slice(0, 160);
    const img = String(raw.img || '').trim().slice(0, 500);
    if (!id || !t || !a || a === 'NeyhraMusic') continue;
    const normTitle = normalizeTrackTitle(t);
    ops.push({
      updateOne: {
        filter: { _id: id },
        update: {
          $set: {
            id,
            t,
            normTitle,
            a,
            artistId: String(raw.artistId || '').slice(0, 120),
            al: String(raw.al || '').slice(0, 160),
            albumId: String(raw.albumId || '').slice(0, 120),
            d: Number(raw.d || 0),
            e: raw.e ? 1 : 0,
            img,
            updatedAt: now
          },
          $setOnInsert: { createdAt: now }
        },
        upsert: true
      }
    });
  }
  if (!ops.length) return { saved: 0 };
  try {
    await db.collection('tracks').bulkWrite(ops, { ordered: false });
    return { saved: ops.length };
  } catch (err) {
    return { saved: 0 };
  }
}

export async function findTracksInDb({ ids = [], titles = [] } = {}) {
  const db = await getDb();
  if (!db) return [];
  const cleanIds = [...new Set((ids || []).map((x) => String(x || '').trim()).filter(Boolean))].slice(0, 60);
  const cleanTitles = [...new Set((titles || []).map(normalizeTrackTitle).filter(Boolean))].slice(0, 60);
  if (!cleanIds.length && !cleanTitles.length) return [];
  const or = [];
  if (cleanIds.length) or.push({ _id: { $in: cleanIds } });
  if (cleanTitles.length) or.push({ normTitle: { $in: cleanTitles } });
  try {
    return await db.collection('tracks').find({ $or: or }).limit(120).toArray();
  } catch {
    return [];
  }
}
