// Network-first service worker: always tries the network (revalidating the
// HTTP cache) so a new deploy shows up right away; falls back to the cache
// when offline.
const CACHE = 'nihongo-path-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !isFont) return;
  if (url.pathname.endsWith('/version.json')) return; // always straight to network

  if (sameOrigin && /\/audio\/[0-9a-f]+\.mp3$/.test(url.pathname)) {
    // Voice clips are named by content hash, so a cached copy is always right.
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }

  if (isFont) {
    // Fonts never change: cache-first.
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
    return;
  }

  e.respondWith((async () => {
    try {
      const fresh = await fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }));
      if (fresh.ok) {
        const c = await caches.open(CACHE);
        c.put(req.url.split('?')[0] === req.url ? req : req.url, fresh.clone());
      }
      return fresh;
    } catch {
      const c = await caches.open(CACHE);
      return (await c.match(req, { ignoreSearch: true })) ||
        (req.mode === 'navigate' ? c.match('./index.html', { ignoreSearch: true }) : Response.error());
    }
  })());
});
