/* NeyhraMusic Service Worker — App Shell Offline + Cover Cache */
const SHELL_CACHE = 'neyhra-shell-v3';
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
  '/shared.css',
  '/shared.js',
  '/api.js',
  '/chords.js',
  '/extras.js',
  '/manifest.webmanifest',
  '/assets/logo.png'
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
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never intercept internal audio cache virtual URLs or API endpoints (except image-proxy covers)
  if (url.pathname.startsWith('/_nm_audio_cache/') || url.pathname.startsWith('/_nm_offline_audio/')) {
    return;
  }
  if (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/music/image-proxy')) {
    return;
  }

  // HTML page navigations: Network-First, fallback to cached app shell
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && url.origin === self.location.origin) {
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

  // Cover images & offline-saved images: check COVER_CACHE on network failure
  if (
    req.destination === 'image' ||
    url.pathname.startsWith('/api/music/image-proxy') ||
    url.hostname.includes('googleusercontent.com') ||
    url.hostname.includes('ytimg.com')
  ) {
    event.respondWith(
      caches.open(COVER_CACHE).then(async (coverCache) => {
        const savedCover = await coverCache.match(req);
        if (savedCover) return savedCover;
        try {
          const netRes = await fetch(req);
          return netRes;
        } catch {
          const shellHit = await caches.match(req);
          if (shellHit) return shellHit;
          return new Response('', { status: 404 });
        }
      })
    );
    return;
  }

  // Same-origin static assets (JS, CSS, manifest, icons): Stale-While-Revalidate
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: false });
        const netPromise = fetch(req)
          .then((res) => {
            if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
            return res;
          })
          .catch(() => null);
        if (cached) {
          event.waitUntil(netPromise);
          return cached;
        }
        const netRes = await netPromise;
        return netRes || new Response('', { status: 504 });
      })
    );
  }
});
