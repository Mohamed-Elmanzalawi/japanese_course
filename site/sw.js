// Service worker.
// - Versioned files (?v=BUILD on JS/CSS, stamped at deploy) never change: cache-first.
// - The page itself and content JSON: network-first (a new deploy shows right away),
//   falling back to the cache when offline.
// - Voice clips and fonts: cache-first in a cache kept across deploys.
const CACHE = 'nihongo-path-v1';      // pages: renamed on every deploy (scripts/stamp_version.py)
const MEDIA = 'nihongo-media';        // voice clips + fonts: kept across deploys

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  // drop page caches from older deploys
  for (const k of await caches.keys()) if (k.startsWith('nihongo-path-') && k !== CACHE) await caches.delete(k);
  // drop voice clips the current site no longer uses (e.g. after a voice change)
  try {
    const idx = await (await fetch('audio/index.json', { cache: 'no-cache' })).json();
    const keep = new Set();
    const walk = o => Object.values(o || {}).forEach(v => (typeof v === 'string' ? keep.add(v) : walk(v)));
    walk(idx.clips);
    const c = await caches.open(MEDIA);
    for (const req of await c.keys()) {
      const f = new URL(req.url).pathname.match(/\/audio\/([0-9a-f]+\.mp3)$/)?.[1];
      if (f && !keep.has(f)) await c.delete(req);
    }
  } catch { /* offline or no clips yet: try again next time */ }
  await self.clients.claim();
})()));

// Safari asks for audio in byte ranges and needs a 206 answer.
async function withRange(req, res) {
  const range = req.headers.get('range');
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m) return res;
  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  let start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  let end = m[1] !== '' && m[2] !== '' ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

async function cacheFirst(cacheName, req, { range = false } = {}) {
  const c = await caches.open(cacheName);
  let hit = await c.match(req.url, { ignoreVary: true });
  if (!hit) {
    const res = await fetch(req.url, { mode: req.mode === 'navigate' ? 'same-origin' : undefined, credentials: 'same-origin' });
    if (!res.ok) return res; // never cache errors
    await c.put(req.url, res.clone());
    hit = res;
  }
  return range ? withRange(req, hit) : hit;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !isFont) return;
  if (url.pathname.endsWith('/version.json')) return; // always straight to network

  if (isFont) return e.respondWith(cacheFirst(MEDIA, req)); // fonts never change
  if (/\/audio\/[0-9a-f]+\.mp3$/.test(url.pathname)) return e.respondWith(cacheFirst(MEDIA, req, { range: true })); // named by content hash
  if (/^[0-9a-f]+$/i.test(url.searchParams.get('v') || '') && /\.(js|css)$/.test(url.pathname)) return e.respondWith(cacheFirst(CACHE, req)); // versioned: immutable

  e.respondWith((async () => {
    try {
      const fresh = await fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }));
      if (fresh.ok) {
        const c = await caches.open(CACHE);
        c.put(req.url, fresh.clone());
      }
      return fresh;
    } catch {
      const c = await caches.open(CACHE);
      return (await c.match(req.url, { ignoreSearch: true })) ||
        (req.mode === 'navigate' ? c.match('./index.html', { ignoreSearch: true }) : Response.error());
    }
  })());
});
