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

  async function getAudioUrl(videoId) {
    const data = await request('/api/music/audio', { id: videoId }, { timeoutMs: 20000 });
    const track = data.track || {};
    const url = track.proxyUrl || `/api/music/play?id=${encodeURIComponent(videoId)}`;
    return {
      url,
      durationSeconds: track.durationSeconds || 0
    };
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

  window.NM_API = {
    hdThumb,
    bestThumb,
    mapTrack,
    mapCollectionCard,
    health: () => request('/api/health', {}, { timeoutMs: 5000 }),
    home: () => request('/api/music/home'),
    explore: () => request('/api/music/explore'),
    charts: () => request('/api/music/charts'),
    moods: () => request('/api/music/moods'),
    mood: (browseId, params) => request('/api/music/mood', { browseId, params }),
    search: (q, filter = 'songs') => request('/api/music/search', { q, filter }),
    suggestions: (q) => request('/api/music/suggestions', { q }, { timeoutMs: 5000 }),
    song: (id, lyrics = true) => request('/api/music/song', { id, lyrics }),
    lyrics: ({ id, title, artist, album, duration }) =>
      request('/api/music/lyrics', { id, title, artist, album, duration }, { timeoutMs: 18000 }),
    translate: (lines, target = 'id') => postJson('/api/music/translate', { lines, target }, { timeoutMs: 20000 }),
    forYou: (seedIds, topArtists, artistIds = {}) =>
      postJson('/api/music/for-you', { seedIds, topArtists, artistIds }, { timeoutMs: 18000 }),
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
    uploadMedia: ({ dataUrl, oldUrl = '', kind = 'img' }) =>
      postJson('/api/media/upload', { dataUrl, oldUrl, kind }, { timeoutMs: 25000 }),
    deleteMedia: (urls) =>
      postJson('/api/media/delete', { urls: Array.isArray(urls) ? urls : [urls] }, { timeoutMs: 10000 }).catch(() => ({ success: false })),
    artist: async (id) => {
      const ck = `nm-artist-cache:${id}`;
      try {
        const raw = sessionStorage.getItem(ck);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.exp > Date.now() && parsed.data) return parsed.data;
        }
      } catch (e) {}
      const data = await request('/api/music/artist', { id });
      try {
        sessionStorage.setItem(ck, JSON.stringify({ exp: Date.now() + 10 * 60 * 1000, data }));
      } catch (e) {}
      return data;
    },
    album: (id) => request('/api/music/album', { id }),
    playlist: (id) => request('/api/music/playlist', { id }),
    getAudioUrl
  };
})();
