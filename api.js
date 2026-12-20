/* NeyhraMusic built-in same-origin API client */
(function () {
  function hdThumb(url, size = 544) {
    if (!url) return '';
    let u = String(url);
    if (/=w\d+-h\d+/i.test(u)) {
      u = u.replace(/=w\d+-h\d+[^&\s]*/i, `=w${size}-h${size}-l90-rj`);
    } else if (/=s\d+/i.test(u)) {
      u = u.replace(/=s\d+[^&\s]*/i, `=s${size}-c-k-c0x00ffffff-no-rj`);
    } else if (/\/(default|mqdefault|sddefault)\.(jpg|webp)/i.test(u)) {
      u = u.replace(/\/(default|mqdefault|sddefault)\.(jpg|webp)/i, '/hqdefault.$2');
    }
    return u;
  }

  function bestThumb(thumbs, size = 544) {
    if (!Array.isArray(thumbs) || !thumbs.length) return '';
    const sorted = [...thumbs].sort((a, b) => (b.width || 0) - (a.width || 0));
    const raw = sorted[0]?.url || thumbs[thumbs.length - 1]?.url || '';
    return hdThumb(raw, size);
  }

  function mapTrack(item) {
    if (!item || !item.id) return null;
    const artists = Array.isArray(item.artists) ? item.artists : [];
    const primaryArtist = artists[0] || null;
    const artistText = artists.length
      ? artists.map((a) => a.name).join(', ')
      : item.author || (item.subtitle ? item.subtitle.split('•')[0].trim() : 'NeyhraMusic');
    return {
      id: item.id,
      t: item.title || 'Tanpa judul',
      a: artistText,
      artistId: primaryArtist?.id || item.channelId || '',
      al: item.album?.name || '',
      albumId: item.album?.id || '',
      d: Number(item.durationSeconds) || 0,
      e: item.explicit ? 1 : 0,
      img: bestThumb(item.thumbnails),
      type: item.type || 'song',
      plays: item.plays || ''
    };
  }

  function mapCollectionCard(item) {
    if (!item || !item.id) return null;
    const isAlbum = item.type === 'album' || item.type === 'ep' || item.type === 'single' || String(item.id).startsWith('MPREb');
    const isArtist = item.type === 'artist' || String(item.id).startsWith('UC');
    const kind = isArtist ? 'artist' : isAlbum ? 'album' : 'playlist';
    return {
      id: item.id,
      kind,
      t: item.title || 'Tanpa judul',
      d: item.subtitle || [item.type, item.year].filter(Boolean).join(' · ') || 'Koleksi',
      img: bestThumb(item.thumbnails),
      slotLabel: isArtist ? 'Foto artis' : isAlbum ? 'Slot cover album' : 'Slot cover playlist'
    };
  }

  async function request(path, params = {}, opts = {}) {
    if (window.location.protocol === 'file:') {
      throw new Error('Jalankan npm start lalu buka http://localhost:3000');
    }
    const url = new URL(path, window.location.origin);
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        url.searchParams.set(k, String(v));
      }
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs || 15000);
    try {
      const res = await fetch(url.toString(), { signal: controller.signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        const err = new Error(data.error || data.message || `HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      return data;
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('Permintaan ke server melebihi batas waktu.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- Client Audio Stream URL + Browser Audio File Cache (RAM Blob + Cache API) ---------- */
  const AUDIO_CACHE_TTL_MS = 60 * 60 * 1000; // VPS signed URL valid 2 jam & dilayani dari disk cache
  const AUDIO_MEM_MAX = 150;
  const AUDIO_BLOB_CACHE_NAME = 'neyhra-audio-v1';
  const OFFLINE_AUDIO_CACHE_NAME = 'neyhra-offline-v1';
  const OFFLINE_COVER_CACHE_NAME = 'neyhra-offline-covers-v1';
  const OFFLINE_META_KEY = 'nm-offline-tracks-v1';
  const AUDIO_BLOB_MEM_MAX = 12;
  const AUDIO_STORAGE_MAX = 25;
  const AUDIO_CACHE_MAX_BYTES = 25 * 1024 * 1024; // maksimal 25 MB per lagu

  const audioMemCache = new Map();
  const audioInFlight = new Map();
  const audioBlobCache = new Map(); // videoId -> { blobUrl, mimeType }
  const preloadInFlight = new Map(); // videoId -> Promise<string|null>
  let activeBlobUrl = null;
  // F5: apakah resolve audio terakhir lewat VPS (true) atau fallback lokal Vercel (false).
  // Dipakai player untuk menahan preload saat jalur VPS sedang tidak sehat.
  let lastAudioViaVps = null;

  function cacheKeyForAudio(videoId) {
    return `${window.location.origin}/_nm_audio_cache/${encodeURIComponent(videoId)}`;
  }

  function canUseCacheStorage() {
    return typeof window !== 'undefined' && 'caches' in window && typeof window.caches?.open === 'function';
  }

  function setActiveBlobUrl(url) {
    activeBlobUrl = url && String(url).startsWith('blob:') ? url : null;
  }

  function putBlobMem(videoId, blobUrl, mimeType) {
    if (!videoId || !blobUrl) return blobUrl;
    if (audioBlobCache.has(videoId)) {
      const old = audioBlobCache.get(videoId);
      if (old?.blobUrl && old.blobUrl !== blobUrl && old.blobUrl !== activeBlobUrl) {
        try { URL.revokeObjectURL(old.blobUrl); } catch {}
      }
      audioBlobCache.delete(videoId);
    } else if (audioBlobCache.size >= AUDIO_BLOB_MEM_MAX) {
      for (const [k, v] of audioBlobCache.entries()) {
        if (v?.blobUrl && v.blobUrl === activeBlobUrl) continue;
        audioBlobCache.delete(k);
        if (v?.blobUrl) {
          try { URL.revokeObjectURL(v.blobUrl); } catch {}
        }
        break;
      }
    }
    audioBlobCache.set(videoId, { blobUrl, mimeType: mimeType || 'audio/mp4' });
    return blobUrl;
  }

  function peekCachedAudioBlobUrl(videoId) {
    if (!videoId) return null;
    const hit = audioBlobCache.get(videoId);
    if (!hit?.blobUrl) return null;
    audioBlobCache.delete(videoId);
    audioBlobCache.set(videoId, hit);
    return hit.blobUrl;
  }

  async function getCachedAudioBlobUrl(videoId) {
    if (!videoId) return null;
    const memUrl = peekCachedAudioBlobUrl(videoId);
    if (memUrl) return memUrl;
    if (!canUseCacheStorage()) return null;
    try {
      let res = null;
      let hitCacheName = AUDIO_BLOB_CACHE_NAME;
      const offCache = await window.caches.open(OFFLINE_AUDIO_CACHE_NAME);
      const offHit = await offCache.match(cacheKeyForAudio(videoId));
      if (offHit && offHit.ok) {
        res = offHit;
        hitCacheName = OFFLINE_AUDIO_CACHE_NAME;
      } else {
        const tempCache = await window.caches.open(AUDIO_BLOB_CACHE_NAME);
        res = await tempCache.match(cacheKeyForAudio(videoId));
      }
      if (!res || !res.ok) return null;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.startsWith('text/') || ct.startsWith('application/json') || ct.includes('m3u8')) {
        const cDel = await window.caches.open(hitCacheName);
        await cDel.delete(cacheKeyForAudio(videoId)).catch(() => {});
        return null;
      }
      const blob = await res.blob();
      if (!blob || blob.size < 4096) {
        const cDel = await window.caches.open(hitCacheName);
        await cDel.delete(cacheKeyForAudio(videoId)).catch(() => {});
        return null;
      }
      const mimeType = blob.type || res.headers.get('content-type') || 'audio/mp4';
      const blobUrl = URL.createObjectURL(blob);
      return putBlobMem(videoId, blobUrl, mimeType);
    } catch {
      return null;
    }
  }

  async function saveBlobToCacheStorage(videoId, blob, mimeType) {
    if (!canUseCacheStorage() || !videoId || !blob || blob.size < 4096 || blob.size > AUDIO_CACHE_MAX_BYTES) return;
    try {
      const cache = await window.caches.open(AUDIO_BLOB_CACHE_NAME);
      const key = cacheKeyForAudio(videoId);
      const response = new Response(blob, {
        status: 200,
        headers: {
          'Content-Type': mimeType || blob.type || 'audio/mp4',
          'Content-Length': String(blob.size)
        }
      });
      await cache.put(key, response);
      const keys = await cache.keys();
      if (keys.length > AUDIO_STORAGE_MAX) {
        const excess = keys.length - AUDIO_STORAGE_MAX;
        for (let i = 0; i < excess; i++) {
          await cache.delete(keys[i]).catch(() => {});
        }
      }
    } catch {}
  }

  const AUDIO_SS_TTL_MS = 20 * 60 * 1000; // tahan refresh tab selama 20 menit (token VPS valid 2 jam)

  function readAudioCache(videoId) {
    if (!videoId) return null;
    const mem = audioMemCache.get(videoId);
    if (mem) {
      if (mem.exp > Date.now() && mem.data?.url) {
        audioMemCache.delete(videoId);
        audioMemCache.set(videoId, mem);
        return mem.data;
      }
      audioMemCache.delete(videoId);
    }
    try {
      const ss = storageGet(sessionStorage, `nm-au:${videoId}`);
      if (ss && ss.url) {
        audioMemCache.set(videoId, { exp: Date.now() + AUDIO_SS_TTL_MS, data: ss });
        return ss;
      }
    } catch {}
    return null;
  }

  function writeAudioCache(videoId, data, ttlMs = AUDIO_CACHE_TTL_MS) {
    if (!videoId || !data?.url) return data;
    const entry = { exp: Date.now() + ttlMs, data };
    if (audioMemCache.has(videoId)) {
      audioMemCache.delete(videoId);
    } else if (audioMemCache.size >= AUDIO_MEM_MAX) {
      const oldest = audioMemCache.keys().next().value;
      audioMemCache.delete(oldest);
    }
    audioMemCache.set(videoId, entry);
    try {
      storageSet(sessionStorage, `nm-au:${videoId}`, data, Math.min(ttlMs, AUDIO_SS_TTL_MS));
    } catch {}
    return data;
  }

  function invalidateAudioUrl(videoId) {
    if (!videoId) return;
    audioMemCache.delete(videoId);
    try { sessionStorage.removeItem(`nm-au:${videoId}`); } catch {}
  }

  function evictCachedAudio(videoId) {
    if (!videoId) return;
    audioMemCache.delete(videoId);
    try { sessionStorage.removeItem(`nm-au:${videoId}`); } catch {}
    const hit = audioBlobCache.get(videoId);
    if (hit) {
      audioBlobCache.delete(videoId);
      if (hit.blobUrl && hit.blobUrl !== activeBlobUrl) {
        try { URL.revokeObjectURL(hit.blobUrl); } catch {}
      }
    }
    if (canUseCacheStorage()) {
      window.caches.open(AUDIO_BLOB_CACHE_NAME)
        .then((c) => c.delete(cacheKeyForAudio(videoId)))
        .catch(() => {});
    }
  }

  function peekAudioUrl(videoId) {
    return readAudioCache(videoId);
  }

  async function getAudioUrl(videoId, opts = {}) {
    const refresh = Boolean(opts && opts.refresh);
    if (refresh) {
      invalidateAudioUrl(videoId);
    } else {
      const cached = readAudioCache(videoId);
      if (cached) return cached;
      if (audioInFlight.has(videoId)) return audioInFlight.get(videoId);
    }

    const params = refresh ? { id: videoId, refresh: '1' } : { id: videoId };
    const p = request('/api/music/audio', params, { timeoutMs: opts.timeoutMs || 22000 })
      .then((data) => {
        const track = data.track || {};
        const url = track.proxyUrl || `/api/music/play?id=${encodeURIComponent(videoId)}`;
        // F5: jalur VPS menghasilkan URL absolut (https://api...), fallback lokal menghasilkan
        // path relatif (/api/music/play) — dipakai sebagai sinyal kesehatan jalur VPS.
        lastAudioViaVps = /^https?:/i.test(url);
        const result = {
          url,
          durationSeconds: Number(track.durationSeconds) || 0,
          mimeType: track.mimeType || 'audio/mp4',
          cached: Boolean(track.cached || data.cached),
          viaVps: lastAudioViaVps
        };
        return writeAudioCache(videoId, result);
      })
      .finally(() => {
        if (audioInFlight.get(videoId) === p) audioInFlight.delete(videoId);
      });

    if (!refresh) audioInFlight.set(videoId, p);
    return p;
  }

  function prefetchAudioUrl(videoId) {
    if (!videoId) return Promise.resolve(null);
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn && conn.saveData) return Promise.resolve(null);
    const cached = readAudioCache(videoId);
    if (cached) return Promise.resolve(cached);
    return getAudioUrl(videoId, { timeoutMs: 18000 }).catch(() => null);
  }

  async function preloadTrackAudio(videoId, opts = {}) {
    if (!videoId) return null;
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!opts.force && conn && (conn.saveData || conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g')) {
      return null;
    }

    const existingBlob = await getCachedAudioBlobUrl(videoId);
    if (existingBlob) return existingBlob;
    if (preloadInFlight.has(videoId)) return preloadInFlight.get(videoId);

    const task = (async () => {
      try {
        const stream = readAudioCache(videoId) || (await getAudioUrl(videoId, { timeoutMs: 22000 }));
        if (!stream?.url) return null;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), opts.timeoutMs || 35000);
        try {
          const res = await fetch(stream.url, { mode: 'cors', signal: controller.signal });
          if (!res.ok) return null;
          const ct = (res.headers.get('content-type') || stream.mimeType || '').toLowerCase();
          if (ct.startsWith('text/') || ct.startsWith('application/json') || ct.includes('m3u8')) return null;
          const cl = Number(res.headers.get('content-length') || 0);
          if (cl > AUDIO_CACHE_MAX_BYTES) return null;

          const blob = await res.blob();
          if (!blob || blob.size < 4096 || blob.size > AUDIO_CACHE_MAX_BYTES) return null;
          const finalMime = (blob.type || ct || 'audio/mp4').split(';')[0].trim();
          await saveBlobToCacheStorage(videoId, blob, finalMime);
          const blobUrl = URL.createObjectURL(blob);
          return putBlobMem(videoId, blobUrl, finalMime);
        } finally {
          clearTimeout(timer);
        }
      } catch {
        return null;
      } finally {
        if (preloadInFlight.get(videoId) === task) preloadInFlight.delete(videoId);
      }
    })();

    preloadInFlight.set(videoId, task);
    return task;
  }

  async function postJson(path, body, opts = {}) {
    if (window.location.protocol === 'file:') {
      throw new Error('Jalankan npm start lalu buka http://localhost:3000');
    }
    const url = new URL(path, window.location.origin);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs || 15000);
    try {
      const res = await fetch(url.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.error || data.message || `HTTP ${res.status}`);
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  const inFlight = new Map();
  const lyricsMemCache = new Map();
  const chordsMemCache = new Map();
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const DAY_MS = 24 * 60 * 60 * 1000;

  function hashStr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function storageGet(store, key) {
    try {
      const raw = store.getItem(key);
      if (!raw) return undefined;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.exp > Date.now() && parsed.data !== undefined) return parsed.data;
      store.removeItem(key);
    } catch (e) {}
    return undefined;
  }

  function storageSet(store, key, data, ttlMs) {
    const payload = JSON.stringify({ exp: Date.now() + ttlMs, at: Date.now(), data });
    try {
      store.setItem(key, payload);
    } catch (e) {
      // Evict oldest nm-c7:* entries if quota is full
      try {
        const items = [];
        for (let i = 0; i < store.length; i++) {
          const k = store.key(i);
          if (k && k.startsWith('nm-c7:')) {
            let at = 0;
            try { at = JSON.parse(store.getItem(k))?.at || 0; } catch {}
            items.push([k, at]);
          }
        }
        items.sort((a, b) => a[1] - b[1]);
        for (const [k] of items.slice(0, Math.max(5, Math.ceil(items.length / 3)))) {
          store.removeItem(k);
        }
        store.setItem(key, payload);
      } catch {}
    }
  }

  function withClientCache(store, cacheKey, ttlMs, fetcher) {
    const hit = storageGet(store, cacheKey);
    if (hit !== undefined) return Promise.resolve(hit);
    if (inFlight.has(cacheKey)) return inFlight.get(cacheKey);
    const p = Promise.resolve()
      .then(fetcher)
      .then((data) => {
        storageSet(store, cacheKey, data, ttlMs);
        return data;
      })
      .finally(() => inFlight.delete(cacheKey));
    inFlight.set(cacheKey, p);
    return p;
  }

  // Bersihkan cache lirik/terjemahan lokal yang sudah nganggur >7 hari
  try {
    const now = Date.now();
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith('nm-c7:')) continue;
      try {
        const parsed = JSON.parse(localStorage.getItem(k) || 'null');
        if (!parsed || (parsed.e && parsed.e <= now)) localStorage.removeItem(k);
      } catch {
        localStorage.removeItem(k);
      }
    }
  } catch {}


  /* ---------- Pinned Offline Storage Manager (Cache API + Metadata Index) ---------- */
  function readOfflineMetaMap() {
    try {
      const raw = JSON.parse(localStorage.getItem(OFFLINE_META_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  }

  function writeOfflineMetaMap(map) {
    try {
      localStorage.setItem(OFFLINE_META_KEY, JSON.stringify(map || {}));
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent('nm:offline-change'));
    } catch {}
  }

  function isTrackOffline(videoId) {
    if (!videoId) return false;
    const map = readOfflineMetaMap();
    return Boolean(map[String(videoId)]);
  }

  function listOfflineTracks() {
    const map = readOfflineMetaMap();
    return Object.values(map)
      .filter((x) => x && x.id && x.t)
      .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  }

  async function saveTrackOffline(track, opts = {}) {
    const videoId = String(track?.id || '').trim();
    if (!videoId) throw new Error('ID lagu tidak ditemukan');
    if (!canUseCacheStorage()) throw new Error('Browser tidak mendukung penyimpanan offline (Cache API)');

    const offCache = await window.caches.open(OFFLINE_AUDIO_CACHE_NAME);
    const key = cacheKeyForAudio(videoId);
    let blob = null;
    let mimeType = 'audio/mp4';

    // 1. Reuse if already in offline cache
    const existingOff = await offCache.match(key);
    if (existingOff && existingOff.ok) {
      blob = await existingOff.blob();
      mimeType = blob.type || existingOff.headers.get('content-type') || 'audio/mp4';
    }

    // 2. Reuse if already in temp audio cache
    if (!blob || blob.size < 4096) {
      try {
        const tempCache = await window.caches.open(AUDIO_BLOB_CACHE_NAME);
        const existingTemp = await tempCache.match(key);
        if (existingTemp && existingTemp.ok) {
          blob = await existingTemp.blob();
          mimeType = blob.type || existingTemp.headers.get('content-type') || 'audio/mp4';
        }
      } catch {}
    }

    // 3. Otherwise fetch audio stream: try direct CORS (with 1 refresh retry for cold tracks), then same-origin chunk proxy
    const tryDirectFetch = async (refreshFlag) => {
      try {
        const info = await getAudioUrl(videoId, { refresh: refreshFlag, timeoutMs: 28000 });
        if (!info?.url) return false;
        const res = await fetch(info.url, { mode: 'cors' });
        const ct = (res.headers.get('content-type') || info.mimeType || '').toLowerCase();
        if (res.ok && !ct.startsWith('text/') && !ct.startsWith('application/json') && !ct.includes('m3u8')) {
          const b = await res.blob();
          if (b && b.size >= 4096 && b.size <= 40 * 1024 * 1024) {
            blob = b;
            mimeType = (b.type || ct || 'audio/mp4').split(';')[0].trim();
            return true;
          }
        }
      } catch {}
      return false;
    };

    if (!blob || blob.size < 4096) {
      const ok1 = await tryDirectFetch(false);
      if (!ok1) await tryDirectFetch(true);
    }

    // 4. Same-origin chunked proxy fallback (never fails CORS & respects Vercel 4.5MB limit)
    if (!blob || blob.size < 4096) {
      const CHUNK_SIZE = 2 * 1024 * 1024;
      const chunks = [];
      let offset = 0;
      let totalBytes = 0;
      let detectedMime = 'audio/mp4';

      for (let guard = 0; guard < 20; guard++) {
        const end = totalBytes > 0 ? Math.min(offset + CHUNK_SIZE - 1, totalBytes - 1) : offset + CHUNK_SIZE - 1;
        const url = `/api/music/offline-chunk?id=${encodeURIComponent(videoId)}&start=${offset}&end=${end}`;
        const r = await fetch(url, { credentials: 'same-origin' });
        if (!r.ok) throw new Error(`Gagal mengunduh audio offline (HTTP ${r.status})`);
        const ct = (r.headers.get('content-type') || '').toLowerCase();
        if (ct.startsWith('text/') || ct.startsWith('application/json')) {
          throw new Error('Server tidak mengembalikan stream audio');
        }
        if (ct) detectedMime = ct.split(';')[0].trim();
        const hdrTotal = Number(r.headers.get('x-total-bytes') || 0);
        if (hdrTotal > 0) totalBytes = hdrTotal;
        const part = await r.arrayBuffer();
        if (!part || !part.byteLength) break;
        chunks.push(part);
        offset += part.byteLength;
        if (totalBytes > 0 && offset >= totalBytes) break;
        if (part.byteLength < CHUNK_SIZE) break;
        if (offset > 40 * 1024 * 1024) throw new Error('Ukuran audio melebihi batas 40 MB');
      }

      if (!chunks.length) throw new Error('Data audio kosong');
      blob = new Blob(chunks, { type: detectedMime });
      mimeType = detectedMime;
      if (blob.size < 4096) throw new Error('Data audio terlalu kecil / rusak');
    }

    await offCache.put(key, new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Content-Length': String(blob.size)
      }
    }));

    // Cache cover image for offline rendering
    const imgUrl = String(track.img || '').trim();
    if (imgUrl && !imgUrl.startsWith('data:')) {
      window.caches.open(OFFLINE_COVER_CACHE_NAME).then(async (c) => {
        try {
          const r = await fetch(imgUrl, { mode: 'no-cors' });
          if (r) await c.put(imgUrl, r);
        } catch {}
      }).catch(() => {});
    }

    // Pre-cache lyrics silently if requested
    if (opts.withLyrics !== false && track.t) {
      try {
        window.NM_API?.lyrics?.({
          title: track.t,
          artist: track.a || '',
          album: track.al || '',
          duration: track.d || 0,
          videoId
        }).catch(() => {});
      } catch {}
    }

    const map = readOfflineMetaMap();
    map[videoId] = {
      id: videoId,
      t: String(track.t || 'Tanpa Judul'),
      a: String(track.a || 'Artis'),
      al: String(track.al || ''),
      d: Number(track.d || 0),
      img: imgUrl,
      artistId: String(track.artistId || ''),
      sizeBytes: blob.size,
      savedAt: Date.now()
    };
    writeOfflineMetaMap(map);
    return map[videoId];
  }

  async function removeTrackOffline(videoId) {
    const id = String(videoId || '').trim();
    if (!id) return false;
    if (canUseCacheStorage()) {
      try {
        const offCache = await window.caches.open(OFFLINE_AUDIO_CACHE_NAME);
        await offCache.delete(cacheKeyForAudio(id));
      } catch {}
    }
    const map = readOfflineMetaMap();
    if (map[id]) {
      delete map[id];
      writeOfflineMetaMap(map);
    }
    return true;
  }

  async function savePlaylistOffline(tracks, onProgress) {
    const list = (Array.isArray(tracks) ? tracks : []).filter((t) => t && t.id);
    const total = list.length;
    const pending = list.filter((t) => !isTrackOffline(t.id));
    let done = total - pending.length;
    let failed = 0;
    let lastError = '';
    if (typeof onProgress === 'function') onProgress({ done, failed, total });

    for (const tr of pending) {
      try {
        await saveTrackOffline(tr, { withLyrics: true });
        done++;
      } catch (err) {
        failed++;
        lastError = err?.message || 'Gagal mengunduh';
      }
      if (typeof onProgress === 'function') onProgress({ done, failed, total, current: tr, lastError });
    }
    return { done, failed, total, lastError };
  }

  async function getOfflineStorageStats() {
    const offlineList = listOfflineTracks();
    let offlineBytes = offlineList.reduce((acc, x) => acc + (Number(x.sizeBytes) || 0), 0);
    let tempAudioCount = 0;
    let tempAudioBytes = 0;

    if (canUseCacheStorage()) {
      try {
        const tempCache = await window.caches.open(AUDIO_BLOB_CACHE_NAME);
        const keys = await tempCache.keys();
        tempAudioCount = keys.length;
        for (const req of keys) {
          const r = await tempCache.match(req);
          const cl = Number(r?.headers?.get('content-length') || 0);
          if (cl > 0) tempAudioBytes += cl;
          else if (r) {
            try { tempAudioBytes += (await r.clone().blob()).size; } catch {}
          }
        }
      } catch {}
    }

    let lyricsCount = 0;
    let lyricsBytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('nm-ls:lyrics:') || k.startsWith('nm-lyrics'))) {
          lyricsCount++;
          lyricsBytes += (localStorage.getItem(k) || '').length * 2;
        }
      }
    } catch {}

    let quotaBytes = 0;
    let usageBytes = 0;
    try {
      if (navigator.storage && typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        quotaBytes = Number(est.quota || 0);
        usageBytes = Number(est.usage || 0);
      }
    } catch {}

    return {
      offlineCount: offlineList.length,
      offlineBytes,
      tempAudioCount,
      tempAudioBytes,
      lyricsCount,
      lyricsBytes,
      quotaBytes,
      usageBytes
    };
  }

  async function clearTempAudioCache() {
    if (canUseCacheStorage()) {
      await window.caches.delete(AUDIO_BLOB_CACHE_NAME).catch(() => {});
    }
    audioBlobCache.clear();
    audioMemCache.clear();
    try { window.dispatchEvent(new CustomEvent('nm:offline-change')); } catch {}
    return true;
  }

  async function clearAllOfflineTracks() {
    if (canUseCacheStorage()) {
      await window.caches.delete(OFFLINE_AUDIO_CACHE_NAME).catch(() => {});
      await window.caches.delete(OFFLINE_COVER_CACHE_NAME).catch(() => {});
    }
    writeOfflineMetaMap({});
    return true;
  }

  window.NM_API = {
    hdThumb,
    bestThumb,
    mapTrack,
    mapCollectionCard,
    health: () => request('/api/health', {}, { timeoutMs: 5000 }),
    home: () => withClientCache(sessionStorage, 'nm-ss:home', 15 * 60 * 1000, () => request('/api/music/home')),
    explore: () => withClientCache(sessionStorage, 'nm-ss:explore', 15 * 60 * 1000, () => request('/api/music/explore')),
    charts: () => withClientCache(sessionStorage, 'nm-ss:charts', 30 * 60 * 1000, () => request('/api/music/charts')),
    moods: () => withClientCache(sessionStorage, 'nm-ss:moods', 60 * 60 * 1000, () => request('/api/music/moods')),
    mood: (browseId, params) =>
      withClientCache(sessionStorage, `nm-ss:mood:${browseId}:${params}`, 30 * 60 * 1000, () =>
        request('/api/music/mood', { browseId, params })
      ),
    search: (q, filter = 'songs') => {
      const norm = String(q || '').trim().toLowerCase();
      return withClientCache(sessionStorage, `nm-ss:search:${filter}:${norm}`, 10 * 60 * 1000, () =>
        request('/api/music/search', { q, filter })
      );
    },
    suggestions: (q) =>
      withClientCache(sessionStorage, `nm-ss:sugg:${q.toLowerCase()}`, 15 * 60 * 1000, () =>
        request('/api/music/suggestions', { q }, { timeoutMs: 5000 })
      ),
    song: (id, lyrics = true) =>
      withClientCache(localStorage, `nm-c7:song:${id}:${lyrics ? 1 : 0}`, DAY_MS, () =>
        request('/api/music/song', { id, lyrics })
      ),
    peekCachedLyrics: ({ id, title, artist, duration, source = 'auto' }) => {
      const src = String(source || 'auto').trim().toLowerCase() || 'auto';
      const ck = `nm-c7:lyrics:v3:${src}:${id || hashStr(`${title || ''}|${artist || ''}|${duration || 0}`)}`;
      if (lyricsMemCache.has(ck)) return lyricsMemCache.get(ck);
      const hit = storageGet(localStorage, ck);
      if (hit && hit.lyrics && Array.isArray(hit.lyrics.lines) && hit.lyrics.lines.length > 0) {
        lyricsMemCache.set(ck, hit);
        return hit;
      }
      return null;
    },
    lyrics: ({ id, title, artist, album, duration, source = 'auto', refresh = false }) => {
      const src = String(source || 'auto').trim().toLowerCase() || 'auto';
      const ck = `nm-c7:lyrics:v3:${src}:${id || hashStr(`${title || ''}|${artist || ''}|${duration || 0}`)}`;
      if (refresh) {
        lyricsMemCache.delete(ck);
        try { localStorage.removeItem(ck); } catch (e) {}
      } else {
        if (lyricsMemCache.has(ck)) {
          const memHit = lyricsMemCache.get(ck);
          storageSet(localStorage, ck, memHit, WEEK_MS);
          return Promise.resolve(memHit);
        }
        const hit = storageGet(localStorage, ck);
        if (hit && hit.lyrics && Array.isArray(hit.lyrics.lines) && hit.lyrics.lines.length > 0) {
          // Sliding 7-day TTL: perpanjang masa cache lokal setiap kali lirik dibuka
          lyricsMemCache.set(ck, hit);
          storageSet(localStorage, ck, hit, WEEK_MS);
          return Promise.resolve(hit);
        }
        if (hit !== undefined) {
          try { localStorage.removeItem(ck); } catch (e) {}
        }
        if (inFlight.has(ck)) return inFlight.get(ck);
      }
      const params = { id, title, artist, album, duration, source: src };
      if (refresh) params.refresh = '1';
      const p = request('/api/music/lyrics', params, { timeoutMs: 18000 })
        .then((data) => {
          if (data?.lyrics?.lines?.length > 0) {
            if (lyricsMemCache.size >= 80) {
              const firstKey = lyricsMemCache.keys().next().value;
              if (firstKey) lyricsMemCache.delete(firstKey);
            }
            lyricsMemCache.set(ck, data);
            storageSet(localStorage, ck, data, WEEK_MS);
          }
          return data;
        })
        .finally(() => {
          if (inFlight.get(ck) === p) inFlight.delete(ck);
        });
      if (!refresh) inFlight.set(ck, p);
      return p;
    },
    peekCachedChords: ({ title, artist }) => {
      const ck = `nm-c7:chords:v1:${hashStr(`${String(title || '').trim().toLowerCase()}|${String(artist || '').trim().toLowerCase()}`)}`;
      if (chordsMemCache.has(ck)) return chordsMemCache.get(ck);
      const hit = storageGet(localStorage, ck);
      if (hit && hit.chords && hit.chords.content) {
        chordsMemCache.set(ck, hit);
        return hit;
      }
      return null;
    },
    chords: ({ title, artist = '', refresh = false }) => {
      const ck = `nm-c7:chords:v1:${hashStr(`${String(title || '').trim().toLowerCase()}|${String(artist || '').trim().toLowerCase()}`)}`;
      if (refresh) {
        chordsMemCache.delete(ck);
        try { localStorage.removeItem(ck); } catch (e) {}
      } else {
        if (chordsMemCache.has(ck)) {
          const memHit = chordsMemCache.get(ck);
          storageSet(localStorage, ck, memHit, WEEK_MS);
          return Promise.resolve(memHit);
        }
        const hit = storageGet(localStorage, ck);
        if (hit && hit.chords && hit.chords.content) {
          chordsMemCache.set(ck, hit);
          storageSet(localStorage, ck, hit, WEEK_MS);
          return Promise.resolve(hit);
        }
        if (hit !== undefined) {
          try { localStorage.removeItem(ck); } catch (e) {}
        }
        if (inFlight.has(ck)) return inFlight.get(ck);
      }
      const params = { title, artist };
      if (refresh) params.refresh = '1';
      const p = request('/api/music/chords', params, { timeoutMs: 20000 })
        .then((data) => {
          if (data?.chords?.content) {
            if (chordsMemCache.size >= 30) {
              const firstKey = chordsMemCache.keys().next().value;
              if (firstKey) chordsMemCache.delete(firstKey);
            }
            chordsMemCache.set(ck, data);
            storageSet(localStorage, ck, data, WEEK_MS);
          }
          return data;
        })
        .finally(() => {
          if (inFlight.get(ck) === p) inFlight.delete(ck);
        });
      if (!refresh) inFlight.set(ck, p);
      return p;
    },
    translate: (lines, target = 'id') => {
      const arr = Array.isArray(lines) ? lines : [];
      const ck = `nm-c7:trans:${target}:${hashStr(arr.join('\n'))}`;
      const hit = storageGet(localStorage, ck);
      if (hit && Array.isArray(hit.translations) && hit.translations.length > 0) {
        // Sliding 7-day TTL: perpanjang masa cache lokal setiap kali terjemahan dibuka
        storageSet(localStorage, ck, hit, WEEK_MS);
        return Promise.resolve(hit);
      }
      if (hit !== undefined) {
        try { localStorage.removeItem(ck); } catch (e) {}
      }
      if (inFlight.has(ck)) return inFlight.get(ck);
      const p = postJson('/api/music/translate', { lines: arr, target }, { timeoutMs: 20000 })
        .then((data) => {
          if (data && Array.isArray(data.translations) && data.translations.length > 0) {
            storageSet(localStorage, ck, data, WEEK_MS);
          }
          return data;
        })
        .finally(() => {
          if (inFlight.get(ck) === p) inFlight.delete(ck);
        });
      inFlight.set(ck, p);
      return p;
    },
    statsHeartbeat: (payload, authHeaders = {}, useBeacon = false) => {
      if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        try {
          const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
          if (navigator.sendBeacon('/api/stats/heartbeat', blob)) return Promise.resolve({ success: true, beacon: true });
        } catch (e) {}
      }
      return fetch('/api/stats/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(payload),
        keepalive: Boolean(useBeacon)
      })
        .then((r) => r.json().catch(() => ({})))
        .catch(() => ({}));
    },
    statsMe: (authHeaders = {}) =>
      fetch('/api/stats/me', { headers: { ...authHeaders } })
        .then((r) => r.json()),
    statsUser: (identifier) =>
      request(`/api/stats/user/${encodeURIComponent(String(identifier || '').trim())}`, {}, { timeoutMs: 12000 }),
    statsLeaderboard: (sort = 'time', limit = 25, fresh = false) =>
      request('/api/stats/leaderboard', fresh ? { sort, limit, fresh: '1' } : { sort, limit }, { timeoutMs: 12000 }),
    forYou: (seedIds, topArtists, artistIds = {}) => {
      const ck = `nm-ss:fy:${hashStr(JSON.stringify([seedIds || [], topArtists || []]))}`;
      return withClientCache(sessionStorage, ck, 15 * 60 * 1000, () =>
        postJson('/api/music/for-you', { seedIds, topArtists, artistIds }, { timeoutMs: 18000 })
      );
    },
    importPlaylist: ({ url = '', text = '', rawTracks = null, offset = 0, limit = 25, retryMode = false } = {}) =>
      postJson('/api/music/import-playlist', { url, text, rawTracks, offset, limit, retryMode }, { timeoutMs: 35000 }),
    publicPlaylists: (q = '') => request('/api/playlists/public', q ? { q } : {}, { timeoutMs: 10000 }),
    publicPlaylist: (id) => request(`/api/playlists/public/${encodeURIComponent(id)}`, {}, { timeoutMs: 10000 }),
    publishPlaylist: (payload) => postJson('/api/playlists/public', payload, { timeoutMs: 10000 }),
    unpublishPlaylist: async (id, opts = {}) => {
      const qs = opts.admin ? '?admin=1' : '';
      const headers = {};
      if (opts.accountId) headers['X-NM-Account-Id'] = String(opts.accountId);
      if (opts.handle) headers['X-NM-Handle'] = String(opts.handle);
      const res = await fetch(`/api/playlists/public/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
        headers,
        credentials: 'same-origin'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.error || data.message || `HTTP ${res.status}`);
      }
      return data;
    },
    recordPlaylistView: (id, viewer) =>
      postJson(`/api/playlists/public/${encodeURIComponent(id)}/view`, viewer, { timeoutMs: 8000 }),
    publicProfile: (handle) => request(`/api/users/${encodeURIComponent(handle)}`, {}, { timeoutMs: 10000 }),
    savePublicProfile: (payload) => postJson('/api/users/profile', payload, { timeoutMs: 10000 }),
    moderateUserProfile: async (payload, opts = {}) => {
      const headers = { 'Content-Type': 'application/json' };
      if (opts.accountId) headers['X-NM-Account-Id'] = String(opts.accountId);
      if (opts.handle) headers['X-NM-Handle'] = String(opts.handle);
      const res = await fetch('/api/admin/users/moderate', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload || {}),
        credentials: 'same-origin'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.error || data.message || `HTTP ${res.status}`);
      }
      return data;
    },
    uploadMedia: ({ dataUrl, oldUrl = '', kind = 'img' }) =>
      postJson('/api/media/upload', { dataUrl, oldUrl, kind }, { timeoutMs: 25000 }),
    deleteMedia: (urls) =>
      postJson('/api/media/delete', { urls: Array.isArray(urls) ? urls : [urls] }, { timeoutMs: 10000 }).catch(() => ({ success: false })),
    artist: (id) =>
      withClientCache(sessionStorage, `nm-ss:artist:${id}`, 60 * 60 * 1000, () => request('/api/music/artist', { id })),
    album: (id) =>
      withClientCache(localStorage, `nm-c7:album:${id}`, 12 * 3600 * 1000, () => request('/api/music/album', { id })),
    playlist: (id) =>
      withClientCache(sessionStorage, `nm-ss:playlist:${id}`, 30 * 60 * 1000, () => request('/api/music/playlist', { id })),
    getAudioUrl,
    peekAudioUrl,
    prefetchAudioUrl,
    lastAudioViaVps: () => lastAudioViaVps,
    invalidateAudioUrl,
    evictCachedAudio,
    peekCachedAudioBlobUrl,
    getCachedAudioBlobUrl,
    preloadTrackAudio,
    setActiveBlobUrl,
    registerTracks: (tracks) =>
      postJson('/api/music/tracks/register', { tracks: Array.isArray(tracks) ? tracks.slice(0, 80) : [] }, { timeoutMs: 8000 }).catch(() => ({ success: false })),
    resolveTracks: (items) =>
      postJson('/api/music/tracks/resolve', { items: Array.isArray(items) ? items.slice(0, 25) : [] }, { timeoutMs: 18000 }),
    isTrackOffline,
    listOfflineTracks,
    saveTrackOffline,
    removeTrackOffline,
    savePlaylistOffline,
    getOfflineStorageStats,
    clearTempAudioCache,
    clearAllOfflineTracks,
    createCollabPlaylist: (payload) =>
      postJson('/api/playlists/collab', payload, { timeoutMs: 12000 }),
    listMyCollabPlaylists: () =>
      request('/api/playlists/collab/mine', {}, { timeoutMs: 10000 }).catch(() => ({ success: true, playlists: [] })),
    getCollabPlaylist: (token) =>
      request(`/api/playlists/collab/${encodeURIComponent(token)}`, {}, { timeoutMs: 10000 }),
    joinCollabPlaylist: (token) =>
      postJson(`/api/playlists/collab/${encodeURIComponent(token)}/join`, {}, { timeoutMs: 10000 }),
    mutateCollabTracks: (token, payload) =>
      postJson(`/api/playlists/collab/${encodeURIComponent(token)}/tracks`, payload, { timeoutMs: 10000 }),
    deleteCollabPlaylist: (token) =>
      fetch(`/api/playlists/collab/${encodeURIComponent(token)}`, { method: 'DELETE', credentials: 'same-origin' })
        .then((r) => r.json().catch(() => ({})))
  };
})();
