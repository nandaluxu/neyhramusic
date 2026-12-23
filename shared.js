/* NeyhraMusic: shared shell, real HTML5 audio player (simpel-ytapi), search suggestions, lyrics, and dialogs */
(function () {
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const fmt = (sec) => {
    const s = Math.max(0, Math.floor(sec || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };

  const I = {
    home: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z"/></svg>',
    artist: '<svg aria-hidden="true" viewBox="0 0 24 24"><circle class="s" cx="12" cy="8" r="4"/><path class="s" d="M5 20a7 7 0 0 1 14 0"/></svg>',
    heart: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M20.4 5.6a5 5 0 0 0-7.1 0L12 6.9l-1.3-1.3a5 5 0 0 0-7.1 7.1l1.3 1.3L12 21l7.1-7 1.3-1.3a5 5 0 0 0 0-7.1z"/></svg>',
    plus: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M12 5v14M5 12h14"/></svg>',
    menu: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M4 7h16M4 12h16M4 17h16"/></svg>',
    close: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M6 6l12 12M18 6 6 18"/></svg>',
    collapse: '<svg aria-hidden="true" viewBox="0 0 24 24"><rect class="s" x="3" y="4" width="18" height="16" rx="2"/><path class="s" d="M9 4v16"/></svg>',
    back: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M15 18l-6-6 6-6"/></svg>',
    forward: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M9 18l6-6-6-6"/></svg>',
    search: '<svg aria-hidden="true" viewBox="0 0 24 24"><circle class="s" cx="11" cy="11" r="7"/><path class="s" d="M20 20l-3.5-3.5"/></svg>',
    play: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="f" d="M8 5.5v13l11-6.5z"/></svg>',
    pause: '<svg aria-hidden="true" viewBox="0 0 24 24"><rect class="f" x="6" y="5" width="4" height="14" rx="1"/><rect class="f" x="14" y="5" width="4" height="14" rx="1"/></svg>',
    prev: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="f" d="M6 6h2v12H6zm3.5 6L18 18V6z"/></svg>',
    next: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="f" d="M16 6h2v12h-2zM6 18l8.5-6L6 6z"/></svg>',
    shuffle: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    repeat: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="m17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
    repeatOne: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="m17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3"/><path class="s" d="M11 10.6 12.6 9.5v5.2"/></svg>',
    vol: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="f" d="M3 9v6h4l5 5V4L7 9z"/><path class="s" d="M16 8.5a5 5 0 0 1 0 7"/></svg>',
    volMute: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="f" d="M3 9v6h4l5 5V4L7 9z"/><path class="s" d="M16 9l5 6M21 9l-5 6"/></svg>',
    photo: '<svg aria-hidden="true" viewBox="0 0 24 24"><rect class="s" x="3" y="4" width="18" height="16" rx="2"/><circle class="s" cx="9" cy="10" r="1.5"/><path class="s" d="m21 16-5-5-6 6-2-2-5 5"/></svg>',
    note: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M9 18V6l11-2v12"/><circle class="s" cx="6.5" cy="18" r="2.5"/><circle class="s" cx="17.5" cy="16" r="2.5"/></svg>',
    lyrics: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M4 6h16M4 11h12M4 16h9"/><circle class="s" cx="18" cy="16" r="2.5"/></svg>',
    mic: '<svg aria-hidden="true" viewBox="0 0 24 24"><rect class="s" x="9" y="3" width="6" height="11" rx="3"/><path class="s" d="M5 11a7 7 0 0 0 14 0M12 18v3M8.5 21h7"/></svg>',
    queue: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M4 7h16M4 12h16M4 17h10"/></svg>',
    more: '<svg aria-hidden="true" viewBox="0 0 24 24"><circle class="f" cx="5" cy="12" r="1.7"/><circle class="f" cx="12" cy="12" r="1.7"/><circle class="f" cx="19" cy="12" r="1.7"/></svg>',
    trash: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    expand: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
    down: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="m6 9 6 6 6-6"/></svg>',
    translate: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M4 5h9M8.5 3v2M6 12c2.5-1.5 4.2-4 5-7M6 7c1 2.2 2.8 4 5 5M14 19l3.5-9L21 19M15.2 16h4.6"/></svg>',
    friends: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
    stats: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M5 20V11M12 20V5M19 20v-7"/></svg>',
    eq: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>',
    settings: '<svg aria-hidden="true" viewBox="0 0 24 24"><circle class="s" cx="12" cy="12" r="3"/><path class="s" d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    pencil: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    share: '<svg aria-hidden="true" viewBox="0 0 24 24"><circle class="s" cx="18" cy="5" r="2.5"/><circle class="s" cx="6" cy="12" r="2.5"/><circle class="s" cx="18" cy="19" r="2.5"/><path class="s" d="M8.3 10.8 15.7 6.2M8.3 13.2l7.4 4.6"/></svg>',
    chevRight: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="m9 6 6 6-6 6"/></svg>',
    disc: '<svg aria-hidden="true" viewBox="0 0 24 24"><circle class="s" cx="12" cy="12" r="9"/><circle class="s" cx="12" cy="12" r="2.5"/></svg>',
    info: '<svg aria-hidden="true" viewBox="0 0 24 24"><circle class="s" cx="12" cy="12" r="9"/><path class="s" d="M12 11v5M12 8h.01"/></svg>',
    link: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M10 13a5 5 0 0 0 7.1 0l2.8-2.8a5 5 0 0 0-7.1-7.1L11 4.9M14 11a5 5 0 0 0-7.1 0L4.1 13.8a5 5 0 0 0 7.1 7.1L13 19.1"/></svg>',
    code: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="m8 18-6-6 6-6M16 6l6 6-6 6"/></svg>',
    import: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
    server: '<svg aria-hidden="true" viewBox="0 0 24 24"><rect class="s" x="3" y="4" width="18" height="6" rx="1.5"/><rect class="s" x="3" y="14" width="18" height="6" rx="1.5"/><circle class="f" cx="7" cy="7" r="1"/><circle class="f" cx="7" cy="17" r="1"/></svg>',
    guitar: '<svg aria-hidden="true" viewBox="0 0 24 24"><rect class="s" x="4" y="4" width="16" height="16" rx="2.5"/><path class="s" d="M4 9h16M4 14h16M9.33 4v16M14.67 4v16"/><circle class="f" cx="9.33" cy="11.5" r="1.5"/><circle class="f" cx="14.67" cy="16.5" r="1.5"/></svg>',
    card: '<svg aria-hidden="true" viewBox="0 0 24 24"><rect class="s" x="3" y="4" width="18" height="16" rx="2.5"/><path class="s" d="M7 9h6M7 13h10M7 16.5h5"/></svg>',
    ambience: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M4 14.5A4.5 4.5 0 0 1 8.5 10h.6A5.5 5.5 0 0 1 19.5 11.5a3.5 3.5 0 0 1-.5 7H7.5A3.5 3.5 0 0 1 4 14.5Z"/><path class="s" d="M8 19.5v2M12 19.5v2.5M16 19.5v2"/></svg>',
    download: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"/></svg>',
    check: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="m5 13 4 4L19 7"/></svg>',
    users: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle class="s" cx="9" cy="7" r="4"/><path class="s" d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    wifiOff: '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M2 2 22 22M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.17-2.62M14.12 10.12A10 10 0 0 1 19 13M12 20h.01"/></svg>'
  };

  /* ---------- Persistent State (sessionStorage + localStorage for playlists & custom media) ---------- */
  const KEY = 'nm-state-v2';
  const PL_KEY = 'nm-playlists-v1';
  const MEDIA_KEY = 'nm-playlist-media-v1';
  const LIKED_ITEMS_KEY = 'nm-liked-items-v1';
  const TRACK_VAULT_KEY = 'nm-track-vault-v1';
  const TRACK_VAULT_MAX = 1000;

  function normTrackTitle(t) {
    return String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function isTrackComplete(t) {
    return Boolean(t && typeof t === 'object' && t.id && t.t && t.a && t.a !== 'NeyhraMusic' && t.img);
  }

  function cleanTrackRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const t = String(raw.t || raw.title || '').trim();
    if (!t) return null;
    return {
      id: String(raw.id || '').trim(),
      t,
      a: String(raw.a || raw.artist || 'NeyhraMusic').trim() || 'NeyhraMusic',
      artistId: String(raw.artistId || '').trim(),
      al: String(raw.al || '').trim(),
      albumId: String(raw.albumId || '').trim(),
      d: Number(raw.d || 0),
      e: raw.e ? 1 : 0,
      img: String(raw.img || '').trim()
    };
  }

  function loadLikedItemsStore() {
    try {
      const obj = JSON.parse(localStorage.getItem(LIKED_ITEMS_KEY) || '{}');
      return obj && typeof obj === 'object' ? obj : {};
    } catch (e) {
      return {};
    }
  }

  function saveLikedItemsStore(obj) {
    try {
      localStorage.setItem(LIKED_ITEMS_KEY, JSON.stringify(obj || {}));
    } catch (e) {}
  }

  let trackVaultMem = null;
  let trackVaultPendingPush = new Map();
  let trackVaultPushTimer = null;
  let trackVaultSaveTimer = null;

  function loadTrackVault() {
    if (trackVaultMem) return trackVaultMem;
    try {
      const parsed = JSON.parse(localStorage.getItem(TRACK_VAULT_KEY) || 'null');
      if (parsed && typeof parsed === 'object' && parsed.byId && parsed.byTitle) {
        trackVaultMem = parsed;
        return trackVaultMem;
      }
    } catch (e) {}
    trackVaultMem = { byId: {}, byTitle: {}, order: [] };
    return trackVaultMem;
  }

  function flushTrackVaultToLocal() {
    clearTimeout(trackVaultSaveTimer);
    trackVaultSaveTimer = setTimeout(() => {
      try {
        const v = loadTrackVault();
        while (v.order.length > TRACK_VAULT_MAX) {
          const oldId = v.order.shift();
          const old = v.byId[oldId];
          if (old) {
            delete v.byId[oldId];
            const nt = normTrackTitle(old.t);
            if (v.byTitle[nt] === oldId) delete v.byTitle[nt];
          }
        }
        localStorage.setItem(TRACK_VAULT_KEY, JSON.stringify(v));
      } catch (e) {}
    }, 600);
  }

  function schedulePushTracksToServer() {
    if (!window.NM_API?.registerTracks || !trackVaultPendingPush.size) return;
    clearTimeout(trackVaultPushTimer);
    trackVaultPushTimer = setTimeout(() => {
      const batch = Array.from(trackVaultPendingPush.values()).slice(0, 60);
      batch.forEach((tr) => trackVaultPendingPush.delete(tr.id));
      if (batch.length) {
        window.NM_API.registerTracks(batch).catch(() => {});
      }
      if (trackVaultPendingPush.size) schedulePushTracksToServer();
    }, 2500);
  }

  function rememberTracksInVault(list, pushToServer = true) {
    if (!Array.isArray(list) || !list.length) return;
    const v = loadTrackVault();
    let changed = false;
    for (const raw of list) {
      const clean = cleanTrackRecord(raw);
      if (!clean || !clean.id || !clean.a || clean.a === 'NeyhraMusic') continue;
      const prev = v.byId[clean.id];
      if (!prev || (!prev.img && clean.img) || (!prev.d && clean.d) || (!prev.artistId && clean.artistId)) {
        v.byId[clean.id] = { ...(prev || {}), ...clean, img: clean.img || prev?.img || '' };
        v.byTitle[normTrackTitle(clean.t)] = clean.id;
        if (!prev) v.order.push(clean.id);
        changed = true;
        if (pushToServer && clean.img) {
          trackVaultPendingPush.set(clean.id, v.byId[clean.id]);
        }
      }
    }
    if (changed) flushTrackVaultToLocal();
    if (pushToServer && trackVaultPendingPush.size) schedulePushTracksToServer();
  }

  function lookupTrackIdentity(trackOrTitle) {
    const raw = typeof trackOrTitle === 'string' ? { t: trackOrTitle } : (trackOrTitle || {});
    if (isTrackComplete(raw)) return raw;
    const id = String(raw.id || '').trim();
    const title = String(raw.t || raw.title || '').trim();
    const nt = normTrackTitle(title);

    // 1. Check S.likedItems
    if (title && S?.likedItems?.[title] && isTrackComplete(S.likedItems[title])) {
      return { ...raw, ...S.likedItems[title] };
    }
    // 2. Check persistent localStorage track vault
    const v = loadTrackVault();
    const hitId = (id && v.byId[id]) ? id : (nt ? v.byTitle[nt] : '');
    if (hitId && v.byId[hitId]) {
      return { ...raw, ...v.byId[hitId] };
    }
    // 3. Check in-memory catalog, playlists, queue, history, taste
    const matchFn = (x) => x && typeof x === 'object' && x.a && x.a !== 'NeyhraMusic' && ((id && x.id === id) || (nt && normTrackTitle(x.t) === nt));
    const pools = [
      catalog,
      S?.queue || [],
      ...(Array.isArray(S?.playlists) ? S.playlists.map((pl) => pl?.tracks || []) : []),
      loadHistory(),
      loadTaste().recent || []
    ];
    for (const pool of pools) {
      if (!Array.isArray(pool)) continue;
      const found = pool.find(matchFn);
      if (found) {
        const merged = { ...raw, ...cleanTrackRecord(found) };
        rememberTracksInVault([merged], false);
        return merged;
      }
    }
    return raw.t ? { id: raw.id || '', t: title, a: raw.a || 'NeyhraMusic', artistId: raw.artistId || '', al: raw.al || '', d: Number(raw.d || 0), img: raw.img || '' } : raw;
  }

  const healedAttemptedKeys = new Set();
  let healInFlightPromise = null;

  async function healMissingTracks(tracks = []) {
    if (!window.NM_API?.resolveTracks || !Array.isArray(tracks) || !tracks.length) return 0;
    const toAsk = [];
    const seen = new Set();
    for (const raw of tracks) {
      const tr = typeof raw === 'string' ? { t: raw } : raw;
      if (!tr || isTrackComplete(tr)) continue;
      const key = String(tr.id || tr.t || '').trim();
      if (!key || seen.has(key) || healedAttemptedKeys.has(key)) continue;
      seen.add(key);
      healedAttemptedKeys.add(key);
      toAsk.push({ id: tr.id || '', t: tr.t || '', a: tr.a && tr.a !== 'NeyhraMusic' ? tr.a : '' });
    }
    if (!toAsk.length) return 0;

    try {
      const res = await window.NM_API.resolveTracks(toAsk.slice(0, 25));
      const map = res?.resolved || {};
      const entries = Object.entries(map);
      if (!entries.length) return 0;

      let healedCount = 0;
      const healedTracks = [];
      for (const [reqKey, full] of entries) {
        const clean = cleanTrackRecord(full);
        if (!clean || !clean.id || !clean.a || clean.a === 'NeyhraMusic') continue;
        healedTracks.push(clean);
        healedCount++;

        // Heal S.likedItems if liked under either reqKey or clean.t
        if (S.liked[reqKey]) {
          S.likedItems[reqKey] = { ...clean, t: reqKey };
        }
        if (S.liked[clean.t]) {
          S.likedItems[clean.t] = clean;
        }
      }

      if (healedTracks.length) {
        rememberTracksInVault(healedTracks, false);
        NM.registerCatalog(healedTracks);

        // Heal playlists & queue in place
        let plChanged = false;
        const byNt = new Map(healedTracks.map((x) => [normTrackTitle(x.t), x]));
        const byId = new Map(healedTracks.map((x) => [x.id, x]));
        (S.playlists || []).forEach((pl) => {
          if (!Array.isArray(pl?.tracks)) return;
          pl.tracks = pl.tracks.map((tr) => {
            if (typeof tr === 'string') {
              const hit = byNt.get(normTrackTitle(tr));
              if (hit) { plChanged = true; return { ...hit }; }
              return tr;
            }
            if (!isTrackComplete(tr)) {
              const hit = (tr.id && byId.get(tr.id)) || byNt.get(normTrackTitle(tr.t));
              if (hit) { plChanged = true; return { ...tr, ...hit }; }
            }
            return tr;
          });
        });
        if (Array.isArray(S.queue)) {
          S.queue = S.queue.map((tr) => {
            if (!isTrackComplete(tr)) {
              const hit = (tr.id && byId.get(tr.id)) || byNt.get(normTrackTitle(tr.t));
              if (hit) return { ...tr, ...hit };
            }
            return tr;
          });
        }
        saveLikedItemsStore(S.likedItems);
        if (plChanged) saveStoredPlaylists(S.playlists);
        save();
        scheduleCloudSync(false);
        document.dispatchEvent(new CustomEvent('nm:tracks-healed', { detail: { count: healedCount } }));
      }
      return healedCount;
    } catch {
      return 0;
    }
  }
  const defaultPlaylists = [];
  const LEGACY_BUILTIN_PL_IDS = new Set(['morning-vibes', 'sunny-days', 'tgif']);
  const CLEANUP_BUILTIN_KEY = 'nm-removed-builtins-v1';

  /* Theme catalog (Default: Monochrome) */
  const THEMES = [
    { id: 'monochrome', name: 'Monochrome', desc: 'Hitam putih bersih (Default)', bg: '#101010', surface: '#212121', grad: 'linear-gradient(135deg, #2a2a2a 0%, #171717 58%, #0e0e0e 100%)', accent: '#f4f4f4' },
    { id: 'obsidian-pitch', name: 'Obsidian Pitch', desc: 'Hitam pekat OLED kontras tinggi', bg: '#000000', surface: '#121212', grad: 'linear-gradient(135deg, #0c0c0c 0%, #040404 58%, #000000 100%)', accent: '#ffffff' },
    { id: 'graphite-lime', name: 'Graphite & Lime', desc: 'Abu graphite dengan aksen lime', bg: '#111312', surface: '#202422', grad: 'linear-gradient(135deg, #273322 0%, #181c18 58%, #111312 100%)', accent: '#c4f235' },
    { id: 'emerald-velvet', name: 'Emerald Velvet', desc: 'Hijau zamrud gelap & mint segar', bg: '#0e1512', surface: '#192621', grad: 'linear-gradient(135deg, #16382b 0%, #12221c 58%, #0c1310 100%)', accent: '#34d399' },
    { id: 'arctic-teal', name: 'Arctic Teal', desc: 'Biru laut dalam & cyan teal', bg: '#0c1416', surface: '#162428', grad: 'linear-gradient(135deg, #14363c 0%, #112126 58%, #0b1214 100%)', accent: '#2dd4bf' },
    { id: 'tokyo-midnight', name: 'Tokyo Midnight', desc: 'Biru malam dan biru langit', bg: '#0e111a', surface: '#1c2336', grad: 'linear-gradient(135deg, #1b2f52 0%, #191d38 58%, #0e111a 100%)', accent: '#56c8ff' },
    { id: 'kurogane-indigo', name: 'Kurogane Indigo', desc: 'Besi gelap dengan indigo halus', bg: '#111218', surface: '#202332', grad: 'linear-gradient(135deg, #292e4f 0%, #1a1d2d 58%, #111218 100%)', accent: '#8f9bff' },
    { id: 'amethyst-haze', name: 'Amethyst Haze', desc: 'Ungu malam & violet lembut', bg: '#131018', surface: '#231d2e', grad: 'linear-gradient(135deg, #35234d 0%, #1e1729 58%, #110e16 100%)', accent: '#c084fc' },
    { id: 'rosewood-dusk', name: 'Rosewood Dusk', desc: 'Plum gelap dan dusty rose', bg: '#151114', surface: '#282026', grad: 'linear-gradient(135deg, #3c2435 0%, #221920 58%, #151114 100%)', accent: '#f28fb1' },
    { id: 'crimson-noir', name: 'Crimson Noir', desc: 'Arang gelap & merah ruby tajam', bg: '#161012', surface: '#291c20', grad: 'linear-gradient(135deg, #421a24 0%, #241418 58%, #140e10 100%)', accent: '#f43f5e' },
    { id: 'slate-coral', name: 'Slate & Coral', desc: 'Slate sejuk dengan aksen coral', bg: '#111418', surface: '#202730', grad: 'linear-gradient(135deg, #35252b 0%, #1c242e 58%, #111418 100%)', accent: '#ff7a6b' },
    { id: 'nordic-amber', name: 'Nordic Amber', desc: 'Kayu gelap dan kuning amber', bg: '#141210', surface: '#26221e', grad: 'linear-gradient(135deg, #3e2f1d 0%, #221c16 58%, #141210 100%)', accent: '#f5b841' }
  ];

  /* User preferences persisted in localStorage */
  const PREF_KEY = 'nm-prefs-v1';
  const P = {
    theme: 'monochrome',
    animations: true,
    tilt3d: true,
    autoplayNext: true,
    transLang: 'id',
    defaultVol: 75,
    bannerInterval: 8,
    lyricsSource: 'auto',
    lyricAnim: 'wipe',
    lyricBlur: true,
    lyricRomanize: true,
    lyricOffsetMs: 0,
    playbackRate: 1,
    chordsEnabled: false,
    chordInstrument: 'guitar',
    chordTranspose: 0,
    audioFade: true,
    publicStats: true,
    autoHideRail: false,
    miniPlayerPill: false,
    chatEnterToSend: false,
    crossfadeSec: 0,
    eqEnabled: false,
    eqAdvanced: false,
    eqPreset: 'flat',
    eqBands: [0, 0, 0, 0, 0],
    eqReverb: 0,
    eqBassBoost: 0,
    eqSpatial: 0,
    eqCompressor: false
  };
  try {
    Object.assign(P, JSON.parse(localStorage.getItem(PREF_KEY) || '{}'));
  } catch (e) {}

  function applyTheme(themeId) {
    const valid = THEMES.some((t) => t.id === themeId) ? themeId : 'monochrome';
    if (valid === 'monochrome') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', valid);
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(P));
    } catch (e) {}
    applyTheme(P.theme);
    document.body.classList.toggle('reduced-fx', !P.animations);
    document.body.classList.toggle('nm-rail-autohide', Boolean(P.autoHideRail));
    document.body.classList.toggle('nm-mini-pill-mode', Boolean(P.miniPlayerPill));
    document.dispatchEvent(new CustomEvent('nm:prefs', { detail: { ...P } }));
  }
  savePrefs();

  function loadStoredPlaylists() {
    try {
      const saved = JSON.parse(localStorage.getItem(PL_KEY) || 'null');
      if (Array.isArray(saved)) {
        if (!localStorage.getItem(CLEANUP_BUILTIN_KEY)) {
          const removed = saved.filter((p) => p && LEGACY_BUILTIN_PL_IDS.has(p.id));
          const cleaned = saved.filter((p) => p && !LEGACY_BUILTIN_PL_IDS.has(p.id));
          localStorage.setItem(CLEANUP_BUILTIN_KEY, '1');
          if (removed.length) {
            localStorage.setItem(PL_KEY, JSON.stringify(cleaned));
            removed.forEach((p) => window.NM_API?.unpublishPlaylist?.(p.id).catch(() => {}));
          }
          return cleaned;
        }
        return saved;
      }
      localStorage.setItem(CLEANUP_BUILTIN_KEY, '1');
    } catch (e) {}
    return [];
  }

  function invalidateHomePublicCache() {
    try {
      if (window.__nmHomeFeedCache) delete window.__nmHomeFeedCache.home;
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith('nm-home-cache-v1:')) {
          const bag = JSON.parse(localStorage.getItem(k) || '{}') || {};
          if (bag.home) {
            delete bag.home;
            localStorage.setItem(k, JSON.stringify(bag));
          }
        }
      }
    } catch (e) {}
  }

  function saveStoredPlaylists(list) {
    try {
      localStorage.setItem(PL_KEY, JSON.stringify(list));
    } catch (e) {}
    invalidateHomePublicCache();
    syncPublicPlaylistsToServer(list);
    scheduleCloudSync();
  }

  function syncPublicPlaylistsToServer(list = S.playlists) {
    if (!window.NM_API || !Array.isArray(list)) return;
    const prof = loadProfile();
    const ownerName = prof.name || S.user || 'Pengguna Neyhra';
    const ownerAvatar = prof.avatar || '';
    const mediaMap = loadPlaylistMedia();
    list.forEach((pl) => {
      if (!pl || !pl.id) return;
      if (pl.isPrivate) {
        NM_API.unpublishPlaylist(pl.id).catch(() => {});
      } else {
        NM_API.publishPlaylist({
          id: pl.id,
          name: pl.name,
          desc: pl.desc || '',
          cover: mediaMap[pl.id]?.cover || '',
          ownerName,
          ownerAvatar,
          ownerAccountId: prof.accountId || '',
          ownerHandle: prof.handle || ownerName,
          tracks: pl.tracks || []
        }).catch(() => {});
      }
    });
  }

  function loadPlaylistMedia() {
    try {
      return JSON.parse(localStorage.getItem(MEDIA_KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  }

  function savePlaylistMedia(map) {
    try {
      localStorage.setItem(MEDIA_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  /* Local TasteProfile (tracks played, liked, and followed artists to personalize Beranda) */
  const TASTE_KEY = 'nm-taste-v1';
  function loadTaste() {
    try {
      const t = JSON.parse(localStorage.getItem(TASTE_KEY) || '{}');
      return {
        artistScores: t.artistScores && typeof t.artistScores === 'object' ? t.artistScores : {},
        artistIds: t.artistIds && typeof t.artistIds === 'object' ? t.artistIds : {},
        recent: Array.isArray(t.recent) ? t.recent : []
      };
    } catch (e) {
      return { artistScores: {}, artistIds: {}, recent: [] };
    }
  }

  let cloudSessionActive = false;
  let cloudVerified = false;
  let authMePromise = null;
  const isVerifiedUser = () => Boolean(cloudSessionActive && cloudVerified);
  let cloudSyncTimer = null;

  function scheduleCloudSync(immediate = false) {
    if (!cloudSessionActive) return;
    clearTimeout(cloudSyncTimer);
    const run = () => {
      try {
        const prof = loadProfile();
        const mediaMap = loadPlaylistMedia();
        fetch('/api/auth/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: prof.name || S.user || '',
            avatar: typeof prof.avatar === 'string' ? prof.avatar : '',
            playlists: (S.playlists || []).map((pl) => {
              if (!pl || !pl.id) return pl;
              const m = mediaMap[pl.id] || {};
              const cover = m.cover || pl.cover || '';
              const banner = m.banner || pl.banner || '';
              if (!cover && !banner) return pl;
              return { ...pl, ...(cover ? { cover } : {}), ...(banner ? { banner } : {}) };
            }),
            liked: S.liked || {},
            likedItems: S.likedItems || {},
            following: loadFollowedMap(),
            history: loadHistory().slice(0, 60),
            taste: loadTaste()
          })
        }).catch(() => {});
      } catch (e) {}
    };
    if (immediate) run();
    else cloudSyncTimer = setTimeout(run, 1200);
  }

  function mergeCloudTaste(cloudTaste, cloudPlaylists, cloudFollowing, cloudHistory) {
    const local = loadTaste();
    const prevTop = Object.keys(local.artistScores).sort((a, b) => local.artistScores[b] - local.artistScores[a]).slice(0, 5).join('|');
    const prevSeeds = local.recent.slice(0, 3).map((r) => r.id).join('|');

    const mergedScores = { ...(local.artistScores || {}) };
    const mergedIds = { ...(local.artistIds || {}) };
    const recentMap = new Map();
    const pushRecent = (item) => {
      if (!item?.id || !item?.t || recentMap.has(item.id)) return;
      recentMap.set(item.id, {
        id: item.id,
        t: item.t,
        a: item.a || '',
        artistId: item.artistId || '',
        al: item.al || '',
        d: item.d || 0,
        img: item.img || ''
      });
    };

    if (cloudTaste && typeof cloudTaste === 'object') {
      const cScores = cloudTaste.artistScores && typeof cloudTaste.artistScores === 'object' ? cloudTaste.artistScores : {};
      for (const [artist, score] of Object.entries(cScores)) {
        const num = Number(score || 0);
        if (artist && num > 0) mergedScores[artist] = Math.max(mergedScores[artist] || 0, num);
      }
      const cIds = cloudTaste.artistIds && typeof cloudTaste.artistIds === 'object' ? cloudTaste.artistIds : {};
      for (const [artist, id] of Object.entries(cIds)) {
        if (artist && id && !mergedIds[artist]) mergedIds[artist] = id;
      }
      if (Array.isArray(cloudTaste.recent)) cloudTaste.recent.forEach(pushRecent);
    }

    /* Fallback derivation for existing accounts whose cloud taste wasn't saved yet */
    if (!Object.keys(mergedScores).length) {
      if (Array.isArray(cloudPlaylists)) {
        cloudPlaylists.forEach((pl) => {
          (pl?.tracks || []).slice(0, 20).forEach((tr) => {
            const name = String(tr?.a || '').split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0]?.trim();
            if (name && name !== 'NeyhraMusic') {
              mergedScores[name] = Math.min(18, (mergedScores[name] || 0) + 3);
              if (tr.artistId) mergedIds[name] = tr.artistId;
            }
            pushRecent(tr);
          });
        });
      }
      if (cloudFollowing && typeof cloudFollowing === 'object') {
        Object.values(cloudFollowing).forEach((ar) => {
          if (ar?.name) {
            mergedScores[ar.name] = Math.max(mergedScores[ar.name] || 0, 8);
            if (ar.id) mergedIds[ar.name] = ar.id;
          }
        });
      }
      if (Array.isArray(cloudHistory)) {
        cloudHistory.slice(0, 12).forEach((h) => {
          const name = String(h?.a || '').split(',')[0]?.trim();
          if (name && name !== 'NeyhraMusic') {
            mergedScores[name] = (mergedScores[name] || 0) + 2;
            if (h.artistId) mergedIds[name] = h.artistId;
          }
          pushRecent(h);
        });
      }
    }

    (local.recent || []).forEach(pushRecent);
    const merged = {
      artistScores: mergedScores,
      artistIds: mergedIds,
      recent: Array.from(recentMap.values()).slice(0, 20)
    };
    try {
      localStorage.setItem(TASTE_KEY, JSON.stringify(merged));
    } catch (e) {}

    const nextTop = Object.keys(merged.artistScores).sort((a, b) => merged.artistScores[b] - merged.artistScores[a]).slice(0, 5).join('|');
    const nextSeeds = merged.recent.slice(0, 3).map((r) => r.id).join('|');
    return prevTop !== nextTop || prevSeeds !== nextSeeds;
  }

  function saveTaste(taste) {
    try {
      localStorage.setItem(TASTE_KEY, JSON.stringify(taste));
    } catch (e) {}
    scheduleCloudSync();
  }

  function recordTasteEvent(track, weight = 2) {
    if (!track || !track.t) return;
    const taste = loadTaste();
    const artists = String(track.a || '')
      .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
      .map((s) => s.trim())
      .filter((s) => s && s !== 'NeyhraMusic');
    artists.forEach((name, idx) => {
      const w = idx === 0 ? weight : weight * 0.5;
      taste.artistScores[name] = (taste.artistScores[name] || 0) + w;
      if (idx === 0 && track.artistId) taste.artistIds[name] = track.artistId;
    });
    if (track.id) {
      taste.recent = [
        { id: track.id, t: track.t, a: track.a, artistId: track.artistId || '', al: track.al || '', d: track.d || 0, img: track.img || '' },
        ...taste.recent.filter((r) => r.id !== track.id)
      ].slice(0, 20);
    }
    saveTaste(taste);
  }

  function recordImportedTracksToTaste(tracks) {
    if (!Array.isArray(tracks) || !tracks.length) return;
    const taste = loadTaste();
    const isFirstTaste = !Object.keys(taste.artistScores).length && !taste.recent.length;
    const baseWeight = isFirstTaste ? 4 : 2.5;
    const perArtistCap = isFirstTaste ? 18 : 12;
    const addedByArtist = {};

    tracks.forEach((track) => {
      if (!track || !track.t) return;
      const artists = String(track.a || '')
        .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
        .map((s) => s.trim())
        .filter((s) => s && s !== 'NeyhraMusic');
      artists.forEach((name, idx) => {
        const w = idx === 0 ? baseWeight : baseWeight * 0.5;
        const already = addedByArtist[name] || 0;
        const delta = Math.max(0, Math.min(w, perArtistCap - already));
        if (delta > 0) {
          taste.artistScores[name] = (taste.artistScores[name] || 0) + delta;
          addedByArtist[name] = already + delta;
        }
        if (idx === 0 && track.artistId) taste.artistIds[name] = track.artistId;
      });
    });

    /* Seed diverse imported tracks into taste.recent so /api/music/for-you updates immediately */
    const seenSeedArtists = new Set();
    const pickedSeeds = [];
    for (const tr of tracks) {
      if (!tr?.id) continue;
      const primary = String(tr.a || '').split(',')[0].trim().toLowerCase();
      if (!seenSeedArtists.has(primary) || pickedSeeds.length < 3) {
        seenSeedArtists.add(primary);
        pickedSeeds.push({
          id: tr.id,
          t: tr.t,
          a: tr.a,
          artistId: tr.artistId || '',
          al: tr.al || '',
          d: tr.d || 0,
          img: tr.img || ''
        });
        if (pickedSeeds.length >= 6) break;
      }
    }
    if (pickedSeeds.length) {
      const pickedIds = new Set(pickedSeeds.map((s) => s.id));
      taste.recent = [...pickedSeeds, ...taste.recent.filter((r) => !pickedIds.has(r.id))].slice(0, 20);
    }

    saveTaste(taste);
    document.dispatchEvent(new CustomEvent('nm:taste-updated', { detail: getTasteProfile() }));
  }

  function getTasteProfile() {
    const taste = loadTaste();
    const topArtists = Object.entries(taste.artistScores)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, score]) => ({ name, id: taste.artistIds[name] || '', score }));
    const seedIds = taste.recent.map((r) => r.id).filter(Boolean).slice(0, 3);
    return {
      hasTaste: topArtists.length > 0 || seedIds.length > 0,
      topArtists,
      seedIds,
      recent: taste.recent
    };
  }

  /* Persistent User Profile, Listening History (Recents), & Followed Artists */
  const PROFILE_KEY = 'nm-profile-v1';
  const HISTORY_KEY = 'nm-history-v1';
  const FOLLOW_KEY = 'nm-following-v1';
  const TOUR_KEY = 'nm-tour-done-v1';

  function generateAccountId() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const arr = new Uint8Array(6);
    if (window.crypto?.getRandomValues) window.crypto.getRandomValues(arr);
    else for (let i = 0; i < 6; i++) arr[i] = Math.floor(Math.random() * 256);
    let id = '';
    for (let i = 0; i < 6; i++) id += chars[arr[i] % chars.length];
    return id;
  }

  function loadProfile() {
    try {
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}');
      return {
        uid: String(p.uid || '').trim(),
        name: String(p.name || '').trim(),
        handle: String(p.handle || '').trim().toLowerCase(),
        accountId: String(p.accountId || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6),
        avatar: String(p.avatar || ''),
        verified: Boolean(p.verified)
      };
    } catch (e) {
      return { name: '', handle: '', accountId: '', avatar: '', verified: false };
    }
  }

  function saveProfile(patch) {
    const curProf = loadProfile();
    const next = { ...curProf, ...patch };
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
    } catch (e) {}
    return next;
  }

  function loadHistory() {
    try {
      const h = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      return Array.isArray(h) ? h : [];
    } catch (e) {
      return [];
    }
  }

  function recordPlayHistory(track, sourceName) {
    if (!track || !track.t) return;
    const list = loadHistory();
    const entry = {
      id: track.id || '',
      t: track.t,
      a: track.a || 'NeyhraMusic',
      artistId: track.artistId || '',
      d: track.d || 0,
      img: track.img || '',
      source: String(sourceName || 'NeyhraMusic').trim() || 'NeyhraMusic',
      playedAt: Date.now()
    };
    list.unshift(entry);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 120)));
    } catch (e) {}
  }

  function loadFollowedMap() {
    try {
      const f = JSON.parse(localStorage.getItem(FOLLOW_KEY) || '{}');
      return f && typeof f === 'object' ? f : {};
    } catch (e) {
      return {};
    }
  }

  function saveFollowedMap(map) {
    try {
      localStorage.setItem(FOLLOW_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function skeletonTracks(count = 8) {
    return Array.from({ length: count })
      .map(
        () => `
      <div class="skeleton-row" aria-hidden="true">
        <div class="skel-box skel-thumb"></div>
        <div class="skel-lines">
          <div class="skel-box skel-line-lg"></div>
          <div class="skel-box skel-line-sm"></div>
        </div>
      </div>`
      )
      .join('');
  }

  function skeletonCards(count = 5) {
    return Array.from({ length: count })
      .map(
        () => `
      <div class="skeleton-card" aria-hidden="true">
        <div class="skel-box skel-square"></div>
        <div class="skel-box skel-line-lg" style="margin-top:0.65rem"></div>
        <div class="skel-box skel-line-sm" style="margin-top:0.35rem"></div>
      </div>`
      )
      .join('');
  }

  /* First-visit branded entrance splash (once per browser session) */
  (function initEntranceSplash() {
    try {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || !P.animations;
      if (reduced || sessionStorage.getItem('nm-intro-shown')) return;
      sessionStorage.setItem('nm-intro-shown', '1');
      const splash = document.createElement('div');
      splash.className = 'nm-splash';
      splash.id = 'nmSplash';
      splash.setAttribute('aria-hidden', 'true');
      splash.innerHTML = `
        <div class="nm-splash-inner">
          <div class="nm-splash-mark"><img src="assets/logo.png" alt="NeyhraMusic"></div>
          <div class="nm-splash-name">NeyhraMusic</div>
          <div class="nm-splash-bar"><i></i></div>
        </div>`;
      document.body.appendChild(splash);
      setTimeout(() => {
        splash.classList.add('is-done');
        setTimeout(() => splash.remove(), 420);
      }, 480);
    } catch (e) {}
  })();

  const S = {
    queue: [],
    sourceName: 'NeyhraMusic',
    i: -1,
    pos: 0,
    playing: false,
    vol: P.defaultVol ?? 75,
    muted: false,
    shuffle: false,
    repeat: 'off',
    liked: {},
    likedItems: {},
    following: {},
    user: null,
    playlists: loadStoredPlaylists(),
    ts: 0
  };

  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || '{}');
    Object.assign(S, saved);
    S.repeat = S.repeat === 'one' || S.repeat === true ? 'one' : (S.repeat === 'all' ? 'all' : 'off');
    if (typeof S.following === 'boolean') S.following = { default: S.following };
    if (!S.following || typeof S.following !== 'object') S.following = {};
    if (!S.likedItems || typeof S.likedItems !== 'object') S.likedItems = {};
    S.likedItems = { ...loadLikedItemsStore(), ...S.likedItems };
    rememberTracksInVault([
      ...Object.values(S.likedItems || {}),
      ...(S.queue || []),
      ...(S.playlists || []).flatMap((pl) => pl?.tracks || []),
      ...loadHistory(),
      ...(loadTaste().recent || [])
    ], false);
    S.playlists = loadStoredPlaylists();
  } catch (e) {}

  const wasPlayingBeforeReload = Boolean(S.playing);
  if (S.playing && S.ts) {
    // Jangan lompat posisi jauh saat halaman sempat ditutup/refresh; pertahankan posisi terakhir yang akurat
    const delta = (Date.now() - S.ts) / 1000;
    if (delta > 0 && delta < 3) S.pos += delta;
  }

  const save = () => {
    S.ts = Date.now();
    try {
      sessionStorage.setItem(KEY, JSON.stringify(S));
    } catch (e) {}
    saveLikedItemsStore(S.likedItems);
  };

  const cur = () => S.queue[S.i] || null;
  let catalog = [];

  /* Real HTML5 audio element tuned for mobile (iOS Safari / Android Chrome / background playback) */
  const audio = document.createElement('audio');
  audio.crossOrigin = 'anonymous';
  audio.preload = 'auto';
  audio.playsInline = true;
  audio.hidden = true;
  audio.setAttribute('playsinline', '');
  audio.setAttribute('webkit-playsinline', '');
  audio.setAttribute('x-webkit-airplay', 'allow');
  audio.setAttribute('aria-hidden', 'true');
  document.body.appendChild(audio);

  const SILENT_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
  /* Background transition keepalive bridge: keeps mobile OS audio session alive while resolving next track URL */
  const bgKeepAliveAudio = document.createElement('audio');
  bgKeepAliveAudio.src = SILENT_WAV;
  bgKeepAliveAudio.loop = true;
  bgKeepAliveAudio.playsInline = true;
  bgKeepAliveAudio.hidden = true;
  bgKeepAliveAudio.volume = 0.001;
  bgKeepAliveAudio.setAttribute('playsinline', '');
  bgKeepAliveAudio.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bgKeepAliveAudio);

  let audioUnlocked = false;
  let loadedTrackId = null;
  let isStartingPlayback = false;
  let hasStartedPlaying = false;
  let intentionalPause = false;
  let lastMediaMetaKey = '';
  let pendingSeekPos = 0;
  let prefetchTimer = null;
  let stallTimer = null;
  let bgBridgeTimer = null;
  let loadSeq = 0;

  function startBgAudioBridge() {
    if (!document.hidden || !S.playing) return;
    clearTimeout(bgBridgeTimer);
    try {
      if (bgKeepAliveAudio.paused) {
        const p = bgKeepAliveAudio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      bgBridgeTimer = setTimeout(stopBgAudioBridge, 25000);
    } catch {}
  }

  function stopBgAudioBridge() {
    clearTimeout(bgBridgeTimer);
    bgBridgeTimer = null;
    try {
      if (!bgKeepAliveAudio.paused) bgKeepAliveAudio.pause();
    } catch {}
  }

  function isDummySilentSrc() {
    return !audio.src || audio.src === SILENT_WAV || audio.src.startsWith('data:audio/wav');
  }

  function unlockAudioSession() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    if (audio.src && !isDummySilentSrc()) return;
    try {
      audio.src = SILENT_WAV;
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (!loadedTrackId && isDummySilentSrc()) {
            audio.pause();
          }
        }).catch(() => {
          audioUnlocked = false;
        });
      }
    } catch {
      audioUnlocked = false;
    }
  }

  let toastTimer = null;
  function toast(msg, opts = 2400) {
    const el = $('#nmToast');
    if (!el || !msg) return;
    const isObj = opts && typeof opts === 'object';
    const durationMs = isObj ? (Number(opts.durationMs) || 5500) : (Number(opts) || 2400);
    const actionLabel = isObj && typeof opts.actionLabel === 'string' ? opts.actionLabel : '';
    const onAction = isObj && typeof opts.onAction === 'function' ? opts.onAction : null;
    clearTimeout(toastTimer);
    el.innerHTML = '';
    el.classList.toggle('has-action', Boolean(actionLabel && onAction));
    const span = document.createElement('span');
    span.className = 'nm-toast-msg';
    span.textContent = msg;
    el.appendChild(span);
    if (actionLabel && onAction) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nm-toast-action';
      btn.textContent = actionLabel;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        clearTimeout(toastTimer);
        el.classList.remove('show', 'has-action');
        try { onAction(); } catch (err) { console.error(err); }
      });
      el.appendChild(btn);
    }
    el.classList.add('show');
    toastTimer = setTimeout(() => {
      el.classList.remove('show', 'has-action');
    }, Math.max(1200, durationMs));
  }

  function announce(msg, showToast = false, durationMs = 2400) {
    const el = $('#nmAnnounce');
    if (el) {
      el.textContent = '';
      setTimeout(() => {
        el.textContent = msg;
      }, 20);
    }
    if (showToast) toast(msg, durationMs);
  }

  function setPlayerStatus(msg) {
    const el = $('#nmStatus');
    if (el) el.textContent = msg || '';
  }

  /* ---------- Photo-First Media Slot Helpers ---------- */
  function mediaSlot(opts) {
    const src = opts.src || '';
    const alt = esc(opts.alt || '');
    const cls = opts.cls ? ' ' + opts.cls : '';
    const w = opts.width || 300;
    const h = opts.height || 300;
    const loadingAttr = opts.priority ? 'fetchpriority="high"' : 'loading="lazy"';
    return `<div class="media-slot${cls}">
      <img ${src ? `src="${esc(src)}"` : ''} alt="${alt}" width="${w}" height="${h}" ${loadingAttr} decoding="async" referrerpolicy="no-referrer">
      <div class="media-placeholder" aria-hidden="true"><img class="placeholder-logo" src="assets/logo.png" alt=""></div>
    </div>`;
  }

  function hydrateMediaSlots(root = document) {
    root.querySelectorAll('.media-slot > img').forEach((img) => {
      const slot = img.closest('.media-slot');
      if (!slot) return;
      const src = img.getAttribute('src');
      if (!src) {
        slot.classList.remove('has-img');
        return;
      }
      if (img.complete && img.naturalWidth > 0) {
        slot.classList.add('has-img');
      } else {
        img.addEventListener('load', () => slot.classList.add('has-img'), { once: true });
        img.addEventListener('error', () => {
          const curSrc = img.getAttribute('src') || '';
          if (!img.dataset.nmImgRetried && curSrc.includes('googleusercontent.com') && /=w\d+-h\d+/.test(curSrc)) {
            img.dataset.nmImgRetried = '1';
            img.setAttribute('src', curSrc.replace(/=w\d+-h\d+[^&]*/i, '=s320'));
            return;
          }
          slot.classList.remove('has-img');
        });
      }
    });
  }

  /* ---------- Track & Card Render Helpers ---------- */
  function artistHref(artistId) {
    return artistId ? `/artis?id=${encodeURIComponent(artistId)}` : '/artis';
  }

  function isSpotifyTrack(obj) {
    if (!obj) return false;
    if (obj.source === 'spotify' || obj.track?.source === 'spotify') return true;
    const id = String(obj.id || obj.track?.id || '');
    return id.startsWith('sp_');
  }

  function sourceBadgeHtml(obj, size = 'sm') {
    if (!obj) return '';
    const isSp = isSpotifyTrack(obj);
    const id = String(obj.id || obj.track?.id || '');
    if (!isSp && !id) return '';
    const cls = size === 'card' ? 'nm-src-badge nm-src-badge--card' : 'nm-src-badge nm-src-badge--row';
    const src = isSp ? '/assets/icons/spotify.svg' : '/assets/icons/youtube.svg';
    const label = isSp ? 'Spotify' : 'YouTube Music';
    return `<span class="${cls} ${isSp ? 'is-sp' : 'is-yt'}" title="${label}" aria-hidden="true"><img src="${src}" alt="" width="14" height="14" loading="lazy" decoding="async"></span>`;
  }

  function trackRow(track, index, opts = {}) {
    const wide = Boolean(opts.wide);
    const liked = Boolean(S.liked[track.t]);
    const current = cur() && (cur().id && track.id ? cur().id === track.id : cur().t === track.t);
    const playIcon = current && S.playing ? I.pause : I.play;
    return `
      <div class="track-row${wide ? ' track-row--wide' : ''}${current ? ' is-current' : ''}" style="--stagger:${Math.min(index, 14)}" data-index="${index}" data-title="${esc(track.t)}" data-id="${esc(track.id || '')}">
        ${wide ? `<span class="track-index">${index + 1}</span>` : ''}
        <button type="button" class="track-cover-btn" data-action="play-track" aria-label="${current && S.playing ? 'Jeda' : 'Putar'} ${esc(track.t)}">
          ${mediaSlot({ src: track.img, alt: `Sampul ${track.t}`, label: 'Cover', cls: 'track-cover media-slot--sm', width: 52, height: 52, icon: 'note' })}
          <span class="track-play-badge">${playIcon}</span>
          ${sourceBadgeHtml(track, 'row')}
        </button>
        <div class="track-info">
          <button type="button" class="track-title-btn" data-action="play-track">
            <span class="track-title-text">${esc(track.t)}</span>
            ${track.e ? '<span class="explicit-tag" aria-label="Konten eksplisit">E</span>' : ''}
            ${current ? '<span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span>' : ''}
          </button>
          <div class="track-artist-line">
            <a class="track-artist-link" href="${artistHref(track.artistId)}">${esc(track.a)}</a>
          </div>
        </div>
        ${wide ? `<div class="track-album">${esc(track.al || '')}</div>` : ''}
        <div class="track-duration">${track.d ? fmt(track.d) : esc(track.plays || '')}</div>
        <button type="button" class="like-btn" data-action="like-track" data-like="${esc(track.t)}" aria-pressed="${liked}" aria-label="${liked ? 'Hapus suka' : 'Sukai'} ${esc(track.t)}">${I.heart}</button>
      </div>`;
  }

  function mediaCard(item, index, opts = {}) {
    const featured = Boolean(opts.featured);
    const liked = Boolean(S.liked['card:' + item.t]);
    const isArtist = item.kind === 'artist';
    const isPublicPl = item.kind === 'public-playlist';
    const isAlbumLike = ['album', 'ep', 'single'].includes(item.kind);
    const actionLabel = isArtist ? 'Buka Artis' : (isPublicPl || item.kind === 'playlist') ? 'Buka Playlist' : isAlbumLike ? 'Buka Album' : item.kind === 'track' ? 'Putar' : item.id ? 'Buka' : 'Putar';
    return `
      <article class="media-card${featured ? ' media-card--featured' : ''}" style="--stagger:${Math.min(index, 10)}" data-card-index="${index}" data-card-kind="${esc(item.kind || '')}" data-card-id="${esc(item.id || '')}" data-card-title="${esc(item.t || '')}" data-card-desc="${esc(item.d || '')}" data-card-img="${esc(item.img || '')}">
        <div class="card-media-wrap">
          ${mediaSlot({
            src: item.img,
            alt: `Sampul ${item.t}`,
            label: item.slotLabel || '',
            cls: 'card-media',
            width: 320,
            height: 320,
            icon: 'photo'
          })}
          ${item.kind === 'track' ? sourceBadgeHtml(item, 'card') : ''}
        </div>
        <div class="card-body">
          <div>
            <h3 class="card-title">${esc(item.t)}</h3>
            <p class="card-desc">${esc(item.d)}</p>
          </div>
          <div class="card-actions">
            ${
              isArtist
                ? `<a class="card-play-btn" href="${artistHref(item.id)}">${I.artist}<span>${actionLabel}</span></a>`
                : isPublicPl
                ? `<a class="card-play-btn" href="/playlist?id=${encodeURIComponent(item.id)}&public=1">${I.play}<span>${actionLabel}</span></a>`
                : `<button type="button" class="card-play-btn" data-action="play-card" data-card-index="${index}">${I.play}<span>${actionLabel}</span></button>`
            }
            <button type="button" class="like-btn" data-action="like-card" data-like="card:${esc(item.t)}" aria-pressed="${liked}" aria-label="${liked ? 'Hapus dari favorit' : 'Simpan'} ${esc(item.t)}">${I.heart}</button>
          </div>
        </div>
      </article>`;
  }

  /* ---------- Build Shared App Shell ---------- */
  const page = document.body.dataset.page || '';

  document.body.insertAdjacentHTML(
    'afterbegin',
    `<a class="skip-link" href="#main-content">Lewati ke konten utama</a>
     <div class="drawer-backdrop" id="nmBackdrop"></div>
     <div class="sr-only" aria-live="polite" id="nmAnnounce"></div>
     <div class="nm-toast" id="nmToast" aria-hidden="true"></div>`
  );

  const rail = $('#nmRail');
  if (rail) {
    rail.innerHTML = `
      <div class="rail-top">
        <a class="brand" href="/">
          <span class="brand-mark" aria-hidden="true"><img src="/assets/logo.png" alt=""></span>
          <span class="brand-text">NeyhraMusic</span>
        </a>
        <button type="button" class="rail-close-mobile" id="nmRailClose" aria-label="Tutup menu">
          ${I.close}
        </button>
      </div>

      <nav class="rail-group" aria-label="Navigasi utama">
        <div class="rail-heading">Jelajah</div>
        <ul class="nav-list">
          <li>
            <a class="nav-link${page === 'search' ? ' active' : ''}" href="/cari"${page === 'search' ? ' aria-current="page"' : ''}>
              ${I.search}<span class="nav-label">Cari</span>
            </a>
          </li>
          <li>
            <a class="nav-link${page === 'home' ? ' active' : ''}" href="/"${page === 'home' ? ' aria-current="page"' : ''}>
              ${I.home}<span class="nav-label">Beranda</span>
            </a>
          </li>
          <li>
            <a class="nav-link${page === 'artist' ? ' active' : ''}" href="/artis"${page === 'artist' ? ' aria-current="page"' : ''}>
              ${I.artist}<span class="nav-label">Artis</span>
            </a>
          </li>
          <li>
            <a class="nav-link${page === 'playlist' && new URLSearchParams(location.search).get('id') === 'liked' ? ' active' : ''}" href="/playlist?id=liked" id="nmOpenLiked">
              ${I.heart}<span class="nav-label">Lagu Disukai</span><span class="nav-badge" id="nmLikedBadge">0</span>
            </a>
          </li>
          <li>
            <a class="nav-link${page === 'stats' ? ' active' : ''}" href="/statistik"${page === 'stats' ? ' aria-current="page"' : ''}>
              ${I.stats}<span class="nav-label">Statistik</span>
            </a>
          </li>
          <li>
            <a class="nav-link${page === 'friends' ? ' active' : ''}" href="/teman"${page === 'friends' ? ' aria-current="page"' : ''}>
              ${I.friends}<span class="nav-label">Teman</span>
            </a>
          </li>
        </ul>
      </nav>

      <div class="rail-group">
        <div class="rail-heading-row">
          <div class="rail-heading">Playlist</div>
          <div class="rail-heading-actions">
            <button type="button" class="rail-mini-act" id="nmCreatePlBtn" aria-label="Buat playlist baru" title="Buat playlist baru">${I.plus}</button>
            <button type="button" class="rail-mini-act" id="nmSidebarImportBtn" aria-label="Import playlist" title="Impor link Spotify, YouTube Music, atau Kolaborasi">${I.import}</button>
          </div>
        </div>
        <ul class="playlist-list" id="nmPlaylistList"></ul>
      </div>

      <div class="rail-footer-btn">
        <div class="live-listeners-pill" id="nmLiveListeners" title="Pendengar aktif secara langsung">
          <span class="live-dot" aria-hidden="true"></span>
          <span id="nmLiveText">1 aktif</span>
        </div>
        <a class="nav-link${page === 'settings' ? ' active' : ''}" href="/pengaturan"${page === 'settings' ? ' aria-current="page"' : ''} id="nmSettingsBtn">
          ${I.settings}<span class="nav-label">Pengaturan</span>
        </a>
      </div>
    `;
  }

  const workspace = $('#nmWorkspace');
  if (workspace) {
    workspace.insertAdjacentHTML(
      'afterbegin',
      `<header class="topbar">
        <button type="button" class="mobile-menu-btn" id="nmMobileMenu" aria-expanded="false" aria-controls="nmRail">
          ${I.menu}<span>Menu</span>
        </button>
        <a class="brand mobile-brand" href="/">
          <span class="brand-mark" aria-hidden="true"><img src="/assets/logo.png" alt=""></span>
          <span>NeyhraMusic</span>
        </a>
        <div class="history-nav">
          <button type="button" class="icon-control" id="nmBackBtn" aria-label="Halaman sebelumnya">${I.back}</button>
          <button type="button" class="icon-control" id="nmFwdBtn" aria-label="Halaman berikutnya">${I.forward}</button>
        </div>
        <form class="search-form" id="nmSearchForm" role="search">
          <label class="sr-only" for="nmSearch">Cari lagu, artis, atau rilisan</label>
          <span class="search-icon">${I.search}</span>
          <input class="search-input" id="nmSearch" type="search" enterkeyhint="search" placeholder="Cari lagu, artis, atau rilisan..." autocomplete="off">
          <button type="button" class="search-clear" id="nmSearchClear" aria-label="Hapus pencarian">${I.close}</button>
          <div class="search-suggest" id="nmSuggestBox" role="listbox" aria-label="Saran pencarian"></div>
        </form>
        <div class="nm-offline-pill" id="nmOfflineBadge" role="status" aria-live="polite" hidden>
          ${I.wifiOff}<span>Mode Offline</span>
        </div>
        <div class="topbar-actions" id="nmAuthArea">
          <button type="button" class="icon-control mobile-search-toggle" id="nmMobileSearch" aria-expanded="false" aria-controls="nmSearchForm" aria-label="Buka pencarian">${I.search}</button>
          <div class="nm-party-wrap" id="nmPartyWrap">
            <button type="button" class="icon-control nm-party-btn" id="nmPartyBtn" aria-label="Dengar Bareng" aria-expanded="false" aria-controls="nmPartyPop" title="Dengar Bareng · Teman & Komunitas">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path class="s" d="M3 18v-6a9 9 0 0 1 18 0v6"/><path class="s" d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>
              <span class="nm-party-badge" id="nmPartyBadge" hidden>0</span>
            </button>
            <div class="nm-party-pop" id="nmPartyPop" role="dialog" aria-label="Dengar Bareng" hidden>
              <div class="nm-party-pop-head">
                <div>
                  <strong>Dengar Bareng</strong>
                  <span id="nmPartyPopSub">Teman &amp; pendengar aktif</span>
                </div>
                <button type="button" class="nm-party-pop-close" id="nmPartyPopClose" aria-label="Tutup">&times;</button>
              </div>
              <div class="nm-party-pop-active" id="nmPartyPopActive" hidden></div>
              <div class="nm-party-pop-list" id="nmPartyPopList"></div>
              <div class="nm-party-pop-foot">
                <a href="/teman" id="nmPartyOpenFriends">Buka halaman Teman →</a>
              </div>
            </div>
          </div>
          <button type="button" class="btn btn-ghost" data-auth-mode="login">Masuk</button>
          <button type="button" class="btn btn-primary" data-auth-mode="register">Daftar Gratis</button>
        </div>
      </header>`
    );

    workspace.insertAdjacentHTML(
      'beforeend',
      `<footer class="site-footer site-footer--minimal">
        <span>NeyhraMusic · Ruang dengar pribadi</span>
        <nav class="footer-links" aria-label="Tautan bawah">
          <a href="/changelog">Changelog</a>
          <a href="#main-content">Ke atas ↑</a>
        </nav>
      </footer>`
    );
  }

  /* ---------- Floating Player & Accessible Dialogs ---------- */
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div class="nm-route-bar" id="nmRouteBar" aria-hidden="true"></div>
    <div class="nm-global-party-bar" id="nmGlobalPartyBar" hidden>
      <div class="nm-gpb-left">
        <span class="nm-gpb-dot" aria-hidden="true"></span>
        <span class="nm-gpb-text" id="nmGlobalPartyText">Dengar Bareng</span>
      </div>
      <div class="nm-gpb-actions">
        <button type="button" class="nm-gpb-btn" id="nmGlobalPartyResync">Resync</button>
        <button type="button" class="nm-gpb-btn nm-gpb-btn--leave" id="nmGlobalPartyLeave">Keluar</button>
      </div>
    </div>
    <section class="player" id="nmPlayer" aria-label="Pemutar musik">
      <div class="player-edge-progress" aria-hidden="true"><div class="player-edge-progress-fill" id="nmEdgeProg"></div></div>
      <div class="player-now">
        <button type="button" class="player-cover-btn" id="nmPlayerCoverWrap" aria-label="Buka layar penuh lagu">
          ${mediaSlot({ src: '', alt: 'Sampul lagu diputar', label: '', cls: 'player-cover media-slot--sm', width: 48, height: 48, icon: 'note' })}
          <span class="player-cover-eq" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="player-cover-expand">${I.expand}</span>
          <span class="nm-src-badge nm-src-badge--player" id="nmPlayerSrcBadge" hidden aria-hidden="true"><img src="/assets/icons/youtube.svg" alt="" width="14" height="14"></span>
        </button>
        <div class="player-meta">
          <div class="player-title" id="nmTitle">Pilih lagu untuk diputar</div>
          <a class="player-artist" href="/artis" id="nmArtist">NeyhraMusic</a>
          <div class="player-status" id="nmStatus" aria-live="polite"></div>
        </div>
        <button type="button" class="like-btn" id="nmHeart" aria-pressed="false" aria-label="Sukai lagu yang sedang diputar">${I.heart}</button>
      </div>

      <div class="player-center">
        <div class="player-controls">
          <button type="button" class="p-btn" id="nmShuf" aria-pressed="false" aria-label="Putar acak">${I.shuffle}</button>
          <button type="button" class="p-btn" id="nmPrev" aria-label="Lagu sebelumnya">${I.prev}</button>
          <button type="button" class="p-btn p-btn--play" id="nmPP" aria-label="Putar">${I.play}</button>
          <button type="button" class="p-btn" id="nmNext" aria-label="Lagu berikutnya">${I.next}</button>
          <button type="button" class="p-btn" id="nmRep" aria-pressed="false" aria-label="Ulangi lagu">${I.repeat}</button>
        </div>
        <div class="player-seek-row">
          <span class="time-label" id="nmCur">0:00</span>
          <div class="player-seek-wrap" id="nmSeekWrap">
            <span class="seek-tooltip" id="nmSeekTip" aria-hidden="true">0:00</span>
            <input type="range" class="range-slider" id="nmSeek" min="0" max="100" value="0" aria-label="Posisi putar lagu">
          </div>
          <span class="time-label" id="nmTot">0:00</span>
        </div>
      </div>

      <div class="player-right">
        <button type="button" class="p-btn" id="nmEqBtn" aria-pressed="false" aria-expanded="false" aria-controls="nmEqPop" aria-label="Efek Audio (Equalizer & Suara Latar)" title="Efek Audio · Equalizer & Suara Latar">${I.eq}</button>
        <button type="button" class="p-btn" id="nmAmbienceBtn" aria-pressed="false" aria-expanded="false" aria-controls="nmAmbiencePop" aria-label="Suara latar fokus (Ambience)" title="Suara Latar Fokus" hidden>${I.ambience}</button>
        <button type="button" class="p-btn" id="nmMicBtn" aria-pressed="false" aria-expanded="false" aria-controls="nmLyricsDrawer" aria-label="Buka panel lirik kanan">${I.mic}</button>
        <button type="button" class="p-btn" id="nmQueueBtn" aria-pressed="false" aria-expanded="false" aria-controls="nmQueueDrawer" aria-label="Buka panel antrean">${I.queue}</button>
        <button type="button" class="p-btn" id="nmMute" aria-pressed="false" aria-label="Bisukan suara">${I.vol}</button>
        <input type="range" class="range-slider volume-slider" id="nmVol" min="0" max="100" value="75" aria-label="Volume suara">
        <button type="button" class="p-btn nm-mini-toggle-btn" id="nmMiniToggleBtn" aria-pressed="false" aria-label="Perkecil pemutar musik" title="Perkecil pemutar"><svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M6 9l6 6 6-6"/></svg></button>
      </div>
    </section>

    <aside class="nm-mini-dock" id="nmMiniDock" aria-label="Pemutar mini" aria-hidden="true" title="Geser untuk memindahkan posisi">
      <div class="nm-mini-prog" aria-hidden="true"><div class="nm-mini-prog-fill" id="nmMiniProg"></div></div>
      <span class="nm-mini-grip" aria-hidden="true"><svg viewBox="0 0 12 20" width="10" height="16"><circle cx="3.5" cy="4.5" r="1.3" fill="currentColor"/><circle cx="8.5" cy="4.5" r="1.3" fill="currentColor"/><circle cx="3.5" cy="10" r="1.3" fill="currentColor"/><circle cx="8.5" cy="10" r="1.3" fill="currentColor"/><circle cx="3.5" cy="15.5" r="1.3" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.3" fill="currentColor"/></svg></span>
      <button type="button" class="nm-mini-cover-btn" id="nmMiniCoverBtn" aria-label="Tampilkan pemutar penuh">
        <div class="nm-mini-art" id="nmMiniArt"><span>♪</span></div>
      </button>
      <button type="button" class="nm-mini-meta" id="nmMiniMetaBtn" title="Tampilkan pemutar penuh">
        <span class="nm-mini-title" id="nmMiniTitle">Pilih lagu</span>
        <span class="nm-mini-artist" id="nmMiniArtist">NeyhraMusic</span>
      </button>
      <div class="nm-mini-actions">
        <button type="button" class="nm-mini-btn nm-mini-btn--play" id="nmMiniPP" aria-label="Putar">${I.play}</button>
        <button type="button" class="nm-mini-btn" id="nmMiniNext" aria-label="Lagu berikutnya">${I.next}</button>
        <button type="button" class="nm-mini-btn nm-mini-btn--expand" id="nmMiniExpandBtn" aria-label="Perbesar pemutar musik" title="Tampilkan pemutar penuh"><svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M18 15l-6-6-6 6"/></svg></button>
      </div>
    </aside>

    <div class="nm-mobile-swipe-zone" id="nmMobileSwipeZone" role="button" tabindex="0" aria-label="Geser ke atas untuk menampilkan pemutar musik" aria-hidden="true">
      <span class="nm-mobile-swipe-pill" aria-hidden="true"></span>
    </div>
    <div class="nm-swipe-guide" id="nmSwipeGuide" role="status" aria-live="polite" aria-hidden="true">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14"><path class="s" d="M18 15l-6-6-6 6"/></svg>
      <span>Geser ke atas untuk tampilkan pemutar</span>
    </div>
    <button type="button" class="nm-desktop-reveal-tab" id="nmDesktopRevealBtn" title="Tampilkan pemutar musik" aria-label="Tampilkan pemutar musik">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14"><path class="s" d="M18 15l-6-6-6 6"/></svg>
      <span>Pemutar</span>
    </button>

    <aside class="queue-drawer" id="nmLyricsDrawer" aria-label="Panel lirik" aria-hidden="true">
      <div class="drawer-resize-handle" data-resize-drawer aria-hidden="true" title="Geser untuk ubah lebar panel"></div>
      <div class="queue-head">
        <div class="queue-source" id="nmLyrDrawerTitle">Lirik</div>
        <div class="queue-head-actions">
          <button type="button" class="icon-control" id="nmLyrDrawerClose" aria-label="Tutup panel lirik">${I.close}</button>
        </div>
      </div>
      <div class="lyr-hero-card" id="nmLyrHeroCard">
        <div class="lyr-hero-art" id="nmLyrHeroArt"></div>
        <div class="lyr-hero-meta">
          <div style="min-width:0">
            <div class="lyr-hero-title" id="nmLyrHeroTitle">Belum ada lagu</div>
            <div class="lyr-hero-artist" id="nmLyrHeroArtist">Pilih lagu untuk mulai</div>
          </div>
          <button type="button" class="like-btn" id="nmLyrHeroLike" aria-pressed="false" aria-label="Sukai lagu">${I.heart}</button>
        </div>
      </div>
      <div class="lyr-body-frame">
        <button type="button" class="lyr-frame-expand-btn" id="nmLyrCardToggle" aria-pressed="false" aria-label="Lirik penuh" title="Lirik penuh">${I.expand}</button>
        <div class="lyrics-drawer-scroll" id="nmLyrDrawerBody"></div>
        <button type="button" class="lyr-sync-pill" id="nmLyrDrawerSyncBtn" aria-label="Kembali ke lirik aktif" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M12 2v4"></path><path d="M12 18v4"></path><path d="M2 12h4"></path><path d="M18 12h4"></path></svg><span>Sinkronkan</span></button>
        <button type="button" class="lyr-chord-fab" id="nmLyrDrawerChord" aria-pressed="false" aria-label="Tampilkan chord lagu" title="Chord lagu" hidden>${I.guitar}</button>
        <button type="button" class="lyr-trans-fab" id="nmLyrDrawerTrans" aria-pressed="false" aria-label="Terjemahkan lirik" title="Terjemahkan lirik">${I.translate}</button>
      </div>
    </aside>

    <aside class="queue-drawer" id="nmQueueDrawer" aria-label="Antrean lagu" aria-hidden="true">
      <div class="drawer-resize-handle" data-resize-drawer aria-hidden="true" title="Geser untuk ubah lebar panel"></div>
      <div class="queue-head">
        <div class="queue-source" id="nmQueueSource">Memutar dari NeyhraMusic</div>
        <div class="queue-head-actions">
          <button type="button" class="queue-clear-btn" id="nmQueueClear">Bersihkan</button>
          <button type="button" class="icon-control" id="nmQueueClose" aria-label="Tutup panel antrean">${I.close}</button>
        </div>
      </div>
      <div class="queue-scroll" id="nmQueueBody"></div>
    </aside>

    <dialog class="nm-dialog" id="nmAuthDialog" aria-labelledby="nmAuthTitle">
      <div class="dialog-head">
        <h2 class="dialog-title" id="nmAuthTitle">Masuk ke NeyhraMusic</h2>
        <button type="button" class="icon-control" data-close-dialog aria-label="Tutup dialog">${I.close}</button>
      </div>
      <div class="oauth-grid" id="nmOAuthGrid">
        <a class="oauth-btn" href="/api/auth/google" data-oauth="google">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M21.35 11.1H12v2.92h5.35c-.23 1.48-1.73 4.35-5.35 4.35-3.22 0-5.85-2.67-5.85-5.97S8.78 6.43 12 6.43c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.68 3.88 14.55 3 12 3 6.97 3 2.9 7.03 2.9 12s4.07 9 9.1 9c5.25 0 8.73-3.69 8.73-8.88 0-.6-.06-1.02-.18-1.02z"/></svg>
          <span>Google</span>
        </a>
        <a class="oauth-btn" href="/api/auth/discord" data-oauth="discord">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.45.87-.61 1.25a18.3 18.3 0 0 0-5.48 0c-.16-.39-.41-.87-.62-1.25a.08.08 0 0 0-.08-.04c-1.7.29-3.35.81-4.89 1.52a.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.22-2a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.9.08.08 0 0 1-.01-.13c.13-.09.25-.19.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.07.07 0 0 1 .08.01c.12.1.25.2.37.29a.08.08 0 0 1-.01.13c-.6.35-1.22.65-1.87.9a.08.08 0 0 0-.04.11c.36.7.77 1.37 1.22 2a.08.08 0 0 0 .08.03 19.8 19.8 0 0 0 6-3.03.08.08 0 0 0 .03-.06c.5-5.18-.84-9.68-3.55-13.66a.06.06 0 0 0-.03-.03zM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42zm7.97 0c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42z"/></svg>
          <span>Discord</span>
        </a>
        <a class="oauth-btn" href="/api/auth/github" data-oauth="github">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.39 6.84 9.75.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.55-1.14-4.55-5.08 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2z"/></svg>
          <span>GitHub</span>
        </a>
      </div>
      <div class="oauth-divider"><span>atau dengan username</span></div>
      <form id="nmAuthForm" novalidate>
        <div class="form-field">
          <label class="form-label" for="nmAuthUsername">Username</label>
          <input class="form-input" id="nmAuthUsername" type="text" placeholder="Contoh: neyhra" autocomplete="username" maxlength="32" required>
        </div>
        <div class="form-field" id="nmNameField" hidden>
          <label class="form-label" for="nmAuthName">Nama tampilan / Nickname (opsional)</label>
          <input class="form-input" id="nmAuthName" type="text" placeholder="Bisa diubah kapan saja" autocomplete="nickname" maxlength="40">
        </div>
        <div class="form-field">
          <label class="form-label" for="nmAuthPass">Kata sandi</label>
          <input class="form-input" id="nmAuthPass" type="password" placeholder="Minimal 6 karakter" autocomplete="current-password" required>
        </div>
        <p class="form-error" id="nmAuthError" role="alert"></p>
        <div class="dialog-actions">
          <button type="button" class="btn btn-secondary" data-close-dialog>Batal</button>
          <button type="submit" class="btn btn-primary" id="nmAuthSubmit">Masuk</button>
        </div>
      </form>
    </dialog>

    <dialog class="nm-dialog" id="nmPlaylistDialog" aria-labelledby="nmPlDialogTitle">
      <div class="dialog-head">
        <h2 class="dialog-title" id="nmPlDialogTitle">Buat playlist baru</h2>
        <button type="button" class="icon-control" data-close-dialog aria-label="Tutup dialog">${I.close}</button>
      </div>
      <form id="nmPlForm" novalidate>
        <div class="form-field">
          <label class="form-label" for="nmPlName">Nama playlist</label>
          <input class="form-input" id="nmPlName" type="text" placeholder="Contoh: Fokus Malam" maxlength="40" required>
        </div>
        <p class="form-error" id="nmPlError" role="alert"></p>
        <div class="dialog-actions">
          <button type="button" class="btn btn-secondary" data-close-dialog>Batal</button>
          <button type="submit" class="btn btn-primary">Simpan Playlist</button>
        </div>
      </form>
    </dialog>

    <dialog class="nm-dialog nm-dialog--wide" id="nmImportDialog" aria-labelledby="nmImportTitle">
      <div class="dialog-head">
        <h2 class="dialog-title" id="nmImportTitle">Import Playlist</h2>
        <button type="button" class="icon-control" data-close-dialog aria-label="Tutup dialog">${I.close}</button>
      </div>
      <form id="nmImportForm" novalidate>
        <div class="form-field">
          <label class="form-label" for="nmImportUrl">Link Playlist Spotify atau YouTube Music</label>
          <input class="form-input" id="nmImportUrl" type="url" placeholder="https://open.spotify.com/playlist/... atau https://music.youtube.com/playlist?list=...">
        </div>
        <div class="form-field">
          <label class="form-label" for="nmImportText">Atau tempel daftar lagu (opsional, 1 lagu per baris)</label>
          <textarea class="form-input" id="nmImportText" rows="4" placeholder="Tulus - Hati-Hati di Jalan&#10;The Weeknd - Blinding Lights" style="resize:vertical;padding-top:0.65rem;padding-bottom:0.65rem;min-height:92px"></textarea>
        </div>
        <p class="form-error" id="nmImportError" role="alert"></p>
        <div class="loading-banner" id="nmImportLoading" role="status" aria-live="polite" style="margin-bottom:0.75rem">
          <span class="spinner" aria-hidden="true"></span>
          <span>Mengambil dan mencocokkan lagu ke katalog musik...</span>
        </div>
        <div class="import-preview" id="nmImportPreview" hidden>
          <div class="import-preview-head">
            <img class="import-preview-cover" id="nmImportCover" alt="" referrerpolicy="no-referrer">
            <div style="min-width:0;flex:1">
              <label class="sr-only" for="nmImportPlName">Nama playlist impor</label>
              <input class="form-input" id="nmImportPlName" type="text" maxlength="60" style="min-height:38px;font-weight:700">
              <div class="setting-desc" id="nmImportMeta" style="margin-top:0.35rem"></div>
            </div>
          </div>
          <div class="import-preview-list" id="nmImportList"></div>
        </div>
        <div class="dialog-actions" style="margin-top:1rem">
          <button type="button" class="btn btn-secondary" data-close-dialog>Batal</button>
          <button type="submit" class="btn btn-secondary" id="nmImportFetchBtn">Ambil Lagu</button>
          <button type="button" class="btn btn-primary" id="nmImportSaveBtn" hidden>Simpan ke Playlist</button>
        </div>
      </form>
    </dialog>

    <dialog class="nm-dialog" id="nmCollectionDialog" aria-labelledby="nmColTitle">
      <div class="dialog-head">
        <h2 class="dialog-title" id="nmColTitle">Koleksi</h2>
        <button type="button" class="icon-control" data-close-dialog aria-label="Tutup dialog">${I.close}</button>
      </div>
      <div class="dialog-body" id="nmColBody"></div>
    </dialog>

    <dialog class="nm-dialog" id="nmCreditsDialog" aria-labelledby="nmCreditsTitle">
      <div class="dialog-head">
        <h2 class="dialog-title" id="nmCreditsTitle">Credits</h2>
        <button type="button" class="icon-control" data-close-dialog aria-label="Tutup credits">${I.close}</button>
      </div>
      <div class="credits-subtitle" id="nmCreditsTrack"></div>
      <div class="credits-body" id="nmCreditsBody"></div>
    </dialog>

    <dialog class="nm-dialog nm-dialog--wide" id="nmEmbedDialog" aria-labelledby="nmEmbedTitle">
      <div class="dialog-head">
        <h2 class="dialog-title" id="nmEmbedTitle">Embed track</h2>
        <button type="button" class="icon-control" data-close-dialog aria-label="Tutup embed">${I.close}</button>
      </div>
      <div class="embed-controls">
        <div class="embed-ctl-group">
          <span>Warna</span>
          <div class="embed-swatches" id="nmEmbedSwatches" aria-label="Pilihan warna latar">
            <button type="button" class="swatch-btn active" data-bg="#5c5400" style="background:#5c5400" aria-label="Olive"></button>
            <button type="button" class="swatch-btn" data-bg="#202422" style="background:#202422" aria-label="Graphite"></button>
            <button type="button" class="swatch-btn" data-bg="#3b2820" style="background:#3b2820" aria-label="Espresso"></button>
            <button type="button" class="swatch-btn" data-bg="#16253b" style="background:#16253b" aria-label="Midnight"></button>
            <label class="sr-only" for="nmEmbedColor">Pilih warna kustom</label>
            <input type="color" class="embed-color-input" id="nmEmbedColor" value="#5c5400" title="Warna kustom">
          </div>
        </div>
        <div class="embed-ctl-group">
          <label for="nmEmbedSize">Ukuran:</label>
          <select class="setting-select" id="nmEmbedSize">
            <option value="352">Normal (352px)</option>
            <option value="152">Ringkas (152px)</option>
          </select>
        </div>
      </div>
      <iframe class="embed-preview-frame" id="nmEmbedFrame" title="Pratinjau embed lagu" width="580" height="352"></iframe>
      <label class="sr-only" for="nmEmbedCode">Kode iframe embed</label>
      <textarea class="embed-code-box" id="nmEmbedCode" readonly hidden></textarea>
      <div class="embed-footer">
        <label class="embed-check"><input type="checkbox" id="nmEmbedShowCode"> Tampilkan kode</label>
        <button type="button" class="btn btn-primary" id="nmEmbedCopyBtn">Salin</button>
      </div>
    </dialog>

    <div class="ctx-menu" id="nmContextMenu" role="menu" hidden></div>

    <section class="full-overlay" id="nmFullOverlay" aria-label="Pemutar layar penuh" aria-hidden="true">
      <div class="full-backdrop" id="nmFullBackdrop" aria-hidden="true"></div>
      <div class="full-scrim" aria-hidden="true"></div>
      <div class="full-topbar">
        <button type="button" class="icon-control full-m-close" id="nmFullMobileClose" aria-label="Tutup pemutar penuh">${I.down}</button>
        <div class="full-m-tabs" role="tablist" aria-label="Tampilan pemutar penuh">
          <button type="button" class="full-m-tab" id="nmFullTabSong" role="tab" aria-selected="true">LAGU</button>
          <span class="full-m-tab-sep" aria-hidden="true"></span>
          <button type="button" class="full-m-tab" id="nmFullTabLyrics" role="tab" aria-selected="false">LIRIK</button>
        </div>
        <div class="full-m-top-right">
          <button type="button" class="icon-control full-m-top-btn" id="nmFullMobileQueue" aria-label="Buka antrean">${I.queue}</button>
          <button type="button" class="icon-control full-m-top-btn" id="nmFullMobileMore" aria-label="Opsi lagu lainnya">${I.more}</button>
        </div>
        <div class="full-d-top-actions">
          <button type="button" class="full-pill" id="nmFullUpNextBtn" aria-pressed="false">Lagu Serupa</button>
          <button type="button" class="full-pill" id="nmFullLyricsBtn" aria-pressed="false">Lirik</button>
          <button type="button" class="icon-control" id="nmFullScreenBtn" aria-label="Mode layar penuh browser">${I.expand}</button>
          <button type="button" class="icon-control" id="nmFullCloseBtn" aria-label="Tutup tampilan penuh">${I.down}</button>
        </div>
      </div>
      <div class="full-stage">
        <div class="full-art-col">
          <div id="nmFullCoverWrap">
            ${mediaSlot({ src: '', alt: 'Sampul lagu layar penuh', label: '', cls: 'full-cover', width: 400, height: 400, icon: 'note' })}
            <div class="full-cover-glare" aria-hidden="true"></div>
          </div>
          <div class="full-track-meta">
            <h2 class="full-track-title" id="nmFullTitle">Pilih lagu untuk diputar</h2>
            <a class="full-track-artist" id="nmFullArtist" href="/artis">NeyhraMusic</a>
          </div>
        </div>
        <div class="full-panel" id="nmFullPanel">
          <div class="full-panel-meta">
            <span id="nmFullPanelMeta"></span>
            <div class="full-panel-tools" id="nmFullTransTools" hidden>
              <button type="button" class="full-trans-icon" id="nmFullCardBtn" aria-label="Buat kartu lirik estetik" title="Buat Kartu Lirik (PNG)">${I.card}</button>
              <button type="button" class="full-trans-icon" id="nmFullChordBtn" aria-pressed="false" aria-label="Tampilkan chord lagu" title="Chord lagu" hidden>${I.guitar}</button>
              <button type="button" class="full-trans-icon" id="nmFullLyricsOnlyBtn" aria-pressed="false" aria-label="Mode layar lirik penuh" title="Layar Lirik Penuh">${I.expand}</button>
              <button type="button" class="full-trans-icon" id="nmFullTransBtn" aria-pressed="false" aria-label="Terjemahkan lirik" title="Terjemahkan lirik">${I.translate}</button>
            </div>
          </div>
          <div class="synced-lyrics" id="nmFullPanelBody"></div>
          <button type="button" class="lyr-sync-pill lyr-sync-pill--full" id="nmFullSyncBtn" aria-label="Kembali ke lirik aktif" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M12 2v4"></path><path d="M12 18v4"></path><path d="M2 12h4"></path><path d="M18 12h4"></path></svg><span>Sinkronkan</span></button>
        </div>
      </div>
      <div class="full-m-dock" id="nmFullMobileDock">
        <div class="full-m-utils" aria-label="Aksi cepat lagu">
          <button type="button" class="full-m-util-btn" id="nmFullUtilSimilar" aria-pressed="false" aria-label="Lagu serupa">${I.disc}</button>
          <button type="button" class="full-m-util-btn" id="nmFullUtilPlaylist" aria-label="Tambahkan ke playlist">${I.plus}</button>
          <button type="button" class="full-m-util-btn" id="nmFullUtilEq" aria-pressed="false" aria-label="Efek Audio & Equalizer" title="Efek Audio & Equalizer">${I.eq}</button>
          <button type="button" class="full-m-util-btn" id="nmFullUtilRepeat" aria-pressed="false" aria-label="Ulangi lagu">${I.repeat}</button>
          <button type="button" class="full-m-util-btn" id="nmFullUtilShare" aria-label="Bagikan lagu">${I.share}</button>
        </div>
        <div class="full-m-seek-wrap">
          <input type="range" class="full-m-seek" id="nmFullSeek" min="0" max="100" value="0" aria-label="Posisi lagu">
          <div class="full-m-times">
            <span id="nmFullCur">0:00</span>
            <span id="nmFullTot">0:00</span>
          </div>
        </div>
        <div class="full-m-controls">
          <button type="button" class="full-m-ctrl-btn" id="nmFullShuffle" aria-pressed="false" aria-label="Acak">${I.shuffle}</button>
          <button type="button" class="full-m-ctrl-btn" id="nmFullPrev" aria-label="Lagu sebelumnya">${I.prev}</button>
          <button type="button" class="full-m-play-btn" id="nmFullPlay" aria-label="Putar">${I.play}</button>
          <button type="button" class="full-m-ctrl-btn" id="nmFullNext" aria-label="Lagu berikutnya">${I.next}</button>
          <button type="button" class="full-m-ctrl-btn full-m-like-btn" id="nmFullLike" aria-pressed="false" aria-label="Sukai lagu">${I.heart}</button>
        </div>
      </div>
    </section>

    <div class="ch-popover-backdrop" id="nmChordPopover" hidden aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="nmChordPopTitle">
      <div class="ch-popover-card">
        <div class="ch-popover-head">
          <div>
            <div class="ch-popover-title" id="nmChordPopTitle">C</div>
            <div class="ch-popover-sub" id="nmChordPopSub">Diagram Gitar</div>
          </div>
          <button type="button" class="icon-control" id="nmChordPopClose" aria-label="Tutup diagram chord">${I.close}</button>
        </div>
        <div class="ch-inst-seg ch-inst-seg--pop" id="nmChordPopInst" role="tablist" aria-label="Pilih instrumen">
          <button type="button" class="ch-inst-btn" data-ch-pop-inst="guitar" aria-pressed="true">Gitar</button>
          <button type="button" class="ch-inst-btn" data-ch-pop-inst="ukulele" aria-pressed="false">Ukulele</button>
          <button type="button" class="ch-inst-btn" data-ch-pop-inst="piano" aria-pressed="false">Piano</button>
        </div>
        <div class="ch-popover-svg" id="nmChordPopSvg"></div>
      </div>
    </div>`
  );

  /* ---------- Mobile Drawer ---------- */
  const backdrop = $('#nmBackdrop');
  const mobileMenuBtn = $('#nmMobileMenu');
  let lastTrigger = null;

  function closeDrawer() {
    if (!rail) return;
    rail.classList.remove('open');
    backdrop?.classList.remove('open');
    mobileMenuBtn?.setAttribute('aria-expanded', 'false');
    if (lastTrigger && window.innerWidth <= 840) {
      lastTrigger.focus();
      lastTrigger = null;
    }
  }

  function openDrawer(trigger) {
    if (!rail) return;
    lastTrigger = trigger;
    rail.classList.add('open');
    backdrop?.classList.add('open');
    mobileMenuBtn?.setAttribute('aria-expanded', 'true');
    rail.querySelector('a, button')?.focus();
  }

  mobileMenuBtn?.addEventListener('click', () => {
    if (rail.classList.contains('open')) closeDrawer();
    else openDrawer(mobileMenuBtn);
  });
  backdrop?.addEventListener('click', closeDrawer);
  $('#nmRailClose')?.addEventListener('click', closeDrawer);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if ($('#nmChordPopover') && !$('#nmChordPopover').hidden) { closeChordPopover(); return; }
      closeContextMenu();
      if ($('#nmLyricsDrawer')?.classList.contains('open')) closeLyricsDrawer();
      else if ($('#nmQueueDrawer')?.classList.contains('open')) closeQueueDrawer();
      else if ($('#nmFullOverlay')?.classList.contains('open')) closeFullPlayer();
      if (rail?.classList.contains('open')) closeDrawer();
      $('#nmSuggestBox')?.classList.remove('open');
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 840 && rail?.classList.contains('open')) closeDrawer();
  });

  $('#nmBackBtn')?.addEventListener('click', () => history.back());
  $('#nmFwdBtn')?.addEventListener('click', () => history.forward());

  /* ---------- Search & Live Suggestions (/api/music/suggestions) ---------- */
  const searchForm = $('#nmSearchForm');
  const searchInput = $('#nmSearch');
  const searchClear = $('#nmSearchClear');
  const mobileSearchBtn = $('#nmMobileSearch');
  const suggestBox = $('#nmSuggestBox');
  let suggestTimer = null;

  /* ---------- Search History & Keyboard Arrow Dropdown Helper ---------- */
  const SEARCH_HISTORY_KEY = 'nm-search-history-v1';
  const MAX_SEARCH_HISTORY = 10;
  const ICON_CLOCK = '<svg aria-hidden="true" viewBox="0 0 24 24"><circle class="s" cx="12" cy="12" r="9"/><path class="s" d="M12 7v5l3.5 2"/></svg>';
  const ICON_X_SM = '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M18 6L6 18M6 6l12 12"/></svg>';

  function getSearchHistory() {
    try {
      const raw = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.map((x) => String(x || '').trim()).filter(Boolean).slice(0, MAX_SEARCH_HISTORY);
    } catch (e) {
      return [];
    }
  }

  function saveSearchHistory(list) {
    try {
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(list.slice(0, MAX_SEARCH_HISTORY)));
    } catch (e) {}
  }

  function addSearchHistory(q) {
    const clean = String(q || '').trim();
    if (!clean) return getSearchHistory();
    const low = clean.toLowerCase();
    const next = [clean, ...getSearchHistory().filter((x) => x.toLowerCase() !== low)].slice(0, MAX_SEARCH_HISTORY);
    saveSearchHistory(next);
    return next;
  }

  function removeSearchHistory(q) {
    const low = String(q || '').trim().toLowerCase();
    const next = getSearchHistory().filter((x) => x.toLowerCase() !== low);
    saveSearchHistory(next);
    return next;
  }

  function clearSearchHistory() {
    saveSearchHistory([]);
    return [];
  }

  function createSearchDropdownController({ input, box, clearBtn, onSelect }) {
    let activeIdx = -1;
    let typedDraft = '';

    function getOptionEls() {
      return box ? Array.from(box.querySelectorAll('.suggest-option[data-query]')) : [];
    }

    function setActive(idx, updateInputValue = false) {
      const opts = getOptionEls();
      if (!opts.length) {
        activeIdx = -1;
        return;
      }
      if (idx < -1) idx = opts.length - 1;
      else if (idx >= opts.length) idx = -1;
      activeIdx = idx;

      opts.forEach((el, i) => {
        const on = i === activeIdx;
        el.classList.toggle('is-kb-active', on);
        el.setAttribute('aria-selected', String(on));
        if (on) el.scrollIntoView({ block: 'nearest' });
      });

      if (updateInputValue && input) {
        const nextVal = activeIdx >= 0 ? (opts[activeIdx].dataset.query || '') : typedDraft;
        input.value = nextVal;
        clearBtn?.classList.toggle('visible', nextVal.trim().length > 0);
      }
    }

    function hide() {
      activeIdx = -1;
      box?.classList.remove('open');
    }

    function render({ query = '', suggestions = [] } = {}) {
      if (!box) return;
      const q = String(query || '').trim();
      const qLow = q.toLowerCase();
      const history = getSearchHistory();
      const matchedHistory = q
        ? history.filter((h) => h.toLowerCase().includes(qLow)).slice(0, 3)
        : history.slice(0, 8);
      const histSet = new Set(matchedHistory.map((h) => h.toLowerCase()));
      const filteredSugs = (suggestions || [])
        .map((s) => (typeof s === 'string' ? s : s?.query || ''))
        .map((s) => s.trim())
        .filter((s) => s && !histSet.has(s.toLowerCase()))
        .slice(0, 6);

      if (!matchedHistory.length && !filteredSugs.length && q.length < 2) {
        hide();
        return;
      }

      const parts = [];
      if (matchedHistory.length) {
        parts.push(
          `<div class="suggest-head"><span>Riwayat pencarian</span>${
            !q ? '<button type="button" class="suggest-clear-all" data-clear-history>Hapus semua</button>' : ''
          }</div>`
        );
        parts.push(
          matchedHistory
            .map(
              (h) =>
                `<div class="suggest-row">` +
                `<button type="button" class="suggest-item suggest-option suggest-item--history" role="option" aria-selected="false" data-query="${esc(h)}">${ICON_CLOCK}<span>${esc(h)}</span></button>` +
                `<button type="button" class="suggest-remove" data-remove-history="${esc(h)}" aria-label="Hapus ${esc(h)} dari riwayat" title="Hapus dari riwayat">${ICON_X_SM}</button>` +
                `</div>`
            )
            .join('')
        );
      }

      if (filteredSugs.length) {
        if (matchedHistory.length) {
          parts.push('<div class="suggest-head"><span>Saran pencarian</span></div>');
        }
        parts.push(
          filteredSugs
            .map(
              (s) =>
                `<button type="button" class="suggest-item suggest-option" role="option" aria-selected="false" data-query="${esc(s)}">${I.search}<span>${esc(s)}</span></button>`
            )
            .join('')
        );
      } else if (q.length >= 2 && !matchedHistory.length) {
        parts.push(
          `<button type="button" class="suggest-item suggest-option" role="option" aria-selected="false" data-query="${esc(q)}">${I.search}<span>Cari "<strong>${esc(q)}</strong>"</span></button>`
        );
      }

      parts.push('<div class="suggest-kbd-hint" aria-hidden="true"><span><kbd>&uarr;</kbd><kbd>&darr;</kbd> pilih</span><span><kbd>Enter</kbd> cari</span><span><kbd>Esc</kbd> tutup</span></div>');

      box.innerHTML = parts.join('');
      activeIdx = -1;
      box.classList.add('open');

      box.querySelectorAll('.suggest-option[data-query]').forEach((btn, i) => {
        btn.addEventListener('mouseenter', () => setActive(i, false));
        btn.addEventListener('mousedown', (e) => e.preventDefault());
        btn.addEventListener('click', () => {
          const val = btn.dataset.query || '';
          if (input) input.value = val;
          clearBtn?.classList.toggle('visible', val.trim().length > 0);
          hide();
          onSelect(val);
        });
      });

      box.querySelectorAll('[data-remove-history]').forEach((rmBtn) => {
        rmBtn.addEventListener('mousedown', (e) => e.preventDefault());
        rmBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          removeSearchHistory(rmBtn.dataset.removeHistory || '');
          render({ query: (input?.value || '').trim(), suggestions });
          input?.focus();
        });
      });

      box.querySelector('[data-clear-history]')?.addEventListener('mousedown', (e) => e.preventDefault());
      box.querySelector('[data-clear-history]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        clearSearchHistory();
        render({ query: (input?.value || '').trim(), suggestions: [] });
        input?.focus();
      });
    }

    function handleKeydown(e) {
      if (!box) return false;
      const isOpen = box.classList.contains('open');

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!isOpen) {
          typedDraft = input?.value || '';
          render({ query: typedDraft.trim(), suggestions: [] });
        }
        const opts = getOptionEls();
        if (!opts.length) return false;
        e.preventDefault();
        if (activeIdx === -1) typedDraft = input?.value || '';
        const nextIdx = e.key === 'ArrowDown' ? activeIdx + 1 : activeIdx - 1;
        setActive(nextIdx, true);
        return true;
      }

      if (e.key === 'Enter' && isOpen && activeIdx >= 0) {
        const opts = getOptionEls();
        const chosen = opts[activeIdx];
        if (chosen) {
          e.preventDefault();
          const val = chosen.dataset.query || '';
          if (input) input.value = val;
          clearBtn?.classList.toggle('visible', val.trim().length > 0);
          hide();
          onSelect(val);
          return true;
        }
      }

      if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        if (activeIdx >= 0 && input) {
          input.value = typedDraft;
          clearBtn?.classList.toggle('visible', typedDraft.trim().length > 0);
        }
        hide();
        return true;
      }

      return false;
    }

    function syncDraft(val) {
      typedDraft = String(val || '');
      activeIdx = -1;
    }

    return { render, hide, handleKeydown, syncDraft };
  }

  let topDropdown = null;

  function hideSuggestions() {
    clearTimeout(suggestTimer);
    if (topDropdown) topDropdown.hide();
    else suggestBox?.classList.remove('open');
  }

  function closeSearch() {
    hideSuggestions();
    searchForm?.classList.remove('open');
    mobileSearchBtn?.setAttribute('aria-expanded', 'false');
    searchInput?.blur();
  }

  function goToSearch(q) {
    const query = String(q || '').trim();
    hideSuggestions();
    const onSearchPage = document.body.dataset.page === 'search';
    if (!query) {
      if (onSearchPage) {
        try {
          history.replaceState(null, '', '/cari');
        } catch (e) {}
        document.dispatchEvent(new CustomEvent('nm:search', { detail: { query: '', submit: true } }));
      }
      return;
    }
    addSearchHistory(query);
    closeSearch();
    if (onSearchPage) {
      try {
        history.replaceState(null, '', `/cari?q=${encodeURIComponent(query)}`);
      } catch (e) {}
      document.dispatchEvent(new CustomEvent('nm:search', { detail: { query, submit: true } }));
    } else {
      softNavigate(`/cari?q=${encodeURIComponent(query)}`);
    }
  }

  topDropdown = createSearchDropdownController({
    input: searchInput,
    box: suggestBox,
    clearBtn: searchClear,
    onSelect: (val) => goToSearch(val)
  });

  async function loadSuggestions(q) {
    if (!suggestBox) return;
    if (!window.NM_API || q.length < 2) {
      topDropdown.render({ query: q, suggestions: [] });
      return;
    }
    try {
      const data = await NM_API.suggestions(q);
      const list = (data.suggestions || []).slice(0, 6);
      if (document.activeElement !== searchInput || (searchInput.value || '').trim() !== q) {
        hideSuggestions();
        return;
      }
      topDropdown.render({ query: q, suggestions: list });
    } catch (e) {
      topDropdown.render({ query: q, suggestions: [] });
    }
  }

  searchForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    goToSearch(searchInput?.value || '');
  });

  searchInput?.addEventListener('focus', () => {
    const q = (searchInput.value || '').trim();
    topDropdown.syncDraft(searchInput.value || '');
    if (q.length < 2) {
      topDropdown.render({ query: q, suggestions: [] });
    } else {
      loadSuggestions(q);
    }
  });

  searchInput?.addEventListener('keydown', (e) => {
    topDropdown.handleKeydown(e);
  });

  searchInput?.addEventListener('input', () => {
    const q = (searchInput.value || '').trim();
    topDropdown.syncDraft(searchInput.value || '');
    searchClear?.classList.toggle('visible', q.length > 0);
    clearTimeout(suggestTimer);
    if (q.length < 2) {
      topDropdown.render({ query: q, suggestions: [] });
      return;
    }
    suggestTimer = setTimeout(() => loadSuggestions(q), 220);
  });

  searchClear?.addEventListener('click', () => {
    if (!searchInput) return;
    searchInput.value = '';
    topDropdown.syncDraft('');
    searchClear.classList.remove('visible');
    if (document.body.dataset.page === 'search') goToSearch('');
    searchInput.focus();
    topDropdown.render({ query: '', suggestions: [] });
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#nmSearchForm')) hideSuggestions();
  });

  mobileSearchBtn?.addEventListener('click', () => {
    const open = searchForm.classList.toggle('open');
    mobileSearchBtn.setAttribute('aria-expanded', String(open));
    if (open) searchInput?.focus();
    else closeSearch();
  });

  /* Tap di luar kotak pencarian (termasuk menu/tab) langsung menutupnya */
  document.addEventListener('pointerdown', (e) => {
    if (!searchForm?.classList.contains('open')) return;
    if (e.target.closest('#nmSearchForm, #nmMobileSearch')) return;
    closeSearch();
  }, true);

  /* Geser layar: keyboard dan saran pencarian ikut turun */
  document.addEventListener('touchmove', (e) => {
    const el = document.activeElement;
    if (el?.id !== 'nmSearch' && el?.id !== 'pageSearchInput') return;
    if (e.target.closest('#nmSearchForm, #pageSearchForm')) return;
    el.blur();
    hideSuggestions();
    document.getElementById('pageSuggestBox')?.classList.remove('open');
  }, { passive: true });

  window.addEventListener('popstate', closeSearch);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && e.target.closest?.('#nmSearchForm')) closeSearch();
  });

  document.addEventListener('keydown', (e) => {
    // Disable single-key music/fullscreen/search shortcuts on /teman so typing never triggers them by accident
    if (document.body.dataset.page === 'friends') return;
    const tag = document.activeElement?.tagName || '';
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(tag)) {
      e.preventDefault();
      if (window.innerWidth <= 600) {
        searchForm?.classList.add('open');
        mobileSearchBtn?.setAttribute('aria-expanded', 'true');
      }
      searchInput?.focus();
    }
    if (/INPUT|TEXTAREA|BUTTON|A|SELECT/.test(tag) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space') {
      e.preventDefault();
      NM.toggle();
    } else if (e.key.toLowerCase() === 'm') {
      $('#nmMute')?.click();
    } else if (e.key.toLowerCase() === 'l') {
      $('#nmMicBtn')?.click();
    } else if (e.key.toLowerCase() === 'q') {
      $('#nmQueueBtn')?.click();
    } else if (e.key.toLowerCase() === 'f') {
      $('#nmPlayerCoverWrap')?.click();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const t = cur();
      if (!t) return;
      e.preventDefault();
      const dur = t.d || (Number.isFinite(audio.duration) ? Math.floor(audio.duration) : 0);
      if (!dur) return;
      const delta = e.key === 'ArrowRight' ? 5 : -5;
      const nextSec = Math.max(0, Math.min(dur, (Number.isFinite(audio.currentTime) ? audio.currentTime : S.pos) + delta));
      S.pos = nextSec;
      if (loadedTrackId && Number.isFinite(audio.duration)) {
        try { audio.currentTime = nextSec; } catch {}
      }
      paint();
    } else if (e.shiftKey && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      NM.next();
    } else if (e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      NM.prev();
    } else if (e.key.toLowerCase() === 'c' && P.chordsEnabled) {
      e.preventDefault();
      const btn = $('#nmFullChordBtn');
      if (btn && !btn.hidden) btn.click();
    }
  });

  /* ---------- Dialog Utilities ---------- */
  let dialogReturnFocus = null;
  function openDialog(dlg, trigger) {
    dialogReturnFocus = trigger || document.activeElement;
    if (!dlg.open) dlg.showModal();
  }

  document.querySelectorAll('dialog.nm-dialog').forEach((dlg) => {
    dlg.addEventListener('close', () => {
      if (dialogReturnFocus && typeof dialogReturnFocus.focus === 'function') {
        dialogReturnFocus.focus();
      }
      dialogReturnFocus = null;
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
    dlg.querySelectorAll('[data-close-dialog]').forEach((btn) =>
      btn.addEventListener('click', () => dlg.close())
    );
  });

  /* ---------- Auth Dialog ---------- */
  const authDialog = $('#nmAuthDialog');
  const authForm = $('#nmAuthForm');
  const authError = $('#nmAuthError');
  let authMode = 'login';

  function renderAuthArea() {
    const area = $('#nmAuthArea');
    if (!area) return;
    const searchBtn = area.querySelector('#nmMobileSearch');
    const partyWrap = area.querySelector('#nmPartyWrap');
    area.innerHTML = '';
    if (searchBtn) area.appendChild(searchBtn);
    if (partyWrap) area.appendChild(partyWrap);
    if (S.user) {
      const prof = loadProfile();
      const displayName = prof.name || S.user;
      const initial = (displayName[0] || 'U').toUpperCase();
      const avatarHtml = prof.avatar
        ? `<img src="${esc(prof.avatar)}" alt="${esc(displayName)}">`
        : `<span>${esc(initial)}</span>`;
      area.insertAdjacentHTML(
        'beforeend',
        `<div class="user-menu-wrap" id="nmUserMenuWrap">
          <button type="button" class="user-pfp-btn" id="nmUserMenuBtn" aria-label="Menu profil ${esc(displayName)}" aria-haspopup="menu" aria-expanded="false">
            ${avatarHtml}
          </button>
          <div class="user-menu-dropdown" id="nmUserMenu" role="menu" aria-label="Menu akun">
            <div class="user-menu-head">
              <div class="user-menu-name">${esc(displayName)}</div>
              <div class="user-menu-sub">ID: <strong>${esc(prof.accountId || '------')}</strong></div>
            </div>
            <a class="user-menu-item" role="menuitem" href="/profil">
              ${I.artist}<span>Profil</span>
            </a>
            <a class="user-menu-item" role="menuitem" href="/terbaru">
              ${I.queue}<span>Terbaru</span>
            </a>
            <a class="user-menu-item" role="menuitem" href="/playlist?id=liked">
              ${I.heart}<span>Lagu Disukai</span>
            </a>
            <a class="user-menu-item" role="menuitem" href="/pengaturan">
              ${I.settings}<span>Pengaturan</span>
            </a>
            <div class="user-menu-sep" role="separator"></div>
            <button type="button" class="user-menu-item user-menu-item--danger" role="menuitem" id="nmLogoutBtn">
              ${I.close}<span>Keluar</span>
            </button>
          </div>
        </div>`
      );
      const uBtn = $('#nmUserMenuBtn');
      const uMenu = $('#nmUserMenu');
      const closeUserMenu = () => {
        uMenu?.classList.remove('open');
        uBtn?.setAttribute('aria-expanded', 'false');
      };
      uBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = !uMenu.classList.contains('open');
        uMenu.classList.toggle('open', open);
        uBtn.setAttribute('aria-expanded', String(open));
      });
      document.addEventListener('click', (e) => {
        if (!e.target.closest('#nmUserMenuWrap')) closeUserMenu();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeUserMenu();
      });
      $('#nmLogoutBtn')?.addEventListener('click', () => {
        S.user = null;
        cloudSessionActive = false;
        cloudVerified = false;
        if (loadProfile().verified) saveProfile({ verified: false });
        save();
        fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
        renderAuthArea();
        syncVerifiedCardAccess();
        announce('Berhasil keluar dari akun.');
      });
    } else {
      area.insertAdjacentHTML(
        'beforeend',
        `<button type="button" class="btn btn-ghost" data-auth-mode="login">Masuk</button>
         <button type="button" class="btn btn-primary" data-auth-mode="register">Daftar Gratis</button>`
      );
      area.querySelectorAll('[data-auth-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          authMode = btn.dataset.authMode;
          $('#nmAuthTitle').textContent =
            authMode === 'register' ? 'Daftar akun NeyhraMusic' : 'Masuk ke NeyhraMusic';
          $('#nmAuthSubmit').textContent = authMode === 'register' ? 'Buat Akun' : 'Masuk';
          $('#nmNameField').hidden = authMode !== 'register';
          authError.textContent = '';
          authForm.reset();
          openDialog(authDialog, btn);
        });
      });
    }
  }

  function requireLogin(reason = 'melanjutkan aksi ini', trigger = null) {
    if (S.user) return true;
    authMode = 'login';
    $('#nmAuthTitle').textContent = 'Masuk ke NeyhraMusic';
    $('#nmAuthSubmit').textContent = 'Masuk';
    $('#nmNameField').hidden = true;
    authError.textContent = `Masuk atau daftar akun terlebih dahulu untuk ${reason}.`;
    authForm?.reset();
    openDialog(authDialog, trigger || document.activeElement);
    return false;
  }

  authForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = ($('#nmAuthUsername')?.value || '').trim().replace(/\s+/g, '');
    const nickname = ($('#nmAuthName')?.value || '').trim();
    const pass = $('#nmAuthPass').value;

    if (username.length < 3) {
      authError.textContent = 'Username minimal 3 karakter (tanpa spasi).';
      $('#nmAuthUsername')?.focus();
      return;
    }
    if (pass.length < 6) {
      authError.textContent = 'Kata sandi harus minimal 6 karakter.';
      $('#nmAuthPass').focus();
      return;
    }
    const existing = loadProfile();
    const cleanHandle = username.toLowerCase();
    const accountId =
      existing.handle === cleanHandle && existing.accountId && existing.accountId.length === 6
        ? existing.accountId
        : generateAccountId();
    const displayName = authMode === 'register' && nickname ? nickname : username;
    S.user = displayName;
    cloudSessionActive = false;
    cloudVerified = false;
    saveProfile({ name: displayName, handle: cleanHandle, accountId, verified: false });
    save();
    renderAuthArea();
    syncVerifiedCardAccess();
    authDialog.close();
    toast(`Masuk sebagai ${displayName} (ID: ${accountId})`);
    announce(`Masuk sebagai ${displayName}.`);
  });

  renderAuthArea();

  /* Sync OAuth session from server (/api/auth/me) + Redis Live Listeners heartbeat */
  (function initCloudAndPresence() {
    const authErr = new URLSearchParams(window.location.search).get('auth_error');
    if (authErr) toast(authErr);

    authMePromise = fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.user) {
          if (data) {
            cloudSessionActive = false;
            cloudVerified = false;
            if (loadProfile().verified) saveProfile({ verified: false });
            syncVerifiedCardAccess();
          }
          return;
        }
        cloudSessionActive = true;
        const u = data.user;
        cloudVerified = Boolean(u.verified);
        S.user = u.name || u.email || 'User';
        const curP = loadProfile();
        saveProfile({
          uid: u.uid || curP.uid || '',
          name: u.name || S.user,
          handle: (u.name || S.user).toLowerCase().replace(/\s+/g, ''),
          accountId: u.accountId || curP.accountId || generateAccountId(),
          avatar: typeof u.avatar === 'string' ? u.avatar : curP.avatar,
          verified: cloudVerified
        });
        window.dispatchEvent(new CustomEvent('nm:profile-updated'));
        if (Array.isArray(u.playlists) && u.playlists.length) {
          const localMedia = loadPlaylistMedia();
          let mediaDirty = false;
          const hydratedPlaylists = u.playlists.map((pl) => {
            if (!pl || !pl.id) return pl;
            const lm = localMedia[pl.id] || {};
            const cover = pl.cover || lm.cover || '';
            const banner = pl.banner || lm.banner || '';
            if ((cover && lm.cover !== cover) || (banner && lm.banner !== banner)) {
              localMedia[pl.id] = { ...lm, ...(cover ? { cover } : {}), ...(banner ? { banner } : {}) };
              mediaDirty = true;
            }
            if (cover || banner) {
              return { ...pl, ...(cover ? { cover } : {}), ...(banner ? { banner } : {}) };
            }
            return pl;
          });
          if (mediaDirty) savePlaylistMedia(localMedia);
          S.playlists = hydratedPlaylists;
          try {
            localStorage.setItem(PL_KEY, JSON.stringify(hydratedPlaylists));
          } catch (e) {}
          syncPublicPlaylistsToServer(hydratedPlaylists);
          renderPlaylists();
          document.dispatchEvent(new CustomEvent('nm:playlist-updated'));
        }
        if (u.liked && typeof u.liked === 'object') {
          S.liked = { ...u.liked, ...(S.liked || {}) };
        }
        if (u.likedItems && typeof u.likedItems === 'object') {
          const mergedItems = { ...loadLikedItemsStore(), ...u.likedItems, ...(S.likedItems || {}) };
          for (const [k, v] of Object.entries(u.likedItems)) {
            if (isTrackComplete(v) && !isTrackComplete(mergedItems[k])) mergedItems[k] = v;
          }
          S.likedItems = mergedItems;
          saveLikedItemsStore(S.likedItems);
          rememberTracksInVault(Object.values(S.likedItems), false);
        }
        const brokenLiked = Object.keys(S.liked || {})
          .filter((k) => !k.startsWith('card:') && S.liked[k])
          .map((k) => lookupTrackIdentity(S.likedItems?.[k] || k))
          .filter((tr) => !isTrackComplete(tr));
        if (brokenLiked.length) {
          healMissingTracks(brokenLiked);
        }
        if (u.following && typeof u.following === 'object') {
          saveFollowedMap({ ...u.following, ...loadFollowedMap() });
        }
        if (Array.isArray(u.history) && u.history.length) {
          const localHist = loadHistory();
          const seen = new Set(localHist.map((h) => `${h.id || h.t}|${h.playedAt || 0}`));
          const mergedHist = [...localHist, ...u.history.filter((h) => h && !seen.has(`${h.id || h.t}|${h.playedAt || 0}`))]
            .sort((a, b) => Number(b.playedAt || 0) - Number(a.playedAt || 0))
            .slice(0, 120);
          try {
            localStorage.setItem(HISTORY_KEY, JSON.stringify(mergedHist));
          } catch (e) {}
        }
        const tasteChanged = mergeCloudTaste(u.taste, u.playlists || S.playlists, u.following, u.history);
        save();
        renderAuthArea();
        syncVerifiedCardAccess();
        /* Push merged state back so cloud always has up-to-date taste across devices */
        scheduleCloudSync(false);
        if (tasteChanged) {
          document.dispatchEvent(new CustomEvent('nm:taste-updated', { detail: { ...getTasteProfile(), fromCloud: true } }));
        }
      })
      .catch(() => {});

    let sid = '';
    try {
      sid = sessionStorage.getItem('nm-sid') || '';
      if (!sid) {
        sid = 's_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
        sessionStorage.setItem('nm-sid', sid);
      }
    } catch (e) {
      sid = 's_' + Date.now();
    }

    const liveText = $('#nmLiveText');
    const sendHeartbeat = () => {
      fetch('/api/presence/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sid, playing: Boolean(S.playing) })
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (!res || !liveText) return;
          const lCount = Number(res.listeningCount || 0);
          const oCount = Number(res.onlineCount || 1);
          liveText.textContent = lCount > 0 ? `${lCount} mendengarkan` : `${oCount} online`;
        })
        .catch(() => {});
    };

    sendHeartbeat();
    setInterval(() => {
      if (document.hidden && !S.playing) return;
      sendHeartbeat();
    }, 20000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) sendHeartbeat();
    });
    setTimeout(() => syncPublicPlaylistsToServer(S.playlists), 400);
    document.addEventListener('nm:change', () => {
      clearTimeout(window.__nmHbDebounce);
      window.__nmHbDebounce = setTimeout(sendHeartbeat, 800);
    });
  })();

  /* ---------- Playlists, Remote Albums/Playlists & Lyrics ---------- */
  const plDialog = $('#nmPlaylistDialog');
  const plForm = $('#nmPlForm');
  const colDialog = $('#nmCollectionDialog');

  function renderPlaylists() {
    const ul = $('#nmPlaylistList');
    if (!ul) return;
    if (!S.playlists.length) {
      ul.innerHTML = '<li class="playlist-empty" style="padding:0.45rem 0.75rem;font-size:0.78rem;color:var(--text-muted)">Belum ada playlist</li>';
      return;
    }
    const activePlId = page === 'playlist' ? new URLSearchParams(location.search).get('id') : '';
    const mediaMap = loadPlaylistMedia();
    ul.innerHTML = S.playlists
      .map((pl) => {
        const customCover = mediaMap[pl.id]?.cover || pl.cover || '';
        const isActive = activePlId === pl.id;
        return `
      <li>
        <a class="playlist-btn${isActive ? ' active' : ''}" href="/playlist?id=${encodeURIComponent(pl.id)}"${isActive ? ' aria-current="page"' : ''}>
          <span class="playlist-thumb">${customCover ? `<img src="${esc(customCover)}" alt="" loading="lazy" decoding="async">` : I.note}</span>
          <span class="playlist-meta">
            <span class="playlist-name">${esc(pl.name)}</span>
            <span class="playlist-count">${(pl.tracks || []).length} lagu</span>
          </span>
        </a>
      </li>`;
      })
      .join('');
  }

  function openTrackListDialog(title, tracks, trigger, emptyDesc) {
    $('#nmColTitle').textContent = title;
    const body = $('#nmColBody');
    if (!tracks.length) {
      body.innerHTML = `
        <div class="state-box">
          <div class="state-title">Belum ada lagu</div>
          <p class="state-desc">${esc(emptyDesc)}</p>
          <button type="button" class="btn btn-primary" data-close-col>Jelajahi Lagu</button>
        </div>`;
      body.querySelector('[data-close-col]')?.addEventListener('click', () => colDialog.close());
    } else {
      body.innerHTML = `
        <div class="collection-list">
          ${tracks
            .map(
              (t, idx) => `
            <div class="collection-item">
              <button type="button" class="collection-item-btn" data-col-play="${idx}">
                <span class="collection-item-title">${esc(t.t)}</span>
                <span class="collection-item-artist">${esc(t.a)}${t.d ? ' · ' + fmt(t.d) : ''}</span>
              </button>
              <button type="button" class="p-btn" data-col-play="${idx}" aria-label="Putar ${esc(t.t)}">${I.play}</button>
            </div>`
            )
            .join('')}
        </div>`;
      body.querySelectorAll('[data-col-play]').forEach((btn) => {
        btn.addEventListener('click', () => {
          NM.play(tracks, Number(btn.dataset.colPlay), title);
          colDialog.close();
        });
      });
    }
    openDialog(colDialog, trigger);
  }

  async function openRemoteCollection(kind, id, title, trigger) {
    if (!id) return;
    if (kind === 'public-playlist') {
      softNavigate(`/playlist?id=${encodeURIComponent(id)}&public=1`);
      return;
    }
    if (kind === 'artist') {
      softNavigate(artistHref(id));
      return;
    }
    const rKind = ['album', 'ep', 'single'].includes(kind) ? 'album' : 'playlist';
    const qs = new URLSearchParams({ remote: rKind, id });
    if (title) qs.set('title', title);
    softNavigate(`/playlist?${qs.toString()}`);
  }

  /* ---------- Fullscreen Now Playing + Synced Lyrics + Translate ---------- */
  const fullOverlay = $('#nmFullOverlay');
  const fullBackdrop = $('#nmFullBackdrop');
  const fullLyricsBtn = $('#nmFullLyricsBtn');
  const fullUpNextBtn = $('#nmFullUpNextBtn');
  const fullTransBtn = $('#nmFullTransBtn');
  const fullChordBtn = $('#nmFullChordBtn');
  const fullPanelMeta = $('#nmFullPanelMeta');
  const fullPanelBody = $('#nmFullPanelBody');
  const fullSyncBtn = $('#nmFullSyncBtn');
  const lyrDrawerSyncBtn = $('#nmLyrDrawerSyncBtn');
  let lastFullRenderSig = '';
  let lastDrawerRenderSig = '';
  let fullSyncPaused = false;
  let drawerSyncPaused = false;
  let fullProgScrollUntil = 0;
  let drawerProgScrollUntil = 0;

  function setSyncPillVisible(btn, visible) {
    if (!btn) return;
    if (visible) {
      btn.hidden = false;
      requestAnimationFrame(() => btn.classList.add('is-visible'));
    } else {
      btn.classList.remove('is-visible');
      btn.hidden = true;
    }
  }

  function isLineOutOfView(container, el) {
    if (!container || !el) return false;
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const pad = 48;
    return eRect.bottom < cRect.top + pad || eRect.top > cRect.bottom - pad;
  }

  const F = {
    open: false,
    panel: 'none', /* 'none' | 'lyrics' | 'upnext' */
    lyricsOnly: false,
    trackKey: '',
    lyricsSeq: 0,
    loading: false,
    lyrics: null, /* { trackKey, synced, provider, lines, upNext } */
    transOn: false,
    transLang: P.transLang || 'id',
    transCache: {}, /* `${trackKey}|${lang}` -> { provider, translations } */
    activeIdx: -1,
    userScrollingUntil: 0,
    returnFocus: null,
    chordOn: false,
    chordTrackKey: '',
    chordSeq: 0,
    chordLoading: false,
    chordData: null,
    chordTranspose: 0,
    chordAutoScroll: false
  };

  function trackIdentity(t) {
    return t ? (t.id || `${t.t}|${t.a}`) : '';
  }

  function syncFullCoverAndMeta() {
    const t = cur();
    $('#nmFullTitle').textContent = t ? t.t : 'Pilih lagu untuk diputar';
    const artEl = $('#nmFullArtist');
    artEl.textContent = t ? t.a : 'NeyhraMusic';
    artEl.setAttribute('href', artistHref(t?.artistId));

    const wrap = $('#nmFullCoverWrap');
    const img = wrap?.querySelector('img');
    const slot = wrap?.querySelector('.media-slot');
    if (img && slot) {
      if (t && t.img) {
        const hdUrl = window.NM_API?.hdThumb ? NM_API.hdThumb(t.img, 1080) : t.img;
        if (img.getAttribute('src') !== hdUrl) {
          img.setAttribute('src', hdUrl);
          hydrateMediaSlots(wrap);
        }
        fullBackdrop.style.backgroundImage = `url("${hdUrl.replace(/"/g, '\\"')}")`;
      } else {
        img.removeAttribute('src');
        slot.classList.remove('has-img');
        fullBackdrop.style.backgroundImage = 'none';
      }
    }
  }

  function updateFullControls() {
    const showPanel = F.panel !== 'none';
    const isLyrics = F.panel === 'lyrics';
    const isUpNext = F.panel === 'upnext';
    fullOverlay.classList.toggle('with-panel', showPanel);
    fullOverlay.classList.toggle('mode-lyrics', isLyrics);
    fullOverlay.classList.toggle('mode-upnext', isUpNext);
    fullOverlay.classList.toggle('lyrics-only', isLyrics && F.lyricsOnly);
    fullLyricsBtn.setAttribute('aria-pressed', String(isLyrics));
    fullUpNextBtn.setAttribute('aria-pressed', String(isUpNext));
    const tabSong = $('#nmFullTabSong');
    const tabLyrics = $('#nmFullTabLyrics');
    if (tabSong) tabSong.setAttribute('aria-selected', String(!isLyrics));
    if (tabLyrics) tabLyrics.setAttribute('aria-selected', String(isLyrics));
    const utilSim = $('#nmFullUtilSimilar');
    if (utilSim) utilSim.setAttribute('aria-pressed', String(isUpNext));
    const lyricsOnlyBtn = $('#nmFullLyricsOnlyBtn');
    if (lyricsOnlyBtn) lyricsOnlyBtn.setAttribute('aria-pressed', String(isLyrics && F.lyricsOnly));
    const showTransControls = isLyrics;
    const transTools = $('#nmFullTransTools');
    if (transTools) transTools.hidden = !showTransControls;
    fullTransBtn.setAttribute('aria-pressed', String(F.transOn));
    if (fullChordBtn) {
      fullChordBtn.hidden = !P.chordsEnabled;
      fullChordBtn.setAttribute('aria-pressed', String(Boolean(P.chordsEnabled && F.chordOn)));
    }
  }

  let fullPlayerHistoryPushed = false;
  window.addEventListener('popstate', () => {
    if (F.open) {
      fullPlayerHistoryPushed = false;
      closeFullPlayer({ fromPopstate: true });
    }
  });

  function openFullPlayer(initialPanel = 'none', trigger = null) {
    const wasOpen = F.open;
    closeLyricsDrawer();
    closeQueueDrawer();
    closeContextMenu();
    $('#nmUserMenu')?.classList.remove('open');
    if (!wasOpen) {
      F.savedScrollY = window.scrollY || document.documentElement.scrollTop || 0;
    }
    F.returnFocus = trigger || document.activeElement;
    F.open = true;
    if (!wasOpen && !fullPlayerHistoryPushed) {
      try {
        history.pushState({ ...(history.state || {}), nmFullPlayer: true }, '');
        fullPlayerHistoryPushed = true;
      } catch {}
    }
    F.panel = initialPanel;
    F.lyricsOnly = false;
    document.body.classList.add('full-open');
    fullOverlay.scrollTop = 0;
    fullOverlay.classList.add('open');
    fullOverlay.setAttribute('aria-hidden', 'false');
    syncFullCoverAndMeta();
    updateFullControls();
    if (F.panel !== 'none') ensureFullDataLoaded();
    (window.innerWidth <= 860 ? $('#nmFullMobileClose') : $('#nmFullCloseBtn'))?.focus();
  }

  function closeFullPlayer(opts) {
    if (!F.open) return;
    const fromPopstate = Boolean(opts && opts.fromPopstate);
    F.open = false;
    if (!fromPopstate && fullPlayerHistoryPushed) {
      fullPlayerHistoryPushed = false;
      try { history.back(); } catch {}
    }
    stopWordSyncLoop();
    stopChordAutoScroll();
    document.body.classList.remove('full-open');
    fullOverlay.classList.remove('open');
    fullOverlay.setAttribute('aria-hidden', 'true');
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    const restoreY = typeof F.savedScrollY === 'number' ? F.savedScrollY : null;
    if (F.returnFocus && typeof F.returnFocus.focus === 'function') {
      try {
        F.returnFocus.focus({ preventScroll: true });
      } catch {
        // Ignore focus errors on detached elements
      }
    }
    F.returnFocus = null;
    if (restoreY !== null) {
      const applyScroll = () => {
        try { window.scrollTo({ top: restoreY, behavior: 'instant' }); }
        catch { window.scrollTo(0, restoreY); }
      };
      applyScroll();
      requestAnimationFrame(applyScroll);
      setTimeout(applyScroll, 50);
    }
  }

  function resetLyricsStateForTrack(nextTrack) {
    const nextKey = trackIdentity(nextTrack);
    if (F.trackKey !== nextKey) {
      F.lyricsSeq++;
      F.trackKey = nextKey;
      F.lyrics = null;
      F.activeIdx = -1;
      F.loading = false;
      lyrDrawerActiveIdx = -1;
      lastFullRenderSig = '';
      lastDrawerRenderSig = '';
      fullSyncPaused = false;
      drawerSyncPaused = false;
      setSyncPillVisible(fullSyncBtn, false);
      setSyncPillVisible(lyrDrawerSyncBtn, false);
      F.chordSeq++;
      F.chordTrackKey = '';
      F.chordData = null;
      F.chordLoading = false;
      F.chordTranspose = 0;
      stopChordAutoScroll();
      closeChordPopover();
      if (P.chordsEnabled && ((F.open && F.panel === 'lyrics' && F.chordOn) || (lyrDrawerOpen && lyrDrawerChordOn))) {
        fetchCurrentTrackChords(false);
      }
    }
  }

  function showLyricsLoadingUI() {
    const loadSig = `LOAD|${F.trackKey}|${F.panel}`;
    if (F.open && F.panel !== 'none' && lastFullRenderSig !== loadSig) {
      lastFullRenderSig = loadSig;
      fullSyncPaused = false;
      setSyncPillVisible(fullSyncBtn, false);
      fullPanelMeta.textContent = 'Mengambil lirik...';
      fullPanelBody.innerHTML = `
        <div class="loading-banner visible" role="status">
          <span class="spinner" aria-hidden="true"></span>
          <span>Mencari lirik tersinkron dan lagu berikutnya...</span>
        </div>`;
    }
    const dLoadSig = `DLOAD|${F.trackKey}`;
    if (lyrDrawerOpen && lyrDrawerBody && lastDrawerRenderSig !== dLoadSig) {
      lastDrawerRenderSig = dLoadSig;
      drawerSyncPaused = false;
      setSyncPillVisible(lyrDrawerSyncBtn, false);
      lyrDrawerBody.innerHTML = `<div class="loading-banner visible" role="status"><span class="spinner" aria-hidden="true"></span><span>Memuat lirik...</span></div>`;
    }
  }

  async function fetchCurrentTrackLyrics(forceRetry = false) {
    const t = cur();
    const key = trackIdentity(t);
    if (!t || !key) return;

    const hasValidLyrics = F.trackKey === key && F.lyrics && F.lyrics.trackKey === key && !F.lyrics.error;
    if (!forceRetry && hasValidLyrics) {
      if (F.open && F.panel !== 'none') renderFullPanel();
      if (lyrDrawerOpen) renderLyricsDrawer();
      autoTriggerActiveTranslations();
      return;
    }

    // Already fetching for this exact track — keep loading UI, never show stale lyrics
    if (!forceRetry && F.trackKey === key && F.loading) {
      showLyricsLoadingUI();
      return;
    }

    const seq = ++F.lyricsSeq;
    F.trackKey = key;
    F.lyrics = null;
    F.activeIdx = -1;
    lyrDrawerActiveIdx = -1;
    F.loading = true;
    showLyricsLoadingUI();

    const payload = {
      id: t.id || '',
      title: t.t,
      artist: t.a,
      album: t.al || '',
      duration: t.d || 0,
      source: P.lyricsSource || 'auto',
      refresh: forceRetry
    };

    try {
      let res;
      try {
        res = await NM_API.lyrics(payload);
      } catch (firstErr) {
        if (seq !== F.lyricsSeq || trackIdentity(cur()) !== key) return;
        // One automatic silent retry after short backoff on transient network/timeout error
        await new Promise((r) => setTimeout(r, 600));
        if (seq !== F.lyricsSeq || trackIdentity(cur()) !== key) return;
        res = await NM_API.lyrics({ ...payload, refresh: true });
      }
      if (seq !== F.lyricsSeq || trackIdentity(cur()) !== key) return;

      const lyr = {
        trackKey: key,
        synced: false,
        wordSynced: false,
        provider: '',
        songwriters: '',
        lines: [],
        upNext: [],
        related: [],
        ...(res.lyrics || {})
      };
      const upNextMapped = (lyr.upNext || []).map(NM_API.mapTrack).filter(Boolean);
      const relatedRaw = lyr.related || [];
      const relatedSongs = relatedRaw
        .filter((x) => x && (x.type === 'song' || x.type === 'video'))
        .map(NM_API.mapTrack)
        .filter(Boolean);
      const relatedMixes = relatedRaw
        .filter((x) => x && ['playlist', 'album', 'ep', 'single'].includes(x.type))
        .map(NM_API.mapCollectionCard)
        .filter(Boolean)
        .slice(0, 3);
      const curTitleNorm = String(t.t || '').toLowerCase().trim();
      const seenSimilar = new Set();
      const isSameAsCurrent = (s) => {
        if (!s) return true;
        if (t.id && s.id && s.id === t.id) return true;
        return curTitleNorm && String(s.t || '').toLowerCase().trim() === curTitleNorm && String(s.a || '').toLowerCase().trim() === String(t.a || '').toLowerCase().trim();
      };
      let similarSongs = [...relatedSongs, ...upNextMapped].filter((s) => {
        if (isSameAsCurrent(s)) return false;
        const k = s.id || `${s.t}|${s.a}`;
        if (seenSimilar.has(k)) return false;
        seenSimilar.add(k);
        return true;
      });
      let similarMixes = relatedMixes;

      if (similarSongs.length < 5 && window.NM_API) {
        const fb = await fetchSimilarFallback(t, similarSongs, similarMixes);
        if (seq !== F.lyricsSeq || trackIdentity(cur()) !== key) return;
        similarSongs = fb.songs;
        similarMixes = fb.mixes;
      }

      lyr.similarSongs = similarSongs;
      lyr.similarMixes = similarMixes;
      F.lyrics = lyr;
      if (similarSongs.length) NM.registerCatalog(similarSongs);
    } catch (err) {
      if (seq !== F.lyricsSeq || trackIdentity(cur()) !== key) return;
      const fb = window.NM_API ? await fetchSimilarFallback(t, [], []).catch(() => ({ songs: [], mixes: [] })) : { songs: [], mixes: [] };
      if (seq !== F.lyricsSeq || trackIdentity(cur()) !== key) return;
      F.lyrics = {
        trackKey: key,
        synced: false,
        provider: '',
        lines: [],
        similarSongs: fb.songs || [],
        similarMixes: fb.mixes || [],
        error: err.message || 'Gagal mengambil lirik.'
      };
      if (fb.songs?.length) NM.registerCatalog(fb.songs);
    } finally {
      if (seq === F.lyricsSeq && trackIdentity(cur()) === key) {
        F.loading = false;
        if (F.open && F.panel !== 'none') renderFullPanel();
        if (lyrDrawerOpen) renderLyricsDrawer();
        if (queueDrawer?.classList.contains('open')) renderQueueDrawer();
        autoTriggerActiveTranslations();
      }
    }
  }

  const similarFallbackCache = new Map();

  async function fetchSimilarFallback(t, baseSongs = [], baseMixes = []) {
    const key = trackIdentity(t);
    const curTitleNorm = String(t?.t || '').toLowerCase().trim();
    const curArtistNorm = String(t?.a || '').toLowerCase().trim();
    const seen = new Set();
    const outSongs = [];
    const outMixes = [...(baseMixes || [])];

    const pushSong = (s) => {
      if (!s || !s.t) return;
      if (t?.id && s.id && s.id === t.id) return;
      const sn = String(s.t || '').toLowerCase().trim();
      const an = String(s.a || '').toLowerCase().trim();
      if (curTitleNorm && sn === curTitleNorm && an === curArtistNorm) return;
      const k = s.id || `${sn}|${an}`;
      if (seen.has(k)) return;
      seen.add(k);
      outSongs.push(s);
    };

    (baseSongs || []).forEach(pushSong);
    if (outSongs.length >= 6) return { songs: outSongs.slice(0, 14), mixes: outMixes.slice(0, 3) };

    const cached = key ? similarFallbackCache.get(key) : null;
    if (cached) {
      (cached.songs || []).forEach(pushSong);
      if (!outMixes.length && cached.mixes?.length) outMixes.push(...cached.mixes);
      return { songs: outSongs.slice(0, 14), mixes: outMixes.slice(0, 3) };
    }

    try {
      if (t?.id && typeof NM_API.song === 'function') {
        const songRes = await NM_API.song(t.id, false).catch(() => null);
        const rel = songRes?.related || songRes?.song?.related || [];
        const up = songRes?.upNext || songRes?.song?.upNext || [];
        up.map(NM_API.mapTrack).filter(Boolean).forEach(pushSong);
        rel.filter((x) => x && (x.type === 'song' || x.type === 'video')).map(NM_API.mapTrack).filter(Boolean).forEach(pushSong);
        if (!outMixes.length) {
          rel
            .filter((x) => x && ['playlist', 'album', 'ep', 'single'].includes(x.type))
            .map(NM_API.mapCollectionCard)
            .filter(Boolean)
            .slice(0, 3)
            .forEach((m) => outMixes.push(m));
        }
      }
    } catch {}

    if (outSongs.length < 6 && typeof NM_API.search === 'function') {
      const primaryArtist = String(t?.a || '')
        .split(/[,&•\/]|feat\.|ft\./i)[0]
        .trim();
      const queries = [];
      if (primaryArtist && primaryArtist.toLowerCase() !== 'neyhramusic') {
        queries.push(primaryArtist);
      }
      if (t?.t) {
        queries.push(primaryArtist && primaryArtist.toLowerCase() !== 'neyhramusic' ? `${t.t} ${primaryArtist}` : t.t);
      }
      for (const q of queries) {
        if (outSongs.length >= 10) break;
        try {
          const sr = await NM_API.search(q, 'songs');
          (sr?.results || []).map(NM_API.mapTrack).filter(Boolean).forEach(pushSong);
        } catch {}
      }
    }

    const result = { songs: outSongs.slice(0, 14), mixes: outMixes.slice(0, 3) };
    if (key && result.songs.length) {
      similarFallbackCache.set(key, result);
      if (similarFallbackCache.size > 40) {
        const firstKey = similarFallbackCache.keys().next().value;
        similarFallbackCache.delete(firstKey);
      }
    }
    return result;
  }

  async function ensureFullDataLoaded(forceRetry = false) {
    const t = cur();
    if (!t) {
      fullPanelMeta.textContent = '';
      fullPanelBody.innerHTML = `
        <div class="state-box">
          <div class="state-title">Belum ada lagu diputar</div>
          <p class="state-desc">Pilih lagu terlebih dahulu untuk menampilkan lirik atau antrean berikutnya.</p>
        </div>`;
      return;
    }
    return fetchCurrentTrackLyrics(forceRetry);
  }

  const transInFlight = new Map();

  async function translateLinesChunked(rawLines, lang) {
    const lines = Array.isArray(rawLines) ? rawLines.map((l) => String(l || '')) : [];
    if (!lines.length) return { provider: 'Terjemahan', translations: [] };

    // Deduplicate identical non-empty lines (chorus/refrain) to cut payload size & speed up translation
    const uniqueLines = [];
    const textToUniqueIdx = new Map();
    const origToUnique = lines.map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return -1;
      if (textToUniqueIdx.has(trimmed)) return textToUniqueIdx.get(trimmed);
      const uIdx = uniqueLines.length;
      uniqueLines.push(trimmed);
      textToUniqueIdx.set(trimmed, uIdx);
      return uIdx;
    });

    if (!uniqueLines.length) {
      return { provider: 'Terjemahan', translations: lines.map(() => '') };
    }

    // Split unique lines into safe chunks (max 18 lines & max 900 chars per request)
    const MAX_CHUNK_LINES = 18;
    const MAX_CHUNK_CHARS = 900;
    const chunks = [];
    let curChunk = [];
    let curChars = 0;

    for (const line of uniqueLines) {
      const addLen = line.length + 2;
      if (curChunk.length && (curChunk.length >= MAX_CHUNK_LINES || curChars + addLen > MAX_CHUNK_CHARS)) {
        chunks.push(curChunk);
        curChunk = [];
        curChars = 0;
      }
      curChunk.push(line);
      curChars += addLen;
    }
    if (curChunk.length) chunks.push(curChunk);

    let providerName = 'Terjemahan';

    async function runChunk(chunk) {
      try {
        const res = await NM_API.translate(chunk, lang);
        if (res?.provider) providerName = res.provider;
        const arr = Array.isArray(res?.translations) ? res.translations : [];
        return chunk.map((orig, i) => (typeof arr[i] === 'string' && arr[i].trim() ? arr[i] : orig));
      } catch (err) {
        if (chunk.length <= 1) throw err;
        // Auto-split oversized/failing chunk in half and retry
        const mid = Math.ceil(chunk.length / 2);
        const left = await runChunk(chunk.slice(0, mid));
        const right = await runChunk(chunk.slice(mid));
        return [...left, ...right];
      }
    }

    const translatedUnique = [];
    let anySuccess = false;
    let lastErr = null;
    for (const chunk of chunks) {
      try {
        const part = await runChunk(chunk);
        translatedUnique.push(...part);
        anySuccess = true;
      } catch (err) {
        lastErr = err;
        translatedUnique.push(...chunk);
      }
    }

    if (!anySuccess && lastErr) throw lastErr;

    const translations = origToUnique.map((uIdx) => (uIdx < 0 ? '' : (translatedUnique[uIdx] ?? uniqueLines[uIdx] ?? '')));
    return { provider: providerName, translations };
  }

  async function requestTrackTranslation(reqTrackKey, lang) {
    if (!F.lyrics?.lines?.length || F.lyrics.trackKey !== reqTrackKey) return null;
    const tKey = `${reqTrackKey}|${lang}`;
    if (F.transCache[tKey]) return F.transCache[tKey];
    if (transInFlight.has(tKey)) return transInFlight.get(tKey);

    const rawLines = F.lyrics.lines.map((l) => l.text);
    const job = translateLinesChunked(rawLines, lang)
      .then((res) => {
        const entry = {
          provider: res.provider || 'Terjemahan',
          translations: res.translations || []
        };
        F.transCache[tKey] = entry;
        return entry;
      })
      .finally(() => {
        if (transInFlight.get(tKey) === job) transInFlight.delete(tKey);
      });

    transInFlight.set(tKey, job);
    return job;
  }

  async function ensureTranslationLoaded() {
    const reqTrackKey = trackIdentity(cur());
    if (!F.lyrics?.lines?.length || F.lyrics.trackKey !== reqTrackKey) return;
    const tKey = `${reqTrackKey}|${F.transLang}`;
    if (F.transCache[tKey]) {
      renderFullPanel();
      return;
    }
    fullPanelMeta.textContent = `Menerjemahkan lirik ke ${F.transLang.toUpperCase()}...`;
    try {
      await requestTrackTranslation(reqTrackKey, F.transLang);
    } catch (err) {
      if (trackIdentity(cur()) !== reqTrackKey) return;
      announce(`Gagal menerjemahkan lirik: ${err.message}`);
    }
    if (trackIdentity(cur()) === reqTrackKey) {
      if (F.open && F.panel === 'lyrics') renderFullPanel();
      if (lyrDrawerOpen && lyrDrawerTransOn) renderLyricsDrawer();
    }
  }

  async function ensureDrawerTranslationLoaded() {
    const reqTrackKey = trackIdentity(cur());
    if (!F.lyrics?.lines?.length || F.lyrics.trackKey !== reqTrackKey) return;
    const lang = P.transLang || 'id';
    const tKey = `${reqTrackKey}|${lang}`;
    if (F.transCache[tKey]) {
      renderLyricsDrawer();
      return;
    }
    try {
      await requestTrackTranslation(reqTrackKey, lang);
    } catch (err) {
      if (trackIdentity(cur()) !== reqTrackKey) return;
      announce(`Gagal menerjemahkan lirik: ${err.message}`);
    }
    if (trackIdentity(cur()) === reqTrackKey) {
      if (lyrDrawerOpen) renderLyricsDrawer();
      if (F.open && F.panel === 'lyrics' && F.transOn) renderFullPanel();
    }
  }

  function autoTriggerActiveTranslations() {
    const curKey = trackIdentity(cur());
    if (!F.lyrics?.lines?.length || F.lyrics.trackKey !== curKey) return;
    if (F.open && F.panel === 'lyrics' && F.transOn) {
      ensureTranslationLoaded();
    }
    if (lyrDrawerOpen && lyrDrawerTransOn) {
      ensureDrawerTranslationLoaded();
    }
  }

  /* ---------- Optional Inline Song Chords Overlay (lazy-loaded chords.js) ---------- */
  let chordsScriptPromise = null;
  let chordPopoverCurrentName = '';

  function ensureChordsModule() {
    if (window.NM_CHORDS) return Promise.resolve(window.NM_CHORDS);
    if (chordsScriptPromise) return chordsScriptPromise;
    chordsScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/chords.js';
      script.async = true;
      script.onload = () => (window.NM_CHORDS ? resolve(window.NM_CHORDS) : reject(new Error('Modul chord gagal dimuat.')));
      script.onerror = () => {
        chordsScriptPromise = null;
        reject(new Error('Gagal memuat modul diagram chord.'));
      };
      document.head.appendChild(script);
    });
    return chordsScriptPromise;
  }

  function stopChordAutoScroll() {
    F.chordAutoScroll = false;
  }

  function closeChordPopover() {
    const pop = $('#nmChordPopover');
    if (!pop || pop.hidden) return;
    pop.hidden = true;
    pop.setAttribute('aria-hidden', 'true');
    chordPopoverCurrentName = '';
  }

  async function openChordPopover(chordName, instOverride = null) {
    const pop = $('#nmChordPopover');
    if (!pop || !chordName) return;
    try {
      const mod = await ensureChordsModule();
      const inst = instOverride || P.chordInstrument || 'guitar';
      chordPopoverCurrentName = chordName;
      const titleEl = $('#nmChordPopTitle');
      const subEl = $('#nmChordPopSub');
      const svgEl = $('#nmChordPopSvg');
      const instLabels = { guitar: 'Diagram Gitar', ukulele: 'Diagram Ukulele', piano: 'Diagram Piano' };
      if (titleEl) titleEl.textContent = chordName;
      if (subEl) subEl.textContent = instLabels[inst] || 'Diagram Gitar';
      pop.querySelectorAll('[data-ch-pop-inst]').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.chPopInst === inst));
      });
      if (svgEl) svgEl.innerHTML = mod.renderDiagramSvg(chordName, inst);
      pop.hidden = false;
      pop.setAttribute('aria-hidden', 'false');
    } catch (err) {
      announce(err.message || 'Gagal membuka diagram chord.', true);
    }
  }

  $('#nmChordPopClose')?.addEventListener('click', closeChordPopover);
  $('#nmChordPopover')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeChordPopover();
  });
  document.querySelectorAll('[data-ch-pop-inst]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inst = btn.dataset.chPopInst;
      if (!inst) return;
      NM.setPref('chordInstrument', inst);
      if (chordPopoverCurrentName) openChordPopover(chordPopoverCurrentName, inst);
    });
  });

  function syncChordButtonsVisibility() {
    const enabled = Boolean(P.chordsEnabled);
    if (fullChordBtn) {
      fullChordBtn.hidden = !enabled;
      fullChordBtn.setAttribute('aria-pressed', String(enabled && F.chordOn));
    }
    const dChord = $('#nmLyrDrawerChord');
    if (dChord) {
      dChord.hidden = !enabled;
      dChord.setAttribute('aria-pressed', String(enabled && lyrDrawerChordOn));
    }
  }

  async function fetchCurrentTrackChords(forceRetry = false) {
    const t = cur();
    const key = trackIdentity(t);
    if (!t || !key) return;
    if (!forceRetry && F.chordTrackKey === key && F.chordData && !F.chordData.error) {
      lastFullRenderSig = '';
      lastDrawerRenderSig = '';
      if (F.open && F.panel === 'lyrics' && F.chordOn) renderFullPanel();
      if (lyrDrawerOpen && lyrDrawerChordOn) renderLyricsDrawer();
      return;
    }
    if (!forceRetry && F.chordTrackKey === key && F.chordLoading) return;

    const seq = ++F.chordSeq;
    F.chordTrackKey = key;
    F.chordLoading = true;
    F.chordData = null;
    lastFullRenderSig = '';
    lastDrawerRenderSig = '';
    if (F.open && F.panel === 'lyrics' && F.chordOn) renderFullPanel();
    if (lyrDrawerOpen && lyrDrawerChordOn) renderLyricsDrawer();

    try {
      const [, res] = await Promise.all([
        ensureChordsModule(),
        NM_API.chords({ title: t.t, artist: t.a || '', refresh: forceRetry })
      ]);
      if (seq !== F.chordSeq || trackIdentity(cur()) !== key) return;
      F.chordData = { trackKey: key, ...(res.chords || { found: false, content: '' }) };
    } catch (err) {
      if (seq !== F.chordSeq || trackIdentity(cur()) !== key) return;
      F.chordData = { trackKey: key, found: false, content: '', error: err.message || 'Gagal memuat chord lagu.' };
    } finally {
      if (seq === F.chordSeq && trackIdentity(cur()) === key) {
        F.chordLoading = false;
        lastFullRenderSig = '';
        lastDrawerRenderSig = '';
        if (F.open && F.panel === 'lyrics' && F.chordOn) renderFullPanel();
        if (lyrDrawerOpen && lyrDrawerChordOn) renderLyricsDrawer();
      }
    }
  }

  function getChordOverlayForLyrics(lyricsData, active) {
    if (!P.chordsEnabled || !active) return null;
    const curKey = trackIdentity(cur());
    const inst = P.chordInstrument || 'guitar';
    const tr = Number(P.chordTranspose) || 0;
    if (F.chordLoading && F.chordTrackKey === curKey) {
      return { loading: true, instrument: inst, transpose: tr };
    }
    const cd = F.chordData;
    if (!cd || cd.trackKey !== curKey) {
      fetchCurrentTrackChords(false);
      return { loading: true, instrument: inst, transpose: tr };
    }
    if (cd.error || !cd.content) {
      return { loading: false, found: false, error: cd.error || '', instrument: inst, transpose: tr };
    }
    const mod = window.NM_CHORDS;
    if (!mod || typeof mod.alignChordsToLyrics !== 'function') {
      ensureChordsModule().then(() => {
        lastFullRenderSig = '';
        lastDrawerRenderSig = '';
        if (F.open && F.panel === 'lyrics' && F.chordOn) renderFullPanel();
        if (lyrDrawerOpen && lyrDrawerChordOn) renderLyricsDrawer();
      }).catch(() => {});
      return { loading: true, instrument: inst, transpose: tr };
    }
    const aligned = mod.alignChordsToLyrics(cd.content, lyricsData?.lines || [], tr);
    const rawKey = cd.tonality || aligned.detectedKey || '';
    const key = rawKey ? mod.transposeChord(rawKey, tr) : '';
    return {
      loading: false,
      found: true,
      instrument: inst,
      transpose: tr,
      capo: Number(cd.capo) || 0,
      key,
      aligned
    };
  }

  function renderFullPanel() {
    if (!F.open || F.panel === 'none') return;
    const curKey = trackIdentity(cur());
    if (F.loading && F.trackKey === curKey) {
      showLyricsLoadingUI();
      return;
    }
    const data = F.lyrics;
    if (!data || data.trackKey !== curKey) return;

    if (F.panel === 'upnext') {
      fullSyncPaused = false;
      setSyncPillVisible(fullSyncBtn, false);
      const upSig = `upnext|${curKey}|${(data.similarMixes || []).length}|${(data.similarSongs || []).length}`;
      if (lastFullRenderSig === upSig && fullPanelBody.childElementCount > 0) return;
      lastFullRenderSig = upSig;
      const mixes = data.similarMixes || [];
      const list = data.similarSongs || [];
      fullPanelMeta.textContent = '';
      if (!mixes.length && !list.length) {
        fullPanelBody.innerHTML = `
          <div class="state-box">
            <div class="state-title">Belum ada lagu serupa</div>
            <p class="state-desc">Putar lagu dari katalog atau pencarian untuk memuat rekomendasi lagu serupa.</p>
          </div>`;
        return;
      }

      const mixHtml = mixes.length
        ? `<h3 class="similar-group-title">Mix &amp; Radio</h3>
           <div class="similar-mix-grid">
             ${mixes
               .map(
                 (m, i) => `
               <button type="button" class="similar-mix-card" data-sim-mix="${i}">
                 ${mediaSlot({ src: m.img, alt: m.t, label: 'Mix', cls: 'similar-mix-art media-slot--sm', width: 160, height: 160, icon: 'photo' })}
                 <span class="similar-mix-title">${esc(m.t)}</span>
                 <span class="similar-mix-sub">${esc(m.d)}</span>
               </button>`
               )
               .join('')}
           </div>`
        : '';

      const songsHtml = list.length
        ? `<h3 class="similar-group-title">Lagu yang Disarankan</h3>
           <div class="similar-list">
             ${list
               .map(
                 (u, idx) => `
               <button type="button" class="similar-row" data-full-upnext="${idx}">
                 ${mediaSlot({ src: u.img, alt: u.t, label: '', cls: 'similar-thumb media-slot--sm', width: 44, height: 44, icon: 'note' })}
                 <span class="similar-info">
                   <span class="similar-title"><span>${esc(u.t)}</span>${u.e ? '<span class="explicit-tag" aria-label="Eksplisit">E</span>' : ''}</span>
                   <span class="similar-artist">${esc(u.a)}</span>
                 </span>
                 <span class="similar-dur">${u.d ? fmt(u.d) : esc(u.plays || '')}</span>
               </button>`
               )
               .join('')}
           </div>`
        : '';

      fullPanelBody.innerHTML = mixHtml + songsHtml;
      hydrateMediaSlots(fullPanelBody);
      fullPanelBody.querySelectorAll('[data-full-upnext]').forEach((btn) => {
        btn.addEventListener('click', () => {
          NM.play(list, Number(btn.dataset.fullUpnext), 'Lagu Serupa');
        });
      });
      fullPanelBody.querySelectorAll('[data-sim-mix]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const m = mixes[Number(btn.dataset.simMix)];
          if (m?.id) NM.openRemoteCollection(m.kind, m.id, m.t, btn);
        });
      });
      return;
    }

    /* Panel === 'lyrics' */
    if (data.error) {
      fullSyncPaused = false;
      setSyncPillVisible(fullSyncBtn, false);
      const errSig = `err|${curKey}|${data.error}`;
      if (lastFullRenderSig === errSig && fullPanelBody.childElementCount > 0) return;
      lastFullRenderSig = errSig;
      fullPanelMeta.textContent = '';
      fullPanelBody.innerHTML = `
        <div class="state-box state-box--error" role="alert">
          <div class="state-title">Gagal memuat lirik</div>
          <p class="state-desc">${esc(data.error)}</p>
          <button type="button" class="btn-secondary" data-retry-lyrics style="margin-top:0.75rem">Coba lagi</button>
        </div>`;
      fullPanelBody.querySelector('[data-retry-lyrics]')?.addEventListener('click', () => ensureFullDataLoaded(true));
      return;
    }

    if (!data.lines?.length) {
      fullSyncPaused = false;
      setSyncPillVisible(fullSyncBtn, false);
      const emptySig = `empty|${curKey}`;
      if (lastFullRenderSig === emptySig && fullPanelBody.childElementCount > 0) return;
      lastFullRenderSig = emptySig;
      fullPanelMeta.textContent = '';
      fullPanelBody.innerHTML = `
        <div class="state-box">
          <div class="state-title">Lirik belum tersedia</div>
          <p class="state-desc">Lirik tidak ditemukan di sumber saat ini. Kamu bisa mencoba ganti sumber lirik di Pengaturan.</p>
          <button type="button" class="btn-secondary" data-retry-lyrics style="margin-top:0.75rem">Muat ulang lirik</button>
        </div>`;
      fullPanelBody.querySelector('[data-retry-lyrics]')?.addEventListener('click', () => ensureFullDataLoaded(true));
      return;
    }

    const tKey = `${F.trackKey}|${F.transLang}`;
    const transEntry = F.transOn ? F.transCache[tKey] : null;
    const useBlur = P.lyricBlur !== false && data.synced;
    const useRoman = P.lyricRomanize !== false;
    const animMode = P.lyricAnim || 'wipe';
    const fChordKey = P.chordsEnabled && F.chordOn ? `${P.chordInstrument || 'guitar'}:${P.chordTranspose || 0}:${F.chordLoading ? 'L' : (F.chordData?.content ? 'Y' : 'N')}` : 'off';
    const baseLyrSig = `lyrics|${curKey}|${data.provider || ''}|${data.wordSynced ? 1 : 0}|${data.lines.length}|${data.synced ? 1 : 0}|${useBlur ? 1 : 0}|${useRoman ? 1 : 0}|${animMode}|ch:${fChordKey}`;
    const transSig = `${F.transOn ? F.transLang : 'off'}|${transEntry ? (transEntry.translations?.length || 0) : 0}`;
    const lyrSig = `${baseLyrSig}|tr:${transSig}`;
    fullPanelBody.dataset.lyricAnim = animMode;

    const syncLabel = data.wordSynced ? 'Tersinkron per kata' : data.synced ? 'Tersinkron otomatis' : 'Lirik statis';
    const transLabel = transEntry ? ' · Terjemahan aktif' : '';
    const offsetLabel = Number(P.lyricOffsetMs) ? ` · Offset ${Number(P.lyricOffsetMs) > 0 ? '+' : ''}${P.lyricOffsetMs}ms` : '';
    fullPanelMeta.textContent = `${syncLabel}${transLabel}${offsetLabel}`;

    if (lastFullRenderSig === lyrSig && fullPanelBody.childElementCount > 0) {
      updateWordSyncLoopState();
      return;
    }

    // Smooth in-place translation toggle (no DOM wipe, no jump/scroll from top!)
    if (lastFullRenderSig.startsWith(`${baseLyrSig}|tr:`) && fullPanelBody.childElementCount > 0) {
      if (patchTranslationsInPlace(fullPanelBody, data, transEntry?.translations || null, 'full')) {
        lastFullRenderSig = lyrSig;
        updateWordSyncLoopState();
        return;
      }
    }

    const sameTrackRebuild = lastFullRenderSig.startsWith(`lyrics|${curKey}|`) && fullPanelBody.childElementCount > 0;
    const prevScrollTop = fullPanelBody.scrollTop;
    lastFullRenderSig = lyrSig;

    const chordOverlay = getChordOverlayForLyrics(data, F.chordOn);
    fullPanelBody.classList.toggle('has-lyric-blur', useBlur);
    fullPanelBody.classList.toggle('has-chord-overlay', Boolean(chordOverlay));
    fullPanelBody.classList.remove('is-browsing');
    fullPanelBody.innerHTML = buildLyricsHtml(data, {
      transLines: transEntry?.translations || null,
      mode: 'full',
      useRoman,
      chordOverlay
    });

    bindLyricsInteractions(fullPanelBody, data, (sec) => {
      syncActiveLyricLine(getLyricClockMs(sec), true);
    });

    F.activeIdx = -1;
    if (data.synced) {
      if (sameTrackRebuild && fullSyncPaused) {
        fullPanelBody.scrollTop = prevScrollTop;
        syncActiveLyricLine(getLyricClockMs(), false);
      } else {
        syncActiveLyricLine(getLyricClockMs(), true, sameTrackRebuild);
      }
    } else if (sameTrackRebuild) {
      fullPanelBody.scrollTop = prevScrollTop;
    }
    updateWordSyncLoopState();
  }

  function getLyricClockMs(overrideSec = null) {
    const baseSec = overrideSec !== null
      ? overrideSec
      : (loadedTrackId && !isDummySilentSrc() && Number.isFinite(audio.currentTime) ? audio.currentTime : (S.pos || 0));
    return Math.max(0, baseSec * 1000 + (Number(P.lyricOffsetMs) || 0));
  }

  function renderWordsSpans(words, fallbackText, lineChords = null) {
    const chordMap = new Map();
    if (Array.isArray(lineChords) && lineChords.length) {
      const totalWordSlots = Array.isArray(words) && words.length
        ? words.filter((w) => /\S/.test(String(w.text || ''))).length
        : String(fallbackText || '').trim().split(/\s+/).filter(Boolean).length;
      const maxWi = Math.max(0, totalWordSlots - 1);
      for (const item of lineChords) {
        const wi = Math.max(0, Math.min(maxWi, Number(item.wordIdx) || 0));
        if (!chordMap.has(wi)) chordMap.set(wi, []);
        chordMap.get(wi).push(item.chord);
      }
    }
    const tagHtml = (list) =>
      list.map((ch) => `<span class="lyr-ch-tag" role="button" tabindex="0" data-chord="${esc(ch)}">${esc(ch)}</span>`).join('');

    if (!Array.isArray(words) || words.length < 1) {
      if (!chordMap.size) return `<span>${esc(fallbackText)}</span>`;
      const tokens = String(fallbackText || '').split(/(\s+)/);
      let wIdx = 0;
      const out = tokens.map((tok) => {
        if (!tok || /^\s+$/.test(tok)) return esc(tok);
        const list = chordMap.get(wIdx);
        wIdx++;
        if (!list) return esc(tok);
        return `<span class="lyr-cw">${tagHtml(list)}<span class="lyr-cw-txt">${esc(tok)}</span></span>`;
      });
      return `<span class="lyric-plain-chords">${out.join('')}</span>`;
    }

    if (!chordMap.size) {
      return `<span class="lyric-words">${words
        .map((w) => `<span class="lyric-word" data-s="${Math.round(w.startMs || 0)}" data-e="${Math.round(w.endMs || w.startMs || 0)}">${esc(w.text || '')}</span>`)
        .join('')}</span>`;
    }

    let wIdx = 0;
    const html = words.map((w) => {
      const txt = String(w.text || '');
      const hasWord = /\S/.test(txt);
      const list = hasWord ? chordMap.get(wIdx) : null;
      if (hasWord) wIdx++;
      const span = `<span class="lyric-word" data-s="${Math.round(w.startMs || 0)}" data-e="${Math.round(w.endMs || w.startMs || 0)}">${esc(txt)}</span>`;
      if (!list) return span;
      return `<span class="lyr-cw">${tagHtml(list)}${span}</span>`;
    }).join('');
    return `<span class="lyric-words">${html}</span>`;
  }

  function buildLyricsHtml(data, { transLines = null, mode = 'full', useRoman = true, chordOverlay = null } = {}) {
    const isFull = mode === 'full';
    const lineCls = isFull ? 'lyric-line' : 'drawer-lyric-line';
    const transCls = isFull ? 'lyric-trans' : 'drawer-lyric-trans';
    const idxAttr = isFull ? 'data-lyric-idx' : 'data-didx';
    const timeAttr = isFull ? 'data-time-ms' : 'data-ms';
    const parts = [];
    const lines = data.lines || [];

    if (chordOverlay) {
      const instNames = { guitar: 'Gitar', ukulele: 'Ukulele', piano: 'Piano' };
      const instLbl = instNames[chordOverlay.instrument] || 'Gitar';
      if (chordOverlay.loading) {
        parts.push(`<div class="lyr-ch-sticky"><div class="lyr-ch-pill"><span class="spinner lyr-ch-spin" aria-hidden="true"></span><span>Memuat chord (${esc(instLbl)})...</span></div></div>`);
      } else if (!chordOverlay.found) {
        parts.push(`<div class="lyr-ch-sticky"><div class="lyr-ch-pill lyr-ch-pill--muted">${I.guitar}<span>Chord belum tersedia</span><button type="button" class="lyr-ch-retry" data-retry-chords>Coba lagi</button></div></div>`);
      } else {
        const metaParts = [instLbl];
        if (chordOverlay.capo > 0) metaParts.push(`Capo ${chordOverlay.capo}`);
        if (chordOverlay.key) metaParts.push(`Kunci dasar: ${chordOverlay.key}`);
        if (chordOverlay.transpose) metaParts.push(`${chordOverlay.transpose > 0 ? '+' : ''}${chordOverlay.transpose}`);
        const fallbackStrip = (!chordOverlay.aligned?.matchedCount && chordOverlay.aligned?.uniqueChords?.length)
          ? `<div class="lyr-ch-fallback-strip">${chordOverlay.aligned.uniqueChords.slice(0, 10).map((c) => `<button type="button" class="lyr-ch-fb-btn" data-chord="${esc(c)}">${esc(c)}</button>`).join('')}</div>`
          : '';
        parts.push(`<div class="lyr-ch-sticky"><div class="lyr-ch-pill">${I.guitar}<span>${esc(metaParts.join(' · '))}</span></div>${fallbackStrip}</div>`);
      }
    }

    if (data.synced && lines.length && lines[0].timeMs >= 5000) {
      parts.push(`<button type="button" class="lyric-gap" data-gap-start="0" data-gap-end="${lines[0].timeMs}" aria-label="Intro instrumental"><span></span><span></span><span></span></button>`);
    }

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      if (data.synced && idx > 0) {
        const prev = lines[idx - 1];
        const prevEnd = prev.endMs && prev.endMs >= prev.timeMs ? prev.endMs : prev.timeMs + 2500;
        if (line.timeMs - prevEnd >= 6000) {
          parts.push(`<button type="button" class="lyric-gap" data-gap-start="${prevEnd}" data-gap-end="${line.timeMs}" aria-label="Jeda instrumental"><span></span><span></span><span></span></button>`);
        }
      }

      const transText = transLines?.[idx];
      const showTrans = transText && transText.toLowerCase() !== line.text.toLowerCase();
      const showRoman = useRoman && line.romanized && line.romanized.toLowerCase() !== line.text.toLowerCase();
      const hasWords = Boolean(data.wordSynced && Array.isArray(line.words) && line.words.length >= 1);
      const duetCls = line.opposite ? ' is-duet-end' : '';
      const wsCls = hasWords ? ' is-word-synced' : '';
      const lineChords = chordOverlay?.found ? chordOverlay.aligned?.lineChords?.[idx] : null;
      const chCls = lineChords && lineChords.length ? ' has-chords' : '';

      const bgHtml = line.bgText
        ? `<span class="lyric-bg-vocal">${renderWordsSpans(line.bgWords, line.bgText)}</span>`
        : '';

      parts.push(`
        <button type="button" class="${lineCls}${duetCls}${wsCls}${chCls}" ${idxAttr}="${idx}" ${timeAttr}="${line.timeMs}">
          ${renderWordsSpans(line.words, line.text, lineChords)}
          ${bgHtml}
          ${showRoman ? `<span class="lyric-roman">${esc(line.romanized)}</span>` : ''}
          ${showTrans ? `<span class="${transCls}">${esc(transText)}</span>` : ''}
        </button>`);
    }

    if (data.songwriters) {
      parts.push(`<div class="lyric-footer-credit">${esc(`Ditulis oleh ${data.songwriters}`)}</div>`);
    }
    return parts.join('');
  }

  function bindLyricsInteractions(container, data, onSeekSync) {
    const seekToMs = (ms) => {
      if (!data.synced) return;
      const sec = Math.max(0, (Number(ms) - (Number(P.lyricOffsetMs) || 0)) / 1000);
      S.pos = sec;
      if (loadedTrackId && Number.isFinite(audio.duration)) {
        audio.currentTime = Math.min(sec, audio.duration);
      }
      tick();
      onSeekSync(sec);
    };
    container.querySelectorAll('.lyric-line, .drawer-lyric-line').forEach((btn) => {
      btn.addEventListener('click', () => {
        seekToMs(btn.dataset.timeMs ?? btn.dataset.ms ?? 0);
      });
    });
    container.querySelectorAll('.lyric-gap').forEach((gapBtn) => {
      gapBtn.addEventListener('click', () => {
        seekToMs(gapBtn.dataset.gapStart || 0);
      });
    });
    container.querySelectorAll('[data-chord]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (el.dataset.chord) openChordPopover(el.dataset.chord);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          if (el.dataset.chord) openChordPopover(el.dataset.chord);
        }
      });
    });
    container.querySelector('[data-retry-chords]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      fetchCurrentTrackChords(true);
    });
  }

  function updateWordAndGapProgress(container, nowMs) {
    if (!container) return;
    const activeLine = container.querySelector('.lyric-line.is-active, .drawer-lyric-line.is-active');
    if (activeLine && activeLine.classList.contains('is-word-synced')) {
      const wordEls = activeLine.querySelectorAll('.lyric-word');
      for (let i = 0; i < wordEls.length; i++) {
        const el = wordEls[i];
        const ws = Number(el.dataset.s) || 0;
        const we = Number(el.dataset.e) || ws;
        if (nowMs < ws) {
          if (el._wp !== 0) {
            el._wp = 0;
            el.style.setProperty('--wp', '0%');
            el.style.setProperty('--wo', '0.26');
            el.classList.remove('is-word-active', 'is-word-done');
          }
        } else if (nowMs >= we || we <= ws) {
          if (el._wp !== 100) {
            el._wp = 100;
            el.style.setProperty('--wp', '100%');
            el.style.setProperty('--wo', '1');
            el.classList.remove('is-word-active');
            el.classList.add('is-word-done');
          }
        } else {
          const pct = Math.min(100, Math.max(0, ((nowMs - ws) / (we - ws)) * 100));
          const rounded = Math.round(pct * 2) / 2;
          if (el._wp !== rounded) {
            el._wp = rounded;
            el.style.setProperty('--wp', `${rounded}%`);
            el.style.setProperty('--wo', (0.26 + 0.74 * (rounded / 100)).toFixed(3));
          }
          el.classList.add('is-word-active');
          el.classList.remove('is-word-done');
        }
      }
    }
    const gaps = container.querySelectorAll('.lyric-gap');
    for (let i = 0; i < gaps.length; i++) {
      const g = gaps[i];
      const gs = Number(g.dataset.gapStart) || 0;
      const ge = Number(g.dataset.gapEnd) || 0;
      const inGap = nowMs >= gs && nowMs < ge - 120;
      g.classList.toggle('is-active', inGap);
      if (inGap && ge > gs) {
        const gp = Math.min(100, Math.max(0, ((nowMs - gs) / (ge - gs)) * 100));
        g.style.setProperty('--gp', `${gp.toFixed(1)}%`);
      }
    }
    if (container.classList.contains('has-chord-overlay')) {
      const prevTags = container.querySelectorAll('.lyr-ch-tag.is-chord-active');
      let targetTag = null;
      if (activeLine && activeLine.classList.contains('has-chords')) {
        const wraps = activeLine.querySelectorAll('.lyr-cw');
        if (activeLine.classList.contains('is-word-synced') && wraps.length) {
          for (let i = 0; i < wraps.length; i++) {
            const w = wraps[i].querySelector('.lyric-word');
            if (w && (w.classList.contains('is-word-active') || w.classList.contains('is-word-done'))) {
              targetTag = wraps[i].querySelector('.lyr-ch-tag');
            }
          }
          if (!targetTag) targetTag = wraps[0]?.querySelector('.lyr-ch-tag') || null;
        } else if (wraps.length) {
          const curIdx = Number(activeLine.dataset.lyricIdx ?? activeLine.dataset.didx ?? -1);
          const lines = F.lyrics?.lines || [];
          const startMs = lines[curIdx]?.timeMs || 0;
          const nextMs = lines[curIdx + 1]?.timeMs || (startMs + 4000);
          const span = Math.max(800, nextMs - startMs);
          const frac = Math.min(0.999, Math.max(0, (nowMs - startMs) / span));
          const pick = Math.min(wraps.length - 1, Math.floor(frac * wraps.length));
          targetTag = wraps[pick]?.querySelector('.lyr-ch-tag') || null;
        }
      }
      for (let i = 0; i < prevTags.length; i++) {
        if (prevTags[i] !== targetTag) prevTags[i].classList.remove('is-chord-active');
      }
      if (targetTag && !targetTag.classList.contains('is-chord-active')) {
        targetTag.classList.add('is-chord-active');
      }
    }
  }

  let wordSyncRafId = 0;
  function stopWordSyncLoop() {
    if (wordSyncRafId) {
      cancelAnimationFrame(wordSyncRafId);
      wordSyncRafId = 0;
    }
  }
  function wordSyncFrame() {
    wordSyncRafId = 0;
    const lyricsVisible = ((F.open && F.panel === 'lyrics') || lyrDrawerOpen) && F.lyrics?.synced;
    if (!S.playing || document.visibilityState !== 'visible' || !lyricsVisible) return;
    const nowMs = getLyricClockMs();
    if (F.open && F.panel === 'lyrics') {
      syncActiveLyricLine(nowMs);
      updateWordAndGapProgress(fullPanelBody, nowMs);
    }
    if (lyrDrawerOpen) {
      syncDrawerLyricLine(nowMs);
      updateWordAndGapProgress(lyrDrawerBody, nowMs);
    }
    wordSyncRafId = requestAnimationFrame(wordSyncFrame);
  }
  function updateWordSyncLoopState() {
    const lyricsVisible = ((F.open && F.panel === 'lyrics') || lyrDrawerOpen) && F.lyrics?.synced;
    if (S.playing && document.visibilityState === 'visible' && lyricsVisible) {
      if (!wordSyncRafId) wordSyncRafId = requestAnimationFrame(wordSyncFrame);
    } else {
      stopWordSyncLoop();
    }
  }
  document.addEventListener('visibilitychange', updateWordSyncLoopState);

  function scrollContainerToCenter(container, el, smooth = true) {
    if (!container || !el) return;
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const targetTop = container.scrollTop + (eRect.top - cRect.top) - (cRect.height / 2) + (eRect.height / 2);
    const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);
    const clamped = Math.max(0, Math.min(maxTop, targetTop));
    container.scrollTo({ top: clamped, behavior: smooth ? 'smooth' : 'auto' });
  }

  function findVisibleAnchorLine(container, lineSelector) {
    if (!container) return null;
    const active = container.querySelector(`${lineSelector}.is-active`);
    if (active && !isLineOutOfView(container, active)) return active;
    const cRect = container.getBoundingClientRect();
    const midY = cRect.top + cRect.height / 2;
    const nodes = container.querySelectorAll(lineSelector);
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const r = nodes[i].getBoundingClientRect();
      const d = Math.abs((r.top + r.height / 2) - midY);
      if (d < bestDist) {
        bestDist = d;
        best = nodes[i];
      }
    }
    return best;
  }

  function patchTranslationsInPlace(container, data, transLines, mode = 'full') {
    if (!container || !data?.lines?.length) return false;
    const lineSel = mode === 'full' ? '.lyric-line' : '.drawer-lyric-line';
    const transCls = mode === 'full' ? 'lyric-trans' : 'drawer-lyric-trans';
    const nodes = container.querySelectorAll(lineSel);
    if (nodes.length !== data.lines.length) return false;

    const anchor = findVisibleAnchorLine(container, lineSel);
    const beforeTop = anchor ? anchor.getBoundingClientRect().top : null;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const origText = data.lines[i]?.text || '';
      const tText = transLines?.[i];
      const show = Boolean(tText && tText.toLowerCase() !== origText.toLowerCase());
      let span = node.querySelector(`.${transCls}`);
      if (show) {
        if (!span) {
          span = document.createElement('span');
          span.className = reduced ? transCls : `${transCls} is-trans-enter`;
          span.textContent = tText;
          node.appendChild(span);
        } else {
          span.classList.remove('is-trans-leave');
          if (span.textContent !== tText) span.textContent = tText;
        }
      } else if (span) {
        if (reduced) {
          span.remove();
        } else {
          span.classList.remove('is-trans-enter');
          span.classList.add('is-trans-leave');
          const dead = span;
          setTimeout(() => {
            if (dead.classList.contains('is-trans-leave')) dead.remove();
          }, 210);
        }
      }
    }

    if (anchor && beforeTop !== null) {
      const afterTop = anchor.getBoundingClientRect().top;
      const delta = afterTop - beforeTop;
      if (Math.abs(delta) > 0.5) {
        if (mode === 'full') fullProgScrollUntil = Date.now() + 350;
        else drawerProgScrollUntil = Date.now() + 350;
        container.scrollTop += delta;
      }
    }
    return true;
  }

  function syncActiveLyricLine(currentMs, forceScroll = false, instantScroll = false) {
    if (!F.open || F.panel !== 'lyrics' || !F.lyrics?.synced || !F.lyrics.lines.length || F.lyrics.trackKey !== trackIdentity(cur())) return;
    const lines = F.lyrics.lines;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].timeMs <= currentMs + 180) idx = i;
      else break;
    }
    if (idx === F.activeIdx && !forceScroll) {
      updateWordAndGapProgress(fullPanelBody, currentMs);
      return;
    }
    F.activeIdx = idx;

    const nodes = fullPanelBody.querySelectorAll('.lyric-line');
    nodes.forEach((el, i) => {
      const isAct = i === idx;
      const isPast = idx >= 0 && i < idx;
      el.classList.toggle('is-active', isAct);
      el.classList.toggle('is-past', isPast);
      const dist = idx < 0 ? 1 : Math.min(3, Math.abs(i - idx));
      el.dataset.dist = String(dist);
      if (isPast && el.classList.contains('is-word-synced')) {
        el.querySelectorAll('.lyric-word').forEach((w) => {
          if (w._wp !== 100) {
            w._wp = 100;
            w.style.setProperty('--wp', '100%');
            w.style.setProperty('--wo', '1');
            w.classList.remove('is-word-active');
            w.classList.add('is-word-done');
          }
        });
      } else if (!isAct && !isPast && el.classList.contains('is-word-synced')) {
        el.querySelectorAll('.lyric-word').forEach((w) => {
          if (w._wp !== 0) {
            w._wp = 0;
            w.style.setProperty('--wp', '0%');
            w.style.setProperty('--wo', '0.26');
            w.classList.remove('is-word-active', 'is-word-done');
          }
        });
      }
    });
    updateWordAndGapProgress(fullPanelBody, currentMs);

    if (idx >= 0 && nodes[idx] && (forceScroll || !fullSyncPaused)) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      fullProgScrollUntil = Date.now() + 750;
      scrollContainerToCenter(fullPanelBody, nodes[idx], !(reduced || instantScroll));
      if (forceScroll) {
        fullSyncPaused = false;
        fullPanelBody.classList.remove('is-browsing');
        setSyncPillVisible(fullSyncBtn, false);
      }
    }
  }

  const checkFullSyncScroll = () => {
    if (!F.open || F.panel !== 'lyrics' || !F.lyrics?.synced || F.activeIdx < 0) return;
    if (Date.now() < fullProgScrollUntil) return;
    const activeNode = fullPanelBody.querySelector(`.lyric-line[data-lyric-idx="${F.activeIdx}"]`);
    const away = isLineOutOfView(fullPanelBody, activeNode);
    fullSyncPaused = away;
    fullPanelBody.classList.toggle('is-browsing', away);
    setSyncPillVisible(fullSyncBtn, away);
  };
  fullPanelBody?.addEventListener('scroll', checkFullSyncScroll, { passive: true });
  fullPanelBody?.addEventListener('wheel', () => {
    fullProgScrollUntil = 0;
  }, { passive: true });
  fullPanelBody?.addEventListener('touchmove', () => {
    fullProgScrollUntil = 0;
  }, { passive: true });
  fullSyncBtn?.addEventListener('click', () => {
    fullSyncPaused = false;
    fullPanelBody.classList.remove('is-browsing');
    setSyncPillVisible(fullSyncBtn, false);
    syncActiveLyricLine(getLyricClockMs(), true);
  });

  const openNowPlayingFromBar = (trigger) => {
    if (F.open) closeFullPlayer();
    else openFullPlayer('none', trigger);
  };
  /* ---------- Global Collapsible Mini-Pill Player + Mobile Swipe Gestures ---------- */
  const MINI_PLAYER_KEY = 'nm-player-mini-v1';
  const SWIPE_GUIDE_COUNT_KEY = 'nm-swipe-guide-count-v1';
  let swipeGuideTimer = null;

  function isMobileViewport() {
    return window.matchMedia('(max-width: 860px)').matches;
  }

  function hideSwipeGuide() {
    clearTimeout(swipeGuideTimer);
    const guide = $('#nmSwipeGuide');
    if (guide) {
      guide.classList.remove('is-visible');
      guide.setAttribute('aria-hidden', 'true');
    }
  }

  function maybeShowMobileSwipeGuide() {
    if (!isMobileViewport()) return;
    let count = 0;
    try {
      count = Number(localStorage.getItem(SWIPE_GUIDE_COUNT_KEY) || 0) + 1;
      localStorage.setItem(SWIPE_GUIDE_COUNT_KEY, String(count));
    } catch {
      count = 1;
    }
    // Show on 1st hide, 2nd hide, and occasionally every 4th hide after that
    if (count === 1 || count === 2 || count % 4 === 0) {
      const guide = $('#nmSwipeGuide');
      if (!guide) return;
      clearTimeout(swipeGuideTimer);
      guide.classList.add('is-visible');
      guide.setAttribute('aria-hidden', 'false');
      swipeGuideTimer = setTimeout(hideSwipeGuide, 3400);
    }
  }

  function setMiniPlayer(on, save = true, opts = {}) {
    const isMini = Boolean(on);
    document.body.classList.toggle('nm-player-mini', isMini);
    const dock = $('#nmMiniDock');
    const btn = $('#nmMiniToggleBtn');
    const swipeZone = $('#nmMobileSwipeZone');
    if (dock) dock.setAttribute('aria-hidden', String(!isMini));
    if (btn) btn.setAttribute('aria-pressed', String(isMini));
    if (swipeZone) swipeZone.setAttribute('aria-hidden', String(!isMini));
    if (save) {
      try { localStorage.setItem(MINI_PLAYER_KEY, isMini ? '1' : '0'); } catch {}
    }
    if (isMini && opts.showGuide) {
      maybeShowMobileSwipeGuide();
    } else if (!isMini) {
      hideSwipeGuide();
    }
  }

  try {
    if (localStorage.getItem(MINI_PLAYER_KEY) === '1') setMiniPlayer(true, false);
  } catch {}

  $('#nmMiniToggleBtn')?.addEventListener('click', () => {
    const next = !document.body.classList.contains('nm-player-mini');
    setMiniPlayer(next, true, { showGuide: next && isMobileViewport() });
  });
  let miniJustDragged = false;
  $('#nmMiniExpandBtn')?.addEventListener('click', () => setMiniPlayer(false, true));
  $('#nmMiniCoverBtn')?.addEventListener('click', () => {
    if (miniJustDragged) return;
    setMiniPlayer(false, true);
  });
  $('#nmMiniMetaBtn')?.addEventListener('click', () => {
    if (miniJustDragged) return;
    setMiniPlayer(false, true);
  });

  // Draggable Desktop Mini-Pill Dock with persisted position
  const MINI_POS_KEY = 'nm-mini-dock-pos-v1';
  const miniDockEl = $('#nmMiniDock');
  if (miniDockEl) {
    const clampDockPos = (left, top) => {
      const rect = miniDockEl.getBoundingClientRect();
      const w = rect.width || 300;
      const h = rect.height || 50;
      const pad = 12;
      return {
        left: Math.max(pad, Math.min(window.innerWidth - w - pad, left)),
        top: Math.max(pad, Math.min(window.innerHeight - h - pad, top))
      };
    };

    const applyDockPos = (pos) => {
      if (!pos || typeof pos.left !== 'number' || typeof pos.top !== 'number') return;
      const c = clampDockPos(pos.left, pos.top);
      miniDockEl.style.left = `${c.left}px`;
      miniDockEl.style.top = `${c.top}px`;
      miniDockEl.style.right = 'auto';
      miniDockEl.style.bottom = 'auto';
    };

    const resetDockPos = () => {
      miniDockEl.style.left = '';
      miniDockEl.style.top = '';
      miniDockEl.style.right = '';
      miniDockEl.style.bottom = '';
      try { localStorage.removeItem(MINI_POS_KEY); } catch {}
    };

    try {
      const savedPos = JSON.parse(localStorage.getItem(MINI_POS_KEY) || 'null');
      if (savedPos && !isMobileViewport()) applyDockPos(savedPos);
    } catch {}

    let dActive = false;
    let dPointerId = null;
    let dStartX = 0;
    let dStartY = 0;
    let dOrigLeft = 0;
    let dOrigTop = 0;
    let dMoved = false;

    miniDockEl.addEventListener('pointerdown', (e) => {
      if (isMobileViewport() || e.button !== 0) return;
      if (e.target.closest('.nm-mini-actions')) return;
      const rect = miniDockEl.getBoundingClientRect();
      dActive = true;
      dPointerId = e.pointerId;
      dStartX = e.clientX;
      dStartY = e.clientY;
      dOrigLeft = rect.left;
      dOrigTop = rect.top;
      dMoved = false;
      try { miniDockEl.setPointerCapture(e.pointerId); } catch {}
    });

    miniDockEl.addEventListener('pointermove', (e) => {
      if (!dActive || e.pointerId !== dPointerId) return;
      const dx = e.clientX - dStartX;
      const dy = e.clientY - dStartY;
      if (!dMoved && Math.hypot(dx, dy) > 6) {
        dMoved = true;
        miniDockEl.classList.add('is-dragging');
      }
      if (dMoved) {
        applyDockPos({ left: dOrigLeft + dx, top: dOrigTop + dy });
      }
    });

    const endDockDrag = (e) => {
      if (!dActive || (dPointerId !== null && e.pointerId !== dPointerId)) return;
      dActive = false;
      try { miniDockEl.releasePointerCapture(e.pointerId); } catch {}
      miniDockEl.classList.remove('is-dragging');
      if (dMoved) {
        miniJustDragged = true;
        setTimeout(() => { miniJustDragged = false; }, 160);
        const rect = miniDockEl.getBoundingClientRect();
        try { localStorage.setItem(MINI_POS_KEY, JSON.stringify({ left: Math.round(rect.left), top: Math.round(rect.top) })); } catch {}
      }
      dPointerId = null;
      dMoved = false;
    };

    miniDockEl.addEventListener('pointerup', endDockDrag);
    miniDockEl.addEventListener('pointercancel', endDockDrag);
    miniDockEl.addEventListener('dblclick', (e) => {
      if (e.target.closest('.nm-mini-actions')) return;
      resetDockPos();
      toast('Posisi mini player direset.');
    });

    window.addEventListener('resize', () => {
      if (isMobileViewport()) return;
      if (miniDockEl.style.left && miniDockEl.style.top) {
        applyDockPos({ left: parseFloat(miniDockEl.style.left), top: parseFloat(miniDockEl.style.top) });
      }
    });
  }
  $('#nmMiniPP')?.addEventListener('click', () => $('#nmPP')?.click());
  $('#nmMiniNext')?.addEventListener('click', () => $('#nmNext')?.click());
  $('#nmMobileSwipeZone')?.addEventListener('click', () => setMiniPlayer(false, true));
  $('#nmSwipeGuide')?.addEventListener('click', () => setMiniPlayer(false, true));
  $('#nmDesktopRevealBtn')?.addEventListener('click', () => setMiniPlayer(false, true));

  // Docked /teman Sidebar Player hide/show state & delegated controls
  const SIDE_PLAYER_HIDDEN_KEY = 'nm-side-player-hidden-v1';
  function setSidePlayerHidden(hidden, save = true) {
    document.body.classList.toggle('nm-side-player-hidden', Boolean(hidden));
    if (save) {
      try { localStorage.setItem(SIDE_PLAYER_HIDDEN_KEY, hidden ? '1' : '0'); } catch {}
    }
  }
  try {
    if (localStorage.getItem(SIDE_PLAYER_HIDDEN_KEY) === '1') setSidePlayerHidden(true, false);
  } catch {}

  document.addEventListener('click', (e) => {
    if (e.target.closest('#frSpPP')) { $('#nmPP')?.click(); return; }
    if (e.target.closest('#frSpNext')) { $('#nmNext')?.click(); return; }
    if (e.target.closest('#frSpExpand, #frSpArtBtn, #frSpMetaBtn')) { setMiniPlayer(false, true); return; }
    if (e.target.closest('#frSpHide')) { setSidePlayerHidden(true, true); return; }
    if (e.target.closest('#frSidePlayerReveal')) { setSidePlayerHidden(false, true); return; }
  });

  // Mobile Touch Gesture 1: Swipe DOWN on #nmPlayer to minimize/hide
  const playerSwipeEl = $('#nmPlayer');
  if (playerSwipeEl) {
    let pStartX = 0;
    let pStartY = 0;
    let pDragging = false;
    let pLastDy = 0;

    playerSwipeEl.addEventListener('touchstart', (e) => {
      if (!isMobileViewport() || document.body.classList.contains('nm-player-mini') || F.open) return;
      if (e.touches.length !== 1) return;
      if (e.target.closest('input[type="range"]')) return;
      pStartX = e.touches[0].clientX;
      pStartY = e.touches[0].clientY;
      pDragging = true;
      pLastDy = 0;
    }, { passive: true });

    playerSwipeEl.addEventListener('touchmove', (e) => {
      if (!pDragging || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - pStartX;
      const dy = e.touches[0].clientY - pStartY;
      if (dy > 10 && dy > Math.abs(dx) * 1.15) {
        pLastDy = dy;
        playerSwipeEl.classList.add('is-swiping');
        playerSwipeEl.style.transform = `translateY(${Math.min(dy, 110)}px)`;
      } else if (dy < 0) {
        pLastDy = 0;
        playerSwipeEl.style.transform = '';
      }
    }, { passive: true });

    const endPlayerSwipe = () => {
      if (!pDragging) return;
      pDragging = false;
      playerSwipeEl.classList.remove('is-swiping');
      playerSwipeEl.style.transform = '';
      if (pLastDy >= 42) {
        setMiniPlayer(true, true, { showGuide: true });
      }
      pLastDy = 0;
    };
    playerSwipeEl.addEventListener('touchend', endPlayerSwipe, { passive: true });
    playerSwipeEl.addEventListener('touchcancel', endPlayerSwipe, { passive: true });
  }

  // Mobile Touch Gesture 2: Swipe UP from bottom edge (or grab bar) to restore #nmPlayer
  {
    let uStartX = 0;
    let uStartY = 0;
    let uTracking = false;

    document.addEventListener('touchstart', (e) => {
      if (!isMobileViewport() || !document.body.classList.contains('nm-player-mini') || F.open) return;
      if (e.touches.length !== 1) return;
      const y = e.touches[0].clientY;
      const fromBottomEdge = y >= window.innerHeight - 52;
      const onZone = Boolean(e.target.closest('#nmMobileSwipeZone, #nmSwipeGuide'));
      if (fromBottomEdge || onZone) {
        uStartX = e.touches[0].clientX;
        uStartY = y;
        uTracking = true;
      }
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (!uTracking || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - uStartX;
      const dy = e.touches[0].clientY - uStartY;
      if (dy <= -34 && Math.abs(dy) > Math.abs(dx) * 1.15) {
        uTracking = false;
        setMiniPlayer(false, true);
      }
    }, { passive: true });

    document.addEventListener('touchend', () => { uTracking = false; }, { passive: true });
    document.addEventListener('touchcancel', () => { uTracking = false; }, { passive: true });
  }

  $('#nmPlayerCoverWrap')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openNowPlayingFromBar(e.currentTarget);
  });
  $('#nmArtist')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openNowPlayingFromBar(e.currentTarget);
  });
  $('#nmPlayer .player-now')?.addEventListener('click', (e) => {
    if (e.target.closest('button:not(#nmPlayerCoverWrap), input')) return;
    openNowPlayingFromBar(e.currentTarget);
  });

  /* ---------- Right-Click Context Menu, Credits & Embed Studio ---------- */
  const ctxMenu = $('#nmContextMenu');
  const creditsDialog = $('#nmCreditsDialog');
  const embedDialog = $('#nmEmbedDialog');
  let embedTrack = null;

  function closeContextMenu() {
    if (!ctxMenu || ctxMenu.hidden) return;
    ctxMenu.hidden = true;
    ctxMenu.innerHTML = '';
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#nmContextMenu')) closeContextMenu();
  });
  window.addEventListener('scroll', closeContextMenu, true);

  function findQueueIndex(track) {
    return S.queue.findIndex((q) => (q.id && track.id ? q.id === track.id : q.t === track.t));
  }

  function parseCreditsFromDescription(desc = '') {
    const lines = String(desc).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const composition = [];
    const production = [];
    const sources = [];
    let released = '';

    for (const line of lines) {
      if (/^Provided to YouTube by\s+/i.test(line)) {
        sources.push(line.replace(/^Provided to YouTube by\s+/i, '').trim());
        continue;
      }
      if (/^℗|^©/.test(line)) {
        sources.push(line);
        continue;
      }
      if (/^Released on:/i.test(line)) {
        released = line.replace(/^Released on:/i, '').trim();
        continue;
      }
      const m = line.match(/^([^:]{2,64}):\s+(.+)$/);
      if (!m) continue;
      const role = m[1].trim();
      const name = m[2].trim();
      if (/auto-generated|http|www\./i.test(line)) continue;
      if (/composer|lyricist|writer|author/i.test(role)) {
        composition.push({ name, role });
      } else if (/producer|engineer|mix|master|vocal|guitar|drum|bass|piano|synth|program|perform/i.test(role)) {
        production.push({ name, role });
      }
    }
    return { composition, production, sources, released };
  }

  async function openCreditsModal(track, trigger) {
    $('#nmCreditsTrack').textContent = track.t;
    const body = $('#nmCreditsBody');
    body.innerHTML = `<div class="loading-banner visible"><span class="spinner"></span><span>Memuat credits lagu...</span></div>`;
    openDialog(creditsDialog, trigger);

    let song = null;
    if (track.id && window.NM_API) {
      try {
        const res = await NM_API.song(track.id, false);
        song = res.song || null;
      } catch (e) {}
    }

    const parsed = parseCreditsFromDescription(song?.description || '');
    const mainArtist = song?.artists?.[0]?.name || track.a.split(',')[0].trim();
    const artistKey = song?.artists?.[0]?.id || track.artistId || mainArtist;
    const isFollowing = NM.isFollowing(artistKey);

    const compHtml = parsed.composition.length
      ? `<div>
          <h3 class="credits-group-title">Composition &amp; Lyrics</h3>
          ${parsed.composition.map((c) => `<div class="credits-person"><div class="credits-name">${esc(c.name)}</div><div class="credits-role">${esc(c.role)}</div></div>`).join('')}
        </div>`
      : '';

    const prodHtml = parsed.production.length
      ? `<div>
          <h3 class="credits-group-title">Production &amp; Credits</h3>
          ${parsed.production.slice(0, 12).map((c) => `<div class="credits-person"><div class="credits-name">${esc(c.name)}</div><div class="credits-role">${esc(c.role)}</div></div>`).join('')}
        </div>`
      : '';

    const srcHtml = (parsed.sources.length || parsed.released)
      ? `<div>
          <h3 class="credits-group-title">Sources</h3>
          ${parsed.sources.map((s) => `<div class="credits-role">${esc(s)}</div>`).join('')}
          ${parsed.released ? `<div class="credits-role">Dirilis: ${esc(parsed.released)}</div>` : ''}
        </div>`
      : '';

    const noExtra = !compHtml && !prodHtml && !srcHtml
      ? `<p class="credits-role">Detail komposer &amp; produser tidak dicantumkan oleh penerbit untuk lagu ini.</p>`
      : '';

    body.innerHTML = `
      <div>
        <h3 class="credits-group-title">Artist</h3>
        <div class="credits-artist-row">
          <div>
            <div class="credits-name">${esc(mainArtist)}</div>
            <div class="credits-role">Main Artist</div>
          </div>
          <button type="button" class="btn btn-secondary" id="nmCreditsFollow" aria-pressed="${isFollowing}">${isFollowing ? 'Mengikuti' : 'Ikuti'}</button>
        </div>
      </div>
      ${compHtml}${prodHtml}${srcHtml}${noExtra}`;

    const fBtn = $('#nmCreditsFollow');
    fBtn?.addEventListener('click', () => {
      const next = !NM.isFollowing(artistKey);
      NM.setFollowing(artistKey, next);
      fBtn.setAttribute('aria-pressed', String(next));
      fBtn.textContent = next ? 'Mengikuti' : 'Ikuti';
    });
  }

  function updateEmbedStudio() {
    if (!embedTrack) return;
    const bg = $('#nmEmbedColor').value || '#5c5400';
    const h = Number($('#nmEmbedSize')?.value) || 352;
    const u = new URL('/embed', window.location.origin);
    if (embedTrack.id) u.searchParams.set('id', embedTrack.id);
    u.searchParams.set('title', embedTrack.t);
    u.searchParams.set('artist', embedTrack.a);
    if (embedTrack.img) u.searchParams.set('img', embedTrack.img);
    if (embedTrack.d) u.searchParams.set('dur', String(embedTrack.d));
    u.searchParams.set('bg', bg);
    u.searchParams.set('lang', P.transLang || 'id');

    const src = u.toString();
    const frame = $('#nmEmbedFrame');
    frame.style.height = h + 'px';
    frame.height = h;
    frame.src = src;
    $('#nmEmbedCode').value = `<iframe src="${src}" width="100%" height="${h}" frameborder="0" allow="autoplay; encrypted-media" style="border-radius:10px;overflow:hidden"></iframe>`;
  }

  function openEmbedStudio(track, trigger) {
    embedTrack = track;
    $('#nmEmbedTitle').textContent = 'Embed track';
    $('#nmEmbedShowCode').checked = false;
    $('#nmEmbedCode').hidden = true;
    updateEmbedStudio();
    openDialog(embedDialog, trigger);
  }

  $('#nmEmbedSwatches')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-bg]');
    if (!btn) return;
    $('#nmEmbedSwatches').querySelectorAll('.swatch-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    $('#nmEmbedColor').value = btn.dataset.bg;
    updateEmbedStudio();
  });
  $('#nmEmbedColor')?.addEventListener('input', updateEmbedStudio);
  $('#nmEmbedSize')?.addEventListener('change', updateEmbedStudio);
  $('#nmEmbedShowCode')?.addEventListener('change', (e) => {
    $('#nmEmbedCode').hidden = !e.target.checked;
  });
  $('#nmEmbedCopyBtn')?.addEventListener('click', async () => {
    const code = $('#nmEmbedCode').value;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(code);
      $('#nmEmbedCopyBtn').textContent = 'Tersalin';
      announce('Kode embed berhasil disalin.');
      setTimeout(() => {
        $('#nmEmbedCopyBtn').textContent = 'Salin';
      }, 2000);
    } catch (e) {}
  });

  function openTrackContextMenu(e, track) {
    e.preventDefault();
    const currentPlId = page === 'playlist' ? new URLSearchParams(location.search).get('id') : '';
    const isEditablePlaylist = Boolean(page === 'playlist' && currentPlId && currentPlId !== 'liked' && (S.playlists || []).some((p) => p.id === currentPlId));
    const isLiked = Boolean(S.liked[track.t]);
    const qIdx = findQueueIndex(track);
    const inQueue = qIdx !== -1;
    const playlists = S.playlists || [];

    const plSubHtml = `
      <button type="button" class="ctx-btn ctx-btn--accent" data-ctx="new-playlist">
        <span class="ctx-btn-left">${I.plus}<span>Buat playlist baru...</span></span>
      </button>
      ${playlists.length ? '<div class="ctx-sep" role="separator"></div>' + playlists.map((pl) => `<button type="button" class="ctx-btn" data-ctx-addpl="${esc(pl.id)}">${esc(pl.name)}</button>`).join('') : ''}`;

    ctxMenu.innerHTML = `
      <div class="ctx-item-wrap">
        <button type="button" class="ctx-btn" data-ctx-toggle-sub>
          <span class="ctx-btn-left">${I.plus}<span>Tambahkan ke playlist</span></span>${I.chevRight}
        </button>
        <div class="ctx-sub">${plSubHtml}</div>
      </div>
      ${isEditablePlaylist ? `<button type="button" class="ctx-btn ctx-btn--danger" data-ctx="rm-playlist"><span class="ctx-btn-left">${I.trash}<span>Hapus dari playlist</span></span></button>` : ''}
      <button type="button" class="ctx-btn" data-ctx="toggle-like">
        <span class="ctx-btn-left">${I.heart}<span>${isLiked ? 'Hapus dari Lagu Disukai' : 'Tambahkan ke Lagu Disukai'}</span></span>
      </button>
      <button type="button" class="ctx-btn" data-ctx="toggle-queue">
        <span class="ctx-btn-left">${I.queue}<span>${inQueue ? 'Hapus dari antrean' : 'Tambahkan ke antrean'}</span></span>
      </button>

      <div class="ctx-sep" role="separator"></div>

      <button type="button" class="ctx-btn" data-ctx="go-artist">
        <span class="ctx-btn-left">${I.artist}<span>Pergi ke artis</span></span>
      </button>
      <button type="button" class="ctx-btn" data-ctx="go-album">
        <span class="ctx-btn-left">${I.disc}<span>Pergi ke album</span></span>
      </button>
      <button type="button" class="ctx-btn" data-ctx="credits">
        <span class="ctx-btn-left">${I.info}<span>Lihat credits</span></span>
      </button>

      <div class="ctx-sep" role="separator"></div>

      <div class="ctx-item-wrap">
        <button type="button" class="ctx-btn" data-ctx-toggle-sub>
          <span class="ctx-btn-left">${I.share}<span>Bagikan</span></span>${I.chevRight}
        </button>
        <div class="ctx-sub">
          <button type="button" class="ctx-btn" data-ctx="copy-link"><span class="ctx-btn-left">${I.link}<span>Salin link ke lagu</span></span></button>
          <button type="button" class="ctx-btn" data-ctx="embed"><span class="ctx-btn-left">${I.code}<span>Embed track</span></span></button>
        </div>
      </div>
    `;

    ctxMenu.hidden = false;
    ctxMenu.classList.remove('flip-left');
    const mw = ctxMenu.offsetWidth || 250;
    const mh = ctxMenu.offsetHeight || 340;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(8, Math.min(e.clientX, vw - mw - 12));
    const top = Math.max(8, Math.min(e.clientY, vh - mh - 12));
    ctxMenu.style.left = left + 'px';
    ctxMenu.style.top = top + 'px';
    if (left + mw + 220 > vw) ctxMenu.classList.add('flip-left');

    ctxMenu.querySelectorAll('[data-ctx-toggle-sub]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        btn.closest('.ctx-item-wrap')?.classList.toggle('sub-open');
      });
    });

    ctxMenu.querySelectorAll('[data-ctx-addpl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!requireLogin('menambahkan lagu ke playlist', btn)) {
          closeContextMenu();
          return;
        }
        const targetPl = S.playlists.find((p) => p.id === btn.dataset.ctxAddpl);
        if (targetPl) {
          targetPl.tracks = targetPl.tracks || [];
          targetPl.tracks.push({ id: track.id || '', t: track.t, a: track.a, artistId: track.artistId || '', al: track.al || '', d: track.d || 0, img: track.img || '' });
          saveStoredPlaylists(S.playlists);
          renderPlaylists();
          announce(`"${track.t}" ditambahkan ke ${targetPl.name}.`, true);
          document.dispatchEvent(new CustomEvent('nm:playlist-updated'));
        }
        closeContextMenu();
      });
    });

    ctxMenu.querySelectorAll('[data-ctx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const action = btn.dataset.ctx;
        closeContextMenu();

        if (action === 'new-playlist') {
          if (!requireLogin('membuat playlist baru')) return;
          openCreatePlaylistWithTracks({
            defaultName: '',
            desc: 'Playlist buatan kamu',
            tracks: [{ id: track.id || '', t: track.t, a: track.a, artistId: track.artistId || '', al: track.al || '', d: track.d || 0, img: track.img || '' }],
            stayOnPage: true
          });
        } else if (action === 'rm-playlist' && isEditablePlaylist) {
          const targetPl = S.playlists.find((p) => p.id === currentPlId);
          if (targetPl && Array.isArray(targetPl.tracks)) {
            const idx = targetPl.tracks.findIndex((x) => (typeof x === 'string' ? x === track.t : (x.id && track.id ? x.id === track.id : x.t === track.t)));
            if (idx !== -1) {
              targetPl.tracks.splice(idx, 1);
              saveStoredPlaylists(S.playlists);
              renderPlaylists();
              document.dispatchEvent(new CustomEvent('nm:playlist-updated'));
              announce(`"${track.t}" dihapus dari ${targetPl.name}.`, true);
            }
          }
        } else if (action === 'toggle-like') {
          NM.toggleLike(track.t, null, track);
        } else if (action === 'toggle-queue') {
          const idx = findQueueIndex(track);
          if (idx !== -1) {
            if (idx === S.i) {
              S.queue.splice(idx, 1);
              if (S.i >= S.queue.length) S.i = S.queue.length - 1;
            } else {
              S.queue.splice(idx, 1);
              if (idx < S.i) S.i -= 1;
            }
            save();
            renderQueueDrawer();
            announce(`"${track.t}" dihapus dari antrean.`, true);
          } else {
            S.queue.push({ ...track });
            if (S.i < 0) S.i = 0;
            save();
            renderQueueDrawer();
            announce(`"${track.t}" ditambahkan ke antrean.`, true);
          }
        } else if (action === 'go-artist') {
          let artId = track.artistId || '';
          if (!artId && track.id && window.NM_API) {
            try {
              const res = await NM_API.song(track.id, false);
              artId = res.song?.artists?.[0]?.id || '';
            } catch (err) {}
          }
          softNavigate(artistHref(artId));
        } else if (action === 'go-album') {
          let alId = track.albumId || '';
          let alName = track.al || track.t;
          if (!alId && track.id && window.NM_API) {
            try {
              const res = await NM_API.song(track.id, false);
              alId = res.song?.album?.id || '';
              alName = res.song?.album?.name || alName;
            } catch (err) {}
          }
          if (alId) {
            NM.openRemoteCollection('album', alId, alName);
          } else {
            announce('Album tidak tersedia untuk lagu ini.');
          }
        } else if (action === 'credits') {
          openCreditsModal(track);
        } else if (action === 'copy-link') {
          const link = track.id
            ? `${window.location.origin}/?play=${encodeURIComponent(track.id)}`
            : window.location.href;
          try {
            if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(link);
            announce('Link lagu disalin ke clipboard.', true);
          } catch (err) {}
        } else if (action === 'embed') {
          openEmbedStudio(track);
        }
      });
    });
  }

  /* ---------- Right-Side Queue Drawer (Memutar dari / Selanjutnya dari + Swipe Delete) ---------- */
  const queueDrawer = $('#nmQueueDrawer');
  const queueBtn = $('#nmQueueBtn');
  const queueSourceEl = $('#nmQueueSource');
  const queueClearBtn = $('#nmQueueClear');
  const queueBody = $('#nmQueueBody');
  let queueReturnFocus = null;

  /* ---------- Right-Side Lyrics Drawer (Mic button beside Queue) ---------- */
  const lyricsDrawer = $('#nmLyricsDrawer');
  const micBtn = $('#nmMicBtn');
  const lyrDrawerTitle = $('#nmLyrDrawerTitle');
  const lyrDrawerBody = $('#nmLyrDrawerBody');
  const lyrDrawerTrans = $('#nmLyrDrawerTrans');
  const lyrDrawerChord = $('#nmLyrDrawerChord');
  const lyrCardToggle = $('#nmLyrCardToggle');
  const lyrHeroCard = $('#nmLyrHeroCard');
  const lyrHeroArt = $('#nmLyrHeroArt');
  const lyrHeroTitle = $('#nmLyrHeroTitle');
  const lyrHeroArtist = $('#nmLyrHeroArtist');
  const lyrHeroLike = $('#nmLyrHeroLike');
  let lyrDrawerOpen = false;
  let lyrDrawerTransOn = false;
  let lyrDrawerChordOn = false;
  let lyrHeroVisible = true;
  let lyrDrawerActiveIdx = -1;
  let lyrDrawerReturnFocus = null;

  function syncRightPanelLayout() {
    const anyOpen = Boolean(
      lyricsDrawer?.classList.contains('open') || queueDrawer?.classList.contains('open')
    );
    document.body.classList.toggle('right-panel-open', anyOpen);
  }

  /* Drag-to-resize for right drawers (#nmLyricsDrawer & #nmQueueDrawer) */
  (function initDrawerResize() {
    try {
      const savedW = Number(localStorage.getItem('nm-drawer-w') || 0);
      if (savedW >= 320 && savedW <= 680) {
        document.documentElement.style.setProperty('--drawer-w', `${savedW}px`);
      }
    } catch (e) {}

    document.querySelectorAll('[data-resize-drawer]').forEach((handle) => {
      const drawer = handle.closest('.queue-drawer');
      if (!drawer) return;
      handle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        drawer.classList.add('is-resizing');
        document.body.classList.add('is-resizing-drawer');
        const onMove = (ev) => {
          const w = Math.max(320, Math.min(680, Math.round(window.innerWidth - ev.clientX)));
          document.documentElement.style.setProperty('--drawer-w', `${w}px`);
        };
        const onUp = () => {
          drawer.classList.remove('is-resizing');
          document.body.classList.remove('is-resizing-drawer');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          const finalW = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--drawer-w'), 10);
          if (finalW >= 320 && finalW <= 680) {
            try {
              localStorage.setItem('nm-drawer-w', String(finalW));
            } catch (err) {}
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });
  })();

  function syncLyricsHeroCard() {
    const t = cur();
    if (!lyrHeroCard) return;
    lyrHeroCard.hidden = !lyrHeroVisible || !t;
    if (lyrCardToggle) {
      lyrCardToggle.setAttribute('aria-pressed', String(!lyrHeroVisible));
      lyrCardToggle.setAttribute('aria-label', lyrHeroVisible ? 'Lirik penuh' : 'Kecilkan lirik');
      lyrCardToggle.title = lyrHeroVisible ? 'Lirik penuh' : 'Kecilkan lirik';
      lyrCardToggle.innerHTML = lyrHeroVisible
        ? I.expand
        : '<svg aria-hidden="true" viewBox="0 0 24 24"><path class="s" d="M4 14h6v6M20 10h-6V4M10 14l-7 7M14 10l7-7"/></svg>';
    }
    if (!t) return;
    lyrHeroTitle.textContent = t.t;
    lyrHeroArtist.textContent = t.a || 'NeyhraMusic';
    const hd = t.img && window.NM_API ? NM_API.hdThumb(t.img, 544) : t.img || '';
    lyrHeroArt.innerHTML = hd ? `<img src="${esc(hd)}" alt="${esc(t.t)}" referrerpolicy="no-referrer">` : I.note;
    lyrHeroLike.setAttribute('aria-pressed', String(Boolean(S.liked[t.t])));
  }

  lyrCardToggle?.addEventListener('click', () => {
    lyrHeroVisible = !lyrHeroVisible;
    syncLyricsHeroCard();
  });

  lyrHeroLike?.addEventListener('click', (e) => {
    const t = cur();
    if (t) {
      NM.toggleLike(t.t, e.currentTarget, t);
      syncLyricsHeroCard();
    }
  });

  function openLyricsDrawer(trigger) {
    closeQueueDrawer();
    lyrDrawerReturnFocus = trigger || document.activeElement;
    lyrDrawerOpen = true;
    lyricsDrawer.classList.add('open');
    lyricsDrawer.setAttribute('aria-hidden', 'false');
    micBtn.setAttribute('aria-pressed', 'true');
    micBtn.setAttribute('aria-expanded', 'true');
    syncRightPanelLayout();
    loadLyricsDrawer();
  }

  function closeLyricsDrawer() {
    if (!lyrDrawerOpen) return;
    lyrDrawerOpen = false;
    stopWordSyncLoop();
    stopChordAutoScroll();
    lyricsDrawer.classList.remove('open');
    lyricsDrawer.setAttribute('aria-hidden', 'true');
    micBtn.setAttribute('aria-pressed', 'false');
    micBtn.setAttribute('aria-expanded', 'false');
    syncRightPanelLayout();
    if (lyrDrawerReturnFocus && typeof lyrDrawerReturnFocus.focus === 'function') {
      lyrDrawerReturnFocus.focus();
    }
    lyrDrawerReturnFocus = null;
  }

  async function loadLyricsDrawer(forceRetry = false) {
    syncLyricsHeroCard();
    const t = cur();
    if (!t) {
      lyrDrawerTitle.textContent = 'Lirik';
      lyrDrawerBody.innerHTML = `<div class="state-box"><div class="state-title">Belum ada lagu diputar</div><p class="state-desc">Putar lagu terlebih dahulu untuk menampilkan lirik di panel kanan.</p></div>`;
      return;
    }
    lyrDrawerTitle.textContent = t.t;
    return fetchCurrentTrackLyrics(forceRetry);
  }

  function renderLyricsDrawer() {
    if (!lyrDrawerOpen) return;
    const curKey = trackIdentity(cur());
    if (F.loading && F.trackKey === curKey) {
      showLyricsLoadingUI();
      return;
    }
    const data = F.lyrics;
    if (!data || data.trackKey !== curKey) {
      showLyricsLoadingUI();
      return;
    }
    if (data.error) {
      drawerSyncPaused = false;
      setSyncPillVisible(lyrDrawerSyncBtn, false);
      const dErrSig = `derr|${curKey}|${data.error}`;
      if (lastDrawerRenderSig === dErrSig && lyrDrawerBody.childElementCount > 0) return;
      lastDrawerRenderSig = dErrSig;
      lyrDrawerBody.innerHTML = `
        <div class="state-box state-box--error" role="alert">
          <div class="state-title">Gagal memuat lirik</div>
          <p class="state-desc">${esc(data.error)}</p>
          <button type="button" class="btn-secondary" data-retry-drawer-lyrics style="margin-top:0.75rem">Coba lagi</button>
        </div>`;
      lyrDrawerBody.querySelector('[data-retry-drawer-lyrics]')?.addEventListener('click', () => loadLyricsDrawer(true));
      return;
    }
    if (!data.lines?.length) {
      drawerSyncPaused = false;
      setSyncPillVisible(lyrDrawerSyncBtn, false);
      const dEmptySig = `dempty|${curKey}`;
      if (lastDrawerRenderSig === dEmptySig && lyrDrawerBody.childElementCount > 0) return;
      lastDrawerRenderSig = dEmptySig;
      lyrDrawerBody.innerHTML = `
        <div class="state-box">
          <div class="state-title">Lirik belum tersedia</div>
          <p class="state-desc">Lirik tidak ditemukan untuk lagu ini.</p>
          <button type="button" class="btn-secondary" data-retry-drawer-lyrics style="margin-top:0.75rem">Muat ulang lirik</button>
        </div>`;
      lyrDrawerBody.querySelector('[data-retry-drawer-lyrics]')?.addEventListener('click', () => loadLyricsDrawer(true));
      return;
    }
    const lang = P.transLang || 'id';
    const tKey = `${F.trackKey}|${lang}`;
    const trans = lyrDrawerTransOn ? F.transCache[tKey]?.translations : null;
    const useRoman = P.lyricRomanize !== false;
    const animMode = P.lyricAnim || 'wipe';
    const dChordKey = P.chordsEnabled && lyrDrawerChordOn ? `${P.chordInstrument || 'guitar'}:${P.chordTranspose || 0}:${F.chordLoading ? 'L' : (F.chordData?.content ? 'Y' : 'N')}` : 'off';
    const baseDSig = `dlyr|${curKey}|${data.provider || ''}|${data.wordSynced ? 1 : 0}|${data.lines.length}|${data.synced ? 1 : 0}|${useRoman ? 1 : 0}|${animMode}|ch:${dChordKey}`;
    const dTransSig = `${lyrDrawerTransOn ? lang : 'off'}|${trans ? trans.length : 0}`;
    const dSig = `${baseDSig}|tr:${dTransSig}`;
    lyrDrawerBody.dataset.lyricAnim = animMode;
    if (lastDrawerRenderSig === dSig && lyrDrawerBody.childElementCount > 0) {
      updateWordSyncLoopState();
      return;
    }
    if (lastDrawerRenderSig.startsWith(`${baseDSig}|tr:`) && lyrDrawerBody.childElementCount > 0) {
      if (patchTranslationsInPlace(lyrDrawerBody, data, trans || null, 'drawer')) {
        lastDrawerRenderSig = dSig;
        updateWordSyncLoopState();
        return;
      }
    }
    const sameTrackD = lastDrawerRenderSig.startsWith(`dlyr|${curKey}|`) && lyrDrawerBody.childElementCount > 0;
    const prevDScroll = lyrDrawerBody.scrollTop;
    lastDrawerRenderSig = dSig;
    const dChordOverlay = getChordOverlayForLyrics(data, lyrDrawerChordOn);
    lyrDrawerBody.classList.toggle('has-chord-overlay', Boolean(dChordOverlay));
    lyrDrawerBody.innerHTML = buildLyricsHtml(data, {
      transLines: trans || null,
      mode: 'drawer',
      useRoman,
      chordOverlay: dChordOverlay
    });
    bindLyricsInteractions(lyrDrawerBody, data, (sec) => {
      syncDrawerLyricLine(getLyricClockMs(sec), true);
    });
    lyrDrawerActiveIdx = -1;
    if (data.synced) {
      if (sameTrackD && drawerSyncPaused) {
        lyrDrawerBody.scrollTop = prevDScroll;
        syncDrawerLyricLine(getLyricClockMs(), false);
      } else {
        syncDrawerLyricLine(getLyricClockMs(), true, sameTrackD);
      }
    } else if (sameTrackD) {
      lyrDrawerBody.scrollTop = prevDScroll;
    }
    updateWordSyncLoopState();
  }

  function syncDrawerLyricLine(ms, forceScroll = false, instantScroll = false) {
    if (!lyrDrawerOpen || !F.lyrics?.synced || !F.lyrics.lines.length || F.lyrics.trackKey !== trackIdentity(cur())) return;
    const lines = F.lyrics.lines;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].timeMs <= ms + 180) idx = i;
      else break;
    }
    if (idx === lyrDrawerActiveIdx && !forceScroll) {
      updateWordAndGapProgress(lyrDrawerBody, ms);
      return;
    }
    lyrDrawerActiveIdx = idx;
    const nodes = lyrDrawerBody.querySelectorAll('.drawer-lyric-line');
    nodes.forEach((n, i) => {
      const isAct = i === idx;
      const isPast = idx >= 0 && i < idx;
      n.classList.toggle('is-active', isAct);
      n.classList.toggle('is-past', isPast);
      if (isPast && n.classList.contains('is-word-synced')) {
        n.querySelectorAll('.lyric-word').forEach((w) => {
          if (w._wp !== 100) {
            w._wp = 100;
            w.style.setProperty('--wp', '100%');
            w.style.setProperty('--wo', '1');
            w.classList.remove('is-word-active');
            w.classList.add('is-word-done');
          }
        });
      } else if (!isAct && !isPast && n.classList.contains('is-word-synced')) {
        n.querySelectorAll('.lyric-word').forEach((w) => {
          if (w._wp !== 0) {
            w._wp = 0;
            w.style.setProperty('--wp', '0%');
            w.style.setProperty('--wo', '0.26');
            w.classList.remove('is-word-active', 'is-word-done');
          }
        });
      }
    });
    updateWordAndGapProgress(lyrDrawerBody, ms);
    if (idx >= 0 && nodes[idx] && (forceScroll || !drawerSyncPaused)) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      drawerProgScrollUntil = Date.now() + 750;
      scrollContainerToCenter(lyrDrawerBody, nodes[idx], !(reduced || instantScroll));
      if (forceScroll) {
        drawerSyncPaused = false;
        setSyncPillVisible(lyrDrawerSyncBtn, false);
      }
    }
  }

  const checkDrawerSyncScroll = () => {
    if (!lyrDrawerOpen || !F.lyrics?.synced || lyrDrawerActiveIdx < 0) return;
    if (Date.now() < drawerProgScrollUntil) return;
    const activeNode = lyrDrawerBody.querySelector(`.drawer-lyric-line[data-didx="${lyrDrawerActiveIdx}"]`);
    const away = isLineOutOfView(lyrDrawerBody, activeNode);
    drawerSyncPaused = away;
    setSyncPillVisible(lyrDrawerSyncBtn, away);
  };
  lyrDrawerBody?.addEventListener('scroll', checkDrawerSyncScroll, { passive: true });
  lyrDrawerBody?.addEventListener('wheel', () => {
    drawerProgScrollUntil = 0;
  }, { passive: true });
  lyrDrawerBody?.addEventListener('touchmove', () => {
    drawerProgScrollUntil = 0;
  }, { passive: true });
  lyrDrawerSyncBtn?.addEventListener('click', () => {
    drawerSyncPaused = false;
    setSyncPillVisible(lyrDrawerSyncBtn, false);
    syncDrawerLyricLine(getLyricClockMs(), true);
  });

  const warmActiveLyricsOnIntent = () => {
    const t = cur();
    if (t) preloadLyricsForTrack(t, { hydrateActive: true });
  };
  micBtn?.addEventListener('pointerenter', warmActiveLyricsOnIntent, { passive: true });
  micBtn?.addEventListener('touchstart', warmActiveLyricsOnIntent, { passive: true });
  $('#nmFullTabLyrics')?.addEventListener('pointerenter', warmActiveLyricsOnIntent, { passive: true });
  $('#nmFullTabLyrics')?.addEventListener('touchstart', warmActiveLyricsOnIntent, { passive: true });
  micBtn?.addEventListener('click', (e) => {
    if (lyrDrawerOpen) closeLyricsDrawer();
    else openLyricsDrawer(e.currentTarget);
  });
  $('#nmLyrDrawerClose')?.addEventListener('click', closeLyricsDrawer);
  lyrDrawerChord?.addEventListener('click', () => {
    if (!P.chordsEnabled) return;
    lyrDrawerChordOn = !lyrDrawerChordOn;
    if (!lyrDrawerChordOn) stopChordAutoScroll();
    lastDrawerRenderSig = '';
    syncChordButtonsVisibility();
    renderLyricsDrawer();
    if (lyrDrawerChordOn) fetchCurrentTrackChords(false);
  });

  lyrDrawerTrans?.addEventListener('click', () => {
    lyrDrawerTransOn = !lyrDrawerTransOn;
    lyrDrawerTrans.setAttribute('aria-pressed', String(lyrDrawerTransOn));
    if (lyrDrawerTransOn) ensureDrawerTranslationLoaded();
    else renderLyricsDrawer();
  });

  function openQueueDrawer(trigger) {
    closeLyricsDrawer();
    queueReturnFocus = trigger || document.activeElement;
    queueDrawer.classList.add('open');
    queueDrawer.setAttribute('aria-hidden', 'false');
    queueBtn.setAttribute('aria-pressed', 'true');
    queueBtn.setAttribute('aria-expanded', 'true');
    syncRightPanelLayout();
    renderQueueDrawer();
  }

  function closeQueueDrawer() {
    if (!queueDrawer.classList.contains('open')) return;
    queueDrawer.classList.remove('open');
    queueDrawer.setAttribute('aria-hidden', 'true');
    queueBtn.setAttribute('aria-pressed', 'false');
    queueBtn.setAttribute('aria-expanded', 'false');
    syncRightPanelLayout();
    if (queueReturnFocus && typeof queueReturnFocus.focus === 'function') {
      queueReturnFocus.focus();
    }
    queueReturnFocus = null;
  }

  function removeUpcomingAt(queueIndex, fgEl) {
    if (queueIndex <= S.i || queueIndex >= S.queue.length) return;
    const finish = () => {
      S.queue.splice(queueIndex, 1);
      save();
      renderQueueDrawer();
      announce('Lagu dihapus dari antrean.');
    };
    if (fgEl && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      fgEl.classList.add('is-removing');
      setTimeout(finish, 190);
    } else {
      finish();
    }
  }

  function bindSwipeToRemove(fgEl, queueIndex) {
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let dragging = false;
    let moved = false;

    fgEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button.queue-remove-btn, .nm-drag-handle')) return;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      dragging = true;
      moved = false;
      fgEl.setPointerCapture?.(e.pointerId);
    });

    fgEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const diffX = e.clientX - startX;
      const diffY = e.clientY - startY;
      if (!moved && Math.abs(diffY) > Math.abs(diffX) && Math.abs(diffY) > 10) {
        dragging = false;
        return;
      }
      if (diffX < -6) {
        moved = true;
        dx = Math.max(-180, diffX);
        fgEl.classList.add('is-dragging');
        fgEl.style.transform = `translateX(${dx}px)`;
      }
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      fgEl.classList.remove('is-dragging');
      if (dx <= -84) {
        removeUpcomingAt(queueIndex, fgEl);
      } else {
        fgEl.style.transform = '';
      }
      if (moved) {
        fgEl.dataset.justSwiped = '1';
        setTimeout(() => delete fgEl.dataset.justSwiped, 60);
      }
    };

    fgEl.addEventListener('pointerup', endDrag);
    fgEl.addEventListener('pointercancel', endDrag);
  }

  const DRAG_GRIP_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"></circle><circle cx="15" cy="6" r="1.6"></circle><circle cx="9" cy="12" r="1.6"></circle><circle cx="15" cy="12" r="1.6"></circle><circle cx="9" cy="18" r="1.6"></circle><circle cx="15" cy="18" r="1.6"></circle></svg>';

  function bindSortableList(container, { itemSelector, handleSelector = '.nm-drag-handle', onReorder }) {
    if (!container || typeof onReorder !== 'function') return;
    let active = null;

    const clearIndicators = () => {
      container.querySelectorAll('.is-drop-before, .is-drop-after').forEach((el) => {
        el.classList.remove('is-drop-before', 'is-drop-after');
      });
    };

    const getScrollParent = (el) => {
      let p = el?.parentElement;
      while (p && p !== document.body) {
        const st = getComputedStyle(p);
        if (/(auto|scroll)/.test(st.overflowY) && p.scrollHeight > p.clientHeight + 4) return p;
        p = p.parentElement;
      }
      return document.scrollingElement || document.documentElement;
    };

    const onMove = (e) => {
      if (!active || e.pointerId !== active.pointerId) return;
      e.preventDefault();
      const y = e.clientY;
      const scroller = active.scroller;
      if (scroller) {
        const rect = scroller === document.documentElement || scroller === document.body
          ? { top: 0, bottom: window.innerHeight }
          : scroller.getBoundingClientRect();
        if (y < rect.top + 54) scroller.scrollTop -= 12;
        else if (y > rect.bottom - 54) scroller.scrollTop += 12;
      }

      clearIndicators();
      const items = Array.from(container.querySelectorAll(itemSelector));
      let targetIdx = active.fromIdx;
      for (let i = 0; i < items.length; i++) {
        const r = items[i].getBoundingClientRect();
        const mid = r.top + r.height / 2;
        if (y < mid) {
          if (i !== active.fromIdx) items[i].classList.add('is-drop-before');
          targetIdx = i > active.fromIdx ? i - 1 : i;
          active.toIdx = targetIdx;
          return;
        }
      }
      if (items.length) {
        const last = items.length - 1;
        if (last !== active.fromIdx) items[last].classList.add('is-drop-after');
        active.toIdx = last;
      }
    };

    const onUp = (e) => {
      if (!active || e.pointerId !== active.pointerId) return;
      const { fromIdx, toIdx, itemEl } = active;
      active = null;
      clearIndicators();
      itemEl.classList.remove('is-drag-sorting');
      document.body.classList.remove('nm-is-reordering');
      window.removeEventListener('pointermove', onMove, { passive: false });
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (Number.isInteger(fromIdx) && Number.isInteger(toIdx) && fromIdx !== toIdx) {
        onReorder(fromIdx, toIdx);
      }
    };

    container.querySelectorAll(handleSelector).forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const itemEl = handle.closest(itemSelector);
        if (!itemEl) return;
        const items = Array.from(container.querySelectorAll(itemSelector));
        const fromIdx = items.indexOf(itemEl);
        if (fromIdx < 0) return;
        e.preventDefault();
        e.stopPropagation();
        active = {
          pointerId: e.pointerId,
          fromIdx,
          toIdx: fromIdx,
          itemEl,
          scroller: getScrollParent(container)
        };
        itemEl.classList.add('is-drag-sorting');
        document.body.classList.add('nm-is-reordering');
        handle.setPointerCapture?.(e.pointerId);
        window.addEventListener('pointermove', onMove, { passive: false });
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    });
  }

  function renderQueueDrawer() {
    if (!queueBody) return;
    const t = cur();
    const src = S.sourceName || 'NeyhraMusic';
    queueSourceEl.textContent = `Memutar dari ${src}`;
    const upcoming = S.i >= 0 ? S.queue.slice(S.i + 1) : [];
    queueClearBtn.disabled = upcoming.length === 0;

    if (!t) {
      queueBody.innerHTML = `
        <div class="state-box">
          <div class="state-title">Antrean masih kosong</div>
          <p class="state-desc">Putar lagu dari Beranda, Artis, atau pencarian untuk melihat antrean di sini.</p>
        </div>`;
      return;
    }

    const isLiked = Boolean(S.liked[t.t]);
    const nowHtml = `
      <div>
        <div class="queue-section-label">Sedang diputar</div>
        <div class="queue-now-card">
          ${mediaSlot({ src: t.img, alt: t.t, label: '', cls: 'queue-thumb media-slot--sm', width: 46, height: 46, icon: 'note' })}
          <div class="queue-info">
            <div class="queue-title">${esc(t.t)}</div>
            <div class="queue-artist">${esc(t.a)}</div>
          </div>
          <button type="button" class="p-btn" id="nmQueueNowMore" aria-expanded="false" aria-label="Opsi lagu diputar">${I.more}</button>
          <div class="queue-more-menu" id="nmQueueNowMenu" hidden>
            <button type="button" class="queue-menu-item" data-qact="lyrics">Buka Lirik</button>
            <button type="button" class="queue-menu-item" data-qact="similar">Lagu Serupa</button>
            <button type="button" class="queue-menu-item" data-qact="like">${isLiked ? 'Hapus dari Disukai' : 'Tambah ke Disukai'}</button>
            <a class="queue-menu-item" href="${artistHref(t.artistId)}">Lihat Profil Artis</a>
          </div>
        </div>
      </div>`;

    const nextHtml = `
      <div>
        <div class="queue-section-label">Selanjutnya dari ${esc(src)}</div>
        ${
          upcoming.length
            ? `<div class="queue-list">
                ${upcoming
                  .map((item, offset) => {
                    const qIdx = S.i + 1 + offset;
                    return `
                      <div class="queue-swipe-wrap">
                        <div class="queue-swipe-bg" aria-hidden="true">${I.trash}<span>Hapus</span></div>
                        <div class="queue-item-fg" data-qidx="${qIdx}">
                          <button type="button" class="nm-drag-handle" aria-label="Seret untuk ubah urutan ${esc(item.t)}" title="Seret untuk ubah urutan">${DRAG_GRIP_SVG}</button>
                          <button type="button" class="queue-item-play" data-qplay="${qIdx}">
                            ${mediaSlot({ src: item.img, alt: item.t, label: '', cls: 'queue-thumb media-slot--sm', width: 46, height: 46, icon: 'note' })}
                            <span class="queue-info">
                              <span class="queue-title" style="display:block">${esc(item.t)}</span>
                              <span class="queue-artist" style="display:block">${esc(item.a)}</span>
                            </span>
                          </button>
                          <button type="button" class="queue-remove-btn" data-qrm="${qIdx}" aria-label="Hapus ${esc(item.t)} dari antrean">${I.close}</button>
                        </div>
                      </div>`;
                  })
                  .join('')}
              </div>`
            : `<div class="state-box">
                <div class="state-title">Tidak ada lagu berikutnya</div>
                <p class="state-desc">Antrean selanjutnya kosong. Putar playlist atau album lain untuk mengisi ulang.</p>
              </div>`
        }
      </div>`;

    const curKey = trackIdentity(t);
    const hasFreshSim = F.lyrics && F.lyrics.trackKey === curKey;
    const simList = hasFreshSim ? (F.lyrics.similarSongs || []).slice(0, 8) : [];
    const simLoading = !hasFreshSim && Boolean(window.NM_API);

    const simHtml = `
      <div class="queue-similar-section">
        <div class="queue-section-label">Lagu Serupa</div>
        ${
          simList.length
            ? `<div class="queue-sim-list">
                ${simList
                  .map(
                    (u, idx) => `
                  <div class="queue-sim-item">
                    <button type="button" class="queue-item-play" data-qsim-play="${idx}">
                      ${mediaSlot({ src: u.img, alt: u.t, label: '', cls: 'queue-thumb media-slot--sm', width: 42, height: 42, icon: 'note' })}
                      <span class="queue-info">
                        <span class="queue-title" style="display:block">${esc(u.t)}</span>
                        <span class="queue-artist" style="display:block">${esc(u.a)}</span>
                      </span>
                    </button>
                    <button type="button" class="queue-sim-add" data-qsim-add="${idx}" aria-label="Tambah ${esc(u.t)} ke antrean" title="Tambah ke antrean">+</button>
                  </div>`
                  )
                  .join('')}
              </div>`
            : simLoading
            ? `<div class="queue-sim-loading"><span class="spinner" aria-hidden="true"></span><span>Mencari lagu serupa...</span></div>`
            : `<div class="queue-sim-empty">Belum ada rekomendasi lagu serupa untuk lagu ini.</div>`
        }
      </div>`;

    queueBody.innerHTML = nowHtml + nextHtml + simHtml;
    hydrateMediaSlots(queueBody);

    if (simLoading && (!F.loading || F.trackKey !== curKey)) {
      fetchCurrentTrackLyrics();
    }

    queueBody.querySelectorAll('[data-qsim-play]').forEach((btn) => {
      btn.addEventListener('click', () => {
        NM.play(simList, Number(btn.dataset.qsimPlay), 'Lagu Serupa');
      });
    });
    queueBody.querySelectorAll('[data-qsim-add]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = simList[Number(btn.dataset.qsimAdd)];
        if (!item) return;
        S.queue.push(item);
        save();
        renderQueueDrawer();
        scheduleUpcomingPrefetch();
        showToast?.(`"${item.t}" ditambahkan ke antrean`);
      });
    });

    const moreBtn = $('#nmQueueNowMore');
    const moreMenu = $('#nmQueueNowMenu');
    moreBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = moreMenu.hidden;
      moreMenu.hidden = !willOpen;
      moreBtn.setAttribute('aria-expanded', String(willOpen));
    });
    moreMenu?.querySelectorAll('[data-qact]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.qact;
        moreMenu.hidden = true;
        if (act === 'lyrics') {
          closeQueueDrawer();
          openFullPlayer('lyrics', queueBtn);
        } else if (act === 'similar') {
          closeQueueDrawer();
          openFullPlayer('upnext', queueBtn);
        } else if (act === 'like') {
          NM.toggleLike(t.t);
        }
      });
    });

    queueBody.querySelectorAll('.queue-item-fg').forEach((fg) => {
      const qIdx = Number(fg.dataset.qidx);
      bindSwipeToRemove(fg, qIdx);
      fg.querySelector('[data-qplay]')?.addEventListener('click', () => {
        if (fg.dataset.justSwiped) return;
        NM.play(S.queue, qIdx, S.sourceName);
      });
      fg.querySelector('[data-qrm]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        removeUpcomingAt(qIdx, fg);
      });
    });

    const queueListEl = queueBody.querySelector('.queue-list');
    if (queueListEl && upcoming.length > 1) {
      bindSortableList(queueListEl, {
        itemSelector: '.queue-swipe-wrap',
        handleSelector: '.nm-drag-handle',
        onReorder(fromOffset, toOffset) {
          const fromIdx = S.i + 1 + fromOffset;
          const toIdx = S.i + 1 + toOffset;
          if (fromIdx <= S.i || toIdx <= S.i || fromIdx >= S.queue.length || toIdx >= S.queue.length) return;
          const [moved] = S.queue.splice(fromIdx, 1);
          S.queue.splice(toIdx, 0, moved);
          save();
          renderQueueDrawer();
          scheduleUpcomingPrefetch();
          announce(`Urutan "${moved.t}" di antrean diperbarui.`);
        }
      });
    }
  }

  queueBtn?.addEventListener('click', (e) => {
    if (queueDrawer.classList.contains('open')) closeQueueDrawer();
    else openQueueDrawer(e.currentTarget);
  });
  $('#nmQueueClose')?.addEventListener('click', closeQueueDrawer);
  queueClearBtn?.addEventListener('click', () => {
    if (S.i < 0) return;
    S.queue = S.queue.slice(0, S.i + 1);
    save();
    renderQueueDrawer();
    announce('Antrean selanjutnya dibersihkan.');
  });

  $('#nmFullCloseBtn')?.addEventListener('click', closeFullPlayer);
  $('#nmFullMobileClose')?.addEventListener('click', closeFullPlayer);

  $('#nmFullTabSong')?.addEventListener('click', () => {
    F.panel = 'none';
    F.lyricsOnly = false;
    updateFullControls();
  });

  $('#nmFullTabLyrics')?.addEventListener('click', () => {
    F.panel = 'lyrics';
    updateFullControls();
    ensureFullDataLoaded();
  });

  $('#nmFullLyricsOnlyBtn')?.addEventListener('click', () => {
    F.lyricsOnly = !F.lyricsOnly;
    updateFullControls();
  });

  $('#nmFullMobileQueue')?.addEventListener('click', (e) => {
    closeFullPlayer();
    openQueueDrawer(e.currentTarget);
  });

  $('#nmFullMobileMore')?.addEventListener('click', (e) => {
    const t = cur();
    if (!t) {
      toast('Putar lagu terlebih dahulu.');
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    openTrackContextMenu({ preventDefault() {}, stopPropagation() {}, clientX: r.right, clientY: r.bottom + 6 }, t);
  });

  $('#nmFullUtilSimilar')?.addEventListener('click', () => {
    F.panel = F.panel === 'upnext' ? 'none' : 'upnext';
    updateFullControls();
    if (F.panel === 'upnext') ensureFullDataLoaded();
  });

  $('#nmFullUtilPlaylist')?.addEventListener('click', (e) => {
    const t = cur();
    if (!t) {
      toast('Putar lagu terlebih dahulu.');
      return;
    }
    if (!requireLogin('menambahkan lagu ke playlist')) return;
    const r = e.currentTarget.getBoundingClientRect();
    openTrackContextMenu({ preventDefault() {}, stopPropagation() {}, clientX: r.left, clientY: r.top - 10 }, t);
  });

  $('#nmFullUtilEq')?.addEventListener('click', (e) => {
    e.stopPropagation();
    $('#nmEqBtn')?.click();
  });

  $('#nmFullUtilRepeat')?.addEventListener('click', () => {
    $('#nmRep')?.click();
  });

  $('#nmFullUtilShare')?.addEventListener('click', async () => {
    const t = cur();
    if (!t) {
      toast('Putar lagu terlebih dahulu.');
      return;
    }
    const shareUrl = t.id
      ? `${location.origin}/?track=${encodeURIComponent(t.id)}`
      : location.href;
    const shareText = `${t.t} — ${t.a || 'NeyhraMusic'}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: shareText, text: `Dengarkan ${shareText} di NeyhraMusic`, url: shareUrl });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard?.writeText(shareUrl);
      toast('Link lagu disalin.');
    } catch {
      openEmbedStudio(t);
    }
  });

  $('#nmFullShuffle')?.addEventListener('click', () => $('#nmShuf')?.click());
  $('#nmFullPrev')?.addEventListener('click', () => $('#nmPrev')?.click());
  $('#nmFullPlay')?.addEventListener('click', () => $('#nmPP')?.click());
  $('#nmFullNext')?.addEventListener('click', () => $('#nmNext')?.click());
  $('#nmFullLike')?.addEventListener('click', () => $('#nmHeart')?.click());

  const fullSeekEl = $('#nmFullSeek');
  fullSeekEl?.addEventListener('input', () => {
    const v = Number(fullSeekEl.value);
    if (!Number.isFinite(v)) return;
    S.pos = v;
    if (loadedTrackId && Number.isFinite(audio.duration)) {
      audio.currentTime = Math.min(v, audio.duration);
    }
    tick();
  });

  /* Tap player track title/meta on mobile to open Full Player */
  $('#nmPlayer .player-meta')?.addEventListener('click', (e) => {
    if (window.innerWidth > 860) return;
    if (e.target.closest('a')) return;
    if (F.open) closeFullPlayer();
    else openFullPlayer('none', e.currentTarget);
  });

  fullLyricsBtn?.addEventListener('click', () => {
    F.panel = F.panel === 'lyrics' ? 'none' : 'lyrics';
    if (F.panel !== 'lyrics') F.lyricsOnly = false;
    updateFullControls();
    if (F.panel === 'lyrics') ensureFullDataLoaded();
  });

  fullUpNextBtn?.addEventListener('click', () => {
    F.panel = F.panel === 'upnext' ? 'none' : 'upnext';
    updateFullControls();
    if (F.panel === 'upnext') ensureFullDataLoaded();
  });

  fullChordBtn?.addEventListener('click', () => {
    if (!P.chordsEnabled) return;
    F.chordOn = !F.chordOn;
    if (!F.chordOn) stopChordAutoScroll();
    lastFullRenderSig = '';
    updateFullControls();
    syncChordButtonsVisibility();
    renderFullPanel();
    if (F.chordOn) fetchCurrentTrackChords(false);
  });

  fullTransBtn?.addEventListener('click', () => {
    F.transOn = !F.transOn;
    updateFullControls();
    if (F.transOn) ensureTranslationLoaded();
    else renderFullPanel();
  });

  $('#nmFullScreenBtn')?.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  /* 3D tilt + specular lighting on fullscreen album cover */
  const fullCoverTilt = $('#nmFullCoverWrap');
  if (fullCoverTilt) {
    fullCoverTilt.addEventListener('pointermove', (e) => {
      if (!P.tilt3d || !P.animations || e.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const rect = fullCoverTilt.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const ry = (px - 0.5) * 18;
      const rx = (0.5 - py) * 18;
      fullCoverTilt.classList.add('is-tilting');
      fullCoverTilt.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
      fullCoverTilt.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
      fullCoverTilt.style.setProperty('--sc', '1.03');
      fullCoverTilt.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
      fullCoverTilt.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
      fullCoverTilt.style.setProperty('--glare', '0.95');
    });

    fullCoverTilt.addEventListener('pointerleave', () => {
      fullCoverTilt.classList.remove('is-tilting');
      fullCoverTilt.style.setProperty('--rx', '0deg');
      fullCoverTilt.style.setProperty('--ry', '0deg');
      fullCoverTilt.style.setProperty('--sc', '1');
      fullCoverTilt.style.setProperty('--gx', '28%');
      fullCoverTilt.style.setProperty('--gy', '20%');
      fullCoverTilt.style.setProperty('--glare', '0.45');
    });
  }

  let pendingPlaylistCreate = null;

  function openCreatePlaylistWithTracks({ defaultName = '', desc = 'Playlist buatan kamu', tracks = [], stayOnPage = true, trigger = null } = {}) {
    if (!plDialog || !plForm) return;
    pendingPlaylistCreate = {
      desc: desc || 'Playlist buatan kamu',
      tracks: Array.isArray(tracks) ? tracks : [],
      stayOnPage: Boolean(stayOnPage)
    };
    $('#nmPlError').textContent = '';
    plForm.reset();
    if (defaultName && $('#nmPlName')) {
      $('#nmPlName').value = String(defaultName).slice(0, 60);
    }
    openDialog(plDialog, trigger);
    setTimeout(() => {
      const inp = $('#nmPlName');
      if (inp) {
        inp.focus();
        if (defaultName) inp.select();
      }
    }, 40);
  }

  plDialog?.addEventListener('close', () => {
    pendingPlaylistCreate = null;
  });

  $('#nmCreatePlBtn')?.addEventListener('click', (e) => {
    closeDrawer();
    if (!requireLogin('membuat playlist baru', e.currentTarget)) return;
    pendingPlaylistCreate = null;
    $('#nmPlError').textContent = '';
    plForm.reset();
    openDialog(plDialog, e.currentTarget);
  });

  plForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#nmPlName').value.trim();
    if (name.length < 2) {
      $('#nmPlError').textContent = 'Nama playlist minimal 2 karakter.';
      $('#nmPlName').focus();
      return;
    }
    const pending = pendingPlaylistCreate;
    pendingPlaylistCreate = null;
    const id = 'pl-' + Date.now();
    const initialTracks = pending?.tracks || [];
    S.playlists.unshift({
      id,
      name,
      desc: pending?.desc || 'Playlist buatan kamu',
      tracks: initialTracks
    });
    saveStoredPlaylists(S.playlists);
    save();
    renderPlaylists();
    document.dispatchEvent(new CustomEvent('nm:playlist-updated'));
    plDialog.close();
    if (pending?.stayOnPage) {
      const countTxt = initialTracks.length ? ` (${initialTracks.length} lagu)` : '';
      toast(`Playlist "${name}" dibuat${countTxt}.`);
    } else {
      softNavigate(`/playlist?id=${encodeURIComponent(id)}`);
    }
  });

  /* ---------- Import Playlist Dialog (Spotify / YouTube Music / Text) ---------- */
  const importDialog = $('#nmImportDialog');
  const importForm = $('#nmImportForm');
  const importUrl = $('#nmImportUrl');
  const importText = $('#nmImportText');
  const importError = $('#nmImportError');
  const importLoading = $('#nmImportLoading');
  const importPreview = $('#nmImportPreview');
  const importCover = $('#nmImportCover');
  const importPlName = $('#nmImportPlName');
  const importMeta = $('#nmImportMeta');
  const importList = $('#nmImportList');
  const importFetchBtn = $('#nmImportFetchBtn');
  const importSaveBtn = $('#nmImportSaveBtn');
  let pendingImport = null;

  function resetImportDialog() {
    pendingImport = null;
    importForm?.reset();
    if (importError) importError.textContent = '';
    importLoading?.classList.remove('visible');
    if (importPreview) importPreview.hidden = true;
    if (importSaveBtn) importSaveBtn.hidden = true;
    if (importFetchBtn) importFetchBtn.disabled = false;
  }

  function openImportDialog(trigger) {
    closeDrawer();
    if (!requireLogin('mengimpor playlist', trigger)) return;
    resetImportDialog();
    openDialog(importDialog, trigger || document.activeElement);
  }

  importForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = (importUrl?.value || '').trim();
    const text = (importText?.value || '').trim();
    importError.textContent = '';
    if (!url && !text) {
      importError.textContent = 'Tempel link playlist Spotify / YouTube Music atau daftar lagu terlebih dahulu.';
      importUrl?.focus();
      return;
    }
    if (url && /[?&]collab=([A-Za-z0-9_-]+)/.test(url)) {
      const m = url.match(/[?&]collab=([A-Za-z0-9_-]+)/);
      if (m && m[1]) {
        importDialog.close();
        softNavigate(`/playlist?collab=${encodeURIComponent(m[1])}`);
        return;
      }
    }
    importFetchBtn.disabled = true;
    importSaveBtn.hidden = true;
    importPreview.hidden = true;
    importLoading.classList.add('visible');

    const loadingLabel = importLoading?.querySelector('span:last-child');
    const setImportStatus = (msg) => {
      if (loadingLabel) loadingLabel.textContent = msg;
    };
    setImportStatus('Mengambil daftar lagu dari sumber...');

    try {
      const BATCH_SIZE = 25;
      const firstRes = await NM_API.importPlaylist({ url, text, offset: 0, limit: BATCH_SIZE });
      const seenIds = new Set();
      const allTracks = [];
      let failedItems = Array.isArray(firstRes.unmatched) ? [...firstRes.unmatched] : [];
      const rawTracks = Array.isArray(firstRes.rawTracks) ? firstRes.rawTracks : [];
      const totalSource = Number(firstRes.totalSource || rawTracks.length || (firstRes.tracks || []).length);

      const pushTracks = (list) => {
        for (const item of list || []) {
          const mapped = NM_API.mapTrack(item);
          if (mapped && mapped.id && !seenIds.has(mapped.id)) {
            seenIds.add(mapped.id);
            allTracks.push(mapped);
          }
        }
      };

      pushTracks(firstRes.tracks);

      let nextOffset = firstRes.nextOffset;
      while (typeof nextOffset === 'number' && rawTracks.length && nextOffset < rawTracks.length) {
        const processed = Math.min(nextOffset, rawTracks.length);
        setImportStatus(`Mencocokkan lagu ${processed}/${totalSource} (${allTracks.length} ketemu)...`);
        try {
          const batchRes = await NM_API.importPlaylist({
            rawTracks,
            offset: nextOffset,
            limit: BATCH_SIZE,
            retryMode: false
          });
          pushTracks(batchRes.tracks);
          if (Array.isArray(batchRes.unmatched) && batchRes.unmatched.length) {
            failedItems.push(...batchRes.unmatched);
          }
          nextOffset = batchRes.nextOffset;
        } catch (batchErr) {
          // If one batch fails/times out, queue its items for retry and move on
          failedItems.push(...rawTracks.slice(nextOffset, nextOffset + BATCH_SIZE));
          nextOffset = nextOffset + BATCH_SIZE < rawTracks.length ? nextOffset + BATCH_SIZE : null;
        }
      }

      // Automatic retry pass for any tracks that failed to match on the first pass
      if (failedItems.length) {
        const retryPool = [...failedItems];
        failedItems = [];
        for (let rIdx = 0; rIdx < retryPool.length; rIdx += 15) {
          const chunk = retryPool.slice(rIdx, rIdx + 15);
          setImportStatus(`Mencoba ulang lagu yang belum ketemu (${Math.min(rIdx + chunk.length, retryPool.length)}/${retryPool.length})...`);
          try {
            const retryRes = await NM_API.importPlaylist({
              rawTracks: chunk,
              offset: 0,
              limit: chunk.length,
              retryMode: true
            });
            pushTracks(retryRes.tracks);
            if (Array.isArray(retryRes.unmatched) && retryRes.unmatched.length) {
              failedItems.push(...retryRes.unmatched);
            }
          } catch (retryErr) {
            failedItems.push(...chunk);
          }
        }
      }

      if (!allTracks.length) {
        throw new Error('Tidak ada lagu yang berhasil dicocokkan.');
      }
      pendingImport = {
        source: firstRes.source || 'Impor',
        title: firstRes.title || 'Playlist Impor',
        cover: firstRes.cover || allTracks[0]?.img || '',
        tracks: allTracks
      };
      importPlName.value = pendingImport.title;
      importCover.src = pendingImport.cover || '';
      importCover.style.display = pendingImport.cover ? 'block' : 'none';
      const failedNote = failedItems.length ? ` · ${failedItems.length} tidak ditemukan` : '';
      importMeta.textContent = `${pendingImport.source} · ${allTracks.length}/${totalSource} lagu berhasil dicocokkan${failedNote}`;
      importList.innerHTML = allTracks
        .map(
          (tr, idx) => `
          <div class="import-preview-item">
            <div style="min-width:0">
              <div class="import-preview-item-title">${idx + 1}. ${esc(tr.t)}</div>
              <div class="import-preview-item-artist">${esc(tr.a)}</div>
            </div>
            <span class="setting-desc">${tr.d ? fmt(tr.d) : '--:--'}</span>
          </div>`
        )
        .join('');
      importPreview.hidden = false;
      importSaveBtn.hidden = false;
      announce(`${allTracks.length} lagu siap diimpor dari ${pendingImport.source}.`);
    } catch (err) {
      importError.textContent = err.message || 'Gagal mengimpor playlist.';
    } finally {
      setImportStatus('Mengambil dan mencocokkan lagu ke katalog musik...');
      importLoading.classList.remove('visible');
      importFetchBtn.disabled = false;
    }
  });

  importSaveBtn?.addEventListener('click', () => {
    if (!pendingImport || !pendingImport.tracks.length) return;
    const name = (importPlName.value || '').trim() || pendingImport.title;
    const id = 'pl-' + Date.now();
    S.playlists.unshift({
      id,
      name,
      desc: `Diimpor dari ${pendingImport.source} (${pendingImport.tracks.length} lagu)`,
      tracks: pendingImport.tracks
    });
    saveStoredPlaylists(S.playlists);
    if (pendingImport.cover) {
      const map = loadPlaylistMedia();
      map[id] = { ...(map[id] || {}), cover: pendingImport.cover };
      savePlaylistMedia(map);
    }
    NM.registerCatalog(pendingImport.tracks);
    recordImportedTracksToTaste(pendingImport.tracks);
    save();
    renderPlaylists();
    importDialog.close();
    toast(`Playlist "${name}" (${pendingImport.tracks.length} lagu) berhasil diimpor & selera feed diperbarui.`);
    softNavigate(`/playlist?id=${encodeURIComponent(id)}`);
  });

  renderPlaylists();

  /* ---------- Player Engine (Real HTML5 Audio + Offline Fallback) ---------- */
  const seekEl = $('#nmSeek');
  const volEl = $('#nmVol');
  let simTimer = null;

  function syncSliderVisual(input, pct) {
    if (!input) return;
    input.style.setProperty('--val', `${Math.max(0, Math.min(100, pct))}%`);
  }

  let audioFadeRaf = 0;
  function cancelAudioFade() {
    if (audioFadeRaf) {
      cancelAnimationFrame(audioFadeRaf);
      audioFadeRaf = 0;
    }
  }

  function applyAudioVolume() {
    cancelAudioFade();
    audio.muted = Boolean(S.muted);
    audio.volume = Math.max(0, Math.min(1, S.vol / 100));
  }

  function fadeInAudioVolume(durationMs = 220) {
    cancelAudioFade();
    const target = Math.max(0, Math.min(1, S.vol / 100));
    audio.muted = Boolean(S.muted);
    if (S.muted || P.audioFade === false || target <= 0.05 || isDummySilentSrc()) {
      audio.volume = target;
      return;
    }
    const startVol = Math.min(target * 0.25, 0.15);
    audio.volume = startVol;
    const t0 = performance.now();
    const step = (now) => {
      const curTarget = Math.max(0, Math.min(1, S.vol / 100));
      if (audio.paused || S.muted) {
        audio.volume = curTarget;
        audioFadeRaf = 0;
        return;
      }
      const p = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - p, 3);
      audio.volume = Math.max(0, Math.min(1, startVol + (curTarget - startVol) * eased));
      if (p < 1) {
        audioFadeRaf = requestAnimationFrame(step);
      } else {
        audio.volume = curTarget;
        audioFadeRaf = 0;
      }
    };
    audioFadeRaf = requestAnimationFrame(step);
  }

  audio.addEventListener('playing', () => {
    fadeInAudioVolume(220);
  });

  const nmCurEl = $('#nmCur');
  const nmTotEl = $('#nmTot');
  const nmFullSeekEl = $('#nmFullSeek');
  const nmFullCurEl = $('#nmFullCur');
  const nmFullTotEl = $('#nmFullTot');
  const nmEdgeProgEl = $('#nmEdgeProg');
  const nmPlayerEl = $('#nmPlayer');
  const nmSeekTipEl = $('#nmSeekTip');
  let lastTickSec = -1;
  let lastTickDur = -1;
  let lastPaintedTrackKey = '';

  /* Hover seek time preview tooltip */
  if (seekEl && nmSeekTipEl) {
    const updateSeekTip = (e) => {
      const t = cur();
      const dur = t ? (t.d || (Number.isFinite(audio.duration) ? Math.floor(audio.duration) : 0)) : 0;
      if (!dur) {
        nmSeekTipEl.classList.remove('is-visible');
        return;
      }
      const rect = seekEl.getBoundingClientRect();
      if (!rect.width) return;
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      nmSeekTipEl.textContent = fmt(Math.floor(ratio * dur));
      nmSeekTipEl.style.setProperty('--tip-x', `${(ratio * 100).toFixed(2)}%`);
      nmSeekTipEl.classList.add('is-visible');
    };
    seekEl.addEventListener('pointermove', updateSeekTip);
    seekEl.addEventListener('pointerleave', () => nmSeekTipEl.classList.remove('is-visible'));
    seekEl.addEventListener('pointercancel', () => nmSeekTipEl.classList.remove('is-visible'));
  }

  function tick() {
    const t = cur();
    if (!t) {
      if (nmCurEl) nmCurEl.textContent = '0:00';
      if (seekEl) {
        seekEl.value = 0;
        syncSliderVisual(seekEl, 0);
      }
      lastTickSec = -1;
      lastTickDur = -1;
      return;
    }
    const dur = t.d || (Number.isFinite(audio.duration) ? Math.floor(audio.duration) : 0);
    S.pos = dur ? Math.min(S.pos, dur) : S.pos;
    const sec = Math.floor(S.pos);
    const pct = dur > 0 ? (S.pos / dur) * 100 : 0;

    if (sec !== lastTickSec || dur !== lastTickDur) {
      lastTickSec = sec;
      lastTickDur = dur;
      const curStr = fmt(sec);
      const durStr = fmt(dur);
      if (nmCurEl) nmCurEl.textContent = curStr;
      if (nmTotEl) nmTotEl.textContent = durStr;
      if (seekEl) {
        seekEl.max = dur || 100;
        seekEl.value = sec;
        seekEl.setAttribute('aria-valuetext', `${curStr} dari ${durStr}`);
      }
      if (F.open) {
        if (nmFullSeekEl) {
          nmFullSeekEl.max = dur || 100;
          nmFullSeekEl.value = sec;
        }
        if (nmFullCurEl) nmFullCurEl.textContent = curStr;
        if (nmFullTotEl) nmFullTotEl.textContent = durStr;
      }
    }
    if (seekEl) syncSliderVisual(seekEl, pct);
    if (F.open && nmFullSeekEl) syncSliderVisual(nmFullSeekEl, pct);
    if (nmEdgeProgEl) nmEdgeProgEl.style.setProperty('--progress', `${pct.toFixed(2)}%`);
    const miniProgEl = $('#nmMiniProg');
    if (miniProgEl) miniProgEl.style.setProperty('--progress', `${pct.toFixed(2)}%`);
    const spProgEl = $('#frSpProg');
    if (spProgEl) spProgEl.style.setProperty('--progress', `${pct.toFixed(2)}%`);

    const lyricNowMs = getLyricClockMs();
    if (F.open && F.panel === 'lyrics') syncActiveLyricLine(lyricNowMs);
    if (lyrDrawerOpen) syncDrawerLyricLine(lyricNowMs);
    if (S.playing && !wordSyncRafId && ((F.open && F.panel === 'lyrics') || lyrDrawerOpen) && F.lyrics?.synced) {
      updateWordSyncLoopState();
    }
  }

  function triggerTrackSwapAnim() {
    const targets = [$('#nmTitle'), $('#nmArtist'), $('#nmPlayerCoverWrap')];
    for (const el of targets) {
      if (!el) continue;
      el.classList.remove('nm-track-swap');
      void el.offsetWidth;
      el.classList.add('nm-track-swap');
    }
  }

  function paint() {
    const t = cur();
    const curTk = trackIdentity(t);
    document.body.classList.toggle('is-playing', Boolean(S.playing && t));
    if (curTk && curTk !== lastPaintedTrackKey) {
      lastPaintedTrackKey = curTk;
      triggerTrackSwapAnim();
    }
    $('#nmTitle').textContent = t ? t.t : 'Pilih lagu untuk diputar';
    const artistEl = $('#nmArtist');
    artistEl.textContent = t ? t.a : 'NeyhraMusic';
    artistEl.setAttribute('href', artistHref(t?.artistId));
    $('#nmTot').textContent = fmt(t ? t.d : 0);

    const coverWrap = $('#nmPlayerCoverWrap');
    if (coverWrap) {
      const img = coverWrap.querySelector('img');
      const slot = coverWrap.querySelector('.media-slot');
      if (t && t.img) {
        if (img.getAttribute('src') !== t.img) {
          img.setAttribute('src', t.img);
          hydrateMediaSlots(coverWrap);
        }
      } else {
        img.removeAttribute('src');
        slot?.classList.remove('has-img');
      }
    }

    document.body.classList.toggle('is-playing', Boolean(t && S.playing));

    const pp = $('#nmPP');
    pp.innerHTML = S.playing ? I.pause : I.play;
    pp.setAttribute('aria-label', S.playing ? 'Jeda' : 'Putar');

    const miniTitle = $('#nmMiniTitle');
    const miniArtist = $('#nmMiniArtist');
    const miniArt = $('#nmMiniArt');
    const miniPP = $('#nmMiniPP');
    if (miniTitle) miniTitle.textContent = t ? t.t : 'Pilih lagu';
    if (miniArtist) miniArtist.textContent = t ? t.a : 'NeyhraMusic';
    if (miniArt) {
      if (t && t.img) {
        if (miniArt.dataset.src !== t.img) {
          miniArt.dataset.src = t.img;
          miniArt.innerHTML = `<img src="${esc(t.img)}" alt="" referrerpolicy="no-referrer">`;
        }
      } else if (miniArt.dataset.src) {
        miniArt.dataset.src = '';
        miniArt.innerHTML = '<span>♪</span>';
      }
    }
    if (miniPP) {
      miniPP.innerHTML = S.playing ? I.pause : I.play;
      miniPP.setAttribute('aria-label', S.playing ? 'Jeda' : 'Putar');
    }

    const spTitle = $('#frSpTitle');
    const spArtist = $('#frSpArtist');
    const spArt = $('#frSpArt');
    const spPP = $('#frSpPP');
    const spNext = $('#frSpNext');
    if (spTitle) spTitle.textContent = t ? t.t : 'Pilih lagu';
    if (spArtist) spArtist.textContent = t ? t.a : 'NeyhraMusic';
    if (spArt) {
      if (t && t.img) {
        if (spArt.dataset.src !== t.img) {
          spArt.dataset.src = t.img;
          spArt.innerHTML = `<img src="${esc(t.img)}" alt="" referrerpolicy="no-referrer">`;
        }
      } else if (spArt.dataset.src) {
        spArt.dataset.src = '';
        spArt.innerHTML = '<span>♪</span>';
      }
    }
    if (spPP) {
      spPP.innerHTML = S.playing ? I.pause : I.play;
      spPP.setAttribute('aria-label', S.playing ? 'Jeda' : 'Putar');
    }
    if (spNext && !spNext.innerHTML) spNext.innerHTML = I.next;

    const fPlay = $('#nmFullPlay');
    if (fPlay) {
      fPlay.innerHTML = S.playing ? I.pause : I.play;
      fPlay.setAttribute('aria-label', S.playing ? 'Jeda' : 'Putar');
    }

    const isLiked = Boolean(t && S.liked[t.t]);
    const heart = $('#nmHeart');
    heart.setAttribute('aria-pressed', String(isLiked));
    heart.setAttribute('aria-label', isLiked ? 'Hapus suka lagu ini' : 'Sukai lagu ini');

    const fLike = $('#nmFullLike');
    if (fLike) {
      fLike.setAttribute('aria-pressed', String(isLiked));
      fLike.setAttribute('aria-label', isLiked ? 'Hapus suka lagu ini' : 'Sukai lagu ini');
    }

    const repMode = S.repeat === 'one' || S.repeat === true ? 'one' : (S.repeat === 'all' ? 'all' : 'off');
    const repActive = repMode !== 'off';
    const repSvg = repMode === 'one' ? I.repeatOne : I.repeat;
    const repLabel = repMode === 'one' ? 'Ulangi 1 lagu' : (repMode === 'all' ? 'Ulangi playlist' : 'Pengulangan mati');
    const shufLabel = S.shuffle ? 'Antrean diacak · klik untuk acak lagi' : 'Acak antrean';

    const shufBtn = $('#nmShuf');
    const fShufBtn = $('#nmFullShuffle');
    [shufBtn, fShufBtn].forEach((b) => {
      if (!b) return;
      b.setAttribute('aria-pressed', String(Boolean(S.shuffle)));
      b.setAttribute('aria-label', shufLabel);
      b.title = shufLabel;
    });

    const repBtn = $('#nmRep');
    const fRepBtn = $('#nmFullUtilRepeat');
    [repBtn, fRepBtn].forEach((b) => {
      if (!b) return;
      if (b.dataset.repeatMode !== repMode) {
        b.innerHTML = repSvg;
        b.dataset.repeatMode = repMode;
      }
      b.setAttribute('aria-pressed', String(repActive));
      b.setAttribute('aria-label', repLabel);
      b.title = repLabel;
    });

    const effectiveVol = S.muted ? 0 : S.vol;
    if (volEl) {
      volEl.value = effectiveVol;
      syncSliderVisual(volEl, effectiveVol);
    }
    const muteBtn = $('#nmMute');
    if (muteBtn) {
      muteBtn.innerHTML = effectiveVol === 0 ? I.volMute : I.vol;
      muteBtn.setAttribute('aria-pressed', String(effectiveVol === 0));
      muteBtn.setAttribute('aria-label', effectiveVol === 0 ? 'Aktifkan suara' : 'Bisukan suara');
    }

    const likedTracksCount = Object.keys(S.liked).filter((k) => !k.startsWith('card:') && S.liked[k]).length;
    const badge = $('#nmLikedBadge');
    if (badge) badge.textContent = String(likedTracksCount);

    document.querySelectorAll('.track-row[data-title]').forEach((row) => {
      const active = Boolean(t && (t.id && row.dataset.id ? row.dataset.id === t.id : row.dataset.title === t.t));
      row.classList.toggle('is-current', active);
      const badgeEl = row.querySelector('.track-play-badge');
      if (badgeEl) badgeEl.innerHTML = active && S.playing ? I.pause : I.play;
      const playBtn = row.querySelector('.track-cover-btn');
      if (playBtn) {
        playBtn.setAttribute('aria-label', `${active && S.playing ? 'Jeda' : 'Putar'} ${row.dataset.title}`);
      }
      const titleBtn = row.querySelector('.track-title-btn');
      if (titleBtn) {
        const existingEq = titleBtn.querySelector('.eq-bars');
        if (active && !existingEq) {
          titleBtn.insertAdjacentHTML('beforeend', '<span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span>');
        } else if (!active && existingEq) {
          existingEq.remove();
        }
      }
    });

    document.querySelectorAll('[data-like]').forEach((btn) => {
      const k = btn.dataset.like;
      btn.setAttribute('aria-pressed', String(Boolean(S.liked[k])));
    });

    applyAudioVolume();
    syncFullCoverAndMeta();
    if ('mediaSession' in navigator && t) {
      try {
        const metaKey = `${t.id || ''}|${t.t || ''}|${t.a || ''}|${t.img || ''}`;
        if (metaKey !== lastMediaMetaKey) {
          lastMediaMetaKey = metaKey;
          navigator.mediaSession.metadata = new MediaMetadata({
            title: t.t,
            artist: t.a,
            album: t.al || 'NeyhraMusic',
            artwork: t.img ? [{ src: t.img, sizes: '512x512', type: 'image/jpeg' }] : []
          });
        }
        navigator.mediaSession.playbackState = S.playing ? 'playing' : 'paused';
      } catch (e) {}
    }
    if (queueDrawer?.classList.contains('open')) {
      renderQueueDrawer();
    }
    if (F.trackKey && F.trackKey !== trackIdentity(t)) {
      resetLyricsStateForTrack(t);
    }
    if (lyrDrawerOpen) {
      loadLyricsDrawer();
    }
    if (F.open && F.panel !== 'none') {
      ensureFullDataLoaded();
    }
    tick();
    document.dispatchEvent(new CustomEvent('nm:change'));
    emitPlayerStateThrottled('paint');
  }

  function stopSimTimer() {
    clearInterval(simTimer);
    simTimer = null;
  }

  function startSimTimer() {
    stopSimTimer();
    if (!S.playing || !cur()) return;
    simTimer = setInterval(() => {
      const t = cur();
      if (!t) return;
      S.pos += 1;
      if (t.d && S.pos >= t.d) {
        if (S.repeat === 'one') S.pos = 0;
        else if (S.repeat === 'all' || S.i < S.queue.length - 1) go(1);
        else { S.playing = false; paint(); }
      }
      tick();
      save();
    }, 1000);
  }

  function isPlayInterruptError(err) {
    const name = String(err?.name || '');
    const msg = String(err?.message || '').toLowerCase();
    return (
      name === 'AbortError' ||
      msg.includes('interrupted by a call to pause') ||
      msg.includes('interrupted by a new load')
    );
  }

  async function safeAudioPlay(seq) {
    try {
      await audio.play();
      if (seq === loadSeq) setPlayerStatus('');
      return true;
    } catch (err) {
      if (seq !== loadSeq || isPlayInterruptError(err)) {
        return false;
      }
      if (err?.name === 'NotAllowedError') {
        stopBgAudioBridge();
        setPlayerStatus('Klik tombol Putar untuk memulai audio.');
        S.playing = false;
        syncChordButtonsVisibility();
        paint();
        return false;
      }
      throw err;
    }
  }

  function isSlowOrSaveData() {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!conn) return false;
    return Boolean(conn.saveData || conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g');
  }

  let activeLyricsPreloadTimer = 0;
  function preloadLyricsForTrack(track, { warmTranslation = false, hydrateActive = false } = {}) {
    if (!track || typeof window.NM_API?.lyrics !== 'function') return;
    if (isSlowOrSaveData()) return;
    const payload = {
      id: track.id || '',
      title: track.t || '',
      artist: track.a || '',
      album: track.al || '',
      duration: track.d || 0,
      source: P.lyricsSource || 'auto'
    };
    if (!payload.id && !payload.title) return;
    if (hydrateActive && trackIdentity(cur()) === trackIdentity(track)) {
      const key = trackIdentity(track);
      const alreadyLoaded = F.trackKey === key && F.lyrics && F.lyrics.trackKey === key && !F.lyrics.error;
      if (!alreadyLoaded && !F.loading) {
        fetchCurrentTrackLyrics(false);
      }
      return;
    }
    NM_API.lyrics(payload)
      .then((res) => {
        if (warmTranslation && res?.lyrics?.lines?.length && typeof NM_API.translate === 'function') {
          const rawLines = res.lyrics.lines.map((l) => l.text);
          const lang = F.transLang || P.transLang || 'id';
          translateLinesChunked(rawLines, lang).catch(() => {});
        }
      })
      .catch(() => {});
  }

  function scheduleActiveLyricsPreload() {
    clearTimeout(activeLyricsPreloadTimer);
    const t = cur();
    if (!t || isSlowOrSaveData()) return;
    // Jika sudah ada di cache lokal/RAM, langsung hidrasi 0ms; jika belum, preload 350ms setelah audio mulai
    const cached = NM_API.peekCachedLyrics?.({
      id: t.id || '',
      title: t.t || '',
      artist: t.a || '',
      duration: t.d || 0,
      source: P.lyricsSource || 'auto'
    });
    if (cached) {
      preloadLyricsForTrack(t, { hydrateActive: true });
      return;
    }
    activeLyricsPreloadTimer = setTimeout(() => {
      if (cur() === t) preloadLyricsForTrack(t, { hydrateActive: true });
    }, 350);
  }

  let urlWarmTimer = null;
  function scheduleUpcomingPrefetch() {
    clearTimeout(prefetchTimer);
    clearTimeout(urlWarmTimer);
    if (!window.NM_API || !S.queue.length || !S.playing) return;
    const currentId = cur()?.id || loadedTrackId;
    const connInfo = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const slowNet = Boolean(connInfo && (connInfo.saveData || ['slow-2g', '2g', '3g'].includes(connInfo.effectiveType)));
    const vpsDown = typeof NM_API.lastAudioViaVps === 'function' && NM_API.lastAudioViaVps() === false;
    const conservative = slowNet || vpsDown;

    // Tunggu 2.5 detik sebelum warm-up URL lagu berikutnya: jika user cepat-cepat ganti lagu,
    // VPS tidak dibanjiri request resolve yang terbuang.
    if (typeof NM_API.prefetchAudioUrl === 'function' && S.queue.length >= 2) {
      urlWarmTimer = setTimeout(() => {
        if (!S.playing || (cur()?.id || loadedTrackId) !== currentId) return;
        const len0 = S.queue.length;
        const nid = S.queue[(S.i + 1) % len0]?.id;
        if (nid && nid !== currentId) NM_API.prefetchAudioUrl(nid).catch(() => null);
      }, conservative ? 4000 : 2500);
    }

    // Tunggu 4.5 detik agar buffer lagu aktif benar-benar stabil, lalu preload 1 lagu berikutnya + lirik
    prefetchTimer = setTimeout(async () => {
      if (!S.playing || (cur()?.id || loadedTrackId) !== currentId) return;
      const len = S.queue.length;
      if (len >= 2) {
        const next1 = S.queue[(S.i + 1) % len];
        if (next1?.id && next1.id !== currentId) {
          preloadLyricsForTrack(next1, { warmTranslation: Boolean(F.transOn || lyrDrawerTransOn) });
          if (typeof NM_API.preloadTrackAudio === 'function') {
            await NM_API.preloadTrackAudio(next1.id).catch(() => null);
          } else if (typeof NM_API.prefetchAudioUrl === 'function') {
            await NM_API.prefetchAudioUrl(next1.id).catch(() => null);
          }
        }
      }

      // Simpan lagu aktif ke Cache API lokal jika belum tersimpan
      if (
        S.playing &&
        currentId &&
        cur()?.id === currentId &&
        !conservative &&
        typeof NM_API.preloadTrackAudio === 'function' &&
        !NM_API.peekCachedAudioBlobUrl?.(currentId)
      ) {
        await NM_API.preloadTrackAudio(currentId).catch(() => null);
      }
    }, conservative ? 6000 : 4500);
  }

  function clearStallWatchdog() {
    clearTimeout(stallTimer);
    stallTimer = null;
  }

  function updateMediaSessionPosition() {
    if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') return;
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (cur()?.d || 0);
    if (!dur) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: dur,
        playbackRate: audio.playbackRate || 1,
        position: Math.min(dur, Math.max(0, audio.currentTime || S.pos || 0))
      });
    } catch {}
  }

  let consecutiveAutoSkips = 0;
  let autoSkipTimer = null;

  function clearAutoSkipTimer() {
    clearTimeout(autoSkipTimer);
    autoSkipTimer = null;
  }

  function handleTrackPlaybackFailure(failedTrack) {
    clearAutoSkipTimer();
    const title = failedTrack?.t || cur()?.t || 'Lagu';
    const maxSkips = Math.min(5, Math.max(0, S.queue.length - 1));
    const repMode = S.repeat === 'one' || S.repeat === true ? 'one' : (S.repeat === 'all' ? 'all' : 'off');
    const hasNext = S.queue.length > 1 && (repMode === 'all' || S.i < S.queue.length - 1 || S.shuffle);

    if (hasNext && consecutiveAutoSkips < maxSkips) {
      consecutiveAutoSkips += 1;
      loadedTrackId = null;
      try { audio.removeAttribute('src'); } catch {}
      S.playing = true;
      setPlayerStatus(`"${title}" gagal diputar · melewati ke lagu berikutnya...`);
      toast(`"${title}" tidak bisa diputar · otomatis skip`);
      paint();
      autoSkipTimer = setTimeout(() => {
        autoSkipTimer = null;
        if (!S.playing || S.queue.length <= 1) return;
        go(1, { isAutoSkip: true });
      }, 450);
      return true;
    }

    consecutiveAutoSkips = 0;
    loadedTrackId = null;
    try { audio.removeAttribute('src'); } catch {}
    setPlayerStatus(
      maxSkips > 0
        ? 'Beberapa lagu berturut-turut gagal diputar. Cek koneksi lalu coba lagi.'
        : 'Audio sedang tidak tersedia. Coba lagu lain.'
    );
    S.playing = false;
    paint();
    return false;
  }

  async function recoverAudioStream(trackId, resumePos = 0, opts = {}) {
    if (!trackId || cur()?.id !== trackId || !S.playing || isStartingPlayback) return;
    if (retryStage >= 3) {
      handleTrackPlaybackFailure(cur());
      return;
    }
    // Soft reconnect: pada percobaan pertama cukup buka ulang URL yang sama dari posisi terakhir (Range request).
    // Ini TIDAK memicu cold resolve ~5 detik di VPS; baru kalau gagal lagi kita refresh URL.
    const curSrc = audio.currentSrc || audio.src || '';
    const canSoft = Boolean(opts.soft) && retryStage === 0 && /^https?:|^\//.test(curSrc) && !isDummySilentSrc();
    retryStage++;
    startBgAudioBridge();
    if (canSoft) {
      const softSeq = ++loadSeq;
      isStartingPlayback = true;
      pendingSeekPos = resumePos > 0 ? resumePos : (S.pos || 0);
      setPlayerStatus('Menyambung ulang audio...');
      try {
        loadedTrackId = trackId;
        audio.src = curSrc;
        audio.load();
        applyAudioVolume();
        if (S.playing) await safeAudioPlay(softSeq);
        if (softSeq === loadSeq) {
          setPlayerStatus('');
          paint();
        }
      } catch (err) {
        if (softSeq !== loadSeq || isPlayInterruptError(err)) return;
        setPlayerStatus('');
      } finally {
        if (softSeq === loadSeq) isStartingPlayback = false;
      }
      return;
    }
    if (typeof window.NM_API?.evictCachedAudio === 'function') {
      window.NM_API.evictCachedAudio(trackId);
    } else if (typeof window.NM_API?.invalidateAudioUrl === 'function') {
      window.NM_API.invalidateAudioUrl(trackId);
    }
    const seq = ++loadSeq;
    isStartingPlayback = true;
    pendingSeekPos = resumePos > 0 ? resumePos : (S.pos || 0);
    setPlayerStatus('Menyambung ulang audio...');
    // F2: hard recovery TANPA refresh dulu — retryStage 1 cukup ambil URL baru
    // (signed URL baru dari disk cache VPS, cepat). refresh=1 (re-resolve penuh)
    // hanya pada percobaan berikutnya, setelah upaya ringan gagal.
    const useRefresh = retryStage >= 2;
    try {
      let nextUrl = `/api/music/play?id=${encodeURIComponent(trackId)}${useRefresh ? '&refresh=1' : ''}&t=${Date.now()}`;
      if (typeof window.NM_API?.getAudioUrl === 'function') {
        try {
          const fresh = await window.NM_API.getAudioUrl(trackId, { refresh: useRefresh, timeoutMs: 22000 });
          if (seq !== loadSeq || cur()?.id !== trackId) return;
          if (fresh?.url) nextUrl = fresh.url;
        } catch {}
      }
      if (seq !== loadSeq || cur()?.id !== trackId) return;
      loadedTrackId = trackId;
      audio.src = nextUrl;
      applyAudioVolume();
      if (S.playing) await safeAudioPlay(seq);
      if (seq === loadSeq) {
        setPlayerStatus('');
        paint();
      }
    } catch (err) {
      if (seq !== loadSeq || isPlayInterruptError(err)) return;
      handleTrackPlaybackFailure(cur());
    } finally {
      if (seq === loadSeq) isStartingPlayback = false;
    }
  }

  function armStallWatchdog() {
    clearStallWatchdog();
    clearAutoSkipTimer();
    // Only monitor stalls AFTER the track has actually started playing — never interrupt initial buffering
    if (!S.playing || !loadedTrackId || !hasStartedPlaying || isDummySilentSrc()) return;
    const stalledId = loadedTrackId;
    const startPos = audio.currentTime || 0;
    stallTimer = setTimeout(() => {
      if (!S.playing || loadedTrackId !== stalledId || audio.paused || isStartingPlayback) return;
      // If playback progressed at all during the wait, it recovered on its own
      if (Math.abs((audio.currentTime || 0) - startPos) > 0.25) return;
      recoverAudioStream(stalledId, audio.currentTime || S.pos || 0, { soft: true });
    }, 7000);
  }

  async function startPlayback(seekStart = false) {
    const t = cur();
    if (!t) return;
    stopSimTimer();
    clearStallWatchdog();

    if (t.id && window.NM_API) {
      if (S.playing) unlockAudioSession();

      if (loadedTrackId === t.id && !isDummySilentSrc()) {
        if (seekStart) {
          const targetPos = S.pos || 0;
          if (audio.readyState >= 1) audio.currentTime = targetPos;
          else pendingSeekPos = targetPos;
        }
        if (S.playing) {
          intentionalPause = false;
          safeAudioPlay(loadSeq).catch(() => {
            setPlayerStatus('');
          });
        } else {
          intentionalPause = true;
          stopBgAudioBridge();
          audio.pause();
        }
        return;
      }

      const seq = ++loadSeq;
      intentionalPause = false;
      isStartingPlayback = true;
      startBgAudioBridge();
      hasStartedPlaying = false;
      retriedTrackId = null;
      retryStage = 0;
    consecutiveAutoSkips = 0;
    crossfadeTriggeredForId = null;
    if (crossfadeNextFadeInMs > 0) {
      const durMs = crossfadeNextFadeInMs;
      crossfadeNextFadeInMs = 0;
      fadeInAudioVolume(durMs);
    }
    if (P.eqEnabled) ensureEqGraph(true);
      pendingSeekPos = S.pos > 0 ? S.pos : 0;
      clearTimeout(prefetchTimer);

      const memBlobUrl = typeof NM_API.peekCachedAudioBlobUrl === 'function' ? NM_API.peekCachedAudioBlobUrl(t.id) : null;
      const cachedStream = typeof NM_API.peekAudioUrl === 'function' ? NM_API.peekAudioUrl(t.id) : null;
      if (!memBlobUrl && !cachedStream) setPlayerStatus('Memuat audio...');

      try {
        // 1) Cek cache audio lokal browser dulu (RAM Blob / Cache API -> putar instan 0ms!)
        let playUrl = memBlobUrl;
        if (!playUrl && typeof NM_API.getCachedAudioBlobUrl === 'function') {
          playUrl = await NM_API.getCachedAudioBlobUrl(t.id);
          if (seq !== loadSeq) return;
        }

        if (playUrl) {
          NM_API.setActiveBlobUrl?.(playUrl);
        } else {
          NM_API.setActiveBlobUrl?.(null);
          const stream = cachedStream || (await NM_API.getAudioUrl(t.id));
          if (seq !== loadSeq) return;
          if (stream.durationSeconds && !t.d) t.d = stream.durationSeconds;
          playUrl = stream.url;
        }

        loadedTrackId = t.id;
        audio.src = playUrl;
        applyAudioVolume();
        setPlayerStatus('');
        if (S.playing) {
          await safeAudioPlay(seq);
        }
        if (seq === loadSeq) {
          paint();
          scheduleUpcomingPrefetch();
        }
      } catch (err) {
        if (seq !== loadSeq || isPlayInterruptError(err)) return;
        if (typeof NM_API.evictCachedAudio === 'function') NM_API.evictCachedAudio(t.id);
        else if (typeof NM_API.invalidateAudioUrl === 'function') NM_API.invalidateAudioUrl(t.id);
        // F2: single clean retry tanpa refresh dulu (signed URL baru dari disk cache VPS);
        // refresh=1 penuh diserahkan ke jalur recovery berikutnya bila masih gagal.
        try {
          let freshUrl = `/api/music/play?id=${encodeURIComponent(t.id)}&t=${Date.now()}`;
          try {
            const refreshed = await NM_API.getAudioUrl(t.id, { timeoutMs: 22000 });
            if (seq !== loadSeq) return;
            if (refreshed?.url) freshUrl = refreshed.url;
          } catch {}
          loadedTrackId = t.id;
          audio.src = freshUrl;
          applyAudioVolume();
          if (S.playing) await safeAudioPlay(seq);
          if (seq === loadSeq) {
            setPlayerStatus('');
            paint();
            scheduleUpcomingPrefetch();
          }
          return;
        } catch (retryErr) {
          if (seq !== loadSeq || isPlayInterruptError(retryErr)) return;
        }
        handleTrackPlaybackFailure(t);
      } finally {
        if (seq === loadSeq) isStartingPlayback = false;
      }
    } else {
      audio.pause();
      audio.removeAttribute('src');
      loadedTrackId = null;
      hasStartedPlaying = false;
      setPlayerStatus('');
      if (S.playing) startSimTimer();
    }
  }

  function applyPlaybackRate() {
    const rate = Math.min(2, Math.max(0.5, Number(P.playbackRate) || 1));
    try {
      audio.playbackRate = rate;
      audio.preservesPitch = true;
    } catch {}
  }

  const sleepTimer = { mode: 'off', endsAt: 0, tickId: 0 };
  function emitSleepTimer() {
    const remainingSec = sleepTimer.mode === 'minutes' && sleepTimer.endsAt > 0
      ? Math.max(0, Math.ceil((sleepTimer.endsAt - Date.now()) / 1000))
      : 0;
    document.dispatchEvent(new CustomEvent('nm:sleeptimer', {
      detail: { mode: sleepTimer.mode, endsAt: sleepTimer.endsAt, remainingSec }
    }));
  }
  function clearSleepTimer(silent = false) {
    if (sleepTimer.tickId) {
      clearInterval(sleepTimer.tickId);
      sleepTimer.tickId = 0;
    }
    sleepTimer.mode = 'off';
    sleepTimer.endsAt = 0;
    if (!silent) emitSleepTimer();
  }
  function setSleepTimer(val) {
    clearSleepTimer(true);
    if (val === 'end-of-track') {
      sleepTimer.mode = 'end-of-track';
      sleepTimer.endsAt = 0;
      emitSleepTimer();
      toast('Timer tidur aktif: jeda saat lagu ini selesai');
      return;
    }
    const mins = Number(val) || 0;
    if (mins > 0) {
      sleepTimer.mode = 'minutes';
      sleepTimer.endsAt = Date.now() + mins * 60000;
      sleepTimer.tickId = setInterval(() => {
        if (Date.now() >= sleepTimer.endsAt) {
          clearSleepTimer(false);
          if (S.playing) {
            S.playing = false;
            try { audio.pause(); } catch {}
            stopSimTimer();
            paint();
            save();
          }
          toast('Timer tidur selesai · pemutaran dijeda');
        } else {
          emitSleepTimer();
        }
      }, 1000);
      emitSleepTimer();
      toast(`Timer tidur aktif: ${mins} menit`);
      return;
    }
    emitSleepTimer();
    toast('Timer tidur dimatikan');
  }
  function getSleepTimer() {
    const remainingSec = sleepTimer.mode === 'minutes' && sleepTimer.endsAt > 0
      ? Math.max(0, Math.ceil((sleepTimer.endsAt - Date.now()) / 1000))
      : 0;
    return { mode: sleepTimer.mode, endsAt: sleepTimer.endsAt, remainingSec };
  }

  /* ---------- Listening Statistics Tracker (Logged-In Users Only) ---------- */
  function isLoggedInUser() {
    return Boolean(S.user && String(S.user).trim());
  }

  function getStatsAuthHeaders() {
    if (!isLoggedInUser()) return {};
    const prof = loadProfile();
    const hdrs = {};
    if (prof.accountId) hdrs['x-nm-account-id'] = prof.accountId;
    if (prof.handle || S.user) hdrs['x-nm-handle'] = prof.handle || S.user;
    if (prof.name || S.user) hdrs['x-nm-name'] = prof.name || S.user;
    return hdrs;
  }

  const listenStats = {
    trackKey: '',
    track: null,
    accumSec: 0,
    trackListenSec: 0,
    playCounted: false,
    pendingPlay: false,
    lastTickMs: 0
  };

  function resetListenStatsForTrack(t) {
    const nextKey = t ? trackIdentity(t) : '';
    if (listenStats.trackKey && listenStats.trackKey !== nextKey) {
      flushListeningStats(false);
    }
    if (listenStats.trackKey !== nextKey) {
      listenStats.trackKey = nextKey;
      listenStats.track = t
        ? {
            id: t.id || '',
            title: t.t || '',
            artist: t.a || '',
            artistId: t.artistId || '',
            img: t.img || '',
            duration: Number(t.d) || 0
          }
        : null;
      listenStats.accumSec = 0;
      listenStats.trackListenSec = 0;
      listenStats.playCounted = false;
      listenStats.pendingPlay = false;
      listenStats.lastTickMs = Date.now();
    }
  }

  function flushListeningStats(useBeacon = false) {
    if (!isLoggedInUser()) {
      listenStats.accumSec = 0;
      listenStats.pendingPlay = false;
      return;
    }
    const deltaSec = Math.round(listenStats.accumSec);
    const countPlay = Boolean(listenStats.pendingPlay);
    if ((deltaSec < 1 && !countPlay) || !listenStats.track) return;
    listenStats.accumSec = 0;
    listenStats.pendingPlay = false;

    const prof = loadProfile();
    const payload = {
      deltaSec: Math.min(65, Math.max(0, deltaSec)),
      countPlay,
      track: listenStats.track,
      accountId: prof.accountId || '',
      handle: prof.handle || S.user || '',
      name: prof.name || S.user || '',
      avatar: prof.avatar || ''
    };
    window.NM_API?.statsHeartbeat?.(payload, getStatsAuthHeaders(), useBeacon);
  }

  setInterval(() => {
    if (!isLoggedInUser()) {
      listenStats.lastTickMs = 0;
      return;
    }
    const t = cur();
    const activelyPlaying = Boolean(t && S.playing && loadedTrackId && !isDummySilentSrc() && !audio.paused);
    if (!activelyPlaying) {
      listenStats.lastTickMs = 0;
      return;
    }
    resetListenStatsForTrack(t);
    const now = Date.now();
    if (!listenStats.lastTickMs) {
      listenStats.lastTickMs = now;
      return;
    }
    const elapsed = (now - listenStats.lastTickMs) / 1000;
    listenStats.lastTickMs = now;
    if (elapsed <= 0 || elapsed > 5) return;

    listenStats.accumSec += elapsed;
    listenStats.trackListenSec += elapsed;

    if (!listenStats.playCounted && listenStats.trackListenSec >= 15) {
      listenStats.playCounted = true;
      listenStats.pendingPlay = true;
      flushListeningStats(false);
      return;
    }
    if (listenStats.accumSec >= 20) {
      flushListeningStats(false);
    }
  }, 1000);

  window.addEventListener('pagehide', () => flushListeningStats(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushListeningStats(true);
  });

  let lastEmittedSig = '';
  function emitPlayerState(reason = 'state') {
    const np = typeof NM !== 'undefined' && NM.getNowPlaying ? NM.getNowPlaying() : null;
    if (!np) return;
    lastEmittedSig = `${np.playing ? 1 : 0}|${np.track?.id || np.track?.t || ''}`;
    document.dispatchEvent(new CustomEvent('nm:player-state', { detail: { reason, ...np } }));
  }
  function emitPlayerStateThrottled(reason = 'paint') {
    const tr = cur();
    const sig = `${S.playing ? 1 : 0}|${tr?.id || tr?.t || ''}`;
    if (sig !== lastEmittedSig) emitPlayerState(reason);
  }

  audio.addEventListener('seeked', () => {
    if (!loadedTrackId || isDummySilentSrc()) return;
    S.pos = audio.currentTime;
    emitPlayerState('seek');
  });

  audio.addEventListener('loadedmetadata', () => {
    if (!loadedTrackId || isDummySilentSrc()) return;
    applyPlaybackRate();
    if (pendingSeekPos > 0 && Number.isFinite(audio.duration) && audio.duration > 0) {
      const clamped = Math.min(pendingSeekPos, Math.max(0, audio.duration - 0.5));
      pendingSeekPos = 0;
      try { audio.currentTime = clamped; } catch {}
    }
    const t = cur();
    if (t && Number.isFinite(audio.duration) && audio.duration > 0) {
      t.d = Math.floor(audio.duration);
      document.querySelectorAll('.track-row[data-id]').forEach((row) => {
        if (t.id && row.dataset.id === t.id) {
          const durEl = row.querySelector('.track-duration');
          if (durEl) durEl.textContent = fmt(t.d);
        }
      });
      tick();
    }
    updateMediaSessionPosition();
  });

  let crossfadeTriggeredForId = null;
  let crossfadeNextFadeInMs = 0;
  let smartQuietTicks = 0;

  audio.addEventListener('timeupdate', () => {
    if (!loadedTrackId || isDummySilentSrc()) return;
    S.pos = audio.currentTime;
    tick();

    // Smooth & Smart Crossfade Antar Lagu
    const cfPref = P.crossfadeSec;
    const isSmartCf = cfPref === 'smart';
    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
    const cfSec = isSmartCf
      ? (dur > 240 ? 5.0 : dur >= 90 ? 3.5 : dur > 18 ? 1.8 : 0)
      : Math.max(0, Math.min(8, Number(cfPref) || 0));
    const repMode = S.repeat === 'one' || S.repeat === true ? 'one' : (S.repeat === 'all' ? 'all' : 'off');
    const canCrossfadeNext =
      cfSec > 0 &&
      S.playing &&
      !S.muted &&
      sleepTimer.mode !== 'end-of-track' &&
      repMode !== 'one' &&
      S.queue.length > 1 &&
      (repMode === 'all' || (P.autoplayNext && S.i < S.queue.length - 1)) &&
      dur > cfSec + 6;

    if (canCrossfadeNext) {
      const remaining = dur - audio.currentTime;
      if (remaining > Math.max(cfSec, 8) + 0.5) {
        if (crossfadeTriggeredForId === loadedTrackId) crossfadeTriggeredForId = null;
        smartQuietTicks = 0;
      } else {
        // Smart mode: deteksi outro sunyi di 7.5 detik terakhir agar transisi nyambung tanpa jeda hening
        if (isSmartCf && remaining <= 7.5 && remaining > 0.45 && crossfadeTriggeredForId !== loadedTrackId) {
          const rms = sampleCurrentAudioRms();
          if (rms !== null && rms < 0.018) {
            smartQuietTicks += 1;
            if (smartQuietTicks >= 2) {
              crossfadeTriggeredForId = loadedTrackId;
              crossfadeNextFadeInMs = 1400;
              smartQuietTicks = 0;
              go(1, { isAutoSkip: true, fromCrossfade: true });
              return;
            }
          } else {
            smartQuietTicks = 0;
          }
        }
        if (remaining <= cfSec && remaining > 0.35) {
          const target = Math.max(0, Math.min(1, S.vol / 100));
          const ratio = Math.max(0, Math.min(1, remaining / cfSec));
          audio.volume = Math.max(0.02, target * Math.sin(ratio * (Math.PI / 2)));
        } else if (remaining <= 0.35 && crossfadeTriggeredForId !== loadedTrackId) {
          crossfadeTriggeredForId = loadedTrackId;
          crossfadeNextFadeInMs = Math.min(2600, Math.max(700, Math.round(cfSec * 650)));
          smartQuietTicks = 0;
          go(1, { isAutoSkip: true, fromCrossfade: true });
        }
      }
    }
  });

  audio.addEventListener('ended', () => {
    if (!loadedTrackId || isDummySilentSrc()) return;
    clearStallWatchdog();
    // Guard against premature stream drop on unstable mobile connections
    if (
      hasStartedPlaying &&
      Number.isFinite(audio.duration) &&
      audio.duration > 15 &&
      audio.currentTime < audio.duration - 4 &&
      retryStage < 2
    ) {
      recoverAudioStream(loadedTrackId, audio.currentTime, { soft: true });
      return;
    }
    if (isLoggedInUser() && listenStats.track) {
      if (!listenStats.playCounted && listenStats.trackListenSec >= 5) {
        listenStats.playCounted = true;
        listenStats.pendingPlay = true;
      }
      flushListeningStats(false);
    }
    if (sleepTimer.mode === 'end-of-track') {
      clearSleepTimer(false);
      S.playing = false;
      paint();
      save();
      toast('Timer tidur selesai · pemutaran dijeda');
      return;
    }
    const repMode = S.repeat === 'one' || S.repeat === true ? 'one' : (S.repeat === 'all' ? 'all' : 'off');
    if (repMode === 'one') {
      audio.currentTime = 0;
      S.pos = 0;
      audio.play().catch(() => {});
    } else if (repMode === 'all') {
      go(1);
    } else if (P.autoplayNext && S.i < S.queue.length - 1) {
      go(1);
    } else {
      S.playing = false;
      paint();
      save();
    }
  });

  let retriedTrackId = null;
  let retryStage = 0;
  audio.addEventListener('waiting', () => {
    if (!loadedTrackId || isDummySilentSrc()) return;
    nmPlayerEl?.classList.add('is-buffering');
    armStallWatchdog();
  });
  audio.addEventListener('stalled', () => {
    if (!loadedTrackId || isDummySilentSrc()) return;
    if (S.playing) {
      nmPlayerEl?.classList.add('is-buffering');
      armStallWatchdog();
    }
  });
  audio.addEventListener('loadstart', () => {
    if (S.playing && !isDummySilentSrc()) nmPlayerEl?.classList.add('is-buffering');
  });
  audio.addEventListener('canplay', () => {
    if (isDummySilentSrc()) return;
    nmPlayerEl?.classList.remove('is-buffering');
    clearStallWatchdog();
  });
  audio.addEventListener('pause', () => {
    nmPlayerEl?.classList.remove('is-buffering');
    clearStallWatchdog();
    flushListeningStats(false);
    updateWordSyncLoopState();
    if (!isStartingPlayback) emitPlayerState('pause');
  });
  audio.addEventListener('playing', () => {
    if (!loadedTrackId || isDummySilentSrc()) return;
    hasStartedPlaying = true;
    intentionalPause = false;
    stopBgAudioBridge();
    applyPlaybackRate();
    nmPlayerEl?.classList.remove('is-buffering');
    clearStallWatchdog();
    retryStage = 0;
    updateMediaSessionPosition();
    scheduleActiveLyricsPreload();
    scheduleUpcomingPrefetch();
    updateWordSyncLoopState();
    emitPlayerState('play');
  });

  audio.addEventListener('error', async () => {
    // Ignore errors from dummy silent wav or while startPlayback() is actively managing retries
    if (!loadedTrackId || isDummySilentSrc() || isStartingPlayback) return;
    const failedId = loadedTrackId;
    if (typeof window.NM_API?.invalidateAudioUrl === 'function') {
      window.NM_API.invalidateAudioUrl(failedId);
    }
    if (retriedTrackId !== failedId) {
      retriedTrackId = failedId;
      recoverAudioStream(failedId, audio.currentTime || S.pos || 0);
      return;
    }
    handleTrackPlaybackFailure(cur());
  });

  function shuffleQueueNow() {
    if (!S.queue.length || S.queue.length < 2) {
      toast('Minimal 2 lagu di antrean untuk mengacak.');
      return;
    }
    const hasCurrent = S.i >= 0 && S.i < S.queue.length;
    const currentTrack = hasCurrent ? S.queue[S.i] : null;
    const others = hasCurrent ? S.queue.filter((_, idx) => idx !== S.i) : [...S.queue];
    const prevOrder = others.map((tr) => tr?.id || tr?.t || '').join('|');
    for (let attempt = 0; attempt < 4; attempt++) {
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
      }
      if (others.length < 2 || others.map((tr) => tr?.id || tr?.t || '').join('|') !== prevOrder) break;
    }
    const wasShuffled = Boolean(S.shuffle);
    S.queue = currentTrack ? [currentTrack, ...others] : others;
    S.i = currentTrack ? 0 : -1;
    S.shuffle = true;
    renderQueueDrawer();
    paint();
    save();
    ['#nmShuf', '#nmFullShuffle'].forEach((sel) => {
      const el = $(sel);
      if (!el) return;
      el.classList.remove('is-shuffled-pop');
      void el.offsetWidth;
      el.classList.add('is-shuffled-pop');
      setTimeout(() => el.classList.remove('is-shuffled-pop'), 360);
    });
    toast(wasShuffled ? 'Antrean diacak ulang' : 'Antrean diacak');
  }

  function go(dir, opts = {}) {
    if (!S.queue.length) return;
    clearAutoSkipTimer();
    if (!opts?.isAutoSkip) consecutiveAutoSkips = 0;
    S.i = (S.i + dir + S.queue.length) % S.queue.length;
    S.pos = 0;
    loadedTrackId = null;
    paint();
    save();
    startPlayback(true);
  }

  const NM = (window.NM = {
    THEMES,
    icons: I,
    dragGripSvg: DRAG_GRIP_SVG,
    bindSortableList,
    fmt,
    esc,
    toast,
    artistHref,
    mediaSlot,
    hydrateMediaSlots,
    trackRow,
    isSpotifyTrack,
    async spotifyFeed(q = '') {
      const qs = q ? `?q=${encodeURIComponent(q)}` : '';
      const r = await fetch(`/api/music/spotify/feed${qs}`);
      return r.json();
    },
    async spotifySearch(q) {
      const r = await fetch(`/api/music/spotify/search?q=${encodeURIComponent(q || '')}`);
      return r.json();
    },
    async spotifyDownload(idOrUrl) {
      const r = await fetch(`/api/music/spotify/download?id=${encodeURIComponent(idOrUrl || '')}`);
      return r.json();
    },
    mediaCard,
    announce,
    openRemoteCollection,
    openImportDialog,
    skeletonTracks,
    skeletonCards,
    getSearchHistory,
    addSearchHistory,
    removeSearchHistory,
    clearSearchHistory,
    createSearchDropdownController,
    getNowPlaying() {
      const tr = S.queue && S.i >= 0 ? S.queue[S.i] : null;
      const curPos = Number.isFinite(audio.currentTime) && loadedTrackId && !isDummySilentSrc() ? audio.currentTime : (Number(S.pos) || 0);
      return {
        playing: Boolean(S.playing && tr),
        track: tr ? { id: tr.id || '', t: tr.t || '', a: tr.a || '', img: tr.img || '', d: tr.d || 0 } : null,
        pos: Math.max(0, curPos),
        playbackRate: Number(audio.playbackRate) || 1,
        updatedAt: Date.now()
      };
    },
    seekTo(sec) {
      const target = Math.max(0, Number(sec) || 0);
      S.pos = target;
      if (loadedTrackId && !isDummySilentSrc() && audio.readyState >= 1) {
        try {
          const maxDur = Number.isFinite(audio.duration) && audio.duration > 0 ? Math.max(0, audio.duration - 0.5) : target;
          audio.currentTime = Math.min(target, maxDur);
        } catch {}
      } else {
        pendingSeekPos = target;
      }
      tick();
      emitPlayerState('seek');
    },
    playAt(q, idx, sourceName, startPos = 0, shouldPlay = true) {
      const pos = Math.max(0, Number(startPos) || 0);
      if (q && q.length) {
        const nextIdx = idx || 0;
        const nextTrack = q[nextIdx];
        S.queue = [...q];
        S.i = nextIdx;
        S.shuffle = false;
        S.pos = pos;
        pendingSeekPos = pos;
        if (sourceName) S.sourceName = sourceName;
        if (!nextTrack?.id || loadedTrackId !== nextTrack.id) {
          loadedTrackId = null;
        }
      }
      if (!cur()) return;
      S.playing = Boolean(shouldPlay);
      intentionalPause = !S.playing;
      rememberTracksInVault([cur()], true);
      paint();
      save();
      if (S.playing) {
        startPlayback(true);
      } else {
        try { audio.pause(); } catch {}
      }
    },
    setPlaying(shouldPlay) {
      const want = Boolean(shouldPlay);
      if (!cur() || S.playing === want) return;
      NM.toggle();
    },
    getEqPresets: () => EQ_PRESETS,
    getEqState: () => ({
      enabled: Boolean(P.eqEnabled),
      advanced: Boolean(P.eqAdvanced),
      preset: P.eqPreset || 'flat',
      bands: Array.isArray(P.eqBands) && P.eqBands.length === 5 ? [...P.eqBands] : [0, 0, 0, 0, 0],
      reverb: Math.max(0, Math.min(100, Number(P.eqReverb) || 0)),
      bassBoost: Math.max(0, Math.min(100, Number(P.eqBassBoost) || 0)),
      spatial: Math.max(0, Math.min(100, Number(P.eqSpatial) || 0)),
      compressor: Boolean(P.eqCompressor)
    }),
    setEqEnabled(on) {
      P.eqEnabled = Boolean(on);
      savePrefs();
      applyEqSettings();
      syncEqUi();
    },
    setEqAdvanced(on) {
      P.eqAdvanced = Boolean(on);
      savePrefs();
      applyEqSettings();
      syncEqUi();
    },
    setEqPreset(presetId) {
      applyEqPreset(presetId);
    },
    setEqBand(idx, db) {
      setEqBandGain(idx, db);
    },
    resetEq() {
      applyEqPreset('flat');
    },
    openEqPopover() {
      toggleEqPopover(true);
    },
    getProfile() {
      const p = loadProfile();
      return {
        uid: p.uid || '',
        name: p.name || S.user || 'Pengguna Neyhra',
        handle: p.handle || String(S.user || '').trim().toLowerCase(),
        accountId: p.accountId || '',
        avatar: p.avatar || '',
        verified: Boolean(p.verified)
      };
    },
    setProfile(patch) {
      const nextPatch = { ...(patch || {}) };
      if (nextPatch.name && !nextPatch.handle) {
        const cleanHandle = String(nextPatch.name).trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32);
        if (cleanHandle) nextPatch.handle = cleanHandle;
      }
      const next = saveProfile(nextPatch);
      if (nextPatch.name && S.user) {
        S.user = nextPatch.name;
        save();
      }
      renderAuthArea();
      if (nextPatch.name !== undefined || nextPatch.avatar !== undefined) {
        scheduleCloudSync(true);
        syncPublicPlaylistsToServer(S.playlists);
      }
      document.dispatchEvent(new CustomEvent('nm:profile', { detail: next }));
      return next;
    },
    getHistory: loadHistory,
    clearHistory() {
      try {
        localStorage.removeItem(HISTORY_KEY);
      } catch (e) {}
    },
    get: () => S,
    getPrefs: () => ({ ...P }),
    setSleepTimer,
    getSleepTimer,
    isLoggedIn: isLoggedInUser,
    getStatsAuthHeaders,
    flushListeningStats,
    promptLogin: (reason) => requireLogin(reason || 'mengakses statistik', document.activeElement),
    setPref(key, val) {
      P[key] = val;
      savePrefs();
      if (key === 'transLang') {
        F.transLang = val;
      }
      if (key === 'defaultVol') {
        S.vol = Number(val);
        S.muted = S.vol === 0;
        paint();
        save();
      }
      if (key === 'playbackRate') {
        applyPlaybackRate();
      }
      if (key === 'lyricsSource') {
        F.lyrics = null;
        F.trackKey = '';
        lastFullRenderSig = '';
        lastDrawerRenderSig = '';
        if (cur() && ((F.open && F.panel === 'lyrics') || lyrDrawerOpen)) {
          fetchCurrentTrackLyrics(false);
        }
      }
      if (key === 'lyricBlur' || key === 'lyricRomanize' || key === 'lyricAnim') {
        lastFullRenderSig = '';
        lastDrawerRenderSig = '';
        if (F.open && F.panel === 'lyrics') renderFullPanel();
        if (lyrDrawerOpen) renderLyricsDrawer();
      }
      if (key === 'lyricOffsetMs') {
        const nowMs = getLyricClockMs();
        if (F.open && F.panel === 'lyrics') {
          lastFullRenderSig = '';
          renderFullPanel();
          syncActiveLyricLine(nowMs, true);
        }
        if (lyrDrawerOpen) syncDrawerLyricLine(nowMs, true);
      }
      if (key === 'chordsEnabled') {
        if (!val) {
          F.chordOn = false;
          lyrDrawerChordOn = false;
          stopChordAutoScroll();
          closeChordPopover();
        }
        lastFullRenderSig = '';
        lastDrawerRenderSig = '';
        updateFullControls();
        syncChordButtonsVisibility();
        if (F.open && F.panel === 'lyrics') renderFullPanel();
        if (lyrDrawerOpen) renderLyricsDrawer();
      }
      if (key === 'chordInstrument' || key === 'chordTranspose') {
        lastFullRenderSig = '';
        lastDrawerRenderSig = '';
        if (F.open && F.panel === 'lyrics' && F.chordOn) renderFullPanel();
        if (lyrDrawerOpen && lyrDrawerChordOn) renderLyricsDrawer();
      }
    },
    getPlaylists: () => S.playlists,
    savePlaylists(next) {
      S.playlists = next;
      saveStoredPlaylists(next);
      save();
      renderPlaylists();
    },
    getPlaylistMedia: loadPlaylistMedia,
    setPlaylistMedia(plId, patch) {
      const map = loadPlaylistMedia();
      map[plId] = { ...(map[plId] || {}), ...patch };
      savePlaylistMedia(map);
      const target = (S.playlists || []).find((p) => p && p.id === plId);
      if (target) {
        if ('cover' in patch) target.cover = patch.cover || '';
        if ('banner' in patch) target.banner = patch.banner || '';
        try { localStorage.setItem(PL_KEY, JSON.stringify(S.playlists)); } catch (e) {}
      }
      renderPlaylists();
      syncPublicPlaylistsToServer(S.playlists);
      scheduleCloudSync(true);
      return map[plId];
    },
    clearPlaylistMedia(plId) {
      const map = loadPlaylistMedia();
      if (plId) {
        delete map[plId];
        const target = (S.playlists || []).find((p) => p && p.id === plId);
        if (target) {
          delete target.cover;
          delete target.banner;
        }
      } else {
        Object.keys(map).forEach((k) => delete map[k]);
        (S.playlists || []).forEach((p) => { if (p) { delete p.cover; delete p.banner; } });
      }
      savePlaylistMedia(map);
      try { localStorage.setItem(PL_KEY, JSON.stringify(S.playlists)); } catch (e) {}
      renderPlaylists();
      syncPublicPlaylistsToServer(S.playlists);
      scheduleCloudSync(true);
    },
    getTasteProfile,
    recordTasteBatch: recordImportedTracksToTaste,
    syncCloud: () => scheduleCloudSync(true),
    getAccountCacheKey: () => {
      const p = loadProfile();
      return p.accountId || p.handle || 'guest';
    },
    resetSession() {
      try {
        sessionStorage.removeItem(KEY);
        localStorage.removeItem(TASTE_KEY);
      } catch (e) {}
      S.liked = {};
      S.likedItems = {};
      S.queue = [];
      S.i = -1;
      S.playing = false;
      audio.pause();
      paint();
      renderQueueDrawer();
    },
    resizeImageFile(file, maxW = 900, maxH = 900, quality = 0.82) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
          img.onload = () => {
            const scale = Math.min(1, maxW / img.width, maxH / img.height);
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            canvas.getContext('2d').drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', quality));
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    },
    getCatalog: () => catalog,
    lookupTrack: lookupTrackIdentity,
    healMissingTracks,
    registerCatalog(list) {
      if (!Array.isArray(list)) return;
      list.forEach((item) => {
        if (!item) return;
        const exists = catalog.some((c) => (c.id && item.id ? c.id === item.id : c.t === item.t));
        if (!exists) catalog.push(item);
      });
      rememberTracksInVault(list, true);
    },
    play(q, idx, sourceName) {
      if (q && q.length) {
        const nextIdx = idx || 0;
        const nextTrack = q[nextIdx];
        S.queue = [...q];
        S.i = nextIdx;
        S.shuffle = false;
        S.pos = 0;
        if (sourceName) S.sourceName = sourceName;
        if (!nextTrack?.id || loadedTrackId !== nextTrack.id) {
          loadedTrackId = null;
        }
      }
      if (!cur()) return;
      S.playing = true;
      rememberTracksInVault([cur()], true);
      recordTasteEvent(cur(), 2);
      recordPlayHistory(cur(), S.sourceName);
      paint();
      save();
      startPlayback(true);
      announce(`Memutar ${cur().t} oleh ${cur().a}.`);
    },
    toggle() {
      if (!cur()) {
        if (catalog.length) {
          NM.play(catalog, 0);
          return true;
        }
        return false;
      }
      S.playing = !S.playing;
      intentionalPause = !S.playing;
      if (!S.playing) stopBgAudioBridge();
      paint();
      save();
      if (cur().id && window.NM_API) {
        if (S.playing) startPlayback(false);
        else audio.pause();
      } else {
        if (S.playing) startSimTimer();
        else stopSimTimer();
      }
      announce(S.playing ? `Melanjutkan ${cur().t}.` : `Dijeda: ${cur().t}.`);
      return true;
    },
    toggleLike(key, triggerBtn, trackObj) {
      if (!requireLogin('menyukai lagu atau koleksi', triggerBtn)) return false;
      S.liked[key] = !S.liked[key];
      if (!key.startsWith('card:')) {
        if (S.liked[key]) {
          const found = lookupTrackIdentity(trackObj || catalog.find((c) => c.t === key) || (cur()?.t === key ? cur() : key));
          if (found) {
            S.likedItems[key] = { id: found.id || '', t: found.t || key, a: found.a || 'NeyhraMusic', artistId: found.artistId || '', al: found.al || '', d: found.d || 0, img: found.img || '' };
            rememberTracksInVault([S.likedItems[key]], true);
            saveLikedItemsStore(S.likedItems);
            recordTasteEvent(found, 5);
          }
        } else {
          delete S.likedItems[key];
        }
      }
      paint();
      save();
      if (S.liked[key] && triggerBtn) {
        triggerBtn.classList.remove('is-popping');
        void triggerBtn.offsetWidth;
        triggerBtn.classList.add('is-popping');
      }
    },
    isFollowing(artistKey) {
      const k = artistKey || 'default';
      const map = loadFollowedMap();
      return Boolean(map[k] || S.following[k]);
    },
    setFollowing(artistKey, val, meta = {}) {
      if (!requireLogin('mengikuti artis')) return false;
      const k = artistKey || 'default';
      S.following[k] = Boolean(val);
      const map = loadFollowedMap();
      if (val) {
        map[k] = {
          key: k,
          id: meta.id || k,
          name: meta.name || k,
          img: meta.img || '',
          followedAt: Date.now()
        };
      } else {
        delete map[k];
      }
      saveFollowedMap(map);
      save();
    },
    getFollowedArtists() {
      const map = loadFollowedMap();
      return Object.values(map).sort((a, b) => (b.followedAt || 0) - (a.followedAt || 0));
    },
    bindTrackContainer(container, getQueue, getSourceName) {
      let lpTimer = null;
      let lpFired = false;
      let lpStartX = 0;
      let lpStartY = 0;

      const clearLp = () => {
        if (lpTimer) {
          clearTimeout(lpTimer);
          lpTimer = null;
        }
      };

      container.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        const row = e.target.closest('.track-row');
        if (!row || e.target.closest('button, input, a')) return;
        const touch = e.touches[0];
        lpStartX = touch.clientX;
        lpStartY = touch.clientY;
        lpFired = false;
        clearLp();
        lpTimer = setTimeout(() => {
          lpTimer = null;
          const q = getQueue();
          const item = q[Number(row.dataset.index)];
          if (!item) return;
          lpFired = true;
          try { navigator.vibrate?.(18); } catch {}
          openTrackContextMenu(
            { preventDefault() {}, stopPropagation() {}, clientX: lpStartX, clientY: lpStartY },
            item
          );
        }, 460);
      }, { passive: true });

      container.addEventListener('touchmove', (e) => {
        if (!lpTimer || !e.touches.length) return;
        const t = e.touches[0];
        if (Math.hypot(t.clientX - lpStartX, t.clientY - lpStartY) > 10) clearLp();
      }, { passive: true });

      container.addEventListener('touchend', clearLp, { passive: true });
      container.addEventListener('touchcancel', clearLp, { passive: true });

      container.addEventListener('contextmenu', (e) => {
        const row = e.target.closest('.track-row');
        if (!row) return;
        const q = getQueue();
        const item = q[Number(row.dataset.index)];
        if (item) openTrackContextMenu(e, item);
      });
      container.addEventListener('click', (e) => {
        if (lpFired) {
          lpFired = false;
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        const likeBtn = e.target.closest('[data-action="like-track"]');
        if (likeBtn) {
          const row = likeBtn.closest('.track-row');
          const item = row ? getQueue()[Number(row.dataset.index)] : null;
          NM.toggleLike(likeBtn.dataset.like, likeBtn, item);
          announce(S.liked[likeBtn.dataset.like] ? 'Ditambahkan ke Lagu Disukai.' : 'Dihapus dari Lagu Disukai.');
          return;
        }
        const playTrigger = e.target.closest('[data-action="play-track"]');
        if (playTrigger) {
          const row = playTrigger.closest('.track-row');
          if (!row) return;
          const q = getQueue();
          const idx = Number(row.dataset.index);
          const item = q[idx];
          if (!item) return;
          const same = cur() && (cur().id && item.id ? cur().id === item.id : cur().t === item.t);
          if (same) NM.toggle();
          else NM.play(q, idx, typeof getSourceName === 'function' ? getSourceName() : S.sourceName);
        }
      });
    },
    bindCardContainer(container, onPlayCard, getCardItem) {
      container.addEventListener('contextmenu', (e) => {
        if (typeof getCardItem !== 'function') return;
        const card = e.target.closest('.media-card');
        if (!card) return;
        const item = getCardItem(Number(card.dataset.cardIndex));
        if (!item) return;
        if (item.kind === 'track' && item.track) {
          openTrackContextMenu(e, item.track);
        } else if (item.kind === 'track' && item.id) {
          openTrackContextMenu(e, { id: item.id, t: item.t, a: item.d || 'NeyhraMusic', img: item.img || '', d: 0 });
        } else if (item.id && ['album', 'ep', 'single', 'playlist', 'public-playlist'].includes(item.kind)) {
          openAlbumContextMenu(e, { id: item.id, kind: item.kind, title: item.t || 'Playlist', desc: item.d || '', img: item.img || '' });
        }
      });
      container.addEventListener('click', (e) => {
        const likeBtn = e.target.closest('[data-action="like-card"]');
        if (likeBtn) {
          NM.toggleLike(likeBtn.dataset.like, likeBtn);
          return;
        }
        if (e.target.closest('a[href]')) return;
        const playBtn = e.target.closest('[data-action="play-card"]');
        if (playBtn) {
          onPlayCard(Number(playBtn.dataset.cardIndex), playBtn);
          return;
        }
        const card = e.target.closest('.media-card');
        if (!card) return;
        const link = card.querySelector('a.card-play-btn[href]');
        if (link) {
          softNavigate(link.getAttribute('href'));
          return;
        }
        const idx = Number(card.dataset.cardIndex);
        if (Number.isInteger(idx) && idx >= 0) {
          onPlayCard(idx, card);
        }
      });
    },
    enhanceSelects,
    syncCustomSelects,
    requireLogin,
    startTour: () => startOnboardingTour(true),
    navigate: (url) => softNavigate(url)
  });

  /* ---------- First-Visit Interactive Onboarding Spotlight Tour ---------- */
  function startOnboardingTour(force = false) {
    try {
      if (!force && localStorage.getItem(TOUR_KEY)) return;
    } catch (e) {}
    if ($('#nmTourRoot')) return;

    function isElVisible(el) {
      if (!el) return false;
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth;
    }

    function getSteps() {
      const vw = window.innerWidth;
      const isMobile = vw <= 840;
      const isPhone = vw <= 600;
      const list = [
        {
          sel: '#nmAuthArea',
          title: 'Masuk & Dapatkan ID Unik 6 Karakter',
          desc: 'Ketuk Masuk di pojok kanan atas untuk membuat akun dengan ID 6 karakter (huruf kapital & angka). Login diperlukan untuk membuat playlist dan menyukai lagu.'
        },
        {
          sel: isPhone ? '#nmMobileSearch' : '#nmSearchForm',
          fallback: '#nmSearchForm',
          title: 'Cari Lagu, Artis & Genre',
          desc: isPhone
            ? 'Ketuk ikon kaca pembesar di atas untuk mencari lagu, artis, atau genre musik favoritmu.'
            : 'Ketik judul lagu atau artis untuk melihat saran pencarian. Pilih saran atau tekan Enter untuk membuka halaman hasil pencarian lengkap.'
        },
        {
          sel: isMobile ? '#nmMobileMenu' : '#nmRail',
          title: isMobile ? 'Menu Navigasi, Playlist & Pengaturan' : 'Navigasi & Playlist Kamu',
          desc: isMobile
            ? 'Ketuk tombol menu di kiri atas untuk membuka Beranda, Cari, Artis, Lagu Disukai, Playlist, serta Pengaturan tema & impor Spotify.'
            : 'Panel kiri tetap diam saat di-scroll. Gunakan untuk berpindah antar Cari, Beranda, Artis, Lagu Disukai, dan daftar playlist milikmu.'
        },
        {
          sel: '#nmPlayer',
          title: 'Pemutar Musik, Full Player & Lirik',
          desc: isMobile
            ? 'Ketuk cover atau judul lagu di pemutar bawah untuk membuka Full Player dan mode Layar Penuh Lirik. Audio tetap berjalan saat berpindah halaman.'
            : 'Audio tetap berputar tanpa putus meski berpindah halaman. Klik cover lagu untuk layar penuh, ikon mic untuk panel lirik kanan, atau ikon antrean.'
        }
      ];
      if (!isMobile) {
        list.push({
          sel: '#nmSettingsBtn',
          title: 'Tema Warna & Import Playlist',
          desc: 'Buka Pengaturan untuk mengganti tema (termasuk Obsidian Pitch), bahasa terjemahan lirik, rotasi banner, dan impor playlist Spotify.'
        });
      }
      return list;
    }

    let steps = getSteps();
    let idx = -1; // -1 = Welcome prompt asking whether to start the tutorial
    const root = document.createElement('div');
    root.id = 'nmTourRoot';
    root.className = 'nm-tour-root';
    root.innerHTML = `
      <div class="nm-tour-backdrop" id="nmTourBackdrop"></div>
      <div class="nm-tour-ring" id="nmTourRing"></div>
      <div class="nm-tour-card" id="nmTourCard" role="dialog" aria-labelledby="nmTourTitle">
        <div class="nm-tour-top">
          <span class="nm-tour-step" id="nmTourStep">Panduan</span>
          <button type="button" class="nm-tour-skip" id="nmTourSkip">Lewati</button>
        </div>
        <div class="nm-tour-welcome-brand" id="nmTourWelcomeBrand">
          <img src="assets/logo.png" alt="NeyhraMusic" width="44" height="44">
        </div>
        <h3 class="nm-tour-title" id="nmTourTitle"></h3>
        <p class="nm-tour-desc" id="nmTourDesc"></p>
        <div class="nm-tour-actions">
          <button type="button" class="btn btn-ghost" id="nmTourPrev">Sebelumnya</button>
          <button type="button" class="btn btn-primary" id="nmTourNext">Mulai Tutorial</button>
        </div>
      </div>`;
    document.body.appendChild(root);

    const ring = $('#nmTourRing', root);
    const card = $('#nmTourCard', root);
    const welcomeBrand = $('#nmTourWelcomeBrand', root);
    const stepEl = $('#nmTourStep', root);
    const titleEl = $('#nmTourTitle', root);
    const descEl = $('#nmTourDesc', root);
    const prevBtn = $('#nmTourPrev', root);
    const nextBtn = $('#nmTourNext', root);

    function finishTour() {
      try {
        localStorage.setItem(TOUR_KEY, '1');
      } catch (e) {}
      window.removeEventListener('resize', positionStep);
      window.visualViewport?.removeEventListener('resize', positionStep);
      document.removeEventListener('keydown', onKey);
      root.classList.add('is-closing');
      setTimeout(() => root.remove(), 220);
    }

    function positionStep() {
      steps = getSteps();
      if (idx >= steps.length) idx = steps.length - 1;
      const vw = window.visualViewport?.width || window.innerWidth;
      const vh = window.visualViewport?.height || window.innerHeight;
      const margin = 12;

      if (idx === -1) {
        const cardW = Math.min(390, vw - margin * 2);
        card.style.width = `${cardW}px`;
        ring.style.display = 'none';
        welcomeBrand.hidden = false;
        stepEl.textContent = 'Panduan Awal';
        titleEl.textContent = 'Selamat Datang di NeyhraMusic';
        descEl.textContent =
          'Ruang dengar musik pribadimu sudah siap. Mau ikuti panduan singkat untuk mengenal tombol pencarian, pemutar, lirik, dan tempat login terlebih dahulu?';
        prevBtn.hidden = false;
        prevBtn.textContent = 'Nanti Saja';
        nextBtn.textContent = 'Mulai Tutorial';
        const cardH = card.offsetHeight || 240;
        card.style.left = `${Math.max(margin, Math.round((vw - cardW) / 2))}px`;
        card.style.top = `${Math.max(margin, Math.round((vh - cardH) / 2))}px`;
        return;
      }

      welcomeBrand.hidden = true;
      const s = steps[idx];
      let target = document.querySelector(s.sel);
      if (!isElVisible(target) && s.fallback) target = document.querySelector(s.fallback);
      const visibleTarget = isElVisible(target) ? target : null;

      stepEl.textContent = `${idx + 1} / ${steps.length}`;
      titleEl.textContent = s.title;
      descEl.textContent = s.desc;
      prevBtn.hidden = idx === 0;
      prevBtn.textContent = 'Sebelumnya';
      nextBtn.textContent = idx === steps.length - 1 ? 'Selesai' : 'Lanjut';

      const cardW = Math.min(350, vw - margin * 2);
      card.style.width = `${cardW}px`;

      if (visibleTarget) {
        let r = visibleTarget.getBoundingClientRect();
        if (r.top < 0 || r.bottom > vh) {
          window.scrollTo({ top: 0, behavior: 'instant' });
          r = visibleTarget.getBoundingClientRect();
        }
        const pad = 5;
        const rLeft = Math.max(4, r.left - pad);
        const rTop = Math.max(4, r.top - pad);
        const rW = Math.min(vw - rLeft - 4, r.width + pad * 2);
        const rH = Math.min(vh - rTop - 4, r.height + pad * 2);

        ring.style.display = 'block';
        ring.style.left = `${rLeft}px`;
        ring.style.top = `${rTop}px`;
        ring.style.width = `${Math.max(24, rW)}px`;
        ring.style.height = `${Math.max(24, rH)}px`;

        const cardH = card.offsetHeight || 200;
        const spaceBelow = vh - (r.bottom + 14) - margin;
        const spaceAbove = (r.top - 14) - margin;
        let top;
        if (spaceBelow >= cardH) {
          top = r.bottom + 14;
        } else if (spaceAbove >= cardH) {
          top = r.top - cardH - 14;
        } else {
          top = spaceBelow >= spaceAbove ? vh - cardH - margin : margin;
        }
        top = Math.max(margin, Math.min(vh - cardH - margin, top));

        let left = r.left + r.width / 2 - cardW / 2;
        if (vw <= 600) left = (vw - cardW) / 2;
        left = Math.max(margin, Math.min(vw - cardW - margin, left));

        card.style.left = `${Math.round(left)}px`;
        card.style.top = `${Math.round(top)}px`;
      } else {
        ring.style.display = 'none';
        const cardH = card.offsetHeight || 200;
        card.style.left = `${Math.max(margin, Math.round((vw - cardW) / 2))}px`;
        card.style.top = `${Math.max(margin, Math.round((vh - cardH) / 2))}px`;
      }
    }

    function onKey(e) {
      if (e.key === 'Escape') finishTour();
      else if (e.key === 'ArrowRight') {
        if (idx < steps.length - 1) { idx++; positionStep(); }
        else finishTour();
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        idx--; positionStep();
      }
    }

    $('#nmTourSkip', root).addEventListener('click', finishTour);
    $('#nmTourBackdrop', root).addEventListener('click', finishTour);
    prevBtn.addEventListener('click', () => {
      if (idx === -1) finishTour();
      else if (idx > 0) { idx--; positionStep(); }
    });
    nextBtn.addEventListener('click', () => {
      if (idx < steps.length - 1) { idx++; positionStep(); }
      else finishTour();
    });
    window.addEventListener('resize', positionStep);
    window.visualViewport?.addEventListener('resize', positionStep);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(positionStep);
  }

  if (page === 'home') {
    setTimeout(() => startOnboardingTour(false), 750);
  }

  /* ---------- Right-Click Context Menu for Artist Cards ---------- */
  function openArtistContextMenu(e, artist) {
    if (!artist || !artist.name || !ctxMenu) return;
    e.preventDefault();
    e.stopPropagation();
    const key = artist.id || artist.name;
    const following = NM.isFollowing(key);
    const href = artist.id ? artistHref(artist.id) : `/cari?q=${encodeURIComponent(artist.name)}`;

    ctxMenu.innerHTML = `
      <button type="button" class="ctx-btn" data-act="open-artist">
        <span class="ctx-btn-left">${I.artist}<span>Buka halaman artis</span></span>
      </button>
      <button type="button" class="ctx-btn" data-act="follow-artist">
        <span class="ctx-btn-left">${I.heart}<span>${following ? 'Berhenti mengikuti' : 'Ikuti artis'}</span></span>
      </button>
      <button type="button" class="ctx-btn" data-act="play-artist">
        <span class="ctx-btn-left">${I.play}<span>Putar lagu populer</span></span>
      </button>
      <div class="ctx-sep" role="separator"></div>
      <button type="button" class="ctx-btn" data-act="copy-artist">
        <span class="ctx-btn-left">${I.link}<span>Salin link artis</span></span>
      </button>`;

    ctxMenu.hidden = false;
    ctxMenu.classList.add('open');
    ctxMenu.setAttribute('aria-hidden', 'false');
    const pad = 10;
    const rect = ctxMenu.getBoundingClientRect();
    let x = e.clientX;
    let y = e.clientY;
    if (x + rect.width > window.innerWidth - pad) x = Math.max(pad, window.innerWidth - rect.width - pad);
    if (y + rect.height > window.innerHeight - pad) y = Math.max(pad, window.innerHeight - rect.height - pad);
    ctxMenu.style.left = `${x}px`;
    ctxMenu.style.top = `${y}px`;

    ctxMenu.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.act;
        closeContextMenu();
        if (act === 'open-artist') {
          softNavigate(href);
        } else if (act === 'follow-artist') {
          const next = !NM.isFollowing(key);
          NM.setFollowing(key, next, { id: artist.id || key, name: artist.name, img: artist.img || '' });
          toast(next ? `Mengikuti ${artist.name}.` : `Berhenti mengikuti ${artist.name}.`);
        } else if (act === 'play-artist') {
          toast(`Memuat lagu populer ${artist.name}...`);
          try {
            let list = [];
            if (artist.id && window.NM_API) {
              const prof = await NM_API.artist(artist.id);
              for (const sec of prof?.artist?.sections || prof?.sections || []) {
                for (const it of sec.items || []) {
                  if (it.type === 'song' || it.type === 'video') {
                    const m = NM_API.mapTrack(it);
                    if (m) list.push(m);
                  }
                }
              }
            }
            if (!list.length && window.NM_API) {
              const sr = await NM_API.search(artist.name, 'songs');
              list = (sr.results || []).map(NM_API.mapTrack).filter(Boolean);
            }
            if (list.length) NM.play(list.slice(0, 15), 0, artist.name);
            else toast('Lagu artis tidak ditemukan.');
          } catch (err) {
            toast('Gagal memuat lagu artis.');
          }
        } else if (act === 'copy-artist') {
          const full = new URL(href, window.location.origin).href;
          try {
            await navigator.clipboard.writeText(full);
            toast('Link artis disalin.');
          } catch (err) {
            toast('Gagal menyalin link.');
          }
        }
      });
    });
  }

  /* ---------- Right-Click Context Menu for Album & Collection Cards ---------- */
  async function fetchCollectionTracks(kind, id) {
    if (!window.NM_API || !id) return [];
    if (kind === 'public-playlist') {
      const res = await NM_API.publicPlaylist(id);
      const raw = res?.playlist?.tracks || [];
      const tracks = raw
        .map((tr) => (typeof tr === 'string' ? { t: tr, a: 'NeyhraMusic', d: 0, img: '' } : tr))
        .filter((tr) => tr && tr.t);
      if (tracks.length) NM.registerCatalog(tracks);
      return tracks;
    }
    const isAlbum = ['album', 'ep', 'single'].includes(kind);
    let tracks = [];
    try {
      const data = isAlbum ? await NM_API.album(id) : await NM_API.playlist(id);
      const col = isAlbum ? data?.album : data?.playlist;
      tracks = (col?.tracks || []).map(NM_API.mapTrack).filter(Boolean);
    } catch {
      const fb = isAlbum ? await NM_API.playlist(id) : await NM_API.album(id);
      const col = isAlbum ? fb?.playlist : fb?.album;
      tracks = (col?.tracks || []).map(NM_API.mapTrack).filter(Boolean);
    }
    if (tracks.length) NM.registerCatalog(tracks);
    return tracks;
  }

  function openAlbumContextMenu(e, album) {
    if (!album || !album.id || !ctxMenu) return;
    e.preventDefault();
    e.stopPropagation();
    const isPublicPl = album.kind === 'public-playlist';
    const isRemotePl = album.kind === 'playlist' || isPublicPl;
    const fetchKind = isPublicPl ? 'public-playlist' : isRemotePl ? 'playlist' : 'album';
    const labelType = isRemotePl ? 'playlist' : 'album';
    const playlists = S.playlists || [];
    const plSubHtml = `
      <button type="button" class="ctx-btn ctx-btn--accent" data-act="new-playlist-from-album">
        <span class="ctx-btn-left">${I.plus}<span>Buat playlist baru...</span></span>
      </button>
      ${playlists.length ? '<div class="ctx-sep" role="separator"></div>' + playlists.map((pl) => `<button type="button" class="ctx-btn" data-ctx-addpl-alb="${esc(pl.id)}">${esc(pl.name)}</button>`).join('') : ''}`;

    ctxMenu.innerHTML = `
      <button type="button" class="ctx-btn" data-act="play-album">
        <span class="ctx-btn-left">${I.play}<span>Putar ${labelType}</span></span>
      </button>
      <button type="button" class="ctx-btn" data-act="queue-album">
        <span class="ctx-btn-left">${I.queue}<span>Tambahkan ke antrean</span></span>
      </button>
      <div class="ctx-item-wrap">
        <button type="button" class="ctx-btn" data-ctx-toggle-sub>
          <span class="ctx-btn-left">${I.plus}<span>Tambahkan ke playlist</span></span>${I.chevRight}
        </button>
        <div class="ctx-sub">${plSubHtml}</div>
      </div>
      <div class="ctx-sep" role="separator"></div>
      <button type="button" class="ctx-btn" data-act="open-album">
        <span class="ctx-btn-left">${I.disc}<span>Lihat daftar lagu</span></span>
      </button>
      <button type="button" class="ctx-btn" data-act="copy-album">
        <span class="ctx-btn-left">${I.link}<span>Salin link ${labelType}</span></span>
      </button>`;

    ctxMenu.hidden = false;
    ctxMenu.classList.remove('flip-left');
    ctxMenu.classList.add('open');
    ctxMenu.setAttribute('aria-hidden', 'false');
    const mw = ctxMenu.offsetWidth || 250;
    const mh = ctxMenu.offsetHeight || 260;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(8, Math.min(e.clientX, vw - mw - 12));
    const top = Math.max(8, Math.min(e.clientY, vh - mh - 12));
    ctxMenu.style.left = left + 'px';
    ctxMenu.style.top = top + 'px';
    if (left + mw + 220 > vw) ctxMenu.classList.add('flip-left');

    ctxMenu.querySelectorAll('[data-ctx-toggle-sub]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        btn.closest('.ctx-item-wrap')?.classList.toggle('sub-open');
      });
    });

    ctxMenu.querySelectorAll('[data-ctx-addpl-alb]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!requireLogin(`menambahkan ${labelType} ke playlist`, btn)) {
          closeContextMenu();
          return;
        }
        const plId = btn.dataset.ctxAddplAlb;
        const targetPl = S.playlists.find((p) => p.id === plId);
        closeContextMenu();
        if (!targetPl) return;
        toast(`Mengambil lagu dari ${album.title}...`);
        try {
          const tracks = await fetchCollectionTracks(fetchKind, album.id);
          if (!tracks.length) {
            toast(`Tidak ada lagu yang bisa ditambahkan dari ${album.title}.`);
            return;
          }
          targetPl.tracks = targetPl.tracks || [];
          tracks.forEach((tr) => {
            targetPl.tracks.push({ id: tr.id || '', t: tr.t, a: tr.a, artistId: tr.artistId || '', al: tr.al || album.title || '', d: tr.d || 0, img: tr.img || album.img || '' });
          });
          saveStoredPlaylists(S.playlists);
          renderPlaylists();
          document.dispatchEvent(new CustomEvent('nm:playlist-updated'));
          toast(`${tracks.length} lagu dari "${album.title}" ditambahkan ke ${targetPl.name}.`);
        } catch (err) {
          toast(`Gagal memuat ${labelType}.`);
        }
      });
    });

    ctxMenu.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.act;
        closeContextMenu();
        if (act === 'open-album') {
          openRemoteCollection(fetchKind, album.id, album.title);
        } else if (act === 'play-album') {
          toast(`Memuat ${album.title}...`);
          try {
            const tracks = await fetchCollectionTracks(fetchKind, album.id);
            if (tracks.length) NM.play(tracks, 0, album.title);
            else toast(`Lagu ${labelType} tidak ditemukan.`);
          } catch (err) {
            toast(`Gagal memuat ${labelType}.`);
          }
        } else if (act === 'queue-album') {
          toast(`Menambahkan ${album.title} ke antrean...`);
          try {
            const tracks = await fetchCollectionTracks(fetchKind, album.id);
            if (!tracks.length) {
              toast(`Lagu ${labelType} tidak ditemukan.`);
              return;
            }
            tracks.forEach((tr) => S.queue.push({ ...tr }));
            if (S.i < 0) S.i = 0;
            save();
            renderQueueDrawer();
            toast(`${tracks.length} lagu dari "${album.title}" ditambahkan ke antrean.`);
          } catch (err) {
            toast(`Gagal memuat ${labelType}.`);
          }
        } else if (act === 'new-playlist-from-album') {
          if (!requireLogin('membuat playlist baru')) return;
          toast(`Menyiapkan lagu dari ${album.title}...`);
          try {
            const tracks = await fetchCollectionTracks(fetchKind, album.id);
            const cleanTracks = tracks.map((tr) => ({
              id: tr.id || '',
              t: tr.t,
              a: tr.a,
              artistId: tr.artistId || '',
              al: tr.al || album.title || '',
              d: tr.d || 0,
              img: tr.img || album.img || ''
            }));
            openCreatePlaylistWithTracks({
              defaultName: album.title || 'Playlist Baru',
              desc: album.desc || `Dibuat dari ${labelType} ${album.title}`,
              tracks: cleanTracks,
              stayOnPage: true
            });
          } catch (err) {
            toast(`Gagal memuat ${labelType}.`);
          }
        } else if (act === 'copy-album') {
          const targetPath = isPublicPl
            ? `/playlist?id=${encodeURIComponent(album.id)}&public=1`
            : `/playlist?remote=${isRemotePl ? 'playlist' : 'album'}&id=${encodeURIComponent(album.id)}${album.title ? `&title=${encodeURIComponent(album.title)}` : ''}`;
          const shareUrl = new URL(targetPath, window.location.origin).href;
          try {
            await navigator.clipboard.writeText(shareUrl);
            toast(`Link ${labelType} disalin.`);
          } catch (err) {
            toast('Gagal menyalin link.');
          }
        }
      });
    });
  }

  document.addEventListener('contextmenu', (e) => {
    const favCard = e.target.closest('.fav-artist-card');
    if (favCard) {
      const name = favCard.querySelector('.fav-artist-name')?.textContent?.trim() || '';
      const img = favCard.querySelector('img')?.getAttribute('src') || '';
      const rawHref = favCard.getAttribute('href') || '';
      let id = '';
      try {
        id = new URL(rawHref, window.location.origin).searchParams.get('id') || '';
      } catch (err) {}
      if (name) openArtistContextMenu(e, { id, name, img });
      return;
    }
    const card = e.target.closest('.media-card');
    if (card) {
      const mediaArtistLink = card.querySelector('a.card-play-btn[href*="/artis"]');
      if (mediaArtistLink) {
        const name = card.querySelector('.card-title')?.textContent?.trim() || '';
        const img = card.querySelector('img')?.getAttribute('src') || '';
        let id = '';
        try {
          id = new URL(mediaArtistLink.getAttribute('href'), window.location.origin).searchParams.get('id') || '';
        } catch (err) {}
        if (name) openArtistContextMenu(e, { id, name, img });
        return;
      }
      const cardKind = card.dataset.cardKind || '';
      const cardId = card.dataset.cardId || '';
      if (cardId && ['album', 'ep', 'single', 'playlist', 'public-playlist'].includes(cardKind)) {
        const title = card.dataset.cardTitle || card.querySelector('.card-title')?.textContent?.trim() || 'Album';
        const desc = card.dataset.cardDesc || card.querySelector('.card-desc')?.textContent?.trim() || '';
        const img = card.dataset.cardImg || card.querySelector('img')?.getAttribute('src') || '';
        openAlbumContextMenu(e, { id: cardId, kind: cardKind, title, desc, img });
      }
    }
  });

  /* ---------- Seamless SPA Soft-Navigation (Audio Never Stops Between Pages!) ---------- */
  let navAbort = null;
  let navSeq = 0;

  const SOFT_ROUTES_RE = /^\/(?:(?:index|cari|artis|playlist|pengaturan|profil|terbaru|statistik|changelog|teman)(?:\.html)?)?$/i;

  function syncSidebarActive(nextPage, targetUrl) {
    const u = new URL(targetUrl, window.location.origin);
    const plId = u.searchParams.get('id');
    document.querySelectorAll('#nmRail .nav-link').forEach((a) => {
      const href = a.getAttribute('href') || '';
      let active = false;
      if (nextPage === 'search' && (href === '/cari' || href.includes('cari.html'))) active = true;
      else if (nextPage === 'home' && (href === '/' || href.includes('index.html'))) active = true;
      else if (nextPage === 'artist' && (href === '/artis' || href.includes('artis.html'))) active = true;
      else if (nextPage === 'settings' && (href === '/pengaturan' || href.includes('pengaturan.html'))) active = true;
      else if (nextPage === 'stats' && (href === '/statistik' || href.includes('statistik.html'))) active = true;
      else if (nextPage === 'friends' && (href === '/teman' || href.includes('teman.html'))) active = true;
      else if (nextPage === 'playlist' && plId === 'liked' && href.includes('id=liked')) active = true;
      a.classList.toggle('active', active);
      if (active) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  const nmRouteBarEl = $('#nmRouteBar');
  function setRouteBar(state) {
    if (!nmRouteBarEl) return;
    if (state === 'start') {
      nmRouteBarEl.classList.remove('is-done');
      void nmRouteBarEl.offsetWidth;
      nmRouteBarEl.classList.add('is-active');
    } else {
      nmRouteBarEl.classList.remove('is-active');
      nmRouteBarEl.classList.add('is-done');
    }
  }

  async function softNavigate(url, push = true) {
    const target = new URL(url, window.location.origin);
    if (target.origin !== window.location.origin) {
      window.location.href = target.href;
      return;
    }
    if (!SOFT_ROUTES_RE.test(target.pathname)) {
      window.location.href = target.href;
      return;
    }
    setRouteBar('start');
    if (/^\/embed(\.html)?$/i.test(target.pathname)) {
      window.location.href = target.href;
      return;
    }

    const seq = ++navSeq;
    closeDrawer();
    closeContextMenu();
    $('#nmUserMenu')?.classList.remove('open');
    hideSuggestions();

    try {
      const res = await fetch(target.href, { headers: { 'X-NM-SoftNav': '1' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const html = await res.text();
      if (seq !== navSeq) return;

      const parsed = new DOMParser().parseFromString(html, 'text/html');
      const nextMain = parsed.querySelector('#main-content');
      const curMain = document.getElementById('main-content');
      if (!nextMain || !curMain) {
        window.location.href = target.href;
        return;
      }

      if (navAbort) navAbort.abort();
      navAbort = new AbortController();

      const nextPage = parsed.body?.dataset?.page || 'home';
      document.title = parsed.title || document.title;
      document.body.dataset.page = nextPage;
      if (push) {
        history.pushState({ nmSoft: true }, '', target.pathname + target.search + target.hash);
      }

      curMain.className = nextMain.className;
      curMain.innerHTML = nextMain.innerHTML;
      window.scrollTo(0, 0);

      syncSidebarActive(nextPage, target.href);
      renderPlaylists();
      hydrateMediaSlots(curMain);
      enhanceSelects(curMain);
      curMain.classList.remove('nm-page-enter');
      void curMain.offsetWidth;
      curMain.classList.add('nm-page-enter');
      setRouteBar('done');

      /* Execute target page's inline script with scoped AbortController so old listeners auto-clean */
      const scripts = Array.from(parsed.querySelectorAll('body script:not([src])'));
      const sig = navAbort.signal;
      const origDocAdd = document.addEventListener.bind(document);
      const origWinAdd = window.addEventListener.bind(window);
      document.addEventListener = (type, fn, opts) => {
        const merged = typeof opts === 'object' ? { ...opts, signal: sig } : { capture: Boolean(opts), signal: sig };
        return origDocAdd(type, fn, merged);
      };
      window.addEventListener = (type, fn, opts) => {
        if (type === 'DOMContentLoaded' && typeof fn === 'function') {
          try {
            fn();
          } catch (err) {
            console.error(err);
          }
          return;
        }
        const merged = typeof opts === 'object' ? { ...opts, signal: sig } : { capture: Boolean(opts), signal: sig };
        return origWinAdd(type, fn, merged);
      };
      try {
        for (const s of scripts) {
          const code = s.textContent || '';
          if (code.trim()) new Function(code)();
        }
      } finally {
        document.addEventListener = origDocAdd;
        window.addEventListener = origWinAdd;
      }
      enhanceSelects(curMain);
      paint();
    } catch (err) {
      window.location.href = target.href;
    }
  }

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const raw = a.getAttribute('href') || '';
    if (!raw || raw.startsWith('#') || raw.startsWith('mailto:') || raw.startsWith('/api/')) return;
    const u = new URL(a.href, window.location.origin);
    if (u.origin !== window.location.origin) return;
    if (!SOFT_ROUTES_RE.test(u.pathname) || /^\/embed(\.html)?$/i.test(u.pathname)) return;
    e.preventDefault();
    softNavigate(u.href, true);
  });

  window.addEventListener('popstate', () => {
    softNavigate(window.location.href, false);
  });

  /* ---------- Custom Animated Dropdowns for ALL <select> Elements ---------- */
  function syncCustomSelects(root = document) {
    const wraps = [];
    if (root && root.classList && root.classList.contains('nm-select')) {
      wraps.push(root);
    }
    if (root && typeof root.querySelectorAll === 'function') {
      root.querySelectorAll('.nm-select').forEach((w) => wraps.push(w));
    }
    wraps.forEach((wrap) => {
      const sel = wrap.querySelector('select');
      const labelEl = wrap.querySelector('.nm-select-label');
      if (!sel || !labelEl) return;
      const opt = sel.options[sel.selectedIndex] || sel.options[0];
      labelEl.textContent = opt ? opt.textContent : '';
      wrap.querySelectorAll('.nm-select-opt').forEach((btn) => {
        const active = btn.dataset.val === sel.value;
        btn.classList.toggle('is-selected', active);
        btn.setAttribute('aria-selected', String(active));
      });
    });
  }

  function enhanceSelects(root = document) {
    root.querySelectorAll('select:not([data-nm-enhanced])').forEach((sel) => {
      sel.setAttribute('data-nm-enhanced', '1');
      const wrap = document.createElement('div');
      wrap.className = 'nm-select';
      sel.parentNode.insertBefore(wrap, sel);
      wrap.appendChild(sel);
      sel.classList.add('nm-select-native');
      sel.tabIndex = -1;

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'nm-select-trigger';
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.innerHTML = `<span class="nm-select-label"></span><span class="nm-select-chev" aria-hidden="true">${I.down}</span>`;

      const menu = document.createElement('div');
      menu.className = 'nm-select-menu';
      menu.setAttribute('role', 'listbox');

      const buildOptions = () => {
        menu.innerHTML = Array.from(sel.options)
          .map(
            (o) =>
              `<button type="button" class="nm-select-opt" role="option" data-val="${esc(o.value)}" aria-selected="${o.value === sel.value}"><span>${esc(o.textContent)}</span><span class="nm-select-check" aria-hidden="true">✓</span></button>`
          )
          .join('');
        menu.querySelectorAll('.nm-select-opt').forEach((btn) => {
          btn.addEventListener('click', () => {
            sel.value = btn.dataset.val;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            syncCustomSelects(wrap);
            closeMenu();
            trigger.focus();
          });
        });
      };

      const closeMenu = () => {
        wrap.classList.remove('open');
        trigger.setAttribute('aria-expanded', 'false');
      };

      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !wrap.classList.contains('open');
        document.querySelectorAll('.nm-select.open').forEach((other) => {
          if (other !== wrap) {
            other.classList.remove('open');
            other.querySelector('.nm-select-trigger')?.setAttribute('aria-expanded', 'false');
          }
        });
        wrap.classList.toggle('open', willOpen);
        trigger.setAttribute('aria-expanded', String(willOpen));
      });

      sel.addEventListener('change', () => syncCustomSelects(wrap));
      buildOptions();
      wrap.appendChild(trigger);
      wrap.appendChild(menu);
      syncCustomSelects(wrap);
    });
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.nm-select')) {
      document.querySelectorAll('.nm-select.open').forEach((w) => {
        w.classList.remove('open');
        w.querySelector('.nm-select-trigger')?.setAttribute('aria-expanded', 'false');
      });
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.nm-select.open').forEach((w) => {
        w.classList.remove('open');
        w.querySelector('.nm-select-trigger')?.setAttribute('aria-expanded', 'false');
      });
    }
  });
  enhanceSelects(document);

  $('#nmPP').addEventListener('click', () => NM.toggle());
  $('#nmNext').addEventListener('click', () => go(1));
  $('#nmPrev').addEventListener('click', () => {
    if (S.pos > 3) {
      S.pos = 0;
      if (loadedTrackId) audio.currentTime = 0;
      paint();
    } else {
      go(-1);
    }
    save();
  });
  $('#nmShuf').addEventListener('click', () => {
    shuffleQueueNow();
  });
  $('#nmRep').addEventListener('click', () => {
    const curMode = S.repeat === 'one' || S.repeat === true ? 'one' : (S.repeat === 'all' ? 'all' : 'off');
    const nextMode = curMode === 'off' ? 'all' : (curMode === 'all' ? 'one' : 'off');
    S.repeat = nextMode;
    paint();
    save();
    toast(
      nextMode === 'all'
        ? 'Ulangi playlist aktif'
        : nextMode === 'one'
          ? 'Ulangi 1 lagu aktif'
          : 'Pengulangan dimatikan'
    );
  });
  $('#nmHeart').addEventListener('click', (e) => {
    const t = cur();
    if (t) NM.toggleLike(t.t, e.currentTarget);
  });
  seekEl?.addEventListener('input', () => {
    if (!cur()) return;
    S.pos = Number(seekEl.value);
    if (loadedTrackId && Number.isFinite(audio.duration)) {
      audio.currentTime = S.pos;
    }
    tick();
    save();
  });
  function syncVolumeUI() {
    applyAudioVolume();
    const effective = S.muted ? 0 : S.vol;
    if (volEl) {
      volEl.value = String(effective);
      volEl.style.setProperty('--val', `${effective}%`);
    }
    const muteBtn = $('#nmMute');
    if (muteBtn) {
      muteBtn.innerHTML = S.muted || S.vol === 0 ? I.mute : I.vol;
      muteBtn.setAttribute('aria-pressed', String(S.muted || S.vol === 0));
    }
  }
  volEl?.addEventListener('input', () => {
    S.vol = Number(volEl.value);
    S.muted = S.vol === 0;
    syncVolumeUI();
    save();
  });
  $('#nmMute')?.addEventListener('click', () => {
    S.muted = !S.muted;
    if (!S.muted && S.vol === 0) S.vol = 50;
    syncVolumeUI();
    save();
  });

  window.addEventListener('beforeunload', save);
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      save();
      if (S.playing && !audio.paused && !isDummySilentSrc()) {
        updateMediaSessionPosition();
      }
    } else if (document.visibilityState === 'visible') {
      // Auto-recover if mobile OS or transient network drop paused/stalled audio while S.playing was true
      if (S.playing && !intentionalPause && loadedTrackId && !isStartingPlayback && !isDummySilentSrc()) {
        if (audio.ended) {
          go(1);
        } else if (audio.paused && audio.readyState >= 2) {
          audio.play().catch(() => {
            recoverAudioStream(loadedTrackId, audio.currentTime || S.pos || 0);
          });
        } else if (audio.paused || audio.readyState < 2) {
          recoverAudioStream(loadedTrackId, audio.currentTime || S.pos || 0, { soft: true });
        }
      }
    }
  });
  window.addEventListener('online', () => {
    if (S.playing && !intentionalPause && loadedTrackId && !isStartingPlayback && (audio.paused || audio.readyState < 2)) {
      retryStage = 0;
      recoverAudioStream(loadedTrackId, audio.currentTime || S.pos || 0, { soft: true });
    }
  });

  // Hover / touch intent pre-resolve: saat kursor hover 150ms atau jari menyentuh baris lagu, langsung hangatkan URL stream
  let hoverPrefetchTimer = null;
  const triggerIntentPrefetch = (target) => {
    if (!window.NM_API?.prefetchAudioUrl || isSlowOrSaveData()) return;
    const row = target?.closest?.('.track-row[data-id]');
    const id = row?.dataset?.id;
    if (!id || id === loadedTrackId || NM_API.peekAudioUrl?.(id) || NM_API.peekCachedAudioBlobUrl?.(id)) return;
    clearTimeout(hoverPrefetchTimer);
    hoverPrefetchTimer = setTimeout(() => {
      NM_API.prefetchAudioUrl(id);
    }, 150);
  };
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'mouse') triggerIntentPrefetch(e.target);
  }, { passive: true });
  document.addEventListener('touchstart', (e) => {
    triggerIntentPrefetch(e.target);
  }, { passive: true });

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => {
        if (!cur()) return;
        intentionalPause = false;
        S.playing = true;
        paint();
        save();
        startPlayback(false);
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        intentionalPause = true;
        S.playing = false;
        stopBgAudioBridge();
        audio.pause();
        paint();
        save();
      });
      navigator.mediaSession.setActionHandler('stop', () => {
        intentionalPause = true;
        S.playing = false;
        stopBgAudioBridge();
        audio.pause();
        paint();
        save();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => go(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => go(1));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details?.seekTime === undefined || !loadedTrackId) return;
        try { audio.currentTime = details.seekTime; } catch {}
        S.pos = details.seekTime;
        tick();
        updateMediaSessionPosition();
      });
    } catch (e) {}
  }
  hydrateMediaSlots(document);

  // Instant zero-reload hydration setelah refresh:
  // Jika lagu terakhir sudah tersimpan di browser Cache API, langsung muat ke audio.src di posisi S.pos tanpa request jaringan!
  async function hydrateRestoredTrack() {
    const t = cur();
    if (!t || !t.id || !window.NM_API) {
      if (S.playing && t && !t.id) startSimTimer();
      return;
    }

    // Cek local Cache API dulu (0ms, tanpa muat ulang dari server)
    let blobUrl = null;
    if (typeof NM_API.getCachedAudioBlobUrl === 'function') {
      blobUrl = await NM_API.getCachedAudioBlobUrl(t.id).catch(() => null);
    }

    // Jika user sudah klik lagu lain saat async berjalan, batalkan
    if (cur()?.id !== t.id || loadedTrackId) return;

    if (blobUrl) {
      loadedTrackId = t.id;
      pendingSeekPos = S.pos > 0 ? S.pos : 0;
      NM_API.setActiveBlobUrl?.(blobUrl);
      audio.src = blobUrl;
      applyAudioVolume();

      if (wasPlayingBeforeReload) {
        try {
          await audio.play();
          S.playing = true;
          paint();
          scheduleUpcomingPrefetch();
          return;
        } catch {
          // Browser memblokir autoplay setelah refresh: tampilkan tombol Play siap klik 1x (tanpa double-click & tanpa muat ulang)
          S.playing = false;
          paint();
          save();
          return;
        }
      }
      return;
    }

    // Belum ada di Cache API lokal: pastikan tombol tidak nyangkut di ikon Pause setelah refresh,
    // dan hangatkan URL stream di background supaya 1x klik Play langsung jalan cepat
    if (wasPlayingBeforeReload) {
      S.playing = false;
      paint();
      save();
    }
    if (!isSlowOrSaveData() && typeof NM_API.prefetchAudioUrl === 'function') {
      NM_API.prefetchAudioUrl(t.id);
    }
  }

  /* ---------- Lazy-loaded Extras: Ambience Mixer & Shareable Lyric Card PNG ---------- */
  let extrasModulePromise = null;
  let extrasModuleIncludesMograph = false;
  function ensureExtrasModule(opts = {}) {
    const wantMograph = isVerifiedUser() || Boolean(opts?.includeMograph);
    if (window.NM_EXTRAS && (!wantMograph || window.NM_MOGRAPH)) return Promise.resolve(window.NM_EXTRAS);
    if (extrasModulePromise && (!wantMograph || extrasModuleIncludesMograph)) return extrasModulePromise;
    const loadLegacy = () => {
      if (window.NM_EXTRAS) return Promise.resolve(window.NM_EXTRAS);
      return new Promise((resolve, reject) => {
        const existing = document.querySelector('script[src="/extras.js"]');
        if (existing) {
          if (window.NM_EXTRAS) return resolve(window.NM_EXTRAS);
          existing.addEventListener('load', () => (window.NM_EXTRAS ? resolve(window.NM_EXTRAS) : reject(new Error('NM_EXTRAS missing'))), { once: true });
          existing.addEventListener('error', () => reject(new Error('Gagal memuat modul ekstra')), { once: true });
          return;
        }
        const s = document.createElement('script');
        s.src = '/extras.js';
        s.async = true;
        s.onload = () => (window.NM_EXTRAS ? resolve(window.NM_EXTRAS) : reject(new Error('NM_EXTRAS missing')));
        s.onerror = () => reject(new Error('Gagal memuat modul ekstra'));
        document.head.appendChild(s);
      });
    };
    if (!wantMograph) {
      extrasModuleIncludesMograph = false;
      extrasModulePromise = loadLegacy().catch((err) => {
        extrasModulePromise = null;
        throw err;
      });
      return extrasModulePromise;
    }
    extrasModuleIncludesMograph = true;
    extrasModulePromise = import('/mograph/index.js')
      .then((mod) => (typeof mod?.initMograph === 'function' ? mod.initMograph() : loadLegacy()))
      .catch(() => {
        extrasModuleIncludesMograph = false;
        return loadLegacy();
      })
      .catch((err) => {
        extrasModulePromise = null;
        extrasModuleIncludesMograph = false;
        throw err;
      });
    return extrasModulePromise;
  }

  // --- 5-Band Web Audio API Equalizer + Opt-In Advanced Studio FX ---
  const EQ_FREQS = [
    { hz: 60, label: '60Hz', type: 'lowshelf' },
    { hz: 230, label: '230Hz', type: 'peaking' },
    { hz: 910, label: '910Hz', type: 'peaking' },
    { hz: 3600, label: '3.6k', type: 'peaking' },
    { hz: 14000, label: '14k', type: 'highshelf' }
  ];
  const EQ_PRESETS = [
    { id: 'flat', name: 'Flat', gains: [0, 0, 0, 0, 0], fx: { reverb: 0, bassBoost: 0, spatial: 0, compressor: false } },
    { id: 'bass', name: 'Bass Boost', gains: [6, 4, 0, -1, 1], fx: { reverb: 0, bassBoost: 35, spatial: 10, compressor: true } },
    { id: 'vocal', name: 'Vocal', gains: [-2, 1, 4, 3, 1], fx: { reverb: 12, bassBoost: 0, spatial: 15, compressor: true } },
    { id: 'lofi', name: 'Lo-Fi', gains: [3, 2, -1, -3, -5], fx: { reverb: 22, bassBoost: 15, spatial: 20, compressor: false } },
    { id: 'night', name: 'Late Night', gains: [4, 2, 1, -2, -4], fx: { reverb: 18, bassBoost: 20, spatial: 25, compressor: true } },
    { id: 'hall', name: 'Concert Hall', gains: [2, 1, 0, 2, 3], fx: { reverb: 55, bassBoost: 15, spatial: 45, compressor: true }, advOnly: true },
    { id: 'club', name: 'Club Bass', gains: [7, 5, -1, 1, 2], fx: { reverb: 20, bassBoost: 65, spatial: 35, compressor: true }, advOnly: true },
    { id: 'studio', name: 'Studio Warm', gains: [2, 3, 1, 1, 0], fx: { reverb: 10, bassBoost: 20, spatial: 20, compressor: true }, advOnly: true }
  ];

  let eqCtx = null;
  let eqSource = null;
  let eqFilters = [];
  let eqSubBass = null;
  let eqComp = null;
  let eqDryGain = null;
  let eqReverbNode = null;
  let eqReverbGain = null;
  let eqSpatialGain = null;
  let eqAnalyser = null;
  let eqAnalyserBuf = null;
  let eqGraphFailed = false;
  let eqPop = null;
  const eqBtn = $('#nmEqBtn');

  function normalizedEqBands() {
    if (Array.isArray(P.eqBands) && P.eqBands.length === 5) {
      return P.eqBands.map((v) => Math.max(-12, Math.min(12, Math.round((Number(v) || 0) * 2) / 2)));
    }
    return [0, 0, 0, 0, 0];
  }

  function createProceduralReverbIR(ctx, seconds = 2.0, decay = 2.6) {
    const rate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.55;
      }
    }
    return impulse;
  }

  function sampleCurrentAudioRms() {
    if (!eqAnalyser || !eqAnalyserBuf) return null;
    try {
      eqAnalyser.getByteTimeDomainData(eqAnalyserBuf);
      let sum = 0;
      for (let i = 0; i < eqAnalyserBuf.length; i++) {
        const v = (eqAnalyserBuf[i] - 128) / 128;
        sum += v * v;
      }
      return Math.sqrt(sum / eqAnalyserBuf.length);
    } catch {
      return null;
    }
  }

  function ensureEqGraph(resumeCtx = false) {
    if (eqGraphFailed) return false;
    try {
      if (!eqCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { eqGraphFailed = true; return false; }
        eqCtx = new AC();
        eqSource = eqCtx.createMediaElementSource(audio);
        eqFilters = EQ_FREQS.map((spec) => {
          const f = eqCtx.createBiquadFilter();
          f.type = spec.type;
          f.frequency.value = spec.hz;
          if (spec.type === 'peaking') f.Q.value = 1.1;
          f.gain.value = 0;
          return f;
        });

        eqSubBass = eqCtx.createBiquadFilter();
        eqSubBass.type = 'lowshelf';
        eqSubBass.frequency.value = 45;
        eqSubBass.gain.value = 0;

        eqComp = eqCtx.createDynamicsCompressor();
        eqComp.threshold.value = 0;
        eqComp.knee.value = 0;
        eqComp.ratio.value = 1;
        eqComp.attack.value = 0.008;
        eqComp.release.value = 0.18;

        const master = eqCtx.createGain();
        master.gain.value = 1;

        eqDryGain = eqCtx.createGain();
        eqDryGain.gain.value = 1;

        eqReverbNode = eqCtx.createConvolver();
        eqReverbNode.buffer = createProceduralReverbIR(eqCtx, 2.0, 2.6);
        eqReverbGain = eqCtx.createGain();
        eqReverbGain.gain.value = 0;

        const splitter = eqCtx.createChannelSplitter(2);
        const merger = eqCtx.createChannelMerger(2);
        const delayR = eqCtx.createDelay(0.05);
        delayR.delayTime.value = 0.011;
        eqSpatialGain = eqCtx.createGain();
        eqSpatialGain.gain.value = 0;

        eqAnalyser = eqCtx.createAnalyser();
        eqAnalyser.fftSize = 256;
        eqAnalyserBuf = new Uint8Array(eqAnalyser.fftSize);

        let node = eqSource;
        eqFilters.forEach((f) => {
          node.connect(f);
          node = f;
        });
        node.connect(eqSubBass);
        eqSubBass.connect(eqComp);

        // Dry path
        eqComp.connect(eqDryGain);
        eqDryGain.connect(master);

        // Reverb wet path
        eqComp.connect(eqReverbNode);
        eqReverbNode.connect(eqReverbGain);
        eqReverbGain.connect(master);

        // 3D Spatial stereo widener path
        eqComp.connect(splitter);
        splitter.connect(merger, 0, 0);
        splitter.connect(delayR, 1);
        delayR.connect(merger, 0, 1);
        merger.connect(eqSpatialGain);
        eqSpatialGain.connect(master);

        master.connect(eqAnalyser);
        eqAnalyser.connect(eqCtx.destination);
      }
      if (resumeCtx && eqCtx.state === 'suspended') {
        eqCtx.resume().catch(() => {});
      }
      applyEqGainsToNodes();
      return true;
    } catch {
      eqGraphFailed = true;
      return false;
    }
  }

  function applyEqGainsToNodes() {
    if (!eqFilters.length) return;
    const bands = normalizedEqBands();
    const active = Boolean(P.eqEnabled);
    const adv = active && Boolean(P.eqAdvanced);
    const now = eqCtx ? eqCtx.currentTime : 0;

    eqFilters.forEach((f, i) => {
      const target = active ? bands[i] : 0;
      try { f.gain.setTargetAtTime(target, now, 0.02); } catch { f.gain.value = target; }
    });

    const subDb = adv ? (Math.max(0, Math.min(100, Number(P.eqBassBoost) || 0)) / 100) * 9 : 0;
    const revWet = adv ? (Math.max(0, Math.min(100, Number(P.eqReverb) || 0)) / 100) * 0.65 : 0;
    const spWet = adv ? (Math.max(0, Math.min(100, Number(P.eqSpatial) || 0)) / 100) * 0.55 : 0;
    const dryLevel = Math.max(0.65, 1 - revWet * 0.35 - spWet * 0.25);

    try {
      eqSubBass?.gain.setTargetAtTime(subDb, now, 0.025);
      eqReverbGain?.gain.setTargetAtTime(revWet, now, 0.03);
      eqSpatialGain?.gain.setTargetAtTime(spWet, now, 0.03);
      eqDryGain?.gain.setTargetAtTime(dryLevel, now, 0.03);
      if (eqComp) {
        const compOn = adv && Boolean(P.eqCompressor);
        eqComp.threshold.setTargetAtTime(compOn ? -20 : 0, now, 0.03);
        eqComp.knee.setTargetAtTime(compOn ? 18 : 0, now, 0.03);
        eqComp.ratio.setTargetAtTime(compOn ? 4 : 1, now, 0.03);
      }
    } catch {}
  }

  function applyEqSettings() {
    if (P.eqEnabled) {
      ensureEqGraph(true);
    } else if (eqFilters.length) {
      applyEqGainsToNodes();
    }
    if (eqBtn) {
      eqBtn.classList.toggle('is-eq-active', Boolean(P.eqEnabled));
      eqBtn.setAttribute('aria-pressed', String(Boolean(P.eqEnabled)));
    }
    document.dispatchEvent(new CustomEvent('nm:eq-change', { detail: NM.getEqState() }));
  }

  function applyEqPreset(presetId) {
    const found = EQ_PRESETS.find((x) => x.id === presetId) || EQ_PRESETS[0];
    P.eqPreset = found.id;
    P.eqBands = [...found.gains];
    if (P.eqAdvanced && found.fx) {
      P.eqReverb = found.fx.reverb;
      P.eqBassBoost = found.fx.bassBoost;
      P.eqSpatial = found.fx.spatial;
      P.eqCompressor = Boolean(found.fx.compressor);
    } else if (found.id === 'flat') {
      P.eqReverb = 0;
      P.eqBassBoost = 0;
      P.eqSpatial = 0;
      P.eqCompressor = false;
    }
    if (found.id !== 'flat' && !P.eqEnabled) P.eqEnabled = true;
    savePrefs();
    applyEqSettings();
    syncEqUi();
  }

  function setEqBandGain(idx, db) {
    const bands = normalizedEqBands();
    if (idx < 0 || idx >= 5) return;
    bands[idx] = Math.max(-12, Math.min(12, Math.round((Number(db) || 0) * 2) / 2));
    P.eqBands = bands;
    const match = EQ_PRESETS.find((pr) => pr.gains.every((g, i) => g === bands[i]));
    P.eqPreset = match ? match.id : 'custom';
    if (!P.eqEnabled) P.eqEnabled = true;
    savePrefs();
    applyEqSettings();
    syncEqUi();
  }

  function setEqFx(key, val) {
    if (key === 'compressor') {
      P.eqCompressor = Boolean(val);
    } else if (key === 'reverb') {
      P.eqReverb = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
    } else if (key === 'bassBoost') {
      P.eqBassBoost = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
    } else if (key === 'spatial') {
      P.eqSpatial = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
    }
    P.eqPreset = 'custom';
    if (!P.eqEnabled) P.eqEnabled = true;
    savePrefs();
    applyEqSettings();
    syncEqUi();
  }

  function buildEqCurvePath(bands, active) {
    const W = 280, H = 56, padX = 16, padY = 8;
    const pts = bands.map((db, i) => {
      const x = padX + (i / 4) * (W - padX * 2);
      const val = active ? db : 0;
      const y = H / 2 - (val / 12) * ((H - padY * 2) / 2);
      return [x, y];
    });
    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const cx = ((pts[i][0] + pts[i + 1][0]) / 2).toFixed(1);
      d += ` C ${cx} ${pts[i][1].toFixed(1)}, ${cx} ${pts[i + 1][1].toFixed(1)}, ${pts[i + 1][0].toFixed(1)} ${pts[i + 1][1].toFixed(1)}`;
    }
    const area = `${d} L ${pts[pts.length - 1][0].toFixed(1)} ${H} L ${pts[0][0].toFixed(1)} ${H} Z`;
    return { line: d, area, pts };
  }

  function syncEqUi() {
    if (eqBtn) {
      eqBtn.classList.toggle('is-eq-active', Boolean(P.eqEnabled));
      eqBtn.setAttribute('aria-pressed', String(Boolean(P.eqEnabled)));
    }
    if (!eqPop) return;
    const active = Boolean(P.eqEnabled);
    const adv = Boolean(P.eqAdvanced);
    const bands = normalizedEqBands();
    eqPop.classList.toggle('is-disabled', !active);
    eqPop.classList.toggle('is-advanced', adv);
    const sw = eqPop.querySelector('#nmEqSwitch');
    if (sw) sw.setAttribute('aria-checked', String(active));
    const badge = eqPop.querySelector('#nmEqBadge');
    if (badge) {
      const pr = EQ_PRESETS.find((x) => x.id === P.eqPreset);
      badge.textContent = active ? (pr ? pr.name : 'Kustom') : 'Mati';
    }
    eqPop.querySelectorAll('[data-eq-preset]').forEach((btn) => {
      const isAdvPreset = btn.dataset.eqAdv === '1';
      btn.hidden = isAdvPreset && !adv;
      btn.classList.toggle('is-active', active && btn.dataset.eqPreset === P.eqPreset);
    });
    bands.forEach((db, i) => {
      const inp = eqPop.querySelector(`[data-eq-band="${i}"]`);
      const valEl = eqPop.querySelector(`[data-eq-val="${i}"]`);
      if (inp) {
        inp.value = String(db);
        syncSliderVisual(inp, ((db + 12) / 24) * 100);
      }
      if (valEl) valEl.textContent = db > 0 ? `+${db}` : `${db}`;
    });

    const advSec = eqPop.querySelector('#nmEqAdvSection');
    if (advSec) advSec.hidden = !adv;
    const advHint = eqPop.querySelector('#nmEqAdvHint');
    if (advHint) advHint.hidden = adv;

    const rev = Math.max(0, Math.min(100, Number(P.eqReverb) || 0));
    const sub = Math.max(0, Math.min(100, Number(P.eqBassBoost) || 0));
    const sp = Math.max(0, Math.min(100, Number(P.eqSpatial) || 0));
    const revInp = eqPop.querySelector('#nmEqReverb');
    const subInp = eqPop.querySelector('#nmEqSubBass');
    const spInp = eqPop.querySelector('#nmEqSpatial');
    const compSw = eqPop.querySelector('#nmEqCompSwitch');
    if (revInp) { revInp.value = String(rev); syncSliderVisual(revInp, rev); }
    if (subInp) { subInp.value = String(sub); syncSliderVisual(subInp, sub); }
    if (spInp) { spInp.value = String(sp); syncSliderVisual(spInp, sp); }
    const revVal = eqPop.querySelector('#nmEqReverbVal');
    const subVal = eqPop.querySelector('#nmEqSubBassVal');
    const spVal = eqPop.querySelector('#nmEqSpatialVal');
    if (revVal) revVal.textContent = `${rev}%`;
    if (subVal) subVal.textContent = `${sub}%`;
    if (spVal) spVal.textContent = `${sp}%`;
    if (compSw) compSw.setAttribute('aria-checked', String(Boolean(P.eqCompressor)));

    const curve = buildEqCurvePath(bands, active);
    const lineEl = eqPop.querySelector('#nmEqLine');
    const areaEl = eqPop.querySelector('#nmEqArea');
    if (lineEl) lineEl.setAttribute('d', curve.line);
    if (areaEl) areaEl.setAttribute('d', curve.area);
    curve.pts.forEach(([x, y], i) => {
      const dot = eqPop.querySelector(`#nmEqDot${i}`);
      if (dot) {
        dot.setAttribute('cx', x.toFixed(1));
        dot.setAttribute('cy', y.toFixed(1));
      }
    });
  }

  function ensureEqPop() {
    if (eqPop) return eqPop;
    eqPop = document.createElement('div');
    eqPop.id = 'nmEqPop';
    eqPop.className = 'nm-eq-pop';
    eqPop.setAttribute('role', 'dialog');
    eqPop.setAttribute('aria-label', 'Equalizer Audio 5-Band');
    eqPop.hidden = true;
    eqPop.innerHTML = `
      <div class="nm-afx-tabs" role="tablist" aria-label="Mode Efek Audio">
        <button type="button" class="nm-afx-tab is-active" role="tab" aria-selected="true" data-afx-tab="eq">Equalizer</button>
        <button type="button" class="nm-afx-tab" role="tab" aria-selected="false" data-afx-tab="amb">Suara Latar</button>
      </div>
      <div class="nm-eq-head">
        <div class="nm-eq-title-wrap">
          <span class="nm-eq-title">Equalizer</span>
          <span class="nm-eq-badge" id="nmEqBadge">Mati</span>
        </div>
        <div class="nm-eq-head-actions">
          <button type="button" class="nm-eq-reset" id="nmEqResetBtn" title="Kembalikan ke Flat">Reset</button>
          <button type="button" class="switch-btn nm-eq-switch" role="switch" id="nmEqSwitch" aria-label="Aktifkan Equalizer" aria-checked="false"></button>
        </div>
      </div>
      <div class="nm-eq-viz" aria-hidden="true">
        <svg viewBox="0 0 280 56" preserveAspectRatio="none">
          <defs>
            <linearGradient id="nmEqGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--lime)" stop-opacity="0.32"/>
              <stop offset="100%" stop-color="var(--lime)" stop-opacity="0.0"/>
            </linearGradient>
          </defs>
          <line x1="16" y1="28" x2="264" y2="28" stroke="rgba(255,255,255,0.1)" stroke-dasharray="3 3" stroke-width="1"/>
          <path id="nmEqArea" fill="url(#nmEqGrad)" d=""/>
          <path id="nmEqLine" fill="none" stroke="var(--lime)" stroke-width="2" stroke-linecap="round" d=""/>
          <circle id="nmEqDot0" r="3" fill="var(--lime)"/>
          <circle id="nmEqDot1" r="3" fill="var(--lime)"/>
          <circle id="nmEqDot2" r="3" fill="var(--lime)"/>
          <circle id="nmEqDot3" r="3" fill="var(--lime)"/>
          <circle id="nmEqDot4" r="3" fill="var(--lime)"/>
        </svg>
      </div>
      <div class="nm-eq-presets">
        ${EQ_PRESETS.map((pr) => `<button type="button" class="nm-eq-preset-btn" data-eq-preset="${pr.id}" data-eq-adv="${pr.advOnly ? '1' : '0'}"${pr.advOnly ? ' hidden' : ''}>${pr.name}</button>`).join('')}
      </div>
      <div class="nm-eq-bands">
        ${EQ_FREQS.map((f, i) => `
          <div class="nm-eq-band">
            <span class="nm-eq-band-freq">${f.label}</span>
            <input type="range" class="range-slider nm-eq-slider" data-eq-band="${i}" min="-12" max="12" step="0.5" value="0" aria-label="Frekuensi ${f.label}">
            <span class="nm-eq-band-val" data-eq-val="${i}">0</span>
          </div>`).join('')}
      </div>
      <div class="nm-eq-adv" id="nmEqAdvSection" hidden>
        <div class="nm-eq-adv-head">
          <span>Studio FX (Lanjutan)</span>
          <span class="nm-eq-adv-tag">AKTIF</span>
        </div>
        <div class="nm-eq-fx-row">
          <span class="nm-eq-fx-label">Reverb</span>
          <input type="range" class="range-slider" id="nmEqReverb" min="0" max="100" step="1" value="0" aria-label="Reverb Ruang">
          <span class="nm-eq-band-val" id="nmEqReverbVal">0%</span>
        </div>
        <div class="nm-eq-fx-row">
          <span class="nm-eq-fx-label">Sub-Bass</span>
          <input type="range" class="range-slider" id="nmEqSubBass" min="0" max="100" step="1" value="0" aria-label="Sub-Bass Punch">
          <span class="nm-eq-band-val" id="nmEqSubBassVal">0%</span>
        </div>
        <div class="nm-eq-fx-row">
          <span class="nm-eq-fx-label">3D Spatial</span>
          <input type="range" class="range-slider" id="nmEqSpatial" min="0" max="100" step="1" value="0" aria-label="3D Stereo Spatial">
          <span class="nm-eq-band-val" id="nmEqSpatialVal">0%</span>
        </div>
        <div class="nm-eq-fx-toggle">
          <span>Kompresor Loudness</span>
          <button type="button" class="switch-btn nm-eq-switch" role="switch" id="nmEqCompSwitch" aria-label="Kompresor Loudness" aria-checked="false"></button>
        </div>
      </div>
      <a class="nm-eq-adv-hint" id="nmEqAdvHint" href="/pengaturan#audio">Aktifkan Mode Lanjutan (Reverb, 3D Spatial, Sub-Bass) di Pengaturan →</a>
    `;
    document.body.appendChild(eqPop);
    eqPop.querySelector('[data-afx-tab="amb"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleEqPopover(false);
      toggleAmbiencePop(true);
    });

    eqPop.querySelector('#nmEqSwitch')?.addEventListener('click', () => {
      NM.setEqEnabled(!P.eqEnabled);
    });
    eqPop.querySelector('#nmEqResetBtn')?.addEventListener('click', () => {
      applyEqPreset('flat');
    });
    eqPop.querySelectorAll('[data-eq-preset]').forEach((btn) => {
      btn.addEventListener('click', () => applyEqPreset(btn.dataset.eqPreset));
    });
    eqPop.querySelectorAll('[data-eq-band]').forEach((inp) => {
      inp.addEventListener('input', () => {
        setEqBandGain(Number(inp.dataset.eqBand), Number(inp.value));
      });
    });
    eqPop.querySelector('#nmEqReverb')?.addEventListener('input', (e) => setEqFx('reverb', e.target.value));
    eqPop.querySelector('#nmEqSubBass')?.addEventListener('input', (e) => setEqFx('bassBoost', e.target.value));
    eqPop.querySelector('#nmEqSpatial')?.addEventListener('input', (e) => setEqFx('spatial', e.target.value));
    eqPop.querySelector('#nmEqCompSwitch')?.addEventListener('click', () => setEqFx('compressor', !P.eqCompressor));
    syncEqUi();
    return eqPop;
  }

  function toggleEqPopover(force) {
    const pop = ensureEqPop();
    const willOpen = typeof force === 'boolean' ? force : pop.hidden;
    pop.hidden = !willOpen;
    if (eqBtn) eqBtn.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      if (ambPop && !ambPop.hidden) {
        ambPop.hidden = true;
        ambBtn?.setAttribute('aria-expanded', 'false');
      }
      syncEqUi();
    }
  }

  eqBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleEqPopover();
  });
  document.addEventListener('click', (e) => {
    if (eqPop && !eqPop.hidden && !e.target.closest('#nmEqPop') && !e.target.closest('#nmEqBtn') && !e.target.closest('#nmFullUtilEq')) {
      toggleEqPopover(false);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && eqPop && !eqPop.hidden) toggleEqPopover(false);
  });
  if (eqBtn && P.eqEnabled) {
    eqBtn.classList.add('is-eq-active');
    eqBtn.setAttribute('aria-pressed', 'true');
  }

  // --- Ambience Mixer Popover ---
  const ambBtn = $('#nmAmbienceBtn');
  let ambPop = null;

  function ensureAmbiencePop() {
    if (ambPop) return ambPop;
    ambPop = document.createElement('div');
    ambPop.id = 'nmAmbiencePop';
    ambPop.className = 'nm-amb-pop';
    ambPop.setAttribute('role', 'dialog');
    ambPop.setAttribute('aria-label', 'Suara Latar Fokus');
    ambPop.hidden = true;
    ambPop.innerHTML = `
      <div class="nm-afx-tabs" role="tablist" aria-label="Mode Efek Audio">
        <button type="button" class="nm-afx-tab" role="tab" aria-selected="false" data-afx-tab="eq">Equalizer</button>
        <button type="button" class="nm-afx-tab is-active" role="tab" aria-selected="true" data-afx-tab="amb">Suara Latar</button>
      </div>
      <div class="nm-amb-head">
        <div>
          <strong class="nm-amb-title">Suara Latar Fokus</strong>
          <span class="nm-amb-sub">Berjalan terpisah di belakang musik</span>
        </div>
        <button type="button" class="nm-amb-off" id="nmAmbOffBtn" hidden>Matikan</button>
      </div>
      <div class="nm-amb-grid" id="nmAmbGrid"></div>
      <div class="nm-amb-vol-row">
        <span class="nm-amb-vol-lbl">Volume latar</span>
        <input type="range" class="range-slider nm-amb-vol" id="nmAmbVol" min="5" max="100" value="35" aria-label="Volume suara latar">
        <span class="nm-amb-vol-val" id="nmAmbVolVal">35%</span>
      </div>`;
    document.body.appendChild(ambPop);
    ambPop.querySelector('[data-afx-tab="eq"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleAmbiencePop(false);
      toggleEqPopover(true);
    });

    const grid = $('#nmAmbGrid');
    const volSlider = $('#nmAmbVol');
    const volVal = $('#nmAmbVolVal');
    const offBtn = $('#nmAmbOffBtn');

    function syncAmbUI() {
      const st = window.NM_EXTRAS ? window.NM_EXTRAS.getAmbience() : { mode: 'off', volume: 0.35 };
      const isOn = st.mode && st.mode !== 'off';
      if (ambBtn) {
        ambBtn.classList.toggle('is-amb-active', isOn);
        ambBtn.setAttribute('aria-pressed', String(isOn));
      }
      if (eqBtn) {
        eqBtn.classList.toggle('is-eq-active', Boolean(P.eqEnabled || isOn));
      }
      if (offBtn) offBtn.hidden = !isOn;
      const pct = Math.round((st.volume || 0.35) * 100);
      if (volSlider) {
        volSlider.value = String(pct);
        syncSliderVisual(volSlider, pct);
      }
      if (volVal) volVal.textContent = `${pct}%`;
      if (grid) {
        grid.querySelectorAll('.nm-amb-chip').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.ambMode === st.mode));
        });
      }
    }

    ensureExtrasModule().then((ext) => {
      if (!grid) return;
      grid.innerHTML = ext.AMBIENCE_MODES.map((m) => `
        <button type="button" class="nm-amb-chip" data-amb-mode="${esc(m.id)}" aria-pressed="false">
          <span class="nm-amb-chip-name">${esc(m.label)}</span>
          <span class="nm-amb-chip-desc">${esc(m.desc)}</span>
        </button>`).join('');

      grid.querySelectorAll('.nm-amb-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          const curSt = ext.getAmbience();
          const targetMode = curSt.mode === btn.dataset.ambMode ? 'off' : btn.dataset.ambMode;
          ext.setAmbience(targetMode, curSt.volume);
          syncAmbUI();
        });
      });
      syncAmbUI();
    }).catch(() => {
      announce('Gagal memuat suara latar fokus.');
    });

    volSlider?.addEventListener('input', () => {
      const pct = Number(volSlider.value) || 35;
      if (volVal) volVal.textContent = `${pct}%`;
      syncSliderVisual(volSlider, pct);
      if (window.NM_EXTRAS) window.NM_EXTRAS.setAmbienceVolume(pct / 100);
    });

    offBtn?.addEventListener('click', () => {
      if (window.NM_EXTRAS) window.NM_EXTRAS.setAmbience('off');
      syncAmbUI();
    });

    ambPop._syncAmbUI = syncAmbUI;
    return ambPop;
  }

  function closeAmbiencePop() {
    if (!ambPop || ambPop.hidden) return;
    ambPop.hidden = true;
    ambBtn?.setAttribute('aria-expanded', 'false');
  }

  ambBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = ensureAmbiencePop();
    const nextOpen = pop.hidden;
    pop.hidden = !nextOpen;
    ambBtn.setAttribute('aria-expanded', String(nextOpen));
    if (nextOpen && pop._syncAmbUI) pop._syncAmbUI();
  });

  document.addEventListener('click', (e) => {
    if (ambPop && !ambPop.hidden && !ambPop.contains(e.target) && e.target !== ambBtn && !ambBtn?.contains(e.target)) {
      closeAmbiencePop();
    }
  });

  // --- Shareable Lyric Card Modal (PNG 1080x1350) ---
  const fullCardBtn = $('#nmFullCardBtn');
  let cardBackdrop = null;
  const cardState = { selected: new Set(), lines: [], items: [], synced: false, wordSynced: false, uiMode: 'simple', advSheetOpen: false, videoFps: 60, videoLayout: 'card', bentoCamera: 'zoom', bentoEasing: 'relay', bentoEndZoomOut: true, bentoTilt: true, bentoSoft: 'soft', bentoDensity: 'normal', bentoOrientation: 'mixed', bentoEcho: true, bentoUnderline: true, bentoGrid: true, bentoUpcoming: 'outline', bentoMotionBlur: true, bentoUnit: 'word', krTransition: 'slide', krUnit: 'word', krTransSpeed: 'normal', krSize: 'md', krBgVocal: true, krWaveform: true, krCamera: true, krBlur: true, krUnderline: true, krBgTex: true, linesPerView: 3, aspectRatio: '4:5', styleId: 'glass', fadeInSec: 1.0, fadeOutSec: 1.5, showSurrounding: false, showIsland: true, themeId: 'obsidian', track: null, mographOpts: {}, videoAbort: null };

  function getMographOpts(styleId) {
    const spec = window.NM_EXTRAS?.CARD_STYLES?.find((s) => s.id === styleId);
    const defaults = {};
    if (Array.isArray(spec?.options)) {
      for (const o of spec.options) defaults[o.key] = o.default;
    }
    const merged = { ...defaults, ...(cardState.mographOpts?.[styleId] || {}) };
    if (spec?.supportsIsland) merged.island = cardState.showIsland !== false;
    return merged;
  }

  function isCardStyleAllowed(spec) {
    if (!spec) return false;
    if (spec.verifiedOnly && !isVerifiedUser()) return false;
    return true;
  }

  function syncCueBarVisibility() {
    const cueBar = cardBackdrop?.querySelector('#nmCardCueBar');
    if (cueBar) cueBar.hidden = !isVerifiedUser();
  }

  function renderCardStyleChips(ext) {
    syncCueBarVisibility();
    const stylesEl = $('#nmCardStyles');
    if (!stylesEl || !Array.isArray(ext?.CARD_STYLES)) return;
    const visibleStyles = ext.CARD_STYLES.filter((st) => isCardStyleAllowed(st));
    const activeSpec = visibleStyles.find((st) => st.id === cardState.styleId);
    if (!activeSpec || (activeSpec.wordSyncedOnly && !cardState.wordSynced)) {
      cardState.styleId = 'glass';
    }
    stylesEl.innerHTML = visibleStyles.map((st) => {
      const locked = Boolean(st.wordSyncedOnly && !cardState.wordSynced);
      const isExpBadge = st.badgeIcon === 'experimental' || String(st.badge || '').toLowerCase() === 'eksperimental';
      const expSvg = isExpBadge
        ? '<svg class="nm-card-style-badge-ico" aria-hidden="true" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6"/><path d="M10 3v6.2L4.9 18.1A2 2 0 0 0 6.6 21h10.8a2 2 0 0 0 1.7-2.9L14 9.2V3"/><path d="M8.5 14h7"/></svg>'
        : '';
      const badgeHtml = st.badge ? `<span class="nm-card-style-badge${isExpBadge ? ' is-experimental' : ''}">${expSvg}<span>${esc(st.badge)}</span></span>` : '';
      return `
      <button type="button" class="nm-card-theme-chip" data-card-style="${esc(st.id)}" aria-pressed="${!locked && st.id === cardState.styleId}" ${locked ? 'disabled title="Khusus lagu dengan lirik per kata"' : ''}>
        <span>${esc(st.name)}</span>${badgeHtml}
      </button>`;
    }).join('');
    stylesEl.querySelectorAll('.nm-card-theme-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const picked = visibleStyles.find((st) => st.id === btn.dataset.cardStyle);
        if (!isCardStyleAllowed(picked)) return;
        cardState.styleId = btn.dataset.cardStyle;
        stylesEl.querySelectorAll('.nm-card-theme-chip').forEach((b) => {
          b.setAttribute('aria-pressed', String(!b.disabled && b.dataset.cardStyle === cardState.styleId));
        });
        if (typeof cardState._syncLayoutModeUi === 'function') cardState._syncLayoutModeUi();
        if (typeof cardState._syncAdvSummary === 'function') cardState._syncAdvSummary();
        redrawLyricCard();
      });
    });
  }

  function syncVerifiedCardAccess() {
    syncCueBarVisibility();
    const modalOpen = Boolean(cardBackdrop && !cardBackdrop.hidden);
    const ext = window.NM_EXTRAS;
    if (isVerifiedUser()) {
      if (modalOpen && !window.NM_MOGRAPH) {
        ensureExtrasModule()
          .then((loaded) => {
            if (!loaded || !cardBackdrop || cardBackdrop.hidden) return;
            renderCardStyleChips(loaded);
            cardState._syncLayoutModeUi?.();
            cardState._syncAdvSummary?.();
          })
          .catch(() => {});
      } else if (modalOpen && ext) {
        renderCardStyleChips(ext);
        cardState._syncLayoutModeUi?.();
        cardState._syncAdvSummary?.();
      }
      return;
    }
    const curSpec = ext?.CARD_STYLES?.find((st) => st.id === cardState.styleId);
    const wasBlocked = Boolean(curSpec && !isCardStyleAllowed(curSpec));
    if (wasBlocked) cardState.styleId = 'glass';
    if (modalOpen && ext) {
      renderCardStyleChips(ext);
      cardState._syncLayoutModeUi?.();
      cardState._syncAdvSummary?.();
      if (wasBlocked) redrawLyricCard();
    }
  }

  function closeLyricCardModal() {
    if (cardState.videoAbort) {
      try { cardState.videoAbort.abort(); } catch {}
      cardState.videoAbort = null;
    }
    if (!cardBackdrop || cardBackdrop.hidden) return;
    cardState.advSheetOpen = false;
    document.body.classList.remove('card-studio-open');
    cardBackdrop.hidden = true;
  }

  function ensureLyricCardModal() {
    if (cardBackdrop) return cardBackdrop;
    cardBackdrop = document.createElement('div');
    cardBackdrop.id = 'nmLyricCardModal';
    cardBackdrop.className = 'nm-card-backdrop';
    cardBackdrop.hidden = true;
    cardBackdrop.innerHTML = `
      <div class="nm-card-dialog" id="nmCardDialog" role="dialog" aria-modal="true" aria-labelledby="nmCardTitle">
        <header class="nm-card-head">
          <div class="nm-card-head-left">
            <button type="button" class="nm-card-close" id="nmCardCloseBtn" aria-label="Tutup editor ekspor">
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path class="s" d="M15 18l-6-6 6-6"/></svg>
            </button>
            <div class="nm-card-head-text">
              <h3 class="nm-card-title" id="nmCardTitle">Ekspor Lirik</h3>
              <p class="nm-card-sub" id="nmCardSub">Pilih 1–10 baris lirik untuk gambar atau video</p>
            </div>
          </div>
          <div class="nm-card-head-right">
            <span class="nm-card-count" id="nmCardCount">0 / 10</span>
            <div class="nm-card-fps-group nm-card-mode-group" id="nmCardModeGroup" role="group" aria-label="Mode tampilan editor">
              <button type="button" class="nm-card-fps-btn" data-mode="simple" aria-pressed="true">Simple</button>
              <button type="button" class="nm-card-fps-btn" data-mode="advanced" aria-pressed="false">Advanced</button>
            </div>
          </div>
        </header>

        <div class="nm-card-body">
          <section class="nm-card-preview-col" aria-label="Pratinjau kartu lirik">
            <div class="nm-card-stage">
              <canvas class="nm-card-canvas" id="nmLyricCardCanvas" width="1080" height="1350"></canvas>
            </div>
            <div class="nm-card-spec-bar" id="nmCardSpecMeta">4:5 · Kartu · 60 FPS</div>
          </section>

          <section class="nm-card-inspector" aria-label="Pengaturan ekspor">
            <div class="nm-card-studio-tabs" id="nmCardStudioTabs" role="tablist" aria-label="Bagian editor">
              <button type="button" class="nm-card-stab" role="tab" data-stab="lyrics" aria-selected="true">Lirik</button>
              <button type="button" class="nm-card-stab" role="tab" data-stab="style" aria-selected="false">Tampilan</button>
              <button type="button" class="nm-card-stab" role="tab" data-stab="video" aria-selected="false">Video</button>
            </div>

            <div class="nm-card-stab-panels">
              <div class="nm-card-stab-panel is-active" data-spanel="lyrics" role="tabpanel">
                <div class="nm-card-panel-head">
                  <span>Pilih Baris Lirik</span>
                  <span class="nm-card-panel-hint">Ketuk untuk pilih (maks. 10)</span>
                </div>
                <div class="nm-card-panel-head" id="nmCardCueBar" hidden>
                  <span>Skrip Gerak (Full Lagu)</span>
                  <div class="nm-card-fps-group" role="group" aria-label="Ekspor skrip gerak lirik">
                    <button type="button" class="nm-card-fps-btn" id="nmCardCueCopyBtn" aria-pressed="false">Salin</button>
                    <button type="button" class="nm-card-fps-btn" id="nmCardCueDlBtn" aria-pressed="false">Unduh .md</button>
                  </div>
                </div>
                <div class="nm-card-lines-list" id="nmCardLinesList"></div>
              </div>

              <div class="nm-card-stab-panel" data-spanel="style" role="tabpanel">
                <div class="nm-card-group" id="nmCardThemeGroup">
                  <div class="nm-card-group-title">Tema Warna</div>
                  <div class="nm-card-themes" id="nmCardThemes"></div>
                </div>
                <div class="nm-card-group" id="nmCardOverlayGroup" hidden>
                  <div class="nm-card-group-title">Overlay</div>
                  <div class="nm-card-adv-grid">
                    <div class="nm-card-opt-item">
                      <div class="nm-card-opt-meta">
                        <span class="nm-card-opt-lbl">Bilah Atas</span>
                        <span class="nm-card-opt-desc">Jam, ikon status, dan kapsul pemutar di atas layar</span>
                      </div>
                      <div class="nm-card-fps-group" id="nmCardIslandGroup" role="group" aria-label="Tampilkan bilah atas">
                        <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                        <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                      </div>
                    </div>
                  </div>
                </div>
                <div class="nm-card-group">
                  <div class="nm-card-group-title">Gaya Kartu</div>
                  <div class="nm-card-themes nm-card-styles" id="nmCardStyles"></div>
                </div>
              </div>

              <div class="nm-card-stab-panel" data-spanel="video" role="tabpanel">
                <div class="nm-card-adv-grid">
                  <div class="nm-card-opt-item">
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Rasio</span>
                      <span class="nm-card-opt-desc">Ukuran gambar &amp; video</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmCardRatioGroup" role="group" aria-label="Rasio ukuran kartu dan video">
                      <button type="button" class="nm-card-fps-btn" data-ratio="4:5" aria-pressed="true">4:5</button>
                      <button type="button" class="nm-card-fps-btn" data-ratio="1:1" aria-pressed="false">1:1</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item">
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Gaya Video</span>
                      <span class="nm-card-opt-desc" id="nmCardLayoutDesc">Transisi baris saat diputar</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmCardLayoutGroup" role="group" aria-label="Gaya tampilan lirik video">
                      <button type="button" class="nm-card-fps-btn" data-layout="card" aria-pressed="true">Kartu</button>
                      <button type="button" class="nm-card-fps-btn" data-layout="scroll" aria-pressed="false">Auto Scroll</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item">
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Tampil / Layar</span>
                      <span class="nm-card-opt-desc">Jumlah baris aktif sekaligus</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmCardPerViewGroup" role="group" aria-label="Jumlah baris tampil per layar">
                      <button type="button" class="nm-card-fps-btn" data-pv="1" aria-pressed="false">1</button>
                      <button type="button" class="nm-card-fps-btn" data-pv="2" aria-pressed="false">2</button>
                      <button type="button" class="nm-card-fps-btn" data-pv="3" aria-pressed="true">3</button>
                      <button type="button" class="nm-card-fps-btn" data-pv="4" aria-pressed="false">4</button>
                      <button type="button" class="nm-card-fps-btn" data-pv="5" aria-pressed="false">5</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item">
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Frame Rate</span>
                      <span class="nm-card-opt-desc">Kehalusan animasi video</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmCardFpsGroup" role="group" aria-label="Frame rate video">
                      <button type="button" class="nm-card-fps-btn" data-fps="30" aria-pressed="false">30 FPS</button>
                      <button type="button" class="nm-card-fps-btn" data-fps="60" aria-pressed="true">60 FPS</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item">
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Fade In</span>
                      <span class="nm-card-opt-desc">Masuk di awal klip</span>
                    </div>
                    <div class="nm-card-fps-group nm-card-stepper" role="group" aria-label="Durasi Fade In">
                      <button type="button" class="nm-card-step-btn" id="nmFadeInDec" aria-label="Kurangi Fade In">−</button>
                      <span class="nm-card-step-val" id="nmFadeInVal">1.0s</span>
                      <button type="button" class="nm-card-step-btn" id="nmFadeInInc" aria-label="Tambah Fade In">+</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item">
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Fade Out</span>
                      <span class="nm-card-opt-desc">Keluar di akhir klip</span>
                    </div>
                    <div class="nm-card-fps-group nm-card-stepper" role="group" aria-label="Durasi Fade Out">
                      <button type="button" class="nm-card-step-btn" id="nmFadeOutDec" aria-label="Kurangi Fade Out">−</button>
                      <span class="nm-card-step-val" id="nmFadeOutVal">1.5s</span>
                      <button type="button" class="nm-card-step-btn" id="nmFadeOutInc" aria-label="Tambah Fade Out">+</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item">
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Lirik Sekitar</span>
                      <span class="nm-card-opt-desc">Baris sebelum &amp; sesudah pilihan</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmCardContextGroup" role="group" aria-label="Tampilkan lirik sebelum dan sesudah">
                      <button type="button" class="nm-card-fps-btn" data-ctx="off" aria-pressed="true">Terpilih</button>
                      <button type="button" class="nm-card-fps-btn" data-ctx="all" aria-pressed="false">Semua</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-bento-type-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Satuan Teks</span>
                      <span class="nm-card-opt-desc">Pisah blok per kata atau per suku kata</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmBentoUnitGroup" role="group" aria-label="Satuan teks Bento Type">
                      <button type="button" class="nm-card-fps-btn" data-val="word" aria-pressed="true">Kata</button>
                      <button type="button" class="nm-card-fps-btn" data-val="syllable" aria-pressed="false">Suku Kata</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item nm-card-opt-item--stack" data-bento-type-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Gaya Gerak</span>
                      <span class="nm-card-opt-desc">Atur ritme perpindahan kamera antarkata</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmBentoEasingGroup" role="group" aria-label="Gaya gerak kamera">
                      <button type="button" class="nm-card-fps-btn" data-val="relay" aria-pressed="true">Estafet</button>
                      <button type="button" class="nm-card-fps-btn" data-val="ease-out" aria-pressed="false">Ease Out</button>
                      <button type="button" class="nm-card-fps-btn" data-val="ease-in-out" aria-pressed="false">In-Out</button>
                      <button type="button" class="nm-card-fps-btn" data-val="spring" aria-pressed="false">Spring</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-bento-type-only="1" data-bento-zoom-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Zoom Out Akhir</span>
                      <span class="nm-card-opt-desc">Tarik mundur halus saat akhir baris &amp; jeda</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmBentoEndZoomGroup" role="group" aria-label="Zoom out halus di akhir baris">
                      <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-bento-type-only="1" data-bento-zoom-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Miring Sudut</span>
                      <span class="nm-card-opt-desc">Kamera miring mengikuti posisi &amp; arah kata</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmBentoTiltGroup" role="group" aria-label="Kemiringan sudut kamera">
                      <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item nm-card-opt-item--stack" data-bento-type-only="1" data-bento-zoom-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Putaran Smooth</span>
                      <span class="nm-card-opt-desc">Perhalus putaran kamera 90° saat berganti arah</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmBentoSoftGroup" role="group" aria-label="Kelembutan putaran kamera">
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                      <button type="button" class="nm-card-fps-btn" data-val="soft" aria-pressed="true">Halus</button>
                      <button type="button" class="nm-card-fps-btn" data-val="extra" aria-pressed="false">Ekstra</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item nm-card-opt-item--stack" data-bento-type-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Arah Teks</span>
                      <span class="nm-card-opt-desc">Atur arah susunan kata pada layar</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmBentoOrientGroup" role="group" aria-label="Arah teks Bento Type">
                      <button type="button" class="nm-card-fps-btn" data-val="mixed" aria-pressed="true">Campur</button>
                      <button type="button" class="nm-card-fps-btn" data-val="horizontal" aria-pressed="false">Horizontal</button>
                      <button type="button" class="nm-card-fps-btn" data-val="vertical" aria-pressed="false">Vertikal</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item nm-card-opt-item--stack" data-bento-type-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Kerapatan</span>
                      <span class="nm-card-opt-desc">Jarak antarkata dalam satu baris</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmBentoDensityGroup" role="group" aria-label="Kerapatan teks Bento Type">
                      <button type="button" class="nm-card-fps-btn" data-val="tight" aria-pressed="false">Rapat</button>
                      <button type="button" class="nm-card-fps-btn" data-val="normal" aria-pressed="true">Pas</button>
                      <button type="button" class="nm-card-fps-btn" data-val="airy" aria-pressed="false">Lega</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item nm-card-opt-item--stack" data-bento-type-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Teks Berikut</span>
                      <span class="nm-card-opt-desc">Tampilan kata sebelum dinyanyikan</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmBentoUpcomingGroup" role="group" aria-label="Tampilan teks berikutnya">
                      <button type="button" class="nm-card-fps-btn" data-val="outline" aria-pressed="true">Outline</button>
                      <button type="button" class="nm-card-fps-btn" data-val="dim" aria-pressed="false">Samar</button>
                      <button type="button" class="nm-card-fps-btn" data-val="hidden" aria-pressed="false">Sembunyi</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-bento-type-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Motion Blur</span>
                      <span class="nm-card-opt-desc">Efek buram halus mengikuti kecepatan kamera</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmBentoMotionBlurGroup" role="group" aria-label="Efek Motion Blur">
                      <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-bento-type-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Echo</span>
                      <span class="nm-card-opt-desc">Efek pantulan tipis saat kata muncul</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmBentoEchoGroup" role="group" aria-label="Efek Echo">
                      <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-bento-type-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Garis Bawah</span>
                      <span class="nm-card-opt-desc">Garis berjalan di bawah kata yang dinyanyikan</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmBentoUnderlineGroup" role="group" aria-label="Garis bawah lirik">
                      <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-bento-type-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Latar Grid</span>
                      <span class="nm-card-opt-desc">Pola titik &amp; garis bantu tipis di latar belakang</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmBentoGridGroup" role="group" aria-label="Latar pola titik">
                      <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-kinetic-row-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Muncul Teks</span>
                      <span class="nm-card-opt-desc">Tampil utuh per kata atau muncul per suku kata</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmKrUnitGroup" role="group" aria-label="Cara muncul teks Kinetic Row">
                      <button type="button" class="nm-card-fps-btn" data-val="word" aria-pressed="true">Kata</button>
                      <button type="button" class="nm-card-fps-btn" data-val="syllable" aria-pressed="false">Suku Kata</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item nm-card-opt-item--stack" data-kinetic-row-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Transisi Baris</span>
                      <span class="nm-card-opt-desc">Gaya perpindahan halus saat ganti baris</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmKrTransGroup" role="group" aria-label="Gaya transisi baris">
                      <button type="button" class="nm-card-fps-btn" data-val="slide" aria-pressed="true">Geser</button>
                      <button type="button" class="nm-card-fps-btn" data-val="zoom" aria-pressed="false">Zoom</button>
                      <button type="button" class="nm-card-fps-btn" data-val="fade" aria-pressed="false">Pudar</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item nm-card-opt-item--stack" data-kinetic-row-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Tempo Transisi</span>
                      <span class="nm-card-opt-desc">Durasi perpindahan saat baris berganti</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmKrTransSpeedGroup" role="group" aria-label="Tempo transisi baris">
                      <button type="button" class="nm-card-fps-btn" data-val="fast" aria-pressed="false">Cepat</button>
                      <button type="button" class="nm-card-fps-btn" data-val="normal" aria-pressed="true">Pas</button>
                      <button type="button" class="nm-card-fps-btn" data-val="slow" aria-pressed="false">Pelan</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item nm-card-opt-item--stack" data-kinetic-row-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Ukuran Teks</span>
                      <span class="nm-card-opt-desc">Skala ukuran huruf lirik di layar</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmKrSizeGroup" role="group" aria-label="Ukuran teks lirik">
                      <button type="button" class="nm-card-fps-btn" data-val="sm" aria-pressed="false">Kecil</button>
                      <button type="button" class="nm-card-fps-btn" data-val="md" aria-pressed="true">Pas</button>
                      <button type="button" class="nm-card-fps-btn" data-val="lg" aria-pressed="false">Besar</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-kinetic-row-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Vokal Latar</span>
                      <span class="nm-card-opt-desc">Tampilkan lirik dalam kurung di bawah baris utama</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmKrBgVocalGroup" role="group" aria-label="Tampilkan vokal latar">
                      <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-kinetic-row-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Gelombang Audio</span>
                      <span class="nm-card-opt-desc">Garis gelombang yang bergerak mengikuti irama</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmKrWaveGroup" role="group" aria-label="Garis gelombang audio">
                      <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-kinetic-row-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Gerak Kamera</span>
                      <span class="nm-card-opt-desc">Efek melayang &amp; zoom tipis mengikuti lagu</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmKrCamGroup" role="group" aria-label="Gerak kamera halus">
                      <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-kinetic-row-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Blur Gerak</span>
                      <span class="nm-card-opt-desc">Efek buram halus saat kata &amp; baris berganti</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmKrBlurGroup" role="group" aria-label="Efek blur gerak">
                      <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-kinetic-row-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Garis Bawah</span>
                      <span class="nm-card-opt-desc">Garis tipis berjalan di bawah kata yang dinyanyikan</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmKrUnderlineGroup" role="group" aria-label="Garis bawah kata aktif">
                      <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                    </div>
                  </div>
                  <div class="nm-card-opt-item" data-kinetic-row-only="1" hidden>
                    <div class="nm-card-opt-meta">
                      <span class="nm-card-opt-lbl">Pola Latar</span>
                      <span class="nm-card-opt-desc">Titik tipis &amp; tekstur halus di latar belakang</span>
                    </div>
                    <div class="nm-card-fps-group" id="nmKrBgTexGroup" role="group" aria-label="Pola tekstur latar">
                      <button type="button" class="nm-card-fps-btn" data-val="on" aria-pressed="true">Aktif</button>
                      <button type="button" class="nm-card-fps-btn" data-val="off" aria-pressed="false">Mati</button>
                    </div>
                  </div>
                  <div id="nmCardDynOpts" hidden></div>
                </div>
              </div>
            </div>
          </section>
        </div>

        <div class="nm-card-vid-progress" id="nmCardVidProgress" hidden>
          <div class="nm-card-vid-row">
            <span id="nmCardVidLabel">Menyiapkan video...</span>
            <button type="button" class="nm-card-vid-cancel" id="nmCardVidCancelBtn">Batal</button>
          </div>
          <div class="nm-card-vid-bar"><div class="nm-card-vid-fill" id="nmCardVidFill" style="width:0%"></div></div>
        </div>

        <footer class="nm-card-foot">
          <div class="nm-card-foot-summary" id="nmCardAdvSummary">4:5 · Kartu · 3 baris · 60 FPS</div>
          <div class="nm-card-foot-actions">
            <button type="button" class="nm-card-btn nm-card-btn--ghost" id="nmCardCopyBtn">Salin Teks</button>
            <button type="button" class="nm-card-btn nm-card-btn--ghost" id="nmCardDownloadBtn">Unduh PNG</button>
            <button type="button" class="nm-card-btn nm-card-btn--primary" id="nmCardVideoBtn">Ekspor Video</button>
          </div>
        </footer>
      </div>`;
    document.body.appendChild(cardBackdrop);

    cardBackdrop.addEventListener('click', (e) => {
      if (e.target === cardBackdrop) closeLyricCardModal();
    });
    $('#nmCardCloseBtn')?.addEventListener('click', closeLyricCardModal);

    const setStudioTab = (tabName) => {
      const target = ['lyrics', 'style', 'video'].includes(tabName) ? tabName : 'lyrics';
      cardState.studioTab = target;
      $('#nmCardStudioTabs')?.querySelectorAll('.nm-card-stab').forEach((btn) => {
        btn.setAttribute('aria-selected', String(btn.dataset.stab === target));
      });
      cardBackdrop.querySelectorAll('.nm-card-stab-panel').forEach((panel) => {
        panel.classList.toggle('is-active', panel.dataset.spanel === target);
      });
    };

    $('#nmCardStudioTabs')?.querySelectorAll('.nm-card-stab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.stab;
        setStudioTab(nextTab);
        if (nextTab === 'video' && cardState.uiMode !== 'advanced') {
          applyUiMode('advanced', false);
        }
      });
    });

    $('#nmCardCopyBtn')?.addEventListener('click', async () => {
      const picked = getPickedCardLines();
      if (!picked.length) return;
      const t = cardState.track;
      const text = `${picked.join('\n')}\n\n— ${t?.title || 'Lagu'} · ${t?.artist || 'NeyhraMusic'}`;
      try {
        await navigator.clipboard.writeText(text);
        announce('Teks lirik berhasil disalin.', true);
      } catch {
        announce('Gagal menyalin teks lirik.', true);
      }
    });

    const handleCueSheetExport = async (mode) => {
      if (!isVerifiedUser()) return;
      if (!cardState.items?.length) {
        announce('Lirik belum tersedia untuk diekspor.', true);
        return;
      }
      try {
        if (!window.NM_MOGRAPH?.exportCueSheet) await ensureExtrasModule();
        const exporter = window.NM_MOGRAPH?.exportCueSheet;
        if (typeof exporter !== 'function') throw new Error('Modul skrip belum siap.');
        const { filename, content } = await exporter({
          track: cardState.track,
          items: cardState.items,
          synced: cardState.synced,
          wordSynced: cardState.wordSynced,
          selectedIndices: Array.from(cardState.selected).sort((a, b) => a - b)
        });
        if (mode === 'copy') {
          await navigator.clipboard.writeText(content);
          announce('Skrip gerak lirik berhasil disalin.', true);
        } else {
          const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.download = filename || 'neyhra-skrip.md';
          a.href = url;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 10000);
          announce('Skrip gerak lirik (.md) mulai diunduh.', true);
        }
      } catch {
        announce('Gagal mengekspor skrip gerak lirik.', true);
      }
    };
    $('#nmCardCueCopyBtn')?.addEventListener('click', () => handleCueSheetExport('copy'));
    $('#nmCardCueDlBtn')?.addEventListener('click', () => handleCueSheetExport('download'));

    $('#nmCardDownloadBtn')?.addEventListener('click', async () => {
      const canvas = $('#nmLyricCardCanvas');
      if (!canvas) return;
      const ext = window.NM_EXTRAS;
      const curSpec = ext?.CARD_STYLES?.find((s) => s.id === cardState.styleId);
      if (curSpec && !isCardStyleAllowed(curSpec)) {
        cardState.styleId = 'glass';
        renderCardStyleChips(ext);
        cardState._syncLayoutModeUi?.();
        cardState._syncAdvSummary?.();
        await redrawLyricCard();
        announce('Tampilan ini hanya tersedia untuk akun terverifikasi.', true);
        return;
      }
      const t = cardState.track;
      const slug = String(t?.title || 'kartu-lirik').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'kartu-lirik';
      const a = document.createElement('a');
      a.download = `neyhramusic-${slug}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      announce('Kartu lirik mulai diunduh.', true);
    });

    let lastDynStyleId = null;
    const renderDynamicSceneOptions = (spec) => {
      const box = cardBackdrop?.querySelector('#nmCardDynOpts');
      if (!box) return;
      if (!isCardStyleAllowed(spec) || !spec?.isMograph || !Array.isArray(spec.options) || !spec.options.length) {
        box.hidden = true;
        if (lastDynStyleId !== null) { box.innerHTML = ''; lastDynStyleId = null; }
        return;
      }
      box.hidden = false;
      const curOpts = getMographOpts(spec.id);
      if (lastDynStyleId === spec.id) {
        box.querySelectorAll('[data-mg-key]').forEach((g) => {
          const k = g.dataset.mgKey;
          const isToggle = g.dataset.mgType === 'toggle';
          const curVal = isToggle ? (curOpts[k] ? 'on' : 'off') : String(curOpts[k]);
          g.querySelectorAll('.nm-card-fps-btn').forEach((b) => {
            b.setAttribute('aria-pressed', String(b.dataset.val === curVal));
          });
        });
        return;
      }
      lastDynStyleId = spec.id;
      box.innerHTML = spec.options.map((opt) => {
        const isToggle = opt.type === 'toggle';
        const choices = isToggle ? [{ value: 'on', label: 'Aktif' }, { value: 'off', label: 'Mati' }] : (opt.choices || []);
        const curVal = isToggle ? (curOpts[opt.key] ? 'on' : 'off') : String(curOpts[opt.key]);
        const stackCls = opt.stack ? ' nm-card-opt-item--stack' : '';
        const btnsHtml = choices.map((ch) => `<button type="button" class="nm-card-fps-btn" data-val="${esc(ch.value)}" aria-pressed="${String(String(ch.value) === curVal)}">${esc(ch.label)}</button>`).join('');
        return `<div class="nm-card-opt-item${stackCls}" data-mograph-opt="1"><div class="nm-card-opt-meta"><span class="nm-card-opt-lbl">${esc(opt.label)}</span><span class="nm-card-opt-desc">${esc(opt.desc || '')}</span></div><div class="nm-card-fps-group" data-mg-key="${esc(opt.key)}" data-mg-type="${esc(opt.type || 'segmented')}" role="group" aria-label="${esc(opt.label)}">${btnsHtml}</div></div>`;
      }).join('');
      box.querySelectorAll('[data-mg-key]').forEach((g) => {
        const k = g.dataset.mgKey;
        const isToggle = g.dataset.mgType === 'toggle';
        g.querySelectorAll('.nm-card-fps-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const nextVal = isToggle ? btn.dataset.val === 'on' : btn.dataset.val;
            if (!cardState.mographOpts[spec.id]) cardState.mographOpts[spec.id] = {};
            cardState.mographOpts[spec.id][k] = nextVal;
            g.querySelectorAll('.nm-card-fps-btn').forEach((b) => {
              b.setAttribute('aria-pressed', String(b === btn));
            });
            syncAdvSummary();
            redrawLyricCard();
          });
        });
      });
    };

    const syncLayoutModeUi = () => {
      const grp = $('#nmCardLayoutGroup');
      const desc = $('#nmCardLayoutDesc');
      const isBentoType = cardState.styleId === 'bento_type';
      const isKineticRow = cardState.styleId === 'kinetic_row';
      const isBentoBlocks = cardState.styleId === 'bento';
      const activeSpec = window.NM_EXTRAS?.CARD_STYLES?.find((s) => s.id === cardState.styleId);
      const isAllowedSpec = isCardStyleAllowed(activeSpec);
      const isMograph = Boolean(isAllowedSpec && activeSpec?.isMograph);
      const isSingleLineBento = isBentoType || isKineticRow || isBentoBlocks || isMograph;

      const themeGrp = $('#nmCardThemeGroup');
      const overlayGrp = $('#nmCardOverlayGroup');
      if (themeGrp) themeGrp.hidden = Boolean(isAllowedSpec && activeSpec?.fixedTheme);
      if (overlayGrp) overlayGrp.hidden = !Boolean(isAllowedSpec && activeSpec?.supportsIsland);
      const islandGrp = $('#nmCardIslandGroup');
      if (islandGrp) {
        const curIslandVal = cardState.showIsland !== false ? 'on' : 'off';
        islandGrp.querySelectorAll('.nm-card-fps-btn').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.val === curIslandVal));
        });
      }

      const layoutRow = grp?.closest('.nm-card-opt-item');
      const perViewRow = $('#nmCardPerViewGroup')?.closest('.nm-card-opt-item');
      const ctxRow = $('#nmCardContextGroup')?.closest('.nm-card-opt-item');
      if (layoutRow) layoutRow.hidden = isBentoBlocks || isKineticRow || isMograph;
      if (perViewRow) perViewRow.hidden = isSingleLineBento;
      if (ctxRow) ctxRow.hidden = isSingleLineBento;
      const isBentoZoom = isBentoType && cardState.bentoCamera !== 'static';
      cardBackdrop?.querySelectorAll('[data-bento-type-only="1"]').forEach((row) => {
        row.hidden = row.dataset.bentoZoomOnly === '1' ? !isBentoZoom : !isBentoType;
      });
      cardBackdrop?.querySelectorAll('[data-kinetic-row-only="1"]').forEach((row) => {
        row.hidden = !isKineticRow;
      });
      renderDynamicSceneOptions(activeSpec);

      if (!grp) return;
      const btns = grp.querySelectorAll('.nm-card-fps-btn');
      if (isBentoType) {
        if (desc) desc.textContent = 'Kamera fokus & zoom otomatis per kata';
        if (btns[0]) {
          btns[0].textContent = 'Diam';
          btns[0].dataset.layout = 'static';
          btns[0].setAttribute('aria-pressed', String(cardState.bentoCamera === 'static'));
        }
        if (btns[1]) {
          btns[1].textContent = 'Auto Zoom';
          btns[1].dataset.layout = 'zoom';
          btns[1].setAttribute('aria-pressed', String(cardState.bentoCamera !== 'static'));
        }
      } else {
        if (desc) desc.textContent = 'Transisi baris saat diputar';
        if (btns[0]) {
          btns[0].textContent = 'Kartu';
          btns[0].dataset.layout = 'card';
          btns[0].setAttribute('aria-pressed', String(cardState.videoLayout !== 'scroll'));
        }
        if (btns[1]) {
          btns[1].textContent = 'Auto Scroll';
          btns[1].dataset.layout = 'scroll';
          btns[1].setAttribute('aria-pressed', String(cardState.videoLayout === 'scroll'));
        }
      }
    };
    cardState._syncLayoutModeUi = syncLayoutModeUi;

    const syncAdvSummary = () => {
      const isBentoType = cardState.styleId === 'bento_type';
      const isKineticRow = cardState.styleId === 'kinetic_row';
      const activeSpec = window.NM_EXTRAS?.CARD_STYLES?.find((s) => s.id === cardState.styleId);
      const isMograph = Boolean(isCardStyleAllowed(activeSpec) && activeSpec?.isMograph);
      const g = isBentoType
        ? (cardState.bentoCamera === 'static' ? 'Diam' : 'Auto Zoom')
        : (isKineticRow ? 'Kinetic Row' : (isMograph ? activeSpec.name : (cardState.styleId === 'bento' ? 'Bento Blocks' : (cardState.videoLayout === 'scroll' ? 'Auto Scroll' : 'Kartu'))));
      const fi = cardState.fadeInSec > 0 ? `${cardState.fadeInSec.toFixed(1)}s` : 'Off';
      const fo = cardState.fadeOutSec > 0 ? `${cardState.fadeOutSec.toFixed(1)}s` : 'Off';
      const isSingle = isBentoType || isKineticRow || isMograph || cardState.styleId === 'bento';
      const ctxTag = (!isSingle && cardState.showSurrounding) ? ' · Lirik Sekitar' : '';
      const lineTag = isSingle ? '1 baris' : `${cardState.linesPerView} baris`;
      const sumText = `${cardState.aspectRatio} · ${g} · ${lineTag} · ${cardState.videoFps} FPS · Fade ${fi}/${fo}${ctxTag}`;
      const sumEl = $('#nmCardAdvSummary');
      if (sumEl) sumEl.textContent = sumText;
      const specEl = $('#nmCardSpecMeta');
      if (specEl) specEl.textContent = `${cardState.aspectRatio} · ${g} · ${cardState.videoFps} FPS`;
    };
    cardState._syncAdvSummary = syncAdvSummary;

    const applyUiMode = (mode, switchTab = true) => {
      const isAdv = mode === 'advanced';
      cardState.uiMode = isAdv ? 'advanced' : 'simple';
      $('#nmCardDialog')?.classList.toggle('is-advanced', isAdv);
      $('#nmCardModeGroup')?.querySelectorAll('.nm-card-fps-btn').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.mode === cardState.uiMode));
      });
      if (switchTab) {
        if (isAdv) setStudioTab('video');
        else if (cardState.studioTab === 'video') setStudioTab('lyrics');
      }
      syncAdvSummary();
    };

    $('#nmCardModeGroup')?.querySelectorAll('.nm-card-fps-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyUiMode(btn.dataset.mode, true);
      });
    });

    $('#nmCardRatioGroup')?.querySelectorAll('.nm-card-fps-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ratio = btn.dataset.ratio === '1:1' ? '1:1' : '4:5';
        cardState.aspectRatio = ratio;
        $('#nmCardRatioGroup')?.querySelectorAll('.nm-card-fps-btn').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.ratio === ratio));
        });
        syncAdvSummary();
        redrawLyricCard();
      });
    });

    $('#nmCardLayoutGroup')?.querySelectorAll('.nm-card-fps-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (cardState.styleId === 'bento_type') {
          const cam = btn.dataset.layout === 'static' ? 'static' : 'zoom';
          cardState.bentoCamera = cam;
          syncLayoutModeUi();
        } else {
          const mode = btn.dataset.layout === 'scroll' ? 'scroll' : 'card';
          cardState.videoLayout = mode;
          $('#nmCardLayoutGroup')?.querySelectorAll('.nm-card-fps-btn').forEach((b) => {
            b.setAttribute('aria-pressed', String(b.dataset.layout === mode));
          });
        }
        syncAdvSummary();
      });
    });

    $('#nmCardPerViewGroup')?.querySelectorAll('.nm-card-fps-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pv = Math.max(1, Math.min(5, Number(btn.dataset.pv) || 3));
        cardState.linesPerView = pv;
        $('#nmCardPerViewGroup')?.querySelectorAll('.nm-card-fps-btn').forEach((b) => {
          b.setAttribute('aria-pressed', String(Number(b.dataset.pv) === pv));
        });
        syncAdvSummary();
        redrawLyricCard();
      });
    });

    $('#nmCardFpsGroup')?.querySelectorAll('.nm-card-fps-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fpsVal = Number(btn.dataset.fps) >= 50 ? 60 : 30;
        cardState.videoFps = fpsVal;
        $('#nmCardFpsGroup')?.querySelectorAll('.nm-card-fps-btn').forEach((b) => {
          b.setAttribute('aria-pressed', String(Number(b.dataset.fps) === fpsVal));
        });
        syncAdvSummary();
      });
    });

    $('#nmCardContextGroup')?.querySelectorAll('.nm-card-fps-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const showAll = btn.dataset.ctx === 'all';
        cardState.showSurrounding = showAll;
        $('#nmCardContextGroup')?.querySelectorAll('.nm-card-fps-btn').forEach((b) => {
          b.setAttribute('aria-pressed', String((b.dataset.ctx === 'all') === showAll));
        });
        syncAdvSummary();
      });
    });

    const bindSegmented = (selector, onPick) => {
      const grp = $(selector);
      if (!grp) return;
      grp.querySelectorAll('.nm-card-fps-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.val;
          grp.querySelectorAll('.nm-card-fps-btn').forEach((b) => {
            b.setAttribute('aria-pressed', String(b.dataset.val === val));
          });
          onPick(val);
          syncAdvSummary();
        });
      });
    };
    bindSegmented('#nmCardIslandGroup', (val) => {
      cardState.showIsland = val !== 'off';
      redrawLyricCard();
    });
    bindSegmented('#nmBentoEasingGroup', (val) => {
      cardState.bentoEasing = ['relay', 'ease-in-out', 'spring', 'ease-out'].includes(val) ? val : 'relay';
    });
    bindSegmented('#nmBentoMotionBlurGroup', (val) => {
      cardState.bentoMotionBlur = val !== 'off';
    });
    bindSegmented('#nmBentoEndZoomGroup', (val) => {
      cardState.bentoEndZoomOut = val !== 'off';
    });
    bindSegmented('#nmBentoTiltGroup', (val) => {
      cardState.bentoTilt = val !== 'off';
    });
    bindSegmented('#nmBentoSoftGroup', (val) => {
      cardState.bentoSoft = ['off', 'extra'].includes(val) ? val : 'soft';
    });
    bindSegmented('#nmBentoOrientGroup', (val) => {
      cardState.bentoOrientation = ['horizontal', 'vertical'].includes(val) ? val : 'mixed';
      redrawLyricCard();
    });
    bindSegmented('#nmBentoDensityGroup', (val) => {
      cardState.bentoDensity = ['tight', 'airy'].includes(val) ? val : 'normal';
      redrawLyricCard();
    });
    bindSegmented('#nmBentoUpcomingGroup', (val) => {
      cardState.bentoUpcoming = ['dim', 'hidden'].includes(val) ? val : 'outline';
      redrawLyricCard();
    });
    bindSegmented('#nmBentoEchoGroup', (val) => {
      cardState.bentoEcho = val !== 'off';
    });
    bindSegmented('#nmBentoUnderlineGroup', (val) => {
      cardState.bentoUnderline = val !== 'off';
      redrawLyricCard();
    });
    bindSegmented('#nmBentoGridGroup', (val) => {
      cardState.bentoGrid = val !== 'off';
      redrawLyricCard();
    });
    bindSegmented('#nmBentoUnitGroup', (val) => {
      cardState.bentoUnit = val === 'syllable' ? 'syllable' : 'word';
      redrawLyricCard();
    });
    bindSegmented('#nmKrUnitGroup', (val) => {
      cardState.krUnit = val === 'syllable' ? 'syllable' : 'word';
      redrawLyricCard();
    });
    bindSegmented('#nmKrTransGroup', (val) => {
      cardState.krTransition = ['zoom', 'fade'].includes(val) ? val : 'slide';
    });
    bindSegmented('#nmKrTransSpeedGroup', (val) => {
      cardState.krTransSpeed = ['fast', 'slow'].includes(val) ? val : 'normal';
    });
    bindSegmented('#nmKrSizeGroup', (val) => {
      cardState.krSize = ['sm', 'lg'].includes(val) ? val : 'md';
      redrawLyricCard();
    });
    bindSegmented('#nmKrBgVocalGroup', (val) => {
      cardState.krBgVocal = val !== 'off';
      redrawLyricCard();
    });
    bindSegmented('#nmKrWaveGroup', (val) => {
      cardState.krWaveform = val !== 'off';
      redrawLyricCard();
    });
    bindSegmented('#nmKrCamGroup', (val) => {
      cardState.krCamera = val !== 'off';
    });
    bindSegmented('#nmKrBlurGroup', (val) => {
      cardState.krBlur = val !== 'off';
    });
    bindSegmented('#nmKrUnderlineGroup', (val) => {
      cardState.krUnderline = val !== 'off';
      redrawLyricCard();
    });
    bindSegmented('#nmKrBgTexGroup', (val) => {
      cardState.krBgTex = val !== 'off';
      redrawLyricCard();
    });

    const updateFadeLabels = () => {
      const inEl = $('#nmFadeInVal');
      const outEl = $('#nmFadeOutVal');
      if (inEl) inEl.textContent = cardState.fadeInSec <= 0 ? 'Off' : `${cardState.fadeInSec.toFixed(1)}s`;
      if (outEl) outEl.textContent = cardState.fadeOutSec <= 0 ? 'Off' : `${cardState.fadeOutSec.toFixed(1)}s`;
      syncAdvSummary();
    };
    $('#nmFadeInDec')?.addEventListener('click', () => {
      cardState.fadeInSec = Math.max(0, Math.round((cardState.fadeInSec - 0.5) * 10) / 10);
      updateFadeLabels();
    });
    $('#nmFadeInInc')?.addEventListener('click', () => {
      cardState.fadeInSec = Math.min(5, Math.round((cardState.fadeInSec + 0.5) * 10) / 10);
      updateFadeLabels();
    });
    $('#nmFadeOutDec')?.addEventListener('click', () => {
      cardState.fadeOutSec = Math.max(0, Math.round((cardState.fadeOutSec - 0.5) * 10) / 10);
      updateFadeLabels();
    });
    $('#nmFadeOutInc')?.addEventListener('click', () => {
      cardState.fadeOutSec = Math.min(5, Math.round((cardState.fadeOutSec + 0.5) * 10) / 10);
      updateFadeLabels();
    });
    syncAdvSummary();

    $('#nmCardVidCancelBtn')?.addEventListener('click', () => {
      if (cardState.videoAbort) {
        try { cardState.videoAbort.abort(); } catch {}
        cardState.videoAbort = null;
      }
    });

    $('#nmCardVideoBtn')?.addEventListener('click', async () => {
      const ext = window.NM_EXTRAS;
      if (!ext?.exportLyricVideo) return;
      if (cardState.videoAbort) return;
      const curSpec = ext.CARD_STYLES?.find((s) => s.id === cardState.styleId);
      if (curSpec && !isCardStyleAllowed(curSpec)) {
        cardState.styleId = 'glass';
        renderCardStyleChips(ext);
        cardState._syncLayoutModeUi?.();
        cardState._syncAdvSummary?.();
        await redrawLyricCard();
        announce('Tampilan ini hanya tersedia untuk akun terverifikasi.', true);
        return;
      }

      const idxs = Array.from(cardState.selected).sort((a, b) => a - b);
      const pickedItems = idxs.map((i) => cardState.items[i]).filter(Boolean);
      if (!pickedItems.length || !cardState.track) return;

      const vidBtn = $('#nmCardVideoBtn');
      const progBox = $('#nmCardVidProgress');
      const progLbl = $('#nmCardVidLabel');
      const progFill = $('#nmCardVidFill');

      const ac = new AbortController();
      cardState.videoAbort = ac;
      if (vidBtn) { vidBtn.disabled = true; vidBtn.textContent = 'Memproses...'; }
      if (progBox) progBox.hidden = false;
      if (progFill) progFill.style.width = '4%';
      if (progLbl) progLbl.textContent = 'Menyiapkan audio lagu...';

      try {
        const result = await ext.exportLyricVideo({
          track: cardState.track,
          items: pickedItems,
          themeId: curSpec?.fixedTheme ? 'obsidian' : cardState.themeId,
          styleId: cardState.styleId,
          aspectRatio: cardState.aspectRatio,
          lyricAnim: P.lyricAnim || 'wipe',
          lyricBlur: P.lyricBlur !== false,
          lyricOffsetMs: Number(P.lyricOffsetMs) || 0,
          videoLayout: cardState.videoLayout,
          bentoCamera: cardState.bentoCamera,
          bentoEasing: cardState.bentoEasing,
          bentoEndZoomOut: cardState.bentoEndZoomOut,
          bentoTilt: cardState.bentoTilt,
          bentoSoft: cardState.bentoSoft,
          bentoDensity: cardState.bentoDensity,
          bentoOrientation: cardState.bentoOrientation,
          bentoEcho: cardState.bentoEcho,
          bentoUnderline: cardState.bentoUnderline,
          bentoGrid: cardState.bentoGrid,
          bentoUpcoming: cardState.bentoUpcoming,
          bentoMotionBlur: cardState.bentoMotionBlur,
          bentoUnit: cardState.bentoUnit,
          krTransition: cardState.krTransition,
          krUnit: cardState.krUnit,
          krTransSpeed: cardState.krTransSpeed,
          krSize: cardState.krSize,
          krBgVocal: cardState.krBgVocal,
          krWaveform: cardState.krWaveform,
          krCamera: cardState.krCamera,
          krBlur: cardState.krBlur,
          krUnderline: cardState.krUnderline,
          krBgTex: cardState.krBgTex,
          sceneOptions: getMographOpts(cardState.styleId),
          linesPerView: cardState.linesPerView,
          fadeInSec: cardState.fadeInSec,
          fadeOutSec: cardState.fadeOutSec,
          showSurrounding: Boolean(cardState.showSurrounding),
          allItems: cardState.showSurrounding ? cardState.items : null,
          selStartIdx: idxs[0],
          selEndIdx: idxs[idxs.length - 1],
          wordSynced: cardState.wordSynced,
          fps: cardState.videoFps,
          synced: cardState.synced,
          fallbackStartSec: S.pos || 0,
          signal: ac.signal,
          onProgress: ({ pct, label }) => {
            if (progFill) progFill.style.width = `${Math.max(4, pct || 0)}%`;
            if (progLbl && label) progLbl.textContent = label;
          }
        });
        const t = cardState.track;
        const slug = String(t?.title || t?.t || 'video-lirik').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video-lirik';
        const blobUrl = URL.createObjectURL(result.blob);
        const a = document.createElement('a');
        a.download = `neyhramusic-${slug}.${result.ext || 'mp4'}`;
        a.href = blobUrl;
        a.click();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
        announce('Video lirik berhasil disimpan!', true);
      } catch (err) {
        if (ac.signal.aborted) {
          announce('Ekspor video lirik dibatalkan.', true);
        } else {
          console.error('[NeyhraMusic export]', err);
          const rawMsg = String(err?.message || '').trim();
          const msg = (!rawMsg || err?.name === 'AbortError')
            ? 'Proses ekspor video terhenti. Coba lagi atau ganti ke 30 FPS.'
            : rawMsg;
          announce(msg, true, 4800);
        }
      } finally {
        cardState.videoAbort = null;
        if (vidBtn) { vidBtn.disabled = false; vidBtn.textContent = 'Ekspor Video'; }
        if (progBox) progBox.hidden = true;
      }
    });

    return cardBackdrop;
  }

  function getPickedCardLines() {
    const idxs = Array.from(cardState.selected).sort((a, b) => a - b);
    return idxs.map((i) => cardState.lines[i]).filter(Boolean);
  }

  function getPickedCardItems() {
    return Array.from(cardState.selected)
      .sort((a, b) => a - b)
      .map((i) => cardState.items[i])
      .filter(Boolean);
  }

  async function redrawLyricCard() {
    const ext = window.NM_EXTRAS;
    const canvas = $('#nmLyricCardCanvas');
    if (!ext || !canvas) return;
    const pickedItems = getPickedCardItems();
    const countEl = $('#nmCardCount');
    if (countEl) countEl.textContent = `${pickedItems.length} / 10`;
    canvas.classList.toggle('is-square', cardState.aspectRatio === '1:1');
    let curPreviewSpec = ext.CARD_STYLES?.find((s) => s.id === cardState.styleId);
    if (curPreviewSpec && !isCardStyleAllowed(curPreviewSpec)) {
      cardState.styleId = 'glass';
      renderCardStyleChips(ext);
      cardState._syncLayoutModeUi?.();
      cardState._syncAdvSummary?.();
      curPreviewSpec = ext.CARD_STYLES?.find((s) => s.id === 'glass');
    }
    const isMographPreview = Boolean(isCardStyleAllowed(curPreviewSpec) && curPreviewSpec?.isMograph);
    const previewLimit = isMographPreview ? 10 : cardState.linesPerView;
    const previewLines = (pickedItems.length ? pickedItems : [cardState.items[0] || { text: cardState.lines[0] || '' }]).slice(0, previewLimit);
    await ext.renderLyricCardCanvas(canvas, {
      track: cardState.track,
      lines: previewLines,
      themeId: (isCardStyleAllowed(curPreviewSpec) && curPreviewSpec?.fixedTheme) ? 'obsidian' : cardState.themeId,
      styleId: cardState.styleId,
      aspectRatio: cardState.aspectRatio,
      bentoOptions: {
        density: cardState.bentoDensity,
        orientation: cardState.bentoOrientation,
        underline: cardState.bentoUnderline,
        grid: cardState.bentoGrid,
        upcoming: cardState.bentoUpcoming,
        unit: cardState.bentoUnit
      },
      kineticOptions: {
        size: cardState.krSize,
        bgVocal: cardState.krBgVocal,
        waveform: cardState.krWaveform,
        underline: cardState.krUnderline,
        bgTex: cardState.krBgTex,
        unit: cardState.krUnit
      },
      sceneOptions: getMographOpts(cardState.styleId)
    });
  }

  async function openLyricCardModal() {
    const t = cur();
    if (!t) {
      announce('Putar lagu terlebih dahulu untuk membuat kartu lirik.', true);
      return;
    }
    const curKey = trackIdentity(t);
    if (!F.lyrics || F.lyrics.trackKey !== curKey || !F.lyrics.lines?.length) {
      try { await ensureLyricsForCurrentTrack(false); } catch {}
    }
    if (!F.lyrics || F.lyrics.trackKey !== curKey || !F.lyrics.lines?.length) {
      announce('Lirik belum tersedia untuk lagu ini.', true);
      return;
    }

    const isWordSynced = Boolean(F.lyrics.wordSynced);
    const joinWordTokens = (list, fallbackText = '') => {
      if (!Array.isArray(list) || !list.length) return '';
      const rawConcat = list.map((w) => String(w?.text ?? '')).join('').replace(/\s+/g, ' ').trim();
      const fb = String(fallbackText || '').replace(/\s+/g, ' ').trim();
      // Matches live player & scraper contract: when tokens carry boundary spaces, join verbatim
      // (LyricsPlus/KPoe sets part=false on every token while keeping trailing spaces inside text).
      const hasSpaceMarker = list.some((w) => /^\s|\s$/.test(String(w?.text ?? '')));
      if (hasSpaceMarker) return rawConcat;
      if (fb && /\s/.test(fb)) {
        const fbNoSp = fb.replace(/\s+/g, '');
        const rawNoSp = rawConcat.replace(/\s+/g, '');
        if (fbNoSp === rawNoSp || (fbNoSp.length === rawNoSp.length && fbNoSp.toLowerCase() === rawNoSp.toLowerCase())) {
          return fb;
        }
      }
      const hasTruePart = list.some((w) => w?.part === true);
      if (!hasTruePart) return rawConcat;
      let out = '';
      for (let i = 0; i < list.length; i++) {
        const cur = list[i];
        const txt = String(cur?.text ?? '');
        if (!txt) continue;
        out += txt;
        const nxt = list[i + 1];
        if (!nxt) continue;
        const nt = String(nxt?.text ?? '');
        if (!nt || /\s$/.test(txt) || /^\s/.test(nt) || txt === '(' || txt === '（' || nt === ')' || nt === '）') continue;
        const isCjkPair = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]$/.test(txt)
          && /^[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(nt);
        if (isCjkPair) continue;
        if (cur?.part === false) out += ' ';
      }
      return out.replace(/\s+/g, ' ').trim();
    };
    const mapWordTok = (w) => {
      const obj = {
        text: String(w?.text ?? ''),
        startSec: Number(w?.startMs || 0) / 1000,
        endSec: Number(w?.endMs || w?.startMs || 0) / 1000
      };
      if (typeof w?.part === 'boolean') obj.part = w.part;
      return obj;
    };
    const rawObjs = (F.lyrics.lines || [])
      .map((l, idx, arr) => {
        const hasW = isWordSynced && Array.isArray(l?.words) && l.words.length >= 1;
        const hasBgW = isWordSynced && Array.isArray(l?.bgWords) && l.bgWords.length >= 1;
        const wordsJoined = hasW ? joinWordTokens(l.words, l?.text) : '';
        const bgWordsJoined = hasBgW ? joinWordTokens(l.bgWords, l?.bgText) : '';
        const bgTextRaw = (bgWordsJoined || String(l?.bgText || '')).trim();
        const mainText = (wordsJoined || String(l?.text || '')).trim();
        const text = mainText || bgTextRaw;
        if (!text || text === '♪' || text === '...') return null;
        const bgText = mainText && bgTextRaw && bgTextRaw !== mainText ? bgTextRaw : '';
        const rawMs = l?.timeMs ?? l?.startTimeMs ?? l?.ms;
        const startSec = Number.isFinite(Number(rawMs)) ? Number(rawMs) / 1000 : NaN;
        const nextL = arr[idx + 1];
        const nextMs = nextL?.timeMs ?? nextL?.startTimeMs ?? nextL?.ms;
        let endRaw = (Number(l?.endMs) > Number(rawMs || 0) ? Number(l.endMs) : null) ?? (Number(l?.endTimeMs) > 0 ? Number(l.endTimeMs) : null) ?? (Number(nextMs) > 0 ? Number(nextMs) : null);
        const words = hasW
          ? l.words.map(mapWordTok)
          : (!mainText && hasBgW ? l.bgWords.map(mapWordTok) : null);
        const bgWords = bgText && hasBgW
          ? l.bgWords.map(mapWordTok)
          : null;
        if (words?.length) {
          const lastWEndMs = words[words.length - 1].endSec * 1000;
          if (!endRaw || lastWEndMs > endRaw) endRaw = lastWEndMs;
        }
        if (bgWords?.length) {
          const lastBgEndMs = bgWords[bgWords.length - 1].endSec * 1000;
          if (!endRaw || lastBgEndMs > endRaw) endRaw = lastBgEndMs;
        }
        const endSec = Number.isFinite(Number(endRaw)) ? Number(endRaw) / 1000 : (Number.isFinite(startSec) ? startSec + 3.2 : NaN);
        return { origIdx: idx, text, bgText, startSec, endSec, words, bgWords };
      })
      .filter(Boolean);
    const rawLines = rawObjs.map((o) => o.text);
    if (!rawLines.length) {
      announce('Lirik belum tersedia untuk dibuat kartu.', true);
      return;
    }

    if (authMePromise) {
      await Promise.race([authMePromise, new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
    }
    let ext;
    try {
      ext = await ensureExtrasModule({ includeMograph: true });
    } catch {
      announce('Gagal memuat pembuat kartu lirik.', true);
      return;
    }

    const modal = ensureLyricCardModal();
    cardState.track = t;
    cardState.lines = rawLines;
    cardState.items = rawObjs;
    cardState.synced = Boolean(F.lyrics?.synced);
    cardState.wordSynced = isWordSynced;
    cardState.selected.clear();

    const subEl = $('#nmCardSub');
    if (subEl) {
      const animNames = { wipe: 'Wipe', fade: 'Fade', slide: 'Slide', classic: 'Classic' };
      const animLabel = animNames[P.lyricAnim || 'wipe'] || 'Wipe';
      const syncTag = cardState.wordSynced ? 'Sinkron per kata' : (cardState.synced ? 'Sinkron otomatis' : 'Lirik statis');
      subEl.textContent = `Pilih 1–10 baris lirik (tampil maks. 5/layar) · Animasi: ${animLabel} (${syncTag})`;
    }

    // Match EXACT active line index (origIdx) so repeated choruses never jump back to the first chorus!
    let startIdx = 0;
    if (F.lyrics?.synced && F.activeIdx >= 0) {
      const exact = rawObjs.findIndex((o) => o.origIdx === F.activeIdx);
      if (exact >= 0) {
        startIdx = exact;
      } else {
        const nearest = rawObjs.findIndex((o) => o.origIdx >= F.activeIdx);
        if (nearest >= 0) startIdx = nearest;
      }
    }
    for (let i = startIdx; i < Math.min(rawLines.length, startIdx + 3); i++) {
      cardState.selected.add(i);
    }

    const themesEl = $('#nmCardThemes');
    if (themesEl) {
      themesEl.innerHTML = ext.CARD_THEMES.map((th) => `
        <button type="button" class="nm-card-theme-chip" data-card-theme="${esc(th.id)}" aria-pressed="${th.id === cardState.themeId}">
          ${esc(th.name)}
        </button>`).join('');
      themesEl.querySelectorAll('.nm-card-theme-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          cardState.themeId = btn.dataset.cardTheme;
          themesEl.querySelectorAll('.nm-card-theme-chip').forEach((b) => {
            b.setAttribute('aria-pressed', String(b.dataset.cardTheme === cardState.themeId));
          });
          redrawLyricCard();
        });
      });
    }

    renderCardStyleChips(ext);

    const listEl = $('#nmCardLinesList');
    if (listEl) {
      listEl.innerHTML = rawObjs.map((obj, i) => {
        const tsLabel = cardState.synced && Number.isFinite(obj.startSec)
          ? fmt(Math.max(0, obj.startSec))
          : String(i + 1);
        return `
        <button type="button" class="nm-card-line-opt" data-line-idx="${i}" aria-pressed="${cardState.selected.has(i)}">
          <span class="nm-card-line-num">${esc(tsLabel)}</span>
          <span class="nm-card-line-txt">${esc(obj.text)}${obj.bgText ? `<span class="nm-card-line-bg">${esc(obj.bgText)}</span>` : ''}</span>
        </button>`;
      }).join('');
      listEl.querySelectorAll('.nm-card-line-opt').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.lineIdx);
          if (cardState.selected.has(idx)) {
            if (cardState.selected.size <= 1) return;
            cardState.selected.delete(idx);
          } else {
            if (cardState.selected.size >= 10) {
              announce('Maksimal 10 baris lirik yang dapat dipilih.', true);
              return;
            }
            cardState.selected.add(idx);
          }
          btn.setAttribute('aria-pressed', String(cardState.selected.has(idx)));
          redrawLyricCard();
        });
      });
    }

    if (typeof cardState._syncLayoutModeUi === 'function') cardState._syncLayoutModeUi();
    if (typeof cardState._syncAdvSummary === 'function') cardState._syncAdvSummary();
    document.body.classList.add('card-studio-open');
    modal.hidden = false;
    await redrawLyricCard();

    // Scroll active selection into view inside the modal list only
    const firstPicked = listEl?.querySelector('[aria-pressed="true"]');
    if (firstPicked && listEl) {
      listEl.scrollTop = Math.max(0, firstPicked.offsetTop - 48);
    }
  }

  fullCardBtn?.addEventListener('click', openLyricCardModal);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAmbiencePop();
      closeLyricCardModal();
    }
  });

  /* ---------- Service Worker Registration + Offline Mode Detection ---------- */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    });
  }

  $('#nmSidebarImportBtn')?.addEventListener('click', (e) => {
    openImportDialog(e.currentTarget);
  });

  function syncOfflineRowButtons() {
    if (typeof NM_API === 'undefined' || typeof NM_API.isTrackOffline !== 'function') return;
    document.querySelectorAll('.offline-row-btn[data-offline-id]').forEach((btn) => {
      const saved = NM_API.isTrackOffline(btn.dataset.offlineId);
      btn.classList.toggle('is-saved', saved);
      btn.setAttribute('aria-pressed', String(saved));
      btn.title = saved ? 'Tersimpan offline di web (klik untuk hapus)' : 'Simpan offline di web';
      btn.innerHTML = saved ? I.check : I.download;
    });
  }
  window.addEventListener('nm:offline-change', syncOfflineRowButtons);

  function applyNetworkState(announceChange = false) {
    const online = navigator.onLine !== false;
    document.documentElement.classList.toggle('is-offline', !online);
    const badge = $('#nmOfflineBadge');
    if (badge) badge.hidden = online;
    const liveEl = $('#nmLiveText');
    if (liveEl && !online) liveEl.textContent = 'Mode Offline';
    window.dispatchEvent(new CustomEvent('nm:network-change', { detail: { online } }));
    if (announceChange) {
      announce(online ? 'Kembali online.' : 'Koneksi terputus — beralih ke Mode Offline.', true);
    }
  }
  window.addEventListener('online', () => applyNetworkState(true));
  window.addEventListener('offline', () => applyNetworkState(true));
  applyNetworkState(false);

  /* ---------- Animated Browser Tab Icon (Equalizer Favicon while Playing) ---------- */
  (function initAnimatedTabFavicon() {
    const DEFAULT_ICON = '/assets/logo.png';
    let favLink = document.querySelector('link[rel="icon"]') || document.querySelector('link[rel="shortcut icon"]');
    if (!favLink) {
      favLink = document.createElement('link');
      favLink.rel = 'icon';
      favLink.type = 'image/png';
      favLink.href = DEFAULT_ICON;
      document.head.appendChild(favLink);
    }
    const origHref = favLink.getAttribute('href') || DEFAULT_ICON;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let timer = null;
    let frame = 0;
    let isAnimating = false;

    function getAccentColor() {
      try {
        const v = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
          || getComputedStyle(document.documentElement).getPropertyValue('--lime').trim();
        if (v && v !== '#0e0e0e' && v !== '#000000') return v;
      } catch {}
      return '#ffffff';
    }

    function drawEqFrame(step, staticMode = false) {
      ctx.clearRect(0, 0, 64, 64);

      // Dark rounded squircle background
      const r = 14;
      ctx.fillStyle = '#0e0e0e';
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.arcTo(64, 0, 64, 64, r);
      ctx.arcTo(64, 64, 0, 64, r);
      ctx.arcTo(0, 64, 0, 0, r);
      ctx.arcTo(0, 0, 64, 0, r);
      ctx.closePath();
      ctx.fill();

      // Subtle inner border
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 4 animated equalizer bars
      const barW = 7;
      const gap = 5;
      const startX = (64 - (4 * barW + 3 * gap)) / 2;
      const baseY = 50;
      const maxH = 36;
      const phases = [0, 1.35, 2.55, 0.75];
      const staticHeights = [0.48, 0.92, 0.65, 0.8];

      ctx.fillStyle = getAccentColor();
      for (let i = 0; i < 4; i++) {
        const norm = staticMode
          ? staticHeights[i]
          : 0.28 + 0.72 * Math.abs(Math.sin(step * 0.55 + phases[i]));
        const h = Math.max(8, Math.round(maxH * norm));
        const x = startX + i * (barW + gap);
        const y = baseY - h;
        const br = 3.5;
        ctx.beginPath();
        ctx.moveTo(x + br, y);
        ctx.arcTo(x + barW, y, x + barW, y + h, br);
        ctx.arcTo(x + barW, y + h, x, y + h, br);
        ctx.arcTo(x, y + h, x, y, br);
        ctx.arcTo(x, y, x + barW, y, br);
        ctx.closePath();
        ctx.fill();
      }

      try {
        favLink.href = canvas.toDataURL('image/png');
      } catch {}
    }

    function stopAnim() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (isAnimating) {
        isAnimating = false;
        favLink.href = origHref;
      }
    }

    function syncAnim() {
      const playingNow = Boolean(S.playing && cur() && !audio.paused && !isDummySilentSrc());
      if (!playingNow) {
        stopAnim();
        return;
      }
      if (P.animations === false) {
        if (timer) { clearInterval(timer); timer = null; }
        isAnimating = true;
        drawEqFrame(0, true);
        return;
      }
      if (isAnimating && timer) return;
      isAnimating = true;
      drawEqFrame(frame++, false);
      timer = setInterval(() => {
        if (!S.playing || audio.paused || isDummySilentSrc()) {
          stopAnim();
          return;
        }
        drawEqFrame(frame++, false);
      }, 190);
    }

    audio.addEventListener('playing', syncAnim);
    audio.addEventListener('pause', stopAnim);
    audio.addEventListener('ended', stopAnim);
    document.addEventListener('nm:change', syncAnim);
    document.addEventListener('nm:prefs', () => {
      if (isAnimating) {
        stopAnim();
        syncAnim();
      }
    });
  })();

  paint();
  hydrateRestoredTrack();


  /* ---------- Global Persistent Real-Time WebSocket & Presence Hub (NM.rt) ---------- */
  (function initGlobalRealtime() {
    if (window.__nmRtInstance) {
      NM.rt = window.__nmRtInstance;
      return;
    }

    let ws = null;
    let status = 'idle'; // idle | connecting | live | polling
    let retryTimer = null;
    let pingTimer = null;
    let presenceKeepaliveTimer = null;
    let connectInFlight = false;
    let lastAuthFailedAt = 0;

    const subscribedFriends = new Set();
    const presenceMap = Object.create(null);
    const msgListeners = new Set();
    const statusListeners = new Set();

    let partyHostKey = '';
    let partyHostName = '';
    let partySyncLockUntil = 0;

    function syncRailIndicator() {
      const pill = document.getElementById('nmLiveListeners');
      if (!pill) return;
      if (navigator.onLine === false) {
        pill.dataset.rtState = 'offline';
        return;
      }
      if (status === 'live') pill.dataset.rtState = 'live';
      else if (status === 'connecting') pill.dataset.rtState = 'connecting';
      else if (status === 'polling') pill.dataset.rtState = 'polling';
      else pill.dataset.rtState = 'live';
    }

    function setStatus(next) {
      if (status === next) {
        syncRailIndicator();
        return;
      }
      status = next;
      syncRailIndicator();
      statusListeners.forEach((fn) => {
        try { fn(status); } catch {}
      });
    }

    function send(obj) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        try { ws.send(JSON.stringify(obj)); return true; } catch {}
      }
      return false;
    }

    function calcExpectedPos(pres) {
      if (!pres) return 0;
      const base = Number(pres.pos) || 0;
      if (!pres.playing) return Math.max(0, base);
      const rate = Number(pres.playbackRate) || 1;
      const elapsed = Math.max(0, (Date.now() - (Number(pres.updatedAt) || Date.now())) / 1000);
      const raw = base + Math.min(elapsed, 180) * rate;
      const maxDur = Number(pres.track?.d) || 0;
      return maxDur > 2 ? Math.min(raw, maxDur - 1) : Math.max(0, raw);
    }

    function syncPartyHost(forceSeek = false) {
      if (!partyHostKey) return;
      const pres = presenceMap[partyHostKey];
      if (!pres || !pres.track?.t) return;
      const hostTrack = pres.track;
      const expectedPos = calcExpectedPos(pres);
      const np = NM.getNowPlaying ? NM.getNowPlaying() : null;
      const sameTrack = Boolean(
        np?.track &&
        ((hostTrack.id && np.track.id && hostTrack.id === np.track.id) ||
          (!hostTrack.id && np.track.t === hostTrack.t))
      );
      partySyncLockUntil = Date.now() + 450;
      if (!sameTrack) {
        if (typeof NM.playAt === 'function') {
          NM.playAt([hostTrack], 0, `Listening Party · ${partyHostName || 'Teman'}`, expectedPos, Boolean(pres.playing));
        } else {
          NM.play([hostTrack], 0, `Listening Party · ${partyHostName || 'Teman'}`);
          if (expectedPos > 0.5) NM.seekTo?.(expectedPos);
        }
      } else {
        const drift = Math.abs((np?.pos || 0) - expectedPos);
        if (forceSeek || drift > 1.0) {
          NM.seekTo?.(expectedPos);
        }
        if (typeof NM.setPlaying === 'function') {
          NM.setPlaying(Boolean(pres.playing));
        }
      }
    }

    function pushPresence() {
      if (Date.now() < partySyncLockUntil) return;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const np = NM.getNowPlaying ? NM.getNowPlaying() : null;
      const prof = loadProfile ? loadProfile() : {};
      send({
        type: 'presence',
        playing: Boolean(np?.playing && np?.track?.t),
        track: np?.track?.t ? np.track : null,
        pos: Number(np?.pos) || 0,
        playbackRate: Number(np?.playbackRate) || 1,
        name: prof.name || S.user || '',
        handle: prof.handle || '',
        avatar: prof.avatar || ''
      });
    }

    function subscribe(friendKeys = []) {
      const list = Array.isArray(friendKeys) ? friendKeys.filter(Boolean) : [];
      list.forEach((k) => subscribedFriends.add(k));
      if (ws && ws.readyState === WebSocket.OPEN && subscribedFriends.size) {
        send({ type: 'subscribe', friends: [...subscribedFriends] });
      }
    }

    async function connect(force = false) {
      if (navigator.onLine === false) {
        setStatus('polling');
        return;
      }
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        return;
      }
      if (connectInFlight) return;
      if (!force && lastAuthFailedAt && Date.now() - lastAuthFailedAt < 60000) return;

      connectInFlight = true;
      clearTimeout(retryTimer);
      setStatus('connecting');
      try {
        const r = await fetch('/api/friends/ws-token', { credentials: 'include' });
        if (r.status === 401 || r.status === 403) {
          lastAuthFailedAt = Date.now();
          setStatus('idle');
          return;
        }
        if (!r.ok) throw new Error('ws-token failed');
        const tok = await r.json();
        if (!tok?.wsUrl || !tok?.token) {
          setStatus('polling');
          return;
        }
        lastAuthFailedAt = 0;
        const url = `${tok.wsUrl}?token=${encodeURIComponent(tok.token)}`;
        const sock = new WebSocket(url);
        ws = sock;

        sock.addEventListener('open', () => {
          if (ws !== sock) return;
          setStatus('live');
          if (subscribedFriends.size) {
            send({ type: 'subscribe', friends: [...subscribedFriends] });
          }
          pushPresence();
          clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (ws === sock && sock.readyState === WebSocket.OPEN) {
              send({ type: 'ping' });
            }
          }, 25000);
        });

        sock.addEventListener('message', (ev) => {
          if (ws !== sock) return;
          let msg;
          try { msg = JSON.parse(ev.data); } catch { return; }
          if (!msg || !msg.type) return;

          if (msg.type === 'presence:snapshot' && msg.presence) {
            Object.entries(msg.presence).forEach(([k, val]) => {
              if (val) presenceMap[k] = val;
            });
            if (partyHostKey && presenceMap[partyHostKey]) {
              syncPartyHost(true);
            }
          } else if (msg.type === 'presence:update' && msg.userKey) {
            presenceMap[msg.userKey] = {
              online: Boolean(msg.online),
              lastSeen: msg.lastSeen || Date.now(),
              playing: Boolean(msg.playing),
              track: msg.track || null,
              pos: Number(msg.pos) || 0,
              playbackRate: Number(msg.playbackRate) || 1,
              updatedAt: Number(msg.updatedAt) || Date.now()
            };
            if (partyHostKey && msg.userKey === partyHostKey && msg.online) {
              syncPartyHost(false);
            }
          }

          msgListeners.forEach((fn) => {
            try { fn(msg); } catch {}
          });
        });

        sock.addEventListener('close', () => {
          if (ws !== sock) return;
          ws = null;
          clearInterval(pingTimer);
          setStatus('polling');
          clearTimeout(retryTimer);
          retryTimer = setTimeout(() => connect(false), 4000);
        });

        sock.addEventListener('error', () => {
          try { sock.close(); } catch {}
        });
      } catch {
        setStatus('polling');
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => connect(false), 6000);
      } finally {
        connectInFlight = false;
      }
    }

    // Broadcast player state changes globally from ANY page
    document.addEventListener('nm:player-state', () => {
      pushPresence();
    });

    // Periodic presence sync while playing so friends stay in sync everywhere
    presenceKeepaliveTimer = setInterval(() => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const np = NM.getNowPlaying ? NM.getNowPlaying() : null;
      if (np?.playing && np?.track?.t) pushPresence();
    }, 12000);

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        if (!ws || ws.readyState !== WebSocket.OPEN) connect(false);
        else pushPresence();
      }
    });

    window.addEventListener('online', () => {
      syncRailIndicator();
      connect(true);
    });
    window.addEventListener('offline', () => {
      syncRailIndicator();
    });
    document.addEventListener('nm:route', () => {
      syncRailIndicator();
      if (ws && ws.readyState === WebSocket.OPEN) pushPresence();
    });

    const friendMetaMap = Object.create(null);
    let communityListeners = [];
    let friendsOverviewLoadedAt = 0;

    function hydrateFriendsOverviewOnce() {
      if (friendsOverviewLoadedAt && Date.now() - friendsOverviewLoadedAt < 90000) return;
      friendsOverviewLoadedAt = Date.now();
      fetch('/api/friends/overview', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (!res || !Array.isArray(res.friends)) return;
          const keys = [];
          res.friends.forEach((f) => {
            if (!f || !f.userKey) return;
            friendMetaMap[f.userKey] = {
              userKey: f.userKey,
              name: f.name || f.handle || 'Teman',
              handle: f.handle || '',
              avatar: f.avatar || '',
              isFriend: true
            };
            if (f.presence && f.presence.online && !presenceMap[f.userKey]) {
              presenceMap[f.userKey] = f.presence;
            }
            keys.push(f.userKey);
          });
          if (keys.length) subscribe(keys);
          document.dispatchEvent(new CustomEvent('nm:listeners-update', { detail: { listeners: getCombinedListeners() } }));
        })
        .catch(() => {});
    }

    function requestCommunityList() {
      if (ws && ws.readyState === WebSocket.OPEN) {
        send({ type: 'community:list' });
      }
      hydrateFriendsOverviewOnce();
    }

    function getCombinedListeners() {
      const byKey = new Map();
      (communityListeners || []).forEach((item) => {
        if (!item || !item.userKey || !item.track?.t) return;
        const fm = friendMetaMap[item.userKey];
        const livePres = presenceMap[item.userKey];
        const merged = {
          userKey: item.userKey,
          name: fm?.name || item.name || 'Pendengar Neyhra',
          handle: fm?.handle || item.handle || '',
          avatar: fm?.avatar || item.avatar || '',
          isFriend: Boolean(item.isFriend || fm),
          online: livePres ? Boolean(livePres.online) : Boolean(item.online),
          playing: livePres ? Boolean(livePres.playing) : Boolean(item.playing),
          track: livePres?.track?.t ? livePres.track : item.track,
          pos: livePres ? Number(livePres.pos) || 0 : Number(item.pos) || 0,
          playbackRate: livePres ? Number(livePres.playbackRate) || 1 : Number(item.playbackRate) || 1,
          updatedAt: livePres ? Number(livePres.updatedAt) || Date.now() : Number(item.updatedAt) || Date.now()
        };
        if (merged.online && merged.track?.t) byKey.set(merged.userKey, merged);
      });
      Object.entries(presenceMap).forEach(([uk, pres]) => {
        if (!pres || !pres.online || !pres.track?.t) return;
        const fm = friendMetaMap[uk];
        if (!fm && !byKey.has(uk)) return;
        const prev = byKey.get(uk);
        byKey.set(uk, {
          userKey: uk,
          name: fm?.name || prev?.name || 'Teman',
          handle: fm?.handle || prev?.handle || '',
          avatar: fm?.avatar || prev?.avatar || '',
          isFriend: Boolean(fm || prev?.isFriend),
          online: true,
          playing: Boolean(pres.playing),
          track: pres.track,
          pos: Number(pres.pos) || 0,
          playbackRate: Number(pres.playbackRate) || 1,
          updatedAt: Number(pres.updatedAt) || Date.now()
        });
      });
      const out = [...byKey.values()];
      out.sort((a, b) => {
        if (a.isFriend !== b.isFriend) return a.isFriend ? -1 : 1;
        if (a.playing !== b.playing) return a.playing ? -1 : 1;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });
      return out.slice(0, 16);
    }

    msgListeners.add((msg) => {
      if (msg.type === 'community:listeners' && Array.isArray(msg.listeners)) {
        communityListeners = msg.listeners;
        msg.listeners.forEach((l) => {
          if (l?.userKey && l.track?.t) {
            presenceMap[l.userKey] = {
              online: Boolean(l.online),
              lastSeen: l.updatedAt || Date.now(),
              playing: Boolean(l.playing),
              track: l.track,
              pos: Number(l.pos) || 0,
              playbackRate: Number(l.playbackRate) || 1,
              updatedAt: Number(l.updatedAt) || Date.now()
            };
          }
        });
        document.dispatchEvent(new CustomEvent('nm:listeners-update', { detail: { listeners: getCombinedListeners() } }));
      } else if (msg.type === 'presence:snapshot' || msg.type === 'presence:update') {
        document.dispatchEvent(new CustomEvent('nm:listeners-update', { detail: { listeners: getCombinedListeners() } }));
      }
    });

    statusListeners.add((st) => {
      if (st === 'live') {
        hydrateFriendsOverviewOnce();
        setTimeout(requestCommunityList, 400);
      }
    });

    setInterval(() => {
      if (!document.hidden && ws && ws.readyState === WebSocket.OPEN) {
        send({ type: 'community:list' });
      }
    }, 20000);

    const rtApi = {
      connect,
      send,
      subscribe,
      pushPresence,
      getState: () => status,
      isConnected: () => Boolean(ws && ws.readyState === WebSocket.OPEN),
      getPresence: (k) => presenceMap[k] || null,
      getPresenceMap: () => presenceMap,
      setPartyHost: (key, name = '') => {
        partyHostKey = String(key || '');
        partyHostName = String(name || '');
        if (partyHostKey) {
          subscribe([partyHostKey]);
          send({ type: 'party:watch', hostKey: partyHostKey });
        }
        document.dispatchEvent(new CustomEvent('nm:party-change', { detail: { key: partyHostKey, name: partyHostName } }));
      },
      getPartyHost: () => ({ key: partyHostKey, name: partyHostName }),
      clearPartyHost: () => {
        partyHostKey = '';
        partyHostName = '';
        send({ type: 'party:watch', hostKey: '' });
        document.dispatchEvent(new CustomEvent('nm:party-change', { detail: { key: '', name: '' } }));
      },
      getListeners: () => getCombinedListeners(),
      refreshListeners: () => requestCommunityList(),
      syncPartyHost,
      onMessage: (fn) => {
        if (typeof fn === 'function') msgListeners.add(fn);
        return () => msgListeners.delete(fn);
      },
      onStatus: (fn) => {
        if (typeof fn === 'function') statusListeners.add(fn);
        return () => statusListeners.delete(fn);
      }
    };

    window.__nmRtInstance = rtApi;
    NM.rt = rtApi;

    // Auto-connect globally for logged-in users on ANY page
    setTimeout(() => {
      if (navigator.onLine !== false) connect(false);
    }, 350);
  })();

  /* ---------- Global Smooth Wheel Scroll (Desktop Mouse Momentum) ---------- */
  (function initSmoothScroll() {
    if (window.__nmSmoothScrollBound) return;
    window.__nmSmoothScrollBound = true;
    const prefersReduced = () =>
      document.body.classList.contains('reduced-fx') ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    let targetY = window.scrollY;
    let currentY = window.scrollY;
    let rafId = 0;

    function maxScrollY() {
      return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    }

    function hasInnerScroll(el, deltaY) {
      let node = el;
      while (node && node !== document.body && node !== document.documentElement) {
        if (node.tagName === 'DIALOG') return true;
        const style = window.getComputedStyle(node);
        const oy = style.overflowY;
        if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && node.scrollHeight > node.clientHeight + 2) {
          const atTop = node.scrollTop <= 0;
          const atBottom = node.scrollTop + node.clientHeight >= node.scrollHeight - 1;
          if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom)) return true;
        }
        node = node.parentElement;
      }
      return false;
    }

    function stopAnim() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      currentY = window.scrollY;
      targetY = window.scrollY;
    }

    function tick() {
      const diff = targetY - currentY;
      if (Math.abs(diff) < 0.6) {
        window.scrollTo(0, Math.round(targetY));
        currentY = targetY;
        rafId = 0;
        return;
      }
      currentY += diff * 0.14;
      window.scrollTo(0, currentY);
      rafId = requestAnimationFrame(tick);
    }

    window.addEventListener(
      'wheel',
      (e) => {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || prefersReduced()) return;

        // Shift + Wheel over horizontal carousel => smooth horizontal glide
        if (e.shiftKey && Math.abs(e.deltaY) > 0) {
          const carousel = e.target && e.target.closest ? e.target.closest('.shelf-carousel') : null;
          if (carousel && carousel.scrollWidth > carousel.clientWidth + 4) {
            e.preventDefault();
            carousel.scrollBy({ left: e.deltaY * 1.35, behavior: 'smooth' });
            return;
          }
        }

        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        // Only smooth discrete desktop mouse-wheel ticks; preserve native trackpad inertia
        const isMouseWheel =
          e.deltaMode !== 0 ||
          (Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 48);
        if (!isMouseWheel) return;

        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 32;
        else if (e.deltaMode === 2) dy *= window.innerHeight * 0.85;

        if (hasInnerScroll(e.target, dy)) return;
        const maxY = maxScrollY();
        if (maxY <= 2) return;

        e.preventDefault();
        if (!rafId) {
          currentY = window.scrollY;
          targetY = currentY;
        }
        targetY = Math.max(0, Math.min(maxY, targetY + dy * 1.05));
        if (!rafId) rafId = requestAnimationFrame(tick);
      },
      { passive: false }
    );

    window.addEventListener('pointerdown', stopAnim, { passive: true });
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) {
        stopAnim();
      }
    }, { passive: true });
    document.addEventListener('nm:route', stopAnim);
  })();


  /* ---------- Topbar Dengar Bareng Popover, Global Party Strip, Unread Chat, Auto-Resume, Mobile Swipe & Battery Opt (v7.42) ---------- */
  (function initGlobalPartyAndComfort() {
    if (window.__nmGlobalPartyUiBound) return;
    window.__nmGlobalPartyUiBound = true;

    const partyBtn = document.getElementById('nmPartyBtn');
    const partyBadge = document.getElementById('nmPartyBadge');
    const partyPop = document.getElementById('nmPartyPop');
    const partyPopClose = document.getElementById('nmPartyPopClose');
    const partyPopActive = document.getElementById('nmPartyPopActive');
    const partyPopList = document.getElementById('nmPartyPopList');
    const partyPopSub = document.getElementById('nmPartyPopSub');
    const gPartyBar = document.getElementById('nmGlobalPartyBar');
    const gPartyText = document.getElementById('nmGlobalPartyText');
    const gPartyResync = document.getElementById('nmGlobalPartyResync');
    const gPartyLeave = document.getElementById('nmGlobalPartyLeave');

    function joinListenerParty(item) {
      if (!item || !item.userKey || !item.track?.t) return;
      NM.rt?.setPartyHost?.(item.userKey, item.name || 'Teman');
      const pres = NM.rt?.getPresence?.(item.userKey);
      if (pres && pres.track?.t) {
        NM.rt?.syncPartyHost?.(true);
      } else {
        const expectedPos = Number(item.pos) || 0;
        if (typeof NM.playAt === 'function') {
          NM.playAt([item.track], 0, `Listening Party · ${item.name}`, expectedPos, Boolean(item.playing));
        } else {
          NM.play([item.track], 0, `Listening Party · ${item.name}`);
        }
      }
      toast(`Bergabung ke Dengar Bareng ${item.name}.`);
      renderPartyUi();
    }

    function renderGlobalPartyBar() {
      if (!gPartyBar) return;
      const host = NM.rt?.getPartyHost?.() || { key: '', name: '' };
      if (!host.key) {
        gPartyBar.hidden = true;
        document.body.classList.remove('has-global-party');
        return;
      }
      const pres = NM.rt?.getPresence?.(host.key);
      const tr = pres?.track;
      const isPlaying = Boolean(pres?.playing && tr?.t);
      gPartyBar.hidden = false;
      document.body.classList.add('has-global-party');
      gPartyBar.classList.toggle('is-paused', !isPlaying);
      if (gPartyText) {
        gPartyText.textContent = tr?.t
          ? `Dengar Bareng ${host.name || 'Teman'} · ${isPlaying ? 'Tersinkron' : 'Dijeda'} · ${tr.t}`
          : `Dengar Bareng ${host.name || 'Teman'} · Menunggu lagu...`;
      }
    }

    function renderPartyUi() {
      const listeners = NM.rt?.getListeners?.() || [];
      const host = NM.rt?.getPartyHost?.() || { key: '', name: '' };
      const count = listeners.length;

      if (partyBadge) {
        partyBadge.textContent = count > 9 ? '9+' : String(count);
        partyBadge.hidden = count === 0;
      }
      partyBtn?.classList.toggle('is-party-joined', Boolean(host.key));
      renderGlobalPartyBar();

      if (!partyPop || partyPop.hidden) return;

      if (partyPopSub) {
        const fCount = listeners.filter((x) => x.isFriend).length;
        partyPopSub.textContent = count
          ? `${fCount ? `${fCount} teman · ` : ''}${count} sedang mendengarkan`
          : 'Belum ada yang memutar lagu sekarang';
      }

      if (partyPopActive) {
        if (host.key) {
          partyPopActive.hidden = false;
          const pres = NM.rt?.getPresence?.(host.key);
          const tr = pres?.track;
          partyPopActive.innerHTML = `
            <div class="nm-ppa-info">
              <span class="nm-gpb-dot" aria-hidden="true"></span>
              <div class="nm-ppa-copy">
                <strong>Dengar Bareng ${esc(host.name || 'Teman')}</strong>
                <span>${tr?.t ? esc(`${tr.t}${tr.a ? ' — ' + tr.a : ''}`) : 'Menunggu lagu...'}</span>
              </div>
            </div>
            <div class="nm-ppa-btns">
              <button type="button" class="nm-gpb-btn" data-ppa="resync">Resync</button>
              <button type="button" class="nm-gpb-btn nm-gpb-btn--leave" data-ppa="leave">Keluar</button>
            </div>`;
          partyPopActive.querySelector('[data-ppa="resync"]')?.addEventListener('click', () => {
            NM.rt?.syncPartyHost?.(true);
            toast('Posisi lagu disinkronkan ulang.');
          });
          partyPopActive.querySelector('[data-ppa="leave"]')?.addEventListener('click', () => {
            NM.rt?.clearPartyHost?.();
            toast('Keluar dari Dengar Bareng.');
            renderPartyUi();
          });
        } else {
          partyPopActive.hidden = true;
          partyPopActive.innerHTML = '';
        }
      }

      if (!partyPopList) return;
      if (!listeners.length) {
        partyPopList.innerHTML = `
          <div class="nm-party-empty">
            Belum ada teman atau pengguna lain yang sedang memutar lagu saat ini.
          </div>`;
        return;
      }

      const friendsGroup = listeners.filter((x) => x.isFriend);
      const commGroup = listeners.filter((x) => !x.isFriend);

      const renderRow = (item) => {
        const active = host.key === item.userKey;
        const init = (item.name || 'U')[0].toUpperCase();
        const av = item.avatar
          ? `<img src="${esc(item.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
          : `<span>${esc(init)}</span>`;
        return `
          <div class="nm-party-row${active ? ' is-joined' : ''}">
            <div class="nm-party-av">
              ${av}
              <span class="fr-online-dot" aria-hidden="true"></span>
            </div>
            <div class="nm-party-meta">
              <div class="nm-party-name-row">
                <strong class="nm-party-name">${esc(item.name)}</strong>
                <span class="nm-party-tag${item.isFriend ? ' is-friend' : ''}">${item.isFriend ? 'Teman' : 'Komunitas'}</span>
              </div>
              <span class="nm-party-track">${esc(item.track.t)}${item.track.a ? ` · ${esc(item.track.a)}` : ''}</span>
            </div>
            <button type="button" class="nm-party-join-btn${active ? ' is-active' : ''}" data-join-uk="${esc(item.userKey)}">
              ${active ? 'Tersinkron' : 'Ikut Putar'}
            </button>
          </div>`;
      };

      let html = '';
      if (friendsGroup.length) {
        html += `<div class="nm-party-sec-lbl">Teman Kamu</div>` + friendsGroup.map(renderRow).join('');
      }
      if (commGroup.length) {
        html += `<div class="nm-party-sec-lbl">Pendengar Lainnya</div>` + commGroup.map(renderRow).join('');
      }
      partyPopList.innerHTML = html;

      partyPopList.querySelectorAll('[data-join-uk]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const uk = btn.dataset.joinUk;
          if (host.key === uk) {
            NM.rt?.clearPartyHost?.();
            toast('Keluar dari Dengar Bareng.');
            renderPartyUi();
          } else {
            const target = listeners.find((x) => x.userKey === uk);
            if (target) joinListenerParty(target);
          }
        });
      });
    }

    function togglePartyPop(force) {
      if (!partyPop || !partyBtn) return;
      const open = typeof force === 'boolean' ? force : partyPop.hidden;
      partyPop.hidden = !open;
      partyBtn.setAttribute('aria-expanded', String(open));
      if (open) {
        NM.rt?.refreshListeners?.();
        renderPartyUi();
      }
    }

    partyBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePartyPop();
    });
    partyPopClose?.addEventListener('click', () => togglePartyPop(false));
    document.addEventListener('click', (e) => {
      if (partyPop && !partyPop.hidden && !partyPop.contains(e.target) && !partyBtn?.contains(e.target)) {
        togglePartyPop(false);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && partyPop && !partyPop.hidden) togglePartyPop(false);
    });

    gPartyResync?.addEventListener('click', () => {
      NM.rt?.syncPartyHost?.(true);
      toast('Posisi lagu disinkronkan ulang.');
    });
    gPartyLeave?.addEventListener('click', () => {
      NM.rt?.clearPartyHost?.();
      toast('Keluar dari Dengar Bareng.');
      renderPartyUi();
    });

    document.addEventListener('nm:listeners-update', renderPartyUi);
    document.addEventListener('nm:party-change', renderPartyUi);
    NM.joinListenerParty = joinListenerParty;

    // --- Global Unread Chat Badge + Toast when NOT on /teman ---
    let unreadChatCount = 0;
    function updateFriendsUnreadBadge() {
      const link = document.querySelector('#nmRail a[href="/teman"], .mobile-nav a[href="/teman"]');
      if (!link) return;
      let badge = link.querySelector('.nm-nav-unread');
      if (unreadChatCount > 0) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'nm-nav-unread';
          link.appendChild(badge);
        }
        badge.textContent = unreadChatCount > 9 ? '9+' : String(unreadChatCount);
      } else if (badge) {
        badge.remove();
      }
    }

    NM.rt?.onMessage?.((msg) => {
      if (msg?.type === 'chat:message' && msg.message) {
        const onFriends = document.body.dataset.page === 'friends';
        if (!onFriends) {
          unreadChatCount += 1;
          updateFriendsUnreadBadge();
          const sender = msg.message.fromName || msg.message.senderName || 'Teman';
          const txt = String(msg.message.text || (msg.message.track ? `Berbagi lagu: ${msg.message.track.t}` : 'Pesan baru')).slice(0, 60);
          toast(`${sender}: ${txt}`);
        }
      }
    });

    document.addEventListener('nm:route', () => {
      if (document.body.dataset.page === 'friends') {
        unreadChatCount = 0;
        updateFriendsUnreadBadge();
      }
      renderGlobalPartyBar();
    });

    // --- Auto-Resume Last Playback Position ---
    const RESUME_KEY = 'nm-resume-pos-v1';
    let lastSavedPos = 0;
    let resumeApplied = false;

    function persistResumePos() {
      try {
        const np = NM.getNowPlaying ? NM.getNowPlaying() : null;
        if (!np?.track?.id && !np?.track?.t) return;
        const pos = Number(np.pos) || 0;
        if (pos < 3) return;
        if (Math.abs(pos - lastSavedPos) < 2) return;
        lastSavedPos = pos;
        localStorage.setItem(RESUME_KEY, JSON.stringify({
          id: np.track.id || '',
          t: np.track.t || '',
          pos: Math.floor(pos),
          ts: Date.now()
        }));
      } catch {}
    }

    setInterval(() => {
      const np = NM.getNowPlaying ? NM.getNowPlaying() : null;
      if (np?.playing) persistResumePos();
    }, 4000);
    window.addEventListener('pagehide', persistResumePos);
    document.addEventListener('nm:player-state', (e) => {
      if (e.detail?.reason === 'pause') persistResumePos();
      if (!resumeApplied && e.detail?.reason === 'playing') {
        resumeApplied = true;
        try {
          const saved = JSON.parse(localStorage.getItem(RESUME_KEY) || 'null');
          const np = NM.getNowPlaying ? NM.getNowPlaying() : null;
          if (saved && np?.track && saved.pos > 4 && (np.pos || 0) < 2 && Date.now() - (saved.ts || 0) < 7 * 86400000) {
            const same = (saved.id && np.track.id && saved.id === np.track.id) || (!saved.id && saved.t === np.track.t);
            if (same) NM.seekTo?.(saved.pos);
          }
        } catch {}
      }
    });

    // --- Mobile Mini Player Swipe Left/Right to Skip Track ---
    const playerEl = document.getElementById('nmPlayer');
    if (playerEl) {
      let sx = 0, sy = 0, tracking = false;
      playerEl.addEventListener('touchstart', (e) => {
        if (window.innerWidth > 860 || e.touches.length !== 1) return;
        if (e.target.closest('input, button, a, .seek-wrap')) return;
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
        tracking = true;
      }, { passive: true });
      playerEl.addEventListener('touchend', (e) => {
        if (!tracking || !e.changedTouches.length) return;
        tracking = false;
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) >= 56 && Math.abs(dy) < 36) {
          if (dx < 0) NM.next?.();
          else NM.prev?.();
        }
      }, { passive: true });
    }

    // --- Background Tab Battery & CPU Optimization ---
    const syncTabHidden = () => {
      document.documentElement.classList.toggle('nm-tab-hidden', Boolean(document.hidden));
    };
    document.addEventListener('visibilitychange', syncTabHidden);
    syncTabHidden();
  })();

})();
