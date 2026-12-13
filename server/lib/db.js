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

async function getDb() {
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
    following: null,
    history: null,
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
        following: null,
        history: null,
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
  if (patch.following && typeof patch.following === 'object') allowed.following = patch.following;
  if (Array.isArray(patch.history)) allowed.history = patch.history.slice(0, 120);
  if (patch.prefs && typeof patch.prefs === 'object') allowed.prefs = patch.prefs;
  allowed.updatedAt = new Date();

  await db.collection('users').updateOne({ _id: uid }, { $set: allowed }, { upsert: true });
  return { saved: true };
}
