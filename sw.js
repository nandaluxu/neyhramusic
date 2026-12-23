/* NeyhraMusic Service Worker — App Shell Offline + Cover Cache (Audio-Safe) */
const SHELL_CACHE = 'neyhra-shell-v117';
const COVER_CACHE = 'neyhra-offline-covers-v1';

const SHELL_URLS = [
  '/',
  '/index.html',
  '/playlist',
  '/playlist.html',
  '/pengaturan',
  '/pengaturan.html',
  '/cari',
  '/cari.html',
  '/artis',
  '/artis.html',
  '/statistik',
  '/statistik.html',
  '/changelog',
  '/changelog.html',
  '/teman',
  '/teman.html',
  '/shared.css',
  '/shared.js',
  '/api.js',
  '/chords.js',
  '/extras.js',
  '/mp4-muxer.min.js',
  '/manifest.webmanifest',
  '/assets/logo.png',
  '/assets/icons/spotify.svg',
  '/assets/icons/youtube.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      await Promise.allSettled(
        SHELL_URLS.map((url) =>
          fetch(url, { cache: 'reload' })
            .then((res) => {
              if (res && res.ok) return cache.put(url, res);
            })
            .catch(() => {})
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('neyhra-shell-') && k !== SHELL_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

async function matchShellPage(pathname) {
  const cache = await caches.open(SHELL_CACHE);
  const clean = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  const candidates = [clean];
  if (clean !== '/' && !clean.endsWith('.html')) candidates.push(`${clean}.html`);
  if (clean.endsWith('.html')) candidates.push(clean.slice(0, -5) || '/');
  candidates.push('/index.html', '/');
  for (const c of candidates) {
    const hit = await cache.match(c, { ignoreSearch: true });
    if (hit) return hit;
  }
  return null;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // NEVER touch non-GET, audio/video streams, or Range requests
  if (req.method !== 'GET') return;
  if (req.destination === 'audio' || req.destination === 'video' || req.headers.has('range')) return;

  const url = new URL(req.url);

  // Never intercept internal audio cache keys or API calls
  if (url.pathname.startsWith('/_nm_audio_cache/') || url.pathname.startsWith('/_nm_offline_audio/')) return;
  if (url.pathname.startsWith('/api/')) return;

  // Cross-origin: NEVER intercept when online (prevents mobile no-referrer / opaque cover failures).
  // Only serve saved covers from COVER_CACHE when actually offline.
  if (url.origin !== self.location.origin) {
    if (req.destination === 'image' && self.navigator && self.navigator.onLine === false) {
      event.respondWith(
        caches.open(COVER_CACHE).then(async (coverCache) => {
          const hit = await coverCache.match(req);
          return hit || new Response('', { status: 404 });
        })
      );
    }
    return;
  }

  // Same-origin HTML navigations: Network-First with cached App Shell fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(url.pathname, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cached = await matchShellPage(url.pathname);
          if (cached) return cached;
          return new Response(
            '<!doctype html><html lang="id"><meta charset="utf-8"><title>NeyhraMusic · Offline</title><body style="background:#0e0e0e;color:#f5f5f5;font-family:system-ui;padding:32px"><h2>Mode Offline</h2><p>Halaman ini belum tersimpan di cache. Buka <a href="/" style="color:#fff">Beranda</a> untuk memutar lagu offline.</p></body></html>',
            { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        })
    );
    return;
  }

  // Same-origin static assets (CSS, JS, manifest, icons): Network-First so updates apply immediately, fallback to cache when offline
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        return cached || new Response('', { status: 504 });
      })
  );
});
