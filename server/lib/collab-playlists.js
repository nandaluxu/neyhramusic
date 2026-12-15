import crypto from 'node:crypto';
import { getDb, isMongoConfigured, upsertTracksCatalog } from './db.js';

const memCollabs = new Map();

function sanitizeTrack(tr) {
  if (!tr || typeof tr !== 'object') return null;
  const title = String(tr.t || tr.title || '').trim();
  if (!title) return null;
  const id = String(tr.id || tr.videoId || '').trim();
  const artist = String(tr.a || tr.artist || 'Artis').trim();
  const album = String(tr.al || tr.album || '').trim();
  const img = String(tr.img || tr.cover || '').trim();
  const d = Math.max(0, Math.round(Number(tr.d || tr.duration || 0)));
  const addedBy = tr.addedBy ? String(tr.addedBy).slice(0, 60) : '';
  return {
    id,
    t: title.slice(0, 180),
    a: artist.slice(0, 140),
    al: album.slice(0, 140),
    d,
    img,
    artistId: tr.artistId ? String(tr.artistId).slice(0, 100) : '',
    ...(addedBy ? { addedBy } : {})
  };
}

function generateCollabToken() {
  return crypto.randomBytes(8).toString('base64url');
}

async function getCollabCol() {
  if (!isMongoConfigured()) return null;
  try {
    const db = await getDb();
    const col = db.collection('collab_playlists');
    return col;
  } catch {
    return null;
  }
}

export async function createOrEnableCollabPlaylist({ owner, playlistId = '', name = 'Playlist Kolaboratif', description = '', tracks = [] } = {}) {
  if (!owner?.uid) return null;
  const cleanName = String(name || 'Playlist Kolaboratif').trim().slice(0, 100) || 'Playlist Kolaboratif';
  const cleanDesc = String(description || '').trim().slice(0, 280);
  const cleanTracks = (Array.isArray(tracks) ? tracks : [])
    .map((tr) => sanitizeTrack({ ...tr, addedBy: tr?.addedBy || owner.name || 'Pemilik' }))
    .filter(Boolean)
    .slice(0, 300);

  if (cleanTracks.length) {
    upsertTracksCatalog(cleanTracks).catch(() => {});
  }

  const col = await getCollabCol();
  const now = new Date();

  // Reuse existing collab playlist if owner already enabled collab for this playlistId
  if (playlistId) {
    let existing = null;
    if (col) {
      existing = await col.findOne({ ownerUid: owner.uid, sourcePlaylistId: String(playlistId) });
    } else {
      for (const v of memCollabs.values()) {
        if (v.ownerUid === owner.uid && v.sourcePlaylistId === String(playlistId)) {
          existing = v;
          break;
        }
      }
    }
    if (existing) {
      const updated = {
        ...existing,
        name: cleanName,
        description: cleanDesc,
        tracks: cleanTracks.length ? cleanTracks : existing.tracks,
        updatedAt: now
      };
      if (col) {
        await col.updateOne(
          { token: existing.token },
          { $set: { name: updated.name, description: updated.description, tracks: updated.tracks, updatedAt: now } }
        );
      } else {
        memCollabs.set(existing.token, updated);
      }
      return updated;
    }
  }

  const token = generateCollabToken();
  const doc = {
    token,
    sourcePlaylistId: String(playlistId || ''),
    ownerUid: owner.uid,
    ownerName: String(owner.name || 'Pengguna').slice(0, 80),
    ownerAvatar: String(owner.avatar || ''),
    name: cleanName,
    description: cleanDesc,
    tracks: cleanTracks,
    collaborators: [
      {
        uid: owner.uid,
        name: String(owner.name || 'Pengguna').slice(0, 80),
        avatar: String(owner.avatar || ''),
        role: 'owner',
        joinedAt: now
      }
    ],
    createdAt: now,
    updatedAt: now
  };

  if (col) {
    await col.insertOne(doc);
  } else {
    memCollabs.set(token, doc);
  }
  return doc;
}

export async function getCollabPlaylist(token) {
  const clean = String(token || '').trim();
  if (!clean) return null;
  const col = await getCollabCol();
  if (col) {
    return col.findOne({ token: clean }, { projection: { _id: 0 } });
  }
  return memCollabs.get(clean) || null;
}

