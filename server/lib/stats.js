/* Listening statistics & global leaderboard (MongoDB, logged-in users only) */
import { getDb, isMongoConfigured } from './db.js';

const COLLECTION = 'listening_stats';
const MAX_DELTA_SEC = 65;
const MAX_ARTISTS = 120;
const MAX_TRACKS = 150;
const RATE_WINDOW_MS = 4000;

/* In-memory fallback + light anti-spam guard when MongoDB is not configured locally */
const memoryStore = new Map();
const lastBeatAt = new Map();

function getWibDateAndHour(now = new Date()) {
  const wibMs = now.getTime() + 7 * 3600 * 1000;
  const d = new Date(wibMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return { dateKey: `${y}-${m}-${day}`, hour: d.getUTCHours() };
}

function prevDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) - 86400000);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function cleanArtistKey(raw = '') {
  return String(raw || '')
    .split(/,|&|\bx\b|\bfeat\.?\b|\bft\.?\b/i)[0]
    .replace(/\s*(?:-\s*topic|vevo)$/i, '')
    .trim();
}

function slugKey(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function computePersona(hourlySeconds = []) {
  let maxHour = -1;
  let maxVal = 0;
  for (let h = 0; h < 24; h++) {
    const v = Number(hourlySeconds[h]) || 0;
    if (v > maxVal) {
      maxVal = v;
      maxHour = h;
    }
  }
  if (maxHour < 0 || maxVal <= 0) {
    return { title: 'Pendengar Baru', desc: 'Putar beberapa lagu untuk melihat polamu', peakHour: null };
  }
  if (maxHour >= 22 || maxHour < 5) {
    return { title: 'Burung Hantu', desc: `Paling aktif sekitar pukul ${String(maxHour).padStart(2, '0')}:00 WIB`, peakHour: maxHour };
  }
  if (maxHour >= 5 && maxHour < 11) {
    return { title: 'Pecinta Pagi', desc: `Paling aktif sekitar pukul ${String(maxHour).padStart(2, '0')}:00 WIB`, peakHour: maxHour };
  }
  if (maxHour >= 11 && maxHour < 17) {
    return { title: 'Teman Siang', desc: `Paling aktif sekitar pukul ${String(maxHour).padStart(2, '0')}:00 WIB`, peakHour: maxHour };
  }
  return { title: 'Penikmat Senja', desc: `Paling aktif sekitar pukul ${String(maxHour).padStart(2, '0')}:00 WIB`, peakHour: maxHour };
}

function computeBadges(doc) {
  const totalSec = Number(doc.totalSeconds) || 0;
  const totalPlays = Number(doc.totalPlays) || 0;
  const artistCount = Object.keys(doc.artists || {}).length;
  const topTrackPlays = Object.values(doc.tracks || {}).reduce((m, t) => Math.max(m, Number(t.plays) || 0), 0);
  const bestStreak = Number(doc.streak?.longestDays) || 0;
  const badges = [];

  if (totalSec >= 600) badges.push({ id: 'first-10m', name: 'Pemanasan', desc: '10+ menit mendengarkan' });
  if (totalSec >= 3600) badges.push({ id: 'hour-1', name: 'Penikmat Musik', desc: '1+ jam total waktu dengar' });
  if (totalSec >= 36000) badges.push({ id: 'hour-10', name: 'Maraton Audio', desc: '10+ jam total waktu dengar' });
  if (totalPlays >= 50) badges.push({ id: 'plays-50', name: 'Kolektor Putaran', desc: '50+ lagu diputar' });
  if (artistCount >= 10) badges.push({ id: 'explorer', name: 'Penjelajah Artis', desc: '10+ artis berbeda' });
  if (topTrackPlays >= 10) badges.push({ id: 'superfan', name: 'Lagu Andalan', desc: '1 lagu diputar 10x+' });
  if (bestStreak >= 3) badges.push({ id: 'streak-3', name: 'Konsisten', desc: 'Streak 3+ hari beruntun' });
  if (bestStreak >= 7) badges.push({ id: 'streak-7', name: 'Pecandu Nada', desc: 'Streak 7+ hari beruntun' });
  return badges;
}

function createEmptyDoc(user) {
  return {
    _id: user.userKey,
    userKey: user.userKey,
    accountId: user.accountId || '',
    name: user.name || 'Pengguna Neyhra',
    handle: user.handle || '',
    avatar: user.avatar || '',
    verified: Boolean(user.verified),
    totalSeconds: 0,
    totalPlays: 0,
    artists: {},
    tracks: {},
    dailySeconds: {},
    hourlySeconds: new Array(24).fill(0),
    streak: { currentDays: 0, longestDays: 0, lastDate: '' },
    updatedAt: new Date()
  };
}

function pruneMapBySeconds(obj, limit) {
  const entries = Object.entries(obj || {});
  if (entries.length <= limit) return obj;
  entries.sort((a, b) => (Number(b[1]?.seconds) || 0) - (Number(a[1]?.seconds) || 0));
  return Object.fromEntries(entries.slice(0, limit));
}

function pruneDailyMap(daily, keepDays = 30) {
  const entries = Object.entries(daily || {});
  if (entries.length <= keepDays) return daily;
  entries.sort((a, b) => b[0].localeCompare(a[0]));
  return Object.fromEntries(entries.slice(0, keepDays));
}

export async function recordListeningHeartbeat(user, payload = {}) {
  if (!user?.userKey) return { tracked: false, reason: 'login_required' };

  const deltaSec = Math.min(MAX_DELTA_SEC, Math.max(0, Math.round(Number(payload.deltaSec) || 0)));
  const countPlay = Boolean(payload.countPlay);
  if (deltaSec <= 0 && !countPlay) return { tracked: false, reason: 'empty_delta' };

  const nowMs = Date.now();
  const prevMs = lastBeatAt.get(user.userKey) || 0;
  if (deltaSec > 0 && nowMs - prevMs < RATE_WINDOW_MS && !countPlay) {
    return { tracked: false, reason: 'throttled' };
  }
  lastBeatAt.set(user.userKey, nowMs);

  const track = payload.track && typeof payload.track === 'object' ? payload.track : null;
  const trackId = track?.id ? String(track.id).trim().slice(0, 80) : '';
  const trackTitle = track?.title ? String(track.title).trim().slice(0, 160) : '';
  const rawArtist = track?.artist ? String(track.artist).trim().slice(0, 160) : '';
  const primaryArtist = cleanArtistKey(rawArtist) || rawArtist;
  const artistKey = slugKey(primaryArtist);
  const trackKey = trackId || slugKey(`${trackTitle}-${primaryArtist}`);

  const { dateKey, hour } = getWibDateAndHour();

  let doc = null;
  const db = isMongoConfigured() ? await getDb().catch(() => null) : null;
  if (db) {
    doc = await db.collection(COLLECTION).findOne({ _id: user.userKey });
  } else {
    doc = memoryStore.get(user.userKey) || null;
  }
  if (!doc) doc = createEmptyDoc(user);

  /* Refresh user snapshot */
  if (user.name) doc.name = String(user.name).slice(0, 60);
  if (user.handle) doc.handle = String(user.handle).slice(0, 60);
  if (user.accountId) doc.accountId = String(user.accountId).slice(0, 12);
  if (typeof user.avatar === 'string' && (user.avatar || user.avatarExplicit)) {
    doc.avatar = user.avatar.slice(0, 250000);
  }
  if (user.verified !== undefined) doc.verified = Boolean(user.verified);

  /* Accumulate totals */
  doc.totalSeconds = (Number(doc.totalSeconds) || 0) + deltaSec;
  if (countPlay) doc.totalPlays = (Number(doc.totalPlays) || 0) + 1;

  /* Daily & hourly charts */
  doc.dailySeconds = doc.dailySeconds && typeof doc.dailySeconds === 'object' ? doc.dailySeconds : {};
  doc.dailySeconds[dateKey] = (Number(doc.dailySeconds[dateKey]) || 0) + deltaSec;
  doc.dailySeconds = pruneDailyMap(doc.dailySeconds, 30);

  if (!Array.isArray(doc.hourlySeconds) || doc.hourlySeconds.length !== 24) {
    doc.hourlySeconds = new Array(24).fill(0);
  }
  doc.hourlySeconds[hour] = (Number(doc.hourlySeconds[hour]) || 0) + deltaSec;

  /* Daily streak */
  doc.streak = doc.streak && typeof doc.streak === 'object' ? doc.streak : { currentDays: 0, longestDays: 0, lastDate: '' };
  if (doc.streak.lastDate !== dateKey) {
    if (doc.streak.lastDate === prevDateKey(dateKey)) {
      doc.streak.currentDays = (Number(doc.streak.currentDays) || 0) + 1;
    } else {
      doc.streak.currentDays = 1;
    }
    doc.streak.lastDate = dateKey;
    if (doc.streak.currentDays > (Number(doc.streak.longestDays) || 0)) {
      doc.streak.longestDays = doc.streak.currentDays;
    }
  }

  /* Artist breakdown */
  doc.artists = doc.artists && typeof doc.artists === 'object' ? doc.artists : {};
  if (artistKey && primaryArtist) {
    const prevA = doc.artists[artistKey] || {
      key: artistKey,
      name: primaryArtist,
      artistId: '',
      seconds: 0,
      plays: 0,
      img: ''
    };
    prevA.name = primaryArtist;
    if (track?.artistId) prevA.artistId = String(track.artistId).slice(0, 120);
    if (track?.img && !prevA.img) prevA.img = String(track.img).slice(0, 500);
    prevA.seconds = (Number(prevA.seconds) || 0) + deltaSec;
    if (countPlay) prevA.plays = (Number(prevA.plays) || 0) + 1;
    prevA.lastPlayedAt = nowMs;
    doc.artists[artistKey] = prevA;
    doc.artists = pruneMapBySeconds(doc.artists, MAX_ARTISTS);
  }

  /* Track breakdown */
  doc.tracks = doc.tracks && typeof doc.tracks === 'object' ? doc.tracks : {};
  if (trackKey && trackTitle) {
    const prevT = doc.tracks[trackKey] || {
      id: trackId,
      title: trackTitle,
      artist: rawArtist || primaryArtist,
      artistId: '',
      img: '',
      duration: 0,
      seconds: 0,
      plays: 0
    };
    prevT.title = trackTitle;
    if (rawArtist) prevT.artist = rawArtist;
    if (track?.artistId) prevT.artistId = String(track.artistId).slice(0, 120);
    if (track?.img) prevT.img = String(track.img).slice(0, 500);
    if (Number(track?.duration) > 0) prevT.duration = Number(track.duration);
    prevT.seconds = (Number(prevT.seconds) || 0) + deltaSec;
    if (countPlay) prevT.plays = (Number(prevT.plays) || 0) + 1;
    prevT.lastPlayedAt = nowMs;
    doc.tracks[trackKey] = prevT;
    doc.tracks = pruneMapBySeconds(doc.tracks, MAX_TRACKS);
  }

  doc.updatedAt = new Date();

  if (db) {
    await db.collection(COLLECTION).replaceOne({ _id: user.userKey }, doc, { upsert: true });
  } else {
    memoryStore.set(user.userKey, doc);
  }

  return {
    tracked: true,
    totalSeconds: doc.totalSeconds,
    totalPlays: doc.totalPlays,
    streakDays: doc.streak.currentDays
  };
}

function buildLast7Days(dailySeconds = {}) {
  const { dateKey: today } = getWibDateAndHour();
  const days = [];
  let cursor = today;
  for (let i = 0; i < 7; i++) {
    days.unshift({ date: cursor, seconds: Number(dailySeconds[cursor]) || 0 });
    cursor = prevDateKey(cursor);
  }
  return days;
}

function toEpochMs(val) {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const ms = new Date(val).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

async function enrichDocsWithLatestProfiles(db, docs = []) {
  if (!db || !Array.isArray(docs) || !docs.length) return docs;
  const userKeys = [];
  const accountIds = [];
  for (const d of docs) {
    const uk = String(d?.userKey || d?._id || '').trim();
    if (uk) userKeys.push(uk);
    const aid = String(d?.accountId || '').trim().toUpperCase();
    if (aid) accountIds.push(aid);
  }
  const uniqKeys = [...new Set(userKeys)];
  const uniqAids = [...new Set(accountIds)];

  const [usersList, profilesList] = await Promise.all([
    uniqKeys.length
      ? db
          .collection('users')
          .find({ _id: { $in: uniqKeys } }, { projection: { _id: 1, uid: 1, accountId: 1, name: 1, avatar: 1, updatedAt: 1 } })
          .toArray()
          .catch(() => [])
      : [],
    uniqKeys.length || uniqAids.length
      ? db
          .collection('public_profiles')
          .find(
            {
              $or: [
                ...(uniqKeys.length ? [{ uid: { $in: uniqKeys } }] : []),
                ...(uniqAids.length ? [{ accountId: { $in: uniqAids } }] : [])
              ]
            },
            { projection: { _id: 1, uid: 1, accountId: 1, handle: 1, name: 1, avatar: 1, verified: 1, updatedAt: 1 } }
          )
          .toArray()
          .catch(() => [])
      : []
  ]);

  const userById = new Map();
  for (const u of usersList) {
    const id = String(u.uid || u._id || '').trim();
    if (id) userById.set(id, u);
  }

  const bestPubByUid = new Map();
  const bestPubByAid = new Map();
  for (const p of profilesList) {
    const ts = toEpochMs(p.updatedAt);
    const pUid = String(p.uid || '').trim();
    const pAid = String(p.accountId || '').trim().toUpperCase();
    if (pUid) {
      const prev = bestPubByUid.get(pUid);
      if (!prev || ts >= toEpochMs(prev.updatedAt)) bestPubByUid.set(pUid, p);
    }
    if (pAid) {
      const prev = bestPubByAid.get(pAid);
      if (!prev || ts >= toEpochMs(prev.updatedAt)) bestPubByAid.set(pAid, p);
    }
  }

  return docs.map((d) => {
    const uk = String(d.userKey || d._id || '').trim();
    const aid = String(d.accountId || '').trim().toUpperCase();
    const cloud = userById.get(uk) || null;
    const pub = bestPubByUid.get(uk) || (aid ? bestPubByAid.get(aid) : null) || null;

    const cloudTs = toEpochMs(cloud?.updatedAt);
    const pubTs = toEpochMs(pub?.updatedAt);

    let bestName = d.name || 'Pengguna Neyhra';
    let bestAvatar = d.avatar || '';
    let bestHandle = d.handle || '';
    let bestVerified = Boolean(d.verified);

    if (cloud && pub) {
      const newer = pubTs >= cloudTs ? pub : cloud;
      const older = pubTs >= cloudTs ? cloud : pub;
      if (newer.name) bestName = String(newer.name).trim().slice(0, 60);
      else if (older.name) bestName = String(older.name).trim().slice(0, 60);
      if (typeof newer.avatar === 'string') bestAvatar = newer.avatar;
      else if (typeof older.avatar === 'string') bestAvatar = older.avatar;
      if (pub.handle) bestHandle = String(pub.handle).slice(0, 60);
      if (pub.verified) bestVerified = true;
    } else if (cloud) {
      if (cloud.name) bestName = String(cloud.name).trim().slice(0, 60);
      if (typeof cloud.avatar === 'string') bestAvatar = cloud.avatar;
    } else if (pub) {
      if (pub.name) bestName = String(pub.name).trim().slice(0, 60);
      if (typeof pub.avatar === 'string') bestAvatar = pub.avatar;
      if (pub.handle) bestHandle = String(pub.handle).slice(0, 60);
      if (pub.verified) bestVerified = true;
    }

    return {
      ...d,
      name: bestName,
      avatar: bestAvatar,
      handle: bestHandle,
      verified: bestVerified
    };
  });
}

export async function syncUserProfileInStats({ userKey = '', uid = '', accountId = '', handle = '', name = '', avatar, verified, publicStats } = {}) {
  const cleanUid = String(userKey || uid || '').trim();
  const cleanAid = String(accountId || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const cleanName = String(name || '').trim().slice(0, 60);
  const cleanHandle = String(handle || '').trim().slice(0, 60);
  if (!cleanUid && !cleanAid) return { updated: 0 };

  const setFields = { updatedAt: Date.now() };
  if (cleanName) setFields.name = cleanName;
  if (cleanHandle) setFields.handle = cleanHandle;
  if (cleanAid) setFields.accountId = cleanAid;
  if (typeof avatar === 'string') setFields.avatar = avatar.slice(0, 250000);
  if (typeof verified === 'boolean') setFields.verified = verified;
  if (typeof publicStats === 'boolean') setFields.publicStats = publicStats;

  const targetKeys = new Set();
  if (cleanUid) targetKeys.add(cleanUid);
  if (cleanAid) targetKeys.add(`acct:${cleanAid}`);

  let updated = 0;
  for (const [k, doc] of memoryStore.entries()) {
    if (targetKeys.has(k) || (cleanAid && String(doc?.accountId || '').toUpperCase() === cleanAid)) {
      memoryStore.set(k, { ...doc, ...setFields });
      updated++;
    }
  }

  const db = isMongoConfigured() ? await getDb().catch(() => null) : null;
  if (db) {
    const or = [];
    if (targetKeys.size) or.push({ _id: { $in: [...targetKeys] } });
    if (cleanAid) or.push({ accountId: cleanAid });
    if (or.length) {
      const res = await db.collection(COLLECTION).updateMany({ $or: or }, { $set: setFields }).catch(() => null);
      if (res?.modifiedCount) updated = Math.max(updated, res.modifiedCount);
    }
  }
  return { updated };
}

export async function getUserListeningStats(user) {
  if (!user?.userKey) return null;
  const db = isMongoConfigured() ? await getDb().catch(() => null) : null;
  let doc = null;
  let myRank = null;

  if (db) {
    const col = db.collection(COLLECTION);
    doc = await col.findOne({ _id: user.userKey });
    if (!doc && user.accountId) {
      doc = await col.findOne({ accountId: String(user.accountId).toUpperCase() });
    }
    if (doc && (Number(doc.totalSeconds) || 0) > 0) {
      const ahead = await col.countDocuments({ totalSeconds: { $gt: Number(doc.totalSeconds) || 0 } });
      myRank = ahead + 1;
    }
  } else {
    doc = memoryStore.get(user.userKey) || null;
    if (doc && (Number(doc.totalSeconds) || 0) > 0) {
      let ahead = 0;
      for (const other of memoryStore.values()) {
        if ((Number(other.totalSeconds) || 0) > (Number(doc.totalSeconds) || 0)) ahead++;
      }
      myRank = ahead + 1;
    }
  }

  if (!doc) doc = createEmptyDoc(user);
  else if (db) {
    const [enriched] = await enrichDocsWithLatestProfiles(db, [doc]);
    if (enriched) doc = enriched;
  }

  const topArtists = Object.values(doc.artists || {})
    .sort((a, b) => (Number(b.seconds) || 0) - (Number(a.seconds) || 0))
    .slice(0, 15);
  const topTracks = Object.values(doc.tracks || {})
    .sort((a, b) => (Number(b.plays) || 0) - (Number(a.plays) || 0) || (Number(b.seconds) || 0) - (Number(a.seconds) || 0))
    .slice(0, 20);

  const { dateKey: today } = getWibDateAndHour();
  const isStreakActive = doc.streak?.lastDate === today || doc.streak?.lastDate === prevDateKey(today);

  return {
    user: {
      name: doc.name || user.name || 'Pengguna Neyhra',
      handle: doc.handle || user.handle || '',
      accountId: doc.accountId || user.accountId || '',
      avatar: doc.avatar || user.avatar || '',
      verified: Boolean(doc.verified)
    },
    totalSeconds: Number(doc.totalSeconds) || 0,
    totalPlays: Number(doc.totalPlays) || 0,
    uniqueArtists: Object.keys(doc.artists || {}).length,
    uniqueTracks: Object.keys(doc.tracks || {}).length,
    streak: {
      currentDays: isStreakActive ? Number(doc.streak?.currentDays) || 0 : 0,
      longestDays: Number(doc.streak?.longestDays) || 0,
      lastDate: doc.streak?.lastDate || ''
    },
    last7Days: buildLast7Days(doc.dailySeconds),
    persona: computePersona(doc.hourlySeconds),
    badges: computeBadges(doc),
    topArtists,
    topTracks,
    myRank
  };
}

export async function getListeningLeaderboard({ sort = 'time', limit = 25 } = {}) {
  const safeLimit = Math.min(50, Math.max(5, Number(limit) || 25));
  const sortMode = ['time', 'plays', 'streak'].includes(sort) ? sort : 'time';

  let docs = [];
  const db = isMongoConfigured() ? await getDb().catch(() => null) : null;
  if (db) {
    const sortSpec =
      sortMode === 'plays'
        ? { totalPlays: -1, totalSeconds: -1 }
        : sortMode === 'streak'
          ? { 'streak.longestDays': -1, totalSeconds: -1 }
          : { totalSeconds: -1, totalPlays: -1 };
    docs = await db
      .collection(COLLECTION)
      .find({ totalSeconds: { $gt: 0 } })
      .sort(sortSpec)
      .limit(safeLimit)
      .toArray();
  } else {
    docs = Array.from(memoryStore.values())
      .filter((d) => (Number(d.totalSeconds) || 0) > 0)
      .sort((a, b) => {
        if (sortMode === 'plays') return (b.totalPlays || 0) - (a.totalPlays || 0) || (b.totalSeconds || 0) - (a.totalSeconds || 0);
        if (sortMode === 'streak') return (b.streak?.longestDays || 0) - (a.streak?.longestDays || 0) || (b.totalSeconds || 0) - (a.totalSeconds || 0);
        return (b.totalSeconds || 0) - (a.totalSeconds || 0) || (b.totalPlays || 0) - (a.totalPlays || 0);
      })
      .slice(0, safeLimit);
  }

  if (db && docs.length) {
    docs = await enrichDocsWithLatestProfiles(db, docs);
  }

  return docs.map((d, idx) => {
    const topArtist = Object.values(d.artists || {}).sort((a, b) => (b.seconds || 0) - (a.seconds || 0))[0] || null;
    const topTrack = Object.values(d.tracks || {}).sort((a, b) => (b.plays || 0) - (a.plays || 0))[0] || null;
    return {
      rank: idx + 1,
      userKey: d.userKey || d._id,
      accountId: d.accountId || '',
      name: d.name || 'Pengguna Neyhra',
      avatar: d.avatar || '',
      verified: Boolean(d.verified),
      totalSeconds: Number(d.totalSeconds) || 0,
      totalPlays: Number(d.totalPlays) || 0,
      uniqueArtists: Object.keys(d.artists || {}).length,
      streakDays: Number(d.streak?.longestDays) || 0,
      topArtistName: topArtist?.name || '',
      topTrackTitle: topTrack?.title || ''
    };
  });
}

export async function getPublicUserListeningStats(rawIdentifier = '') {
  const raw = String(rawIdentifier || '').trim();
  if (!raw) return null;
  const cleanHandle = raw.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 60);
  const cleanAid = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const db = isMongoConfigured() ? await getDb().catch(() => null) : null;

  let pub = null;
  let userDoc = null;
  let doc = null;

  if (db) {
    const pubOr = [];
    if (cleanHandle) pubOr.push({ _id: cleanHandle }, { handle: cleanHandle });
    if (cleanAid.length === 6) pubOr.push({ accountId: cleanAid });
    pubOr.push({ uid: raw });
    pub = await db.collection('public_profiles').findOne({ $or: pubOr }, { sort: { updatedAt: -1 } }).catch(() => null);

    const uidCandidate = String(pub?.uid || raw || '').trim();
    const aidCandidate = String(pub?.accountId || (cleanAid.length === 6 ? cleanAid : '')).trim().toUpperCase();

    const userOr = [];
    if (uidCandidate) userOr.push({ _id: uidCandidate }, { uid: uidCandidate });
    if (aidCandidate) userOr.push({ accountId: aidCandidate });
    if (userOr.length) {
      userDoc = await db.collection('users').findOne({ $or: userOr }).catch(() => null);
    }

    const statsOr = [];
    const resolvedUid = String(pub?.uid || userDoc?.uid || userDoc?._id || '').trim();
    const resolvedAid = String(pub?.accountId || userDoc?.accountId || (cleanAid.length === 6 ? cleanAid : '')).trim().toUpperCase();
    if (resolvedUid) statsOr.push({ _id: resolvedUid }, { userKey: resolvedUid });
    if (resolvedAid) statsOr.push({ _id: `acct:${resolvedAid}` }, { accountId: resolvedAid });
    if (cleanHandle) statsOr.push({ handle: cleanHandle });
    if (pub?.handle) statsOr.push({ handle: String(pub.handle).toLowerCase() });
    if (statsOr.length) {
      doc = await db.collection(COLLECTION).findOne({ $or: statsOr }, { sort: { totalSeconds: -1 } }).catch(() => null);
    }
  } else {
    for (const d of memoryStore.values()) {
      const dHandle = String(d.handle || '').toLowerCase();
      const dAid = String(d.accountId || '').toUpperCase();
      if (d._id === raw || d.userKey === raw || (cleanAid.length === 6 && dAid === cleanAid) || (cleanHandle && dHandle === cleanHandle)) {
        doc = d;
        break;
      }
    }
  }

  if (!doc && !pub && !userDoc) return null;

  if (doc && db) {
    const [enriched] = await enrichDocsWithLatestProfiles(db, [doc]);
    if (enriched) doc = enriched;
  }

  const isHidden = pub?.publicStats === false || doc?.publicStats === false;
  const userInfo = {
    name: doc?.name || pub?.name || userDoc?.name || raw,
    handle: doc?.handle || pub?.handle || cleanHandle,
    accountId: doc?.accountId || pub?.accountId || userDoc?.accountId || '',
    avatar: doc?.avatar || pub?.avatar || userDoc?.avatar || '',
    verified: Boolean(doc?.verified || pub?.verified)
  };

  if (isHidden) {
    return { hidden: true, user: userInfo, stats: null };
  }

  let myRank = null;
  const totalSec = Number(doc?.totalSeconds) || 0;
  if (doc && totalSec > 0) {
    if (db) {
      const ahead = await db.collection(COLLECTION).countDocuments({ totalSeconds: { $gt: totalSec } }).catch(() => 0);
      myRank = ahead + 1;
    } else {
      let ahead = 0;
      for (const other of memoryStore.values()) {
        if ((Number(other.totalSeconds) || 0) > totalSec) ahead++;
      }
      myRank = ahead + 1;
    }
  }

  const baseDoc = doc || createEmptyDoc({ userKey: userInfo.handle || raw, ...userInfo });
  const topArtists = Object.values(baseDoc.artists || {})
    .sort((a, b) => (Number(b.seconds) || 0) - (Number(a.seconds) || 0))
    .slice(0, 8);
  const topTracks = Object.values(baseDoc.tracks || {})
    .sort((a, b) => (Number(b.plays) || 0) - (Number(a.plays) || 0) || (Number(b.seconds) || 0) - (Number(a.seconds) || 0))
    .slice(0, 10);

  const { dateKey: today } = getWibDateAndHour();
  const isStreakActive = baseDoc.streak?.lastDate === today || baseDoc.streak?.lastDate === prevDateKey(today);

  return {
    hidden: false,
    user: userInfo,
    stats: {
      user: userInfo,
      totalSeconds: Number(baseDoc.totalSeconds) || 0,
      totalPlays: Number(baseDoc.totalPlays) || 0,
      uniqueArtists: Object.keys(baseDoc.artists || {}).length,
      uniqueTracks: Object.keys(baseDoc.tracks || {}).length,
      streak: {
        currentDays: isStreakActive ? Number(baseDoc.streak?.currentDays) || 0 : 0,
        longestDays: Number(baseDoc.streak?.longestDays) || 0,
        lastDate: baseDoc.streak?.lastDate || ''
      },
      last7Days: buildLast7Days(baseDoc.dailySeconds),
      persona: computePersona(baseDoc.hourlySeconds),
      badges: computeBadges(baseDoc),
      topArtists,
      topTracks,
      myRank
    }
  };
}
