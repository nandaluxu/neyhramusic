import crypto from 'node:crypto';
import { getDb } from './db.js';
import { isCreatorAccount } from './public-playlists.js';

const FOLLOWS_COL = 'user_follows';
const MESSAGES_COL = 'friend_messages';
const NOTES_COL = 'friend_notes';
const PROFILES_COL = 'public_profiles';
const USERS_COL = 'users';
const STATS_COL = 'listening_stats';

const NOTE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_MSG_TEXT = 1000;
const MAX_NOTE_TEXT = 60;

// In-memory fallback for local dev without MongoDB
const memFollows = new Map(); // `${follower}|${target}` -> { followerKey, targetKey, createdAt }
const memMessages = [];
const memNotes = new Map(); // userKey -> { userKey, text, track, updatedAt, expiresAt }
let indexesReady = false;

function getMusicApiConfig() {
  const key = String(process.env.MUSIC_API_KEY || '').trim();
  const base = String(process.env.MUSIC_API_BASE || 'https://api.neyhraplayground.my.id')
    .trim()
    .replace(/\/+$/, '');
  if (!key || !base) return null;
  return { base, key };
}

function toWsBase(httpBase) {
  if (/^https:\/\//i.test(httpBase)) return httpBase.replace(/^https:\/\//i, 'wss://');
  if (/^http:\/\//i.test(httpBase)) return httpBase.replace(/^http:\/\//i, 'ws://');
  return `wss://${httpBase}`;
}

/**
 * Canonical userKey matches resolveStatsUser(req) in server/index.js:
 * - OAuth users: raw uid string (e.g. "google:123456"), NEVER prefixed with "uid:"
 * - Local account users: "acct:XXXXXX" (uppercase 6-char accountId)
 */
export function normalizeUserKey(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('uid:')) return s.slice(4).trim();
  if (s.startsWith('acct:')) return `acct:${s.slice(5).trim().toUpperCase()}`;
  return s;
}

function getAliasesForKey(rawKey, accountId = '') {
  const canon = normalizeUserKey(rawKey);
  const set = new Set();
  if (canon) {
    set.add(canon);
    // Include legacy "uid:" form so previously saved follows match automatically
    if (!canon.startsWith('acct:') && !canon.startsWith('handle:')) {
      set.add(`uid:${canon}`);
    }
  }
  const acct = String(accountId || '').trim().toUpperCase();
  if (/^[A-Z0-9]{6}$/.test(acct)) {
    set.add(`acct:${acct}`);
  }
  return Array.from(set);
}

export function createRealtimeToken(user) {
  const cfg = getMusicApiConfig();
  const canonKey = normalizeUserKey(user?.userKey);
  if (!cfg || !canonKey) return null;
  const payload = {
    userKey: canonKey,
    name: String(user.name || '').slice(0, 60),
    handle: String(user.handle || '').slice(0, 60),
    exp: Date.now() + 6 * 60 * 60 * 1000
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', cfg.key).update(payloadB64).digest('base64url');
  return {
    wsUrl: `${toWsBase(cfg.base)}/ws/social`,
    token: `${payloadB64}.${sig}`
  };
}

export async function emitRealtimeEvent(targets = [], event = {}) {
  const cfg = getMusicApiConfig();
  const normTargets = Array.from(new Set(targets.map((t) => normalizeUserKey(t)).filter(Boolean)));
  if (!cfg || !normTargets.length) return false;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2200);
    await fetch(`${cfg.base}/api/social/emit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-music-api-key': cfg.key
      },
      body: JSON.stringify({ targets: normTargets, event }),
      signal: ctrl.signal
    });
    clearTimeout(timer);
    return true;
  } catch {
    return false;
  }
}

export async function fetchRealtimePresence(userKeys = []) {
  const cfg = getMusicApiConfig();
  const normKeys = Array.from(new Set(userKeys.map((k) => normalizeUserKey(k)).filter(Boolean)));
  if (!cfg || !normKeys.length) return {};
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2200);
    const res = await fetch(`${cfg.base}/api/social/presence`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-music-api-key': cfg.key
      },
      body: JSON.stringify({ userKeys: normKeys }),
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!res.ok) return {};
    const data = await res.json();
    return data && data.presence && typeof data.presence === 'object' ? data.presence : {};
  } catch {
    return {};
  }
}

async function ensureIndexes(db) {
  if (indexesReady || !db) return;
  indexesReady = true;
  try {
    await Promise.all([
      db.collection(FOLLOWS_COL).createIndex({ followerKey: 1, targetKey: 1 }, { unique: true }),
      db.collection(FOLLOWS_COL).createIndex({ targetKey: 1, followerKey: 1 }),
      db.collection(MESSAGES_COL).createIndex({ roomId: 1, createdAt: -1 }),
      db.collection(MESSAGES_COL).createIndex({ toKey: 1, seenAt: 1 }),
      db.collection(NOTES_COL).createIndex({ userKey: 1 }, { unique: true })
    ]);
  } catch {}
}

export function makeRoomId(a, b) {
  return [normalizeUserKey(a), normalizeUserKey(b)].sort().join('__');
}

function sanitizeTrack(track) {
  if (!track || typeof track !== 'object') return null;
  const title = String(track.t || track.title || '').trim().slice(0, 140);
  if (!title) return null;
  const dur = Math.max(0, Number(track.d || track.duration || 0) || 0);
  const reqClip = Number(track.clipDuration || 30) <= 15 ? 15 : 30;
  const clipDuration = dur > 0 ? Math.min(reqClip, dur) : reqClip;
  const rawStart = Number(track.clipStart || 0) || 0;
  const maxStart = dur > clipDuration ? Math.max(0, dur - clipDuration) : 0;
  const clipStart = Math.max(0, Math.min(maxStart || rawStart, Math.round(rawStart)));
  return {
    id: String(track.id || '').trim().slice(0, 40),
    t: title,
    a: String(track.a || track.artist || '').trim().slice(0, 140),
    img: String(track.img || '').trim().slice(0, 500),
    d: dur,
    clipStart,
    clipDuration
  };
}

function sanitizeNoteLyrics(lyrics) {
  if (!lyrics || typeof lyrics !== 'object' || !lyrics.synced || !Array.isArray(lyrics.lines) || !lyrics.lines.length) {
    return null;
  }
  const lines = lyrics.lines
    .slice(0, 60)
    .map((ln) => {
      const text = String(ln?.text || '').trim().slice(0, 220);
      if (!text) return null;
      const ms = Number(ln?.timeMs ?? ln?.ms ?? ln?.startTimeMs ?? ln?.time ?? 0) || 0;
      const endMs = Number(ln?.endMs ?? ln?.endTimeMs ?? 0) || 0;
      const out = { ms, text };
      if (endMs > ms) out.endMs = endMs;
      if (Array.isArray(ln?.words) && ln.words.length) {
        const words = ln.words
          .slice(0, 40)
          .map((w) => {
            const wt = String(w?.text ?? w?.t ?? '');
            if (!wt) return null;
            const s = Number(w?.startMs ?? w?.ms ?? 0) || 0;
            const e = Number(w?.endMs ?? s) || s;
            return { text: wt.slice(0, 50), startMs: s, endMs: e };
          })
          .filter(Boolean);
        if (words.length) out.words = words;
      }
      return out;
    })
    .filter(Boolean);
  if (!lines.length) return null;
  const hasRealTimestamps = lines.some((l) => l.ms > 0);
  if (!hasRealTimestamps) return null;
  const wordSynced = Boolean(lyrics.wordSynced || lines.some((l) => Array.isArray(l.words) && l.words.length > 0));
  return {
    synced: true,
    wordSynced,
    lines
  };
}

function warmMusicApiAudioCache(trackId) {
  const cfg = getMusicApiConfig();
  const id = String(trackId || '').trim();
  if (!cfg || !id) return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  fetch(`${cfg.base}/api/audio?id=${encodeURIComponent(id)}`, {
    headers: { 'x-music-api-key': cfg.key },
    signal: ctrl.signal
  })
    .catch(() => {})
    .finally(() => clearTimeout(timer));
}

function sanitizeReply(replyTo) {
  if (!replyTo || typeof replyTo !== 'object') return null;
  const id = String(replyTo.id || '').trim().slice(0, 64);
  if (!id) return null;
  return {
    id,
    fromKey: normalizeUserKey(replyTo.fromKey || '').slice(0, 80),
    fromName: String(replyTo.fromName || '').trim().slice(0, 60),
    text: String(replyTo.text || '').trim().slice(0, 140),
    trackTitle: String(replyTo.trackTitle || '').trim().slice(0, 120)
  };
}

function toUserKeyFromDoc(doc) {
  if (!doc) return '';
  if (doc.uid) return normalizeUserKey(doc.uid);
  if (doc.userKey) return normalizeUserKey(doc.userKey);
  if (doc.accountId) return `acct:${String(doc.accountId).toUpperCase()}`;
  if (doc.handle) return `handle:${String(doc.handle).toLowerCase()}`;
  return '';
}

function normalizeUserCard(doc, fallbackKey = '') {
  const userKey = toUserKeyFromDoc(doc) || normalizeUserKey(fallbackKey);
  const handle = String(doc?.handle || '').trim();
  const name = String(doc?.name || handle || 'Pengguna Neyhra').trim();
  const accountId = String(doc?.accountId || '').trim().toUpperCase();
  const avatar = String(doc?.avatar || '').trim();
  const verified = Boolean(
    doc?.verified || isCreatorAccount({ handle, uid: doc?.uid || '', accountId })
  );
  return { userKey, accountId, handle, name, avatar, verified };
}

export async function resolveTargetUser(identifier) {
  const raw = String(identifier || '').trim();
  if (!raw) return null;
  const norm = normalizeUserKey(raw);
  const db = await getDb();
  if (!db) {
    return {
      userKey: norm.includes(':') ? norm : `acct:${norm.toUpperCase()}`,
      accountId: /^[A-Z0-9]{6}$/i.test(raw) ? raw.toUpperCase() : '',
      handle: raw.replace(/^@/, ''),
      name: raw.replace(/^@/, ''),
      avatar: '',
      verified: false
    };
  }

  const profiles = db.collection(PROFILES_COL);
  const users = db.collection(USERS_COL);
  const clean = norm.replace(/^@/, '').trim();
  const lower = clean.toLowerCase();
  const upper = clean.toUpperCase();

  let uDoc = null;
  let pDoc = null;

  if (norm.startsWith('acct:')) {
    const acct = norm.slice(5).toUpperCase();
    pDoc = await profiles.findOne({ accountId: acct });
    uDoc = await users.findOne(
      { accountId: acct },
      { projection: { uid: 1, accountId: 1, name: 1, handle: 1, avatar: 1, verified: 1 } }
    );
  } else if (norm.includes(':')) {
    // OAuth uid like "google:123456"
    uDoc = await users.findOne(
      { uid: norm },
      { projection: { uid: 1, accountId: 1, name: 1, handle: 1, avatar: 1, verified: 1 } }
    );
    pDoc = await profiles.findOne({
      $or: [{ uid: norm }, ...(uDoc?.accountId ? [{ accountId: uDoc.accountId }] : [])]
    });
  } else {
    pDoc = await profiles.findOne({
      $or: [{ handleLower: lower }, { handle: clean }, { accountId: upper }]
    });
    uDoc = await users.findOne(
      { $or: [{ accountId: upper }, { uid: clean }, ...(pDoc?.uid ? [{ uid: pDoc.uid }] : [])] },
      { projection: { uid: 1, accountId: 1, name: 1, handle: 1, avatar: 1, verified: 1 } }
    );
    if (!uDoc && pDoc?.accountId) {
      uDoc = await users.findOne(
        { accountId: pDoc.accountId },
        { projection: { uid: 1, accountId: 1, name: 1, handle: 1, avatar: 1, verified: 1 } }
      );
    }
  }

  if (!uDoc && !pDoc) return null;
  const merged = {
    uid: uDoc?.uid || pDoc?.uid || '',
    accountId: uDoc?.accountId || pDoc?.accountId || '',
    handle: pDoc?.handle || uDoc?.handle || (uDoc?.name || '').toLowerCase().replace(/[^a-z0-9_.-]/g, ''),
    name: pDoc?.name || uDoc?.name || pDoc?.handle || 'Pengguna Neyhra',
    avatar: pDoc?.avatar || uDoc?.avatar || '',
    verified: Boolean(uDoc?.verified || pDoc?.verified)
  };
  return normalizeUserCard(merged);
}

async function resolveUserCardsByKeys(keys = []) {
  const unique = Array.from(new Set(keys.map((k) => normalizeUserKey(k)).filter(Boolean)));
  const out = new Map();
  if (!unique.length) return out;

  const db = await getDb();
  if (!db) {
    unique.forEach((k) => out.set(k, normalizeUserCard({ handle: k, name: k }, k)));
    return out;
  }

  const accts = unique.filter((k) => k.startsWith('acct:')).map((k) => k.slice(5).toUpperCase());
  const uids = unique.filter((k) => !k.startsWith('acct:') && !k.startsWith('handle:'));

  const [uDocs, pDocs] = await Promise.all([
    uids.length || accts.length
      ? db
          .collection(USERS_COL)
          .find(
            {
              $or: [
                ...(uids.length ? [{ uid: { $in: uids } }] : []),
                ...(accts.length ? [{ accountId: { $in: accts } }] : [])
              ]
            },
            { projection: { uid: 1, accountId: 1, name: 1, handle: 1, avatar: 1, verified: 1 } }
          )
          .toArray()
      : [],
    uids.length || accts.length
      ? db
          .collection(PROFILES_COL)
          .find({
            $or: [
              ...(uids.length ? [{ uid: { $in: uids } }] : []),
              ...(accts.length ? [{ accountId: { $in: accts } }] : [])
            ]
          })
          .toArray()
      : []
  ]);

  const extraAccts = uDocs.map((u) => u.accountId).filter((a) => a && !accts.includes(a));
  if (extraAccts.length) {
    const moreProfiles = await db.collection(PROFILES_COL).find({ accountId: { $in: extraAccts } }).toArray();
    pDocs.push(...moreProfiles);
  }

  const pByAcct = new Map(pDocs.filter((p) => p.accountId).map((p) => [p.accountId.toUpperCase(), p]));
  const pByUid = new Map(pDocs.filter((p) => p.uid).map((p) => [normalizeUserKey(p.uid), p]));
  const uByUid = new Map(uDocs.filter((u) => u.uid).map((u) => [normalizeUserKey(u.uid), u]));
  const uByAcct = new Map(uDocs.filter((u) => u.accountId).map((u) => [u.accountId.toUpperCase(), u]));

  for (const key of unique) {
    let u = null;
    let p = null;
    if (key.startsWith('acct:')) {
      const a = key.slice(5).toUpperCase();
      p = pByAcct.get(a);
      u = uByAcct.get(a);
    } else {
      u = uByUid.get(key);
      p = pByUid.get(key) || (u?.accountId ? pByAcct.get(u.accountId.toUpperCase()) : null);
    }
    const merged = {
      uid: u?.uid || p?.uid || '',
      accountId: u?.accountId || p?.accountId || '',
      handle: p?.handle || u?.handle || '',
      name: p?.name || u?.name || p?.handle || 'Pengguna Neyhra',
      avatar: p?.avatar || u?.avatar || '',
      verified: Boolean(u?.verified || p?.verified)
    };
    const card = normalizeUserCard(merged, key);
    out.set(key, card);
    if (card.userKey && card.userKey !== key) out.set(card.userKey, card);
  }
  return out;
}

export async function isMutualFriend(userA, userB) {
  const keyA = typeof userA === 'string' ? normalizeUserKey(userA) : normalizeUserKey(userA?.userKey);
  const keyB = typeof userB === 'string' ? normalizeUserKey(userB) : normalizeUserKey(userB?.userKey);
  if (!keyA || !keyB || keyA === keyB) return false;

  const aliasesA = getAliasesForKey(keyA, typeof userA === 'object' ? userA?.accountId : '');
  const aliasesB = getAliasesForKey(keyB, typeof userB === 'object' ? userB?.accountId : '');

  const db = await getDb();
  if (!db) {
    let ab = false;
    let ba = false;
    for (const a of aliasesA) {
      for (const b of aliasesB) {
        if (memFollows.has(`${a}|${b}`)) ab = true;
        if (memFollows.has(`${b}|${a}`)) ba = true;
      }
    }
    return ab && ba;
  }
  await ensureIndexes(db);
  const [ab, ba] = await Promise.all([
    db.collection(FOLLOWS_COL).findOne({ followerKey: { $in: aliasesA }, targetKey: { $in: aliasesB } }),
    db.collection(FOLLOWS_COL).findOne({ followerKey: { $in: aliasesB }, targetKey: { $in: aliasesA } })
  ]);
  return Boolean(ab && ba);
}

export async function getRelationStatus(me, identifier) {
  const myKey = normalizeUserKey(me.userKey);
  const target = await resolveTargetUser(identifier);
  if (!target) return { found: false };
  if (target.userKey === myKey) {
    return { found: true, isSelf: true, target };
  }

  const myAliases = getAliasesForKey(myKey, me.accountId);
  const targetAliases = getAliasesForKey(target.userKey, target.accountId);

  const db = await getDb();
  let isFollowing = false;
  let followsMe = false;
  if (!db) {
    for (const a of myAliases) {
      for (const b of targetAliases) {
        if (memFollows.has(`${a}|${b}`)) isFollowing = true;
        if (memFollows.has(`${b}|${a}`)) followsMe = true;
      }
    }
  } else {
    await ensureIndexes(db);
    const [outDoc, inDoc] = await Promise.all([
      db.collection(FOLLOWS_COL).findOne({ followerKey: { $in: myAliases }, targetKey: { $in: targetAliases } }),
      db.collection(FOLLOWS_COL).findOne({ followerKey: { $in: targetAliases }, targetKey: { $in: myAliases } })
    ]);
    isFollowing = Boolean(outDoc);
    followsMe = Boolean(inDoc);
  }
  return {
    found: true,
    isSelf: false,
    target,
    isFollowing,
    followsMe,
    isFriend: Boolean(isFollowing && followsMe)
  };
}

export async function followUser(me, identifier) {
  const myKey = normalizeUserKey(me.userKey);
  const target = await resolveTargetUser(identifier);
  if (!target) {
    const err = new Error('Pengguna tidak ditemukan.');
    err.status = 404;
    throw err;
  }
  if (target.userKey === myKey) {
    const err = new Error('Tidak dapat mengikuti akun sendiri.');
    err.status = 400;
    throw err;
  }

  const now = Date.now();
  const db = await getDb();
  if (!db) {
    memFollows.set(`${myKey}|${target.userKey}`, {
      followerKey: myKey,
      targetKey: target.userKey,
      createdAt: now
    });
  } else {
    await ensureIndexes(db);
    await db.collection(FOLLOWS_COL).updateOne(
      { followerKey: myKey, targetKey: target.userKey },
      { $setOnInsert: { followerKey: myKey, targetKey: target.userKey, createdAt: now } },
      { upsert: true }
    );
  }

  const isFriend = await isMutualFriend({ userKey: myKey, accountId: me.accountId }, target);
  emitRealtimeEvent([target.userKey], {
    type: 'social:follow',
    fromKey: myKey,
    fromName: me.name,
    isFriend,
    ts: now
  }).catch(() => {});

  return { target, isFollowing: true, isFriend };
}

export async function unfollowUser(me, identifier) {
  const myKey = normalizeUserKey(me.userKey);
  const target = await resolveTargetUser(identifier);
  const targetKey = target?.userKey || normalizeUserKey(identifier);
  if (!targetKey) return { isFollowing: false, isFriend: false };

  const myAliases = getAliasesForKey(myKey, me.accountId);
  const targetAliases = getAliasesForKey(targetKey, target?.accountId || '');

  const db = await getDb();
  if (!db) {
    for (const a of myAliases) {
      for (const b of targetAliases) {
        memFollows.delete(`${a}|${b}`);
      }
    }
  } else {
    await ensureIndexes(db);
    await db.collection(FOLLOWS_COL).deleteMany({
      followerKey: { $in: myAliases },
      targetKey: { $in: targetAliases }
    });
  }

  emitRealtimeEvent([targetKey], {
    type: 'social:unfollow',
    fromKey: myKey,
    ts: Date.now()
  }).catch(() => {});

  return { targetKey, isFollowing: false, isFriend: false };
}

export async function searchUsersForFollow(me, rawQ) {
  const myKey = normalizeUserKey(me.userKey);
  const myAliases = getAliasesForKey(myKey, me.accountId);
  const q = String(rawQ || '').trim().replace(/^@/, '');
  if (q.length < 2) return [];
  const db = await getDb();
  if (!db) return [];

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(escaped, 'i');
  const upper = q.toUpperCase();

  const [pDocs, uDocs] = await Promise.all([
    db
      .collection(PROFILES_COL)
      .find({ $or: [{ name: rx }, { handle: rx }, { accountId: upper }] })
      .limit(15)
      .toArray(),
    db
      .collection(USERS_COL)
      .find(
        { $or: [{ name: rx }, { accountId: upper }] },
        { projection: { uid: 1, accountId: 1, name: 1, handle: 1, avatar: 1, verified: 1 } }
      )
      .limit(15)
      .toArray()
  ]);

  const byKey = new Map();
  const uByAcct = new Map(uDocs.filter((u) => u.accountId).map((u) => [u.accountId.toUpperCase(), u]));
  const pByAcct = new Map(pDocs.filter((p) => p.accountId).map((p) => [p.accountId.toUpperCase(), p]));

  for (const u of uDocs) {
    const p = u.accountId ? pByAcct.get(u.accountId.toUpperCase()) : null;
    const card = normalizeUserCard({
      uid: u.uid,
      accountId: u.accountId,
      handle: p?.handle || u.handle || '',
      name: p?.name || u.name || p?.handle || 'Pengguna Neyhra',
      avatar: p?.avatar || u.avatar || '',
      verified: Boolean(u.verified || p?.verified)
    });
    if (card.userKey && card.userKey !== myKey) byKey.set(card.userKey, card);
  }
  for (const p of pDocs) {
    const u = p.accountId ? uByAcct.get(p.accountId.toUpperCase()) : null;
    const card = normalizeUserCard({
      uid: u?.uid || p.uid || '',
      accountId: u?.accountId || p.accountId || '',
      handle: p.handle || u?.handle || '',
      name: p.name || u?.name || p.handle || 'Pengguna Neyhra',
      avatar: p.avatar || u?.avatar || '',
      verified: Boolean(u?.verified || p.verified)
    });
    if (card.userKey && card.userKey !== myKey && !byKey.has(card.userKey)) {
      byKey.set(card.userKey, card);
    }
  }

  const cards = Array.from(byKey.values()).slice(0, 15);
  if (!cards.length) return [];

  const allTargetAliases = Array.from(
    new Set(cards.flatMap((c) => getAliasesForKey(c.userKey, c.accountId)))
  );

  await ensureIndexes(db);
  const rels = await db
    .collection(FOLLOWS_COL)
    .find({
      $or: [
        { followerKey: { $in: myAliases }, targetKey: { $in: allTargetAliases } },
        { followerKey: { $in: allTargetAliases }, targetKey: { $in: myAliases } }
      ]
    })
    .toArray();

  const myAliasSet = new Set(myAliases);
  const outSet = new Set(
    rels.filter((r) => myAliasSet.has(r.followerKey)).map((r) => normalizeUserKey(r.targetKey))
  );
  const inSet = new Set(
    rels.filter((r) => myAliasSet.has(r.targetKey)).map((r) => normalizeUserKey(r.followerKey))
  );

  return cards.map((c) => {
    const cAliases = getAliasesForKey(c.userKey, c.accountId).map(normalizeUserKey);
    const isFollowing = cAliases.some((a) => outSet.has(a));
    const followsMe = cAliases.some((a) => inSet.has(a));
    return {
      ...c,
      isFollowing,
      followsMe,
      isFriend: Boolean(isFollowing && followsMe)
    };
  });
}

export async function getSocialOverview(me) {
  const myKey = normalizeUserKey(me.userKey);
  const myAliases = getAliasesForKey(myKey, me.accountId);
  const db = await getDb();

  let rawFollowingKeys = [];
  let rawFollowerKeys = [];

  if (!db) {
    const aliasSet = new Set(myAliases);
    for (const f of memFollows.values()) {
      if (aliasSet.has(f.followerKey)) rawFollowingKeys.push(normalizeUserKey(f.targetKey));
      if (aliasSet.has(f.targetKey)) rawFollowerKeys.push(normalizeUserKey(f.followerKey));
    }
  } else {
    await ensureIndexes(db);
    const [outDocs, inDocs] = await Promise.all([
      db.collection(FOLLOWS_COL).find({ followerKey: { $in: myAliases } }).toArray(),
      db.collection(FOLLOWS_COL).find({ targetKey: { $in: myAliases } }).toArray()
    ]);
    rawFollowingKeys = outDocs.map((d) => normalizeUserKey(d.targetKey)).filter((k) => k && k !== myKey);
    rawFollowerKeys = inDocs.map((d) => normalizeUserKey(d.followerKey)).filter((k) => k && k !== myKey);
  }

  // Resolve all keys to canonical user cards first so acct:XXXXXX and google:123 for the same user unify!
  const allRawKeys = Array.from(new Set([...rawFollowingKeys, ...rawFollowerKeys]));
  const cardsMap = await resolveUserCardsByKeys(allRawKeys);

  const canonOf = (k) => cardsMap.get(k)?.userKey || k;
  const followingSet = new Set(rawFollowingKeys.map(canonOf).filter((k) => k && k !== myKey));
  const followerSet = new Set(rawFollowerKeys.map(canonOf).filter((k) => k && k !== myKey));

  const friendKeys = Array.from(followingSet).filter((k) => followerSet.has(k));
  const pendingOutKeys = Array.from(followingSet).filter((k) => !followerSet.has(k));
  const pendingInKeys = Array.from(followerSet).filter((k) => !followingSet.has(k));

  const presenceMap = await fetchRealtimePresence(friendKeys);

  // Fetch latest single track activity per friend from listening_stats
  const lastActivityMap = new Map();
  if (db && friendKeys.length) {
    try {
      const aliasToFriend = new Map();
      const allFriendStatsIds = [];
      for (const fk of friendKeys) {
        const card = cardsMap.get(fk);
        const aliases = getAliasesForKey(fk, card?.accountId || '');
        for (const al of aliases) {
          aliasToFriend.set(al, fk);
          allFriendStatsIds.push(al);
        }
      }
      if (allFriendStatsIds.length) {
        const statDocs = await db
          .collection(STATS_COL)
          .find(
            { _id: { $in: Array.from(new Set(allFriendStatsIds)) } },
            { projection: { _id: 1, tracks: 1, updatedAt: 1 } }
          )
          .toArray();
        for (const doc of statDocs) {
          const fk = aliasToFriend.get(doc._id) || normalizeUserKey(doc._id);
          if (!fk) continue;
          const tracksObj = doc.tracks && typeof doc.tracks === 'object' ? doc.tracks : {};
          let latest = null;
          for (const tr of Object.values(tracksObj)) {
            if (!tr || !tr.title) continue;
            const playedAt = Number(tr.lastPlayedAt || doc.updatedAt || 0);
            if (!latest || playedAt > latest.playedAt) {
              latest = {
                id: String(tr.id || ''),
                t: String(tr.title || ''),
                a: String(tr.artist || ''),
                artistId: String(tr.artistId || ''),
                img: String(tr.img || ''),
                d: Number(tr.duration || 0) || 0,
                playedAt
              };
            }
          }
          if (latest) {
            const prev = lastActivityMap.get(fk);
            if (!prev || latest.playedAt > prev.playedAt) {
              lastActivityMap.set(fk, latest);
            }
          }
        }
      }
    } catch {}
  }

  // Fetch active notes (self + friends)
  const now = Date.now();
  const notesMap = new Map();
  if (!db) {
    for (const k of [myKey, ...friendKeys]) {
      const n = memNotes.get(k);
      if (n && n.expiresAt > now) notesMap.set(k, n);
    }
  } else {
    const nDocs = await db
      .collection(NOTES_COL)
      .find({ userKey: { $in: [myKey, ...friendKeys] }, expiresAt: { $gt: now } })
      .toArray();
    for (const n of nDocs) notesMap.set(normalizeUserKey(n.userKey), n);
  }

  // Fetch last message + unread count per friend room
  const lastMsgByRoom = new Map();
  const unreadByFrom = new Map();
  if (friendKeys.length) {
    const roomIds = friendKeys.map((fk) => makeRoomId(myKey, fk));
    if (!db) {
      for (const m of memMessages) {
        if (!roomIds.includes(m.roomId)) continue;
        const prev = lastMsgByRoom.get(m.roomId);
        if (!prev || m.createdAt > prev.createdAt) lastMsgByRoom.set(m.roomId, m);
        if (normalizeUserKey(m.toKey) === myKey && !m.seenAt) {
          const fk = normalizeUserKey(m.fromKey);
          unreadByFrom.set(fk, (unreadByFrom.get(fk) || 0) + 1);
        }
      }
    } else {
      const [latestAgg, unreadAgg] = await Promise.all([
        db
          .collection(MESSAGES_COL)
          .aggregate([
            { $match: { roomId: { $in: roomIds } } },
            { $sort: { createdAt: -1 } },
            { $group: { _id: '$roomId', doc: { $first: '$$ROOT' } } }
          ])
          .toArray(),
        db
          .collection(MESSAGES_COL)
          .aggregate([
            { $match: { toKey: { $in: myAliases }, fromKey: { $in: friendKeys }, seenAt: null } },
            { $group: { _id: '$fromKey', count: { $sum: 1 } } }
          ])
          .toArray()
      ]);
      for (const row of latestAgg) lastMsgByRoom.set(row._id, row.doc);
      for (const row of unreadAgg) unreadByFrom.set(normalizeUserKey(row._id), row.count);
    }
  }

  const friends = friendKeys
    .map((fk) => {
      const card = cardsMap.get(fk) || normalizeUserCard({}, fk);
      const roomId = makeRoomId(myKey, fk);
      const lm = lastMsgByRoom.get(roomId);
      const note = notesMap.get(fk) || null;
      const pres = presenceMap[fk] || { online: false, lastSeen: 0, playing: false, track: null };
      return {
        ...card,
        isFollowing: true,
        followsMe: true,
        isFriend: true,
        unreadCount: unreadByFrom.get(fk) || 0,
        lastMessage: lm
          ? {
              id: lm.id,
              fromKey: normalizeUserKey(lm.fromKey),
              text: lm.text || '',
              track: lm.track || null,
              createdAt: lm.createdAt,
              seenAt: lm.seenAt || null
            }
          : null,
        note: note
          ? { text: note.text || '', track: note.track || null, lyrics: note.lyrics || null, updatedAt: note.updatedAt }
          : null,
        presence: pres,
        lastActivity: lastActivityMap.get(fk) || null
      };
    })
    .sort((a, b) => {
      const ta = a.lastMessage?.createdAt || 0;
      const tb = b.lastMessage?.createdAt || 0;
      if (tb !== ta) return tb - ta;
      if (Boolean(b.presence?.online) !== Boolean(a.presence?.online)) {
        return b.presence?.online ? 1 : -1;
      }
      return a.name.localeCompare(b.name);
    });

  const following = pendingOutKeys.map((k) => ({
    ...(cardsMap.get(k) || normalizeUserCard({}, k)),
    isFollowing: true,
    followsMe: false,
    isFriend: false
  }));

  const followers = pendingInKeys.map((k) => ({
    ...(cardsMap.get(k) || normalizeUserCard({}, k)),
    isFollowing: false,
    followsMe: true,
    isFriend: false
  }));

  const myNoteDoc = notesMap.get(myKey);
  const myNote = myNoteDoc
    ? { text: myNoteDoc.text || '', track: myNoteDoc.track || null, lyrics: myNoteDoc.lyrics || null, updatedAt: myNoteDoc.updatedAt }
    : null;

  return {
    me: {
      userKey: myKey,
      accountId: me.accountId || '',
      handle: me.handle || '',
      name: me.name || 'Pengguna Neyhra',
      avatar: me.avatar || ''
    },
    friends,
    following,
    followers,
    myNote
  };
}

export async function getMessages(me, friendKey, { limit = 60, before = 0 } = {}) {
  const myKey = normalizeUserKey(me.userKey);
  const fk = normalizeUserKey(friendKey);
  if (!fk || fk === myKey) {
    const err = new Error('Teman tidak valid.');
    err.status = 400;
    throw err;
  }
  const roomId = makeRoomId(myKey, fk);
  const lim = Math.min(100, Math.max(10, Number(limit) || 60));
  const db = await getDb();
  let list = [];
  const now = Date.now();

  if (!db) {
    list = memMessages
      .filter((m) => m.roomId === roomId && (!before || m.createdAt < before))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, lim)
      .reverse();
    let marked = false;
    for (const m of memMessages) {
      if (m.roomId === roomId && normalizeUserKey(m.toKey) === myKey && !m.seenAt) {
        m.seenAt = now;
        marked = true;
      }
    }
    if (marked) {
      emitRealtimeEvent([fk], { type: 'chat:seen', roomId, byKey: myKey, seenAt: now }).catch(() => {});
    }
  } else {
    await ensureIndexes(db);
    const query = { roomId };
    if (before) query.createdAt = { $lt: Number(before) };
    const docs = await db
      .collection(MESSAGES_COL)
      .find(query)
      .sort({ createdAt: -1 })
      .limit(lim)
      .toArray();
    list = docs.reverse().map((d) => ({
      id: d.id,
      roomId: d.roomId,
      fromKey: normalizeUserKey(d.fromKey),
      toKey: normalizeUserKey(d.toKey),
      text: d.text || '',
      track: d.track || null,
      replyTo: d.replyTo || null,
      reactions: d.reactions && typeof d.reactions === 'object' ? d.reactions : {},
      createdAt: d.createdAt,
      seenAt: d.seenAt || null
    }));

    const upd = await db
      .collection(MESSAGES_COL)
      .updateMany({ roomId, toKey: { $in: getAliasesForKey(myKey, me.accountId) }, seenAt: null }, { $set: { seenAt: now } });
    if (upd.modifiedCount > 0) {
      emitRealtimeEvent([fk], { type: 'chat:seen', roomId, byKey: myKey, seenAt: now }).catch(() => {});
    }
  }

  return { roomId, messages: list };
}

export async function sendMessage(me, friendKey, { text = '', track = null, replyTo = null } = {}) {
  const myKey = normalizeUserKey(me.userKey);
  const fk = normalizeUserKey(friendKey);
  if (!fk || fk === myKey) {
    const err = new Error('Teman tidak valid.');
    err.status = 400;
    throw err;
  }

  const target = await resolveTargetUser(fk);
  const mutual = await isMutualFriend({ userKey: myKey, accountId: me.accountId }, target || fk);
  if (!mutual) {
    const err = new Error('Kalian harus saling follow terlebih dahulu untuk mengirim pesan.');
    err.status = 403;
    throw err;
  }

  const cleanText = String(text || '').trim().slice(0, MAX_MSG_TEXT);
  const cleanTrack = sanitizeTrack(track);
  const cleanReply = sanitizeReply(replyTo);
  if (!cleanText && !cleanTrack) {
    const err = new Error('Pesan tidak boleh kosong.');
    err.status = 400;
    throw err;
  }

  const now = Date.now();
  const canonFk = target?.userKey || fk;
  const roomId = makeRoomId(myKey, canonFk);
  const msg = {
    id: `m_${now.toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    roomId,
    fromKey: myKey,
    toKey: canonFk,
    text: cleanText,
    track: cleanTrack,
    replyTo: cleanReply,
    reactions: {},
    createdAt: now,
    seenAt: null
  };

  const db = await getDb();
  if (!db) {
    memMessages.push(msg);
  } else {
    await ensureIndexes(db);
    await db.collection(MESSAGES_COL).insertOne(msg);
  }

  await emitRealtimeEvent([myKey, canonFk], {
    type: 'chat:message',
    roomId,
    message: msg
  });

  return msg;
}

export async function markRoomSeen(me, friendKey) {
  const myKey = normalizeUserKey(me.userKey);
  const fk = normalizeUserKey(friendKey);
  if (!fk) return { updated: 0 };
  const roomId = makeRoomId(myKey, fk);
  const now = Date.now();
  const db = await getDb();
  let updated = 0;

  if (!db) {
    for (const m of memMessages) {
      if (m.roomId === roomId && normalizeUserKey(m.toKey) === myKey && !m.seenAt) {
        m.seenAt = now;
        updated++;
      }
    }
  } else {
    await ensureIndexes(db);
    const res = await db
      .collection(MESSAGES_COL)
      .updateMany({ roomId, toKey: { $in: getAliasesForKey(myKey, me.accountId) }, seenAt: null }, { $set: { seenAt: now } });
    updated = res.modifiedCount || 0;
  }

  if (updated > 0) {
    emitRealtimeEvent([fk], { type: 'chat:seen', roomId, byKey: myKey, seenAt: now }).catch(() => {});
  }
  return { updated, seenAt: now };
}

export async function setMyNote(me, { text = '', track = null, lyrics = null } = {}) {
  const myKey = normalizeUserKey(me.userKey);
  const cleanText = String(text || '').trim().slice(0, MAX_NOTE_TEXT);
  const cleanTrack = sanitizeTrack(track);
  const cleanLyrics = cleanTrack ? sanitizeNoteLyrics(lyrics) : null;
  const now = Date.now();
  const db = await getDb();

  if (!cleanText && !cleanTrack) {
    if (!db) memNotes.delete(myKey);
    else await db.collection(NOTES_COL).deleteOne({ userKey: myKey });
    try {
      const ov = await getSocialOverview(me);
      const fKeys = (ov.friends || []).map((f) => f.userKey);
      if (fKeys.length) {
        emitRealtimeEvent(fKeys, { type: 'social:note', userKey: myKey, note: null }).catch(() => {});
      }
    } catch {}
    return { note: null };
  }

  const note = {
    userKey: myKey,
    text: cleanText,
    track: cleanTrack,
    lyrics: cleanLyrics,
    updatedAt: now,
    expiresAt: now + NOTE_TTL_MS
  };

  if (!db) {
    memNotes.set(myKey, note);
  } else {
    await ensureIndexes(db);
    await db.collection(NOTES_COL).updateOne({ userKey: myKey }, { $set: note }, { upsert: true });
  }

  // Warm Music API audio stream cache immediately on post so friends get instant playback
  if (cleanTrack?.id) {
    warmMusicApiAudioCache(cleanTrack.id);
  }

  const publicNote = {
    text: note.text,
    track: note.track,
    lyrics: note.lyrics,
    updatedAt: note.updatedAt
  };

  try {
    const ov = await getSocialOverview(me);
    const fKeys = (ov.friends || []).map((f) => f.userKey);
    if (fKeys.length) {
      emitRealtimeEvent(fKeys, {
        type: 'social:note',
        userKey: myKey,
        note: publicNote
      }).catch(() => {});
    }
  } catch {}

  return { note: publicNote };
}


const ALLOWED_REACTIONS = new Set(['❤️', '😂', '😮', '😢', '🔥', '👍']);

export async function deleteMessages(me, friendKey, messageIds = []) {
  const myKey = normalizeUserKey(me.userKey);
  const fk = normalizeUserKey(friendKey);
  if (!fk || fk === myKey) {
    const err = new Error('Teman tidak valid.');
    err.status = 400;
    throw err;
  }
  const ids = Array.from(
    new Set(
      (Array.isArray(messageIds) ? messageIds : [messageIds])
        .map((x) => String(x || '').trim())
        .filter(Boolean)
    )
  ).slice(0, 50);
  if (!ids.length) return { deletedIds: [] };

  const target = await resolveTargetUser(fk);
  const canonFk = target?.userKey || fk;
  const roomId = makeRoomId(myKey, canonFk);
  const myAliases = getAliasesForKey(myKey, me.accountId);
  const myAliasSet = new Set(myAliases);

  let deletedIds = [];
  const db = await getDb();
  if (!db) {
    for (let i = memMessages.length - 1; i >= 0; i--) {
      const m = memMessages[i];
      if (m.roomId === roomId && ids.includes(m.id) && myAliasSet.has(m.fromKey)) {
        deletedIds.push(m.id);
        memMessages.splice(i, 1);
      }
    }
  } else {
    await ensureIndexes(db);
    const owned = await db
      .collection(MESSAGES_COL)
      .find(
        { roomId, id: { $in: ids }, fromKey: { $in: myAliases } },
        { projection: { id: 1 } }
      )
      .toArray();
    deletedIds = owned.map((d) => d.id);
    if (deletedIds.length) {
      await db.collection(MESSAGES_COL).deleteMany({ roomId, id: { $in: deletedIds } });
    }
  }

  if (deletedIds.length) {
    emitRealtimeEvent([myKey, canonFk], {
      type: 'chat:delete',
      roomId,
      messageIds: deletedIds,
      byKey: myKey
    }).catch(() => {});
  }
  return { deletedIds };
}

export async function reactMessage(me, friendKey, { messageId = '', emoji = '' } = {}) {
  const myKey = normalizeUserKey(me.userKey);
  const fk = normalizeUserKey(friendKey);
  const mid = String(messageId || '').trim();
  const em = String(emoji || '').trim();
  if (!fk || !mid) {
    const err = new Error('Parameter reaksi tidak valid.');
    err.status = 400;
    throw err;
  }
  if (em && !ALLOWED_REACTIONS.has(em)) {
    const err = new Error('Emoji reaksi tidak didukung.');
    err.status = 400;
    throw err;
  }

  const target = await resolveTargetUser(fk);
  const canonFk = target?.userKey || fk;
  const roomId = makeRoomId(myKey, canonFk);
  const db = await getDb();
  let reactions = {};

  if (!db) {
    const msg = memMessages.find((m) => m.roomId === roomId && m.id === mid);
    if (!msg) {
      const err = new Error('Pesan tidak ditemukan.');
      err.status = 404;
      throw err;
    }
    reactions = { ...(msg.reactions || {}) };
    if (!em || reactions[myKey] === em) delete reactions[myKey];
    else reactions[myKey] = em;
    msg.reactions = reactions;
  } else {
    await ensureIndexes(db);
    const doc = await db.collection(MESSAGES_COL).findOne({ roomId, id: mid });
    if (!doc) {
      const err = new Error('Pesan tidak ditemukan.');
      err.status = 404;
      throw err;
    }
    reactions = doc.reactions && typeof doc.reactions === 'object' ? { ...doc.reactions } : {};
    if (!em || reactions[myKey] === em) delete reactions[myKey];
    else reactions[myKey] = em;
    await db.collection(MESSAGES_COL).updateOne({ roomId, id: mid }, { $set: { reactions } });
  }

  emitRealtimeEvent([myKey, canonFk], {
    type: 'chat:react',
    roomId,
    messageId: mid,
    reactions
  }).catch(() => {});

  return { messageId: mid, reactions };
}