export async function listUserCollabPlaylists(uid) {
  if (!uid) return [];
  const col = await getCollabCol();
  if (col) {
    return col
      .find(
        { $or: [{ ownerUid: uid }, { 'collaborators.uid': uid }] },
        { projection: { _id: 0 } }
      )
      .sort({ updatedAt: -1 })
      .limit(40)
      .toArray();
  }
  const out = [];
  for (const v of memCollabs.values()) {
    if (v.ownerUid === uid || (v.collaborators || []).some((c) => c.uid === uid)) {
      out.push(v);
    }
  }
  return out.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export async function joinCollabPlaylist(token, user) {
  if (!token || !user?.uid) return null;
  const existing = await getCollabPlaylist(token);
  if (!existing) return null;

  const already = existing.ownerUid === user.uid || (existing.collaborators || []).some((c) => c.uid === user.uid);
  if (already) return existing;

  const member = {
    uid: user.uid,
    name: String(user.name || 'Pengguna').slice(0, 80),
    avatar: String(user.avatar || ''),
    role: 'editor',
    joinedAt: new Date()
  };

  const col = await getCollabCol();
  if (col) {
    await col.updateOne(
      { token: existing.token },
      { $push: { collaborators: member }, $set: { updatedAt: new Date() } }
    );
    return getCollabPlaylist(existing.token);
  }

  existing.collaborators = [...(existing.collaborators || []), member];
  existing.updatedAt = new Date();
  memCollabs.set(existing.token, existing);
  return existing;
}

export async function mutateCollabTracks(token, user, { action = 'add', track = null, trackId = '', trackTitle = '' } = {}) {
  if (!token || !user?.uid) return { error: 'unauthorized' };
  const existing = await getCollabPlaylist(token);
  if (!existing) return { error: 'not_found' };

  const isMember = existing.ownerUid === user.uid || (existing.collaborators || []).some((c) => c.uid === user.uid);
  if (!isMember) return { error: 'forbidden' };

  let nextTracks = Array.isArray(existing.tracks) ? [...existing.tracks] : [];

  if (action === 'add') {
    const clean = sanitizeTrack({ ...track, addedBy: user.name || 'Kontributor' });
    if (!clean) return { error: 'invalid_track' };
    const dup = nextTracks.some((t) => (clean.id && t.id ? t.id === clean.id : t.t.toLowerCase() === clean.t.toLowerCase()));
    if (!dup) {
      nextTracks.push(clean);
      upsertTracksCatalog([clean]).catch(() => {});
    }
  } else if (action === 'remove') {
    const idTarget = String(trackId || '').trim();
    const titleTarget = String(trackTitle || '').trim().toLowerCase();
    nextTracks = nextTracks.filter((t) => {
      if (idTarget && t.id) return t.id !== idTarget;
      if (titleTarget) return t.t.toLowerCase() !== titleTarget;
      return true;
    });
  } else {
    return { error: 'invalid_action' };
  }

  const now = new Date();
  const col = await getCollabCol();
  if (col) {
    await col.updateOne(
      { token: existing.token },
      { $set: { tracks: nextTracks.slice(0, 300), updatedAt: now } }
    );
    return { playlist: await getCollabPlaylist(existing.token) };
  }

  existing.tracks = nextTracks.slice(0, 300);
  existing.updatedAt = now;
  memCollabs.set(existing.token, existing);
  return { playlist: existing };
}

export async function deleteCollabPlaylist(token, uid) {
  if (!token || !uid) return { error: 'unauthorized' };
  const existing = await getCollabPlaylist(token);
  if (!existing) return { error: 'not_found' };
  if (existing.ownerUid !== uid) return { error: 'forbidden' };

  const col = await getCollabCol();
  if (col) {
    await col.deleteOne({ token: existing.token });
  } else {
    memCollabs.delete(existing.token);
  }
  return { deleted: true };
}

export async function syncUserProfileInCollabPlaylists({ uid = '', name = '', avatar } = {}) {
  const cleanUid = String(uid || '').trim();
  const cleanName = String(name || '').trim().slice(0, 80);
  if (!cleanUid || (!cleanName && typeof avatar !== 'string')) return { updated: 0 };

  const ownerSet = {};
  const memberSet = {};
  if (cleanName) {
    ownerSet.ownerName = cleanName;
    memberSet['collaborators.$[c].name'] = cleanName;
  }
  if (typeof avatar === 'string') {
    ownerSet.ownerAvatar = avatar.slice(0, 250000);
    memberSet['collaborators.$[c].avatar'] = avatar.slice(0, 250000);
  }

  let updated = 0;
  const col = await getCollabCol();
  if (col) {
    const [r1, r2] = await Promise.all([
      col.updateMany({ ownerUid: cleanUid }, { $set: ownerSet }).catch(() => null),
      col.updateMany({ 'collaborators.uid': cleanUid }, { $set: memberSet }, { arrayFilters: [{ 'c.uid': cleanUid }] }).catch(() => null)
    ]);
    updated += (r1?.modifiedCount || 0) + (r2?.modifiedCount || 0);
  }

  for (const [token, doc] of memCollabs.entries()) {
    let changed = false;
    if (doc.ownerUid === cleanUid) {
      if (cleanName) doc.ownerName = cleanName;
      if (typeof avatar === 'string') doc.ownerAvatar = avatar.slice(0, 250000);
      changed = true;
    }
    if (Array.isArray(doc.collaborators)) {
      doc.collaborators = doc.collaborators.map((c) => {
        if (c && c.uid === cleanUid) {
          changed = true;
          return {
            ...c,
            ...(cleanName ? { name: cleanName } : {}),
            ...(typeof avatar === 'string' ? { avatar: avatar.slice(0, 250000) } : {})
          };
        }
        return c;
      });
    }
    if (changed) {
      memCollabs.set(token, doc);
      updated++;
    }
  }
  return { updated };
}
