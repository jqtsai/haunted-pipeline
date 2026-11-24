/* Haunted Pipeline service worker (v3 R7). Hand-written. Placeholders are filled by the Vite plugin.
 * Precaches the built assets on install and serves them cache-first. Same-origin only; no other
 * network use. Old caches are deleted on activate. */
const CACHE = 'haunted-pipeline-__VERSION__';
const BASE = '__BASE__';
const PRECACHE = __PRECACHE__;
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('haunted-pipeline-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin + BASE)) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => {
      if (hit) return hit;
      if (req.mode === 'navigate') return caches.match(BASE + 'index.html', { ignoreVary: true }).then((page) => page || fetch(event.request));
      return fetch(event.request);
    }),
  );
});
