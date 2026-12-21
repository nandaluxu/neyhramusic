import crypto from 'node:crypto';
import { getDb } from './db.js';
import { isCreatorAccount } from './public-playlists.js';

const FOLLOWS_COL = 'user_follows';
const MESSAGES_COL = 'friend_messages';
const NOTES_COL = 'friend_notes';
const PROFILES_COL = 'public_profiles';
const USERS_COL = 'users';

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

export function createRealtimeToken(user) {
  const cfg = getMusicApiConfig();
  if (!cfg || !user?.userKey) return null;
  const payload = {
    userKey: user.userKey,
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
  if (!cfg || !targets.length) return false;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2200);
    await fetch(`${cfg.base}/api/social/emit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-music-api-key': cfg.key
      },
      body: JSON.stringify({ targets, event }),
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
  if (!cfg || !userKeys.length) return {};
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2200);
    const res = await fetch(`${cfg.base}/api/social/presence`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-music-api-key': cfg.key
      },
      body: JSON.stringify({ userKeys }),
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
  return [String(a || '').trim(), String(b || '').trim()].sort().join('__');
}

function sanitizeTrack(track) {
  if (!track || typeof track !== 'object') return null;
  const title = String(track.t || track.title || '').trim().slice(0, 140);
  if (!title) return null;
  return {
    id: String(track.id || '').trim().slice(0, 40),
    t: title,
    a: String(track.a || track.artist || '').trim().slice(0, 140),
    img: String(track.img || '').trim().slice(0, 500),
    d: Number(track.d || 0) || 0
  };
}

function sanitizeReply(replyTo) {
  if (!replyTo || typeof replyTo !== 'object') return null;
  const id = String(replyTo.id || '').trim().slice(0, 64);
  if (!id) return null;
  return {
    id,
    fromKey: String(replyTo.fromKey || '').trim().slice(0, 80),
    fromName: String(replyTo.fromName || '').trim().slice(0, 60),
    text: String(replyTo.text || '').trim().slice(0, 140),
    trackTitle: String(replyTo.trackTitle || '').trim().slice(0, 120)
  };
}

function toUserKeyFromDoc(doc) {
  if (!doc) return '';
  if (doc.userKey) return String(doc.userKey);
  if (doc.uid) return `uid:${doc.uid}`;
  if (doc.accountId) return `acct:${String(doc.accountId).toUpperCase()}`;
  if (doc.handle) return `handle:${String(doc.handle).toLowerCase()}`;
  return '';
}

function normalizeUserCard(doc, fallbackKey = '') {
  const userKey = toUserKeyFromDoc(doc) || fallbackKey;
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
  const db = await getDb();
  if (!db) {
    return {
      userKey: raw.includes(':') ? raw : `acct:${raw.toUpperCase()}`,
      accountId: /^[A-Z0-9]{6}$/i.test(raw) ? raw.toUpperCase() : '',
      handle: raw.replace(/^@/, ''),
      name: raw.replace(/^@/, ''),
      avatar: '',
      verified: false
    };
  }

  const profiles = db.collection(PROFILES_COL);
  const users = db.collection(USERS_COL);
  const clean = raw.replace(/^@/, '').trim();
  const lower = clean.toLowerCase();
  const upper = clean.toUpperCase();

  let uDoc = null;
  let pDoc = null;

  if (raw.startsWith('uid:')) {
    const uid = raw.slice(4);
    uDoc = await users.findOne({ uid }, { projection: { uid: 1, accountId: 1, name: 1, handle: 1, avatar: 1, verified: 1 } });
    if (uDoc?.accountId) {
      pDoc = await profiles.findOne({ accountId: uDoc.accountId });
    }
  } else if (raw.startsWith('acct:')) {
    const acct = raw.slice(5).toUpperCase();
    pDoc = await profiles.findOne({ accountId: acct });
    uDoc = await users.findOne({ accountId: acct }, { projection: { uid: 1, accountId: 1, name: 1, handle: 1, avatar: 1, verified: 1 } });
  } else {
    pDoc = await profiles.findOne({
      $or: [{ handleLower: lower }, { handle: clean }, { accountId: upper }]
    });
    uDoc = await users.findOne(
      { $or: [{ accountId: upper }, { uid: clean }] },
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
  const unique = Array.from(new Set(keys.filter(Boolean)));
  const out = new Map();
  if (!unique.length) return out;

  const db = await getDb();
  if (!db) {
    unique.forEach((k) => out.set(k, normalizeUserCard({ handle: k, name: k }, k)));
    return out;
  }

  const uids = unique.filter((k) => k.startsWith('uid:')).map((k) => k.slice(4));
  const accts = unique.filter((k) => k.startsWith('acct:')).map((k) => k.slice(5).toUpperCase());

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
    accts.length
      ? db.collection(PROFILES_COL).find({ accountId: { $in: accts } }).toArray()
      : []
  ]);

  const extraAccts = uDocs.map((u) => u.accountId).filter((a) => a && !accts.includes(a));
  if (extraAccts.length) {
    const moreProfiles = await db.collection(PROFILES_COL).find({ accountId: { $in: extraAccts } }).toArray();
    pDocs.push(...moreProfiles);
  }

  const pByAcct = new Map(pDocs.filter((p) => p.accountId).map((p) => [p.accountId.toUpperCase(), p]));
  const uByUid = new Map(uDocs.filter((u) => u.uid).map((u) => [u.uid, u]));
  const uByAcct = new Map(uDocs.filter((u) => u.accountId).map((u) => [u.accountId.toUpperCase(), u]));

  for (const key of unique) {
    let u = null;
    let p = null;
    if (key.startsWith('uid:')) {
      u = uByUid.get(key.slice(4));
      if (u?.accountId) p = pByAcct.get(u.accountId.toUpperCase());
    } else if (key.startsWith('acct:')) {
      const a = key.slice(5).toUpperCase();
      p = pByAcct.get(a);
      u = uByAcct.get(a);
    }
    const merged = {
      userKey: key,
      uid: u?.uid || '',
      accountId: u?.accountId || p?.accountId || '',
      handle: p?.handle || u?.handle || '',
      name: p?.name || u?.name || p?.handle || 'Pengguna Neyhra',
      avatar: p?.avatar || u?.avatar || '',
      verified: Boolean(u?.verified || p?.verified)
    };
    out.set(key, normalizeUserCard(merged, key));
  }
  return out;
}

export async function isMutualFriend(keyA, keyB) {
  if (!keyA || !keyB || keyA === keyB) return false;
  const db = await getDb();
  if (!db) {
    return memFollows.has(`${keyA}|${keyB}`) && memFollows.has(`${keyB}|${keyA}`);
  }
  await ensureIndexes(db);
  const count = await db.collection(FOLLOWS_COL).countDocuments({
    $or: [
      { followerKey: keyA, targetKey: keyB },
      { followerKey: keyB, targetKey: keyA }
    ]
  });
  return count >= 2;
}

export async function getRelationStatus(me, identifier) {
  const target = await resolveTargetUser(identifier);
  if (!target) return { found: false };
  if (target.userKey === me.userKey) {
    return { found: true, isSelf: true, target };
  }
  const db = await getDb();
  let isFollowing = false;
  let followsMe = false;
  if (!db) {
    isFollowing = memFollows.has(`${me.userKey}|${target.userKey}`);
    followsMe = memFollows.has(`${target.userKey}|${me.userKey}`);
  } else {
    await ensureIndexes(db);
    const docs = await db
      .collection(FOLLOWS_COL)
      .find({
        $or: [
          { followerKey: me.userKey, targetKey: target.userKey },
          { followerKey: target.userKey, targetKey: me.userKey }
        ]
      })
      .toArray();
    isFollowing = docs.some((d) => d.followerKey === me.userKey && d.targetKey === target.userKey);
    followsMe = docs.some((d) => d.followerKey === target.userKey && d.targetKey === me.userKey);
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
  const target = await resolveTargetUser(identifier);
  if (!target) {
    const err = new Error('Pengguna tidak ditemukan.');
    err.status = 404;
    throw err;
  }
  if (target.userKey === me.userKey) {
    const err = new Error('Tidak dapat mengikuti akun sendiri.');
    err.status = 400;
    throw err;
  }

  const now = Date.now();
  const db = await getDb();
  if (!db) {
    memFollows.set(`${me.userKey}|${target.userKey}`, {
      followerKey: me.userKey,
      targetKey: target.userKey,
      createdAt: now
    });
  } else {
    await ensureIndexes(db);
    await db.collection(FOLLOWS_COL).updateOne(
      { followerKey: me.userKey, targetKey: target.userKey },
      { $setOnInsert: { followerKey: me.userKey, targetKey: target.userKey, createdAt: now } },
      { upsert: true }
    );
  }

  const isFriend = await isMutualFriend(me.userKey, target.userKey);
  emitRealtimeEvent([target.userKey], {
    type: 'social:follow',
    fromKey: me.userKey,
    fromName: me.name,
    isFriend,
    ts: now
  }).catch(() => {});

  return { target, isFollowing: true, isFriend };
}

export async function unfollowUser(me, identifier) {
  const target = await resolveTargetUser(identifier);
  const targetKey = target?.userKey || String(identifier || '').trim();
  if (!targetKey) return { isFollowing: false, isFriend: false };

  const db = await getDb();
  if (!db) {
    memFollows.delete(`${me.userKey}|${targetKey}`);
  } else {
    await ensureIndexes(db);
    await db.collection(FOLLOWS_COL).deleteOne({ followerKey: me.userKey, targetKey });
  }

  emitRealtimeEvent([targetKey], {
    type: 'social:unfollow',
    fromKey: me.userKey,
    ts: Date.now()
  }).catch(() => {});

  return { targetKey, isFollowing: false, isFriend: false };
}

export async function searchUsersForFollow(me, rawQ) {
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
    if (card.userKey && card.userKey !== me.userKey) byKey.set(card.userKey, card);
  }
  for (const p of pDocs) {
    const u = p.accountId ? uByAcct.get(p.accountId.toUpperCase()) : null;
    const card = normalizeUserCard({
      uid: u?.uid || '',
      accountId: u?.accountId || p.accountId || '',
      handle: p.handle || u?.handle || '',
      name: p.name || u?.name || p.handle || 'Pengguna Neyhra',
      avatar: p.avatar || u?.avatar || '',
      verified: Boolean(u?.verified || p.verified)
    });
    if (card.userKey && card.userKey !== me.userKey && !byKey.has(card.userKey)) {
      byKey.set(card.userKey, card);
    }
  }

  const keys = Array.from(byKey.keys()).slice(0, 15);
  if (!keys.length) return [];

  await ensureIndexes(db);
  const rels = await db
    .collection(FOLLOWS_COL)
    .find({
      $or: [
        { followerKey: me.userKey, targetKey: { $in: keys } },
        { followerKey: { $in: keys }, targetKey: me.userKey }
      ]
    })
    .toArray();

  const myFollowing = new Set(rels.filter((r) => r.followerKey === me.userKey).map((r) => r.targetKey));
  const myFollowers = new Set(rels.filter((r) => r.targetKey === me.userKey).map((r) => r.followerKey));

  return keys.map((k) => {
    const isFollowing = myFollowing.has(k);
    const followsMe = myFollowers.has(k);
    return {
      ...byKey.get(k),
      isFollowing,
      followsMe,
      isFriend: Boolean(isFollowing && followsMe)
    };
  });
}

export async function getSocialOverview(me) {
  const db = await getDb();
  let followingKeys = [];
  let followerKeys = [];

  if (!db) {
    for (const f of memFollows.values()) {
      if (f.followerKey === me.userKey) followingKeys.push(f.targetKey);
      if (f.targetKey === me.userKey) followerKeys.push(f.followerKey);
    }
  } else {
    await ensureIndexes(db);
    const [outDocs, inDocs] = await Promise.all([
      db.collection(FOLLOWS_COL).find({ followerKey: me.userKey }).toArray(),
      db.collection(FOLLOWS_COL).find({ targetKey: me.userKey }).toArray()
    ]);
    followingKeys = outDocs.map((d) => d.targetKey);
    followerKeys = inDocs.map((d) => d.followerKey);
  }

  const followingSet = new Set(followingKeys);
  const followerSet = new Set(followerKeys);
  const friendKeys = followingKeys.filter((k) => followerSet.has(k));
  const pendingOutKeys = followingKeys.filter((k) => !followerSet.has(k));
  const pendingInKeys = followerKeys.filter((k) => !followingSet.has(k));

  const allKeys = Array.from(new Set([...friendKeys, ...pendingOutKeys, ...pendingInKeys]));
  const [cardsMap, presenceMap] = await Promise.all([
    resolveUserCardsByKeys(allKeys),
    fetchRealtimePresence(friendKeys)
  ]);

  // Fetch active notes (self + friends)
  const now = Date.now();
  const notesMap = new Map();
  if (!db) {
    for (const k of [me.userKey, ...friendKeys]) {
      const n = memNotes.get(k);
      if (n && n.expiresAt > now) notesMap.set(k, n);
    }
  } else {
    const nDocs = await db
      .collection(NOTES_COL)
      .find({ userKey: { $in: [me.userKey, ...friendKeys] }, expiresAt: { $gt: now } })
      .toArray();
    for (const n of nDocs) notesMap.set(n.userKey, n);
  }

  // Fetch last message + unread count per friend room
  const lastMsgByRoom = new Map();
  const unreadByFrom = new Map();
  if (friendKeys.length) {
    const roomIds = friendKeys.map((fk) => makeRoomId(me.userKey, fk));
    if (!db) {
      for (const m of memMessages) {
        if (!roomIds.includes(m.roomId)) continue;
        const prev = lastMsgByRoom.get(m.roomId);
        if (!prev || m.createdAt > prev.createdAt) lastMsgByRoom.set(m.roomId, m);
        if (m.toKey === me.userKey && !m.seenAt) {
          unreadByFrom.set(m.fromKey, (unreadByFrom.get(m.fromKey) || 0) + 1);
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
            { $match: { toKey: me.userKey, fromKey: { $in: friendKeys }, seenAt: null } },
            { $group: { _id: '$fromKey', count: { $sum: 1 } } }
          ])
          .toArray()
      ]);
      for (const row of latestAgg) lastMsgByRoom.set(row._id, row.doc);
      for (const row of unreadAgg) unreadByFrom.set(row._id, row.count);
    }
  }

  const friends = friendKeys
    .map((fk) => {
      const card = cardsMap.get(fk) || normalizeUserCard({}, fk);
      const roomId = makeRoomId(me.userKey, fk);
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
              fromKey: lm.fromKey,
              text: lm.text || '',
              track: lm.track || null,
              createdAt: lm.createdAt,
              seenAt: lm.seenAt || null
            }
          : null,
        note: note
          ? { text: note.text || '', track: note.track || null, updatedAt: note.updatedAt }
          : null,
        presence: pres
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

  const myNoteDoc = notesMap.get(me.userKey);
  const myNote = myNoteDoc
    ? { text: myNoteDoc.text || '', track: myNoteDoc.track || null, updatedAt: myNoteDoc.updatedAt }
    : null;

  return {
    me: {
      userKey: me.userKey,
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
  const fk = String(friendKey || '').trim();
  if (!fk || fk === me.userKey) {
    const err = new Error('Teman tidak valid.');
    err.status = 400;
    throw err;
  }
  const roomId = makeRoomId(me.userKey, fk);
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
      if (m.roomId === roomId && m.toKey === me.userKey && !m.seenAt) {
        m.seenAt = now;
        marked = true;
      }
    }
    if (marked) {
      emitRealtimeEvent([fk], { type: 'chat:seen', roomId, byKey: me.userKey, seenAt: now }).catch(() => {});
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
      fromKey: d.fromKey,
      toKey: d.toKey,
      text: d.text || '',
      track: d.track || null,
      replyTo: d.replyTo || null,
      createdAt: d.createdAt,
      seenAt: d.seenAt || null
    }));

    const upd = await db
      .collection(MESSAGES_COL)
      .updateMany({ roomId, toKey: me.userKey, seenAt: null }, { $set: { seenAt: now } });
    if (upd.modifiedCount > 0) {
      emitRealtimeEvent([fk], { type: 'chat:seen', roomId, byKey: me.userKey, seenAt: now }).catch(() => {});
    }
  }

  return { roomId, messages: list };
}

export async function sendMessage(me, friendKey, { text = '', track = null, replyTo = null } = {}) {
  const fk = String(friendKey || '').trim();
  if (!fk || fk === me.userKey) {
    const err = new Error('Teman tidak valid.');
    err.status = 400;
    throw err;
  }

  const mutual = await isMutualFriend(me.userKey, fk);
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
  const roomId = makeRoomId(me.userKey, fk);
  const msg = {
    id: `m_${now.toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    roomId,
    fromKey: me.userKey,
    toKey: fk,
    text: cleanText,
    track: cleanTrack,
    replyTo: cleanReply,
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

  // Push instantly over Pterodactyl WebSocket hub (0-delay delivery!)
  await emitRealtimeEvent([me.userKey, fk], {
    type: 'chat:message',
    roomId,
    message: msg
  });

  return msg;
}

export async function markRoomSeen(me, friendKey) {
  const fk = String(friendKey || '').trim();
  if (!fk) return { updated: 0 };
  const roomId = makeRoomId(me.userKey, fk);
  const now = Date.now();
  const db = await getDb();
  let updated = 0;

  if (!db) {
    for (const m of memMessages) {
      if (m.roomId === roomId && m.toKey === me.userKey && !m.seenAt) {
        m.seenAt = now;
        updated++;
      }
    }
  } else {
    await ensureIndexes(db);
    const res = await db
      .collection(MESSAGES_COL)
      .updateMany({ roomId, toKey: me.userKey, seenAt: null }, { $set: { seenAt: now } });
    updated = res.modifiedCount || 0;
  }

  if (updated > 0) {
    emitRealtimeEvent([fk], { type: 'chat:seen', roomId, byKey: me.userKey, seenAt: now }).catch(() => {});
  }
  return { updated, seenAt: now };
}

export async function setMyNote(me, { text = '', track = null } = {}) {
  const cleanText = String(text || '').trim().slice(0, MAX_NOTE_TEXT);
  const cleanTrack = sanitizeTrack(track);
  const now = Date.now();
  const db = await getDb();

  if (!cleanText && !cleanTrack) {
    if (!db) memNotes.delete(me.userKey);
    else await db.collection(NOTES_COL).deleteOne({ userKey: me.userKey });
    return { note: null };
  }

  const note = {
    userKey: me.userKey,
    text: cleanText,
    track: cleanTrack,
    updatedAt: now,
    expiresAt: now + NOTE_TTL_MS
  };

  if (!db) {
    memNotes.set(me.userKey, note);
  } else {
    await ensureIndexes(db);
    await db.collection(NOTES_COL).updateOne({ userKey: me.userKey }, { $set: note }, { upsert: true });
  }

  // Notify mutual friends immediately
  try {
    const ov = await getSocialOverview(me);
    const fKeys = (ov.friends || []).map((f) => f.userKey);
    if (fKeys.length) {
      emitRealtimeEvent(fKeys, {
        type: 'social:note',
        userKey: me.userKey,
        note: { text: note.text, track: note.track, updatedAt: note.updatedAt }
      }).catch(() => {});
    }
  } catch {}

  return { note: { text: note.text, track: note.track, updatedAt: note.updatedAt } };
}
