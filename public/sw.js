/* Sirna — Offline-first PWA Service Worker (Obsidian Zero-Trace edition).
   Navigation & SEO/agent discovery endpoints: network-first with cached shell fallback.
   Hashed/static & ML assets: cache-first with background refresh, 100% same-origin. */
var CACHE = 'sirna-v12-zerotrace';
var PRECACHE = [
  './',
  'index.html',
  'assets/logo.svg',
  'assets/og-image.png',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-512.png',
  'assets/apple-touch-icon.png',
  'assets/manifest.webmanifest',
  'assets/logos/firefly.png', 'assets/logos/flux.png', 'assets/logos/gemini.png',
  'assets/logos/ideogram.png', 'assets/logos/kling.png', 'assets/logos/leonardo.png', 'assets/logos/luma.png',
  'assets/logos/metaai.png', 'assets/logos/midjourney.png', 'assets/logos/openai.png', 'assets/logos/runway.png',
  'assets/logos/sora.png', 'assets/logos/stability.png', 'assets/logos/veo.png',
  'assets/samples/portrait-studio.webp', 'assets/samples/matcha-cafe.webp',
  'assets/samples/tokyo-rain.webp', 'assets/samples/bali-villa.webp'
];

var NETWORK_FIRST_PATHS = [
  '/robots.txt',
  '/sitemap.xml',
  '/llms.txt',
  '/llms-full.txt',
  '/assets/manifest.webmanifest'
];

function isNetworkFirstPath(pathname) {
  if (pathname.indexOf('/.well-known/') === 0) return true;
  return NETWORK_FIRST_PATHS.indexOf(pathname) !== -1;
}

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(PRECACHE); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(function (r) {
          if (r.ok && r.type === 'basic') {
            var copy = r.clone();
            caches.open(CACHE).then(function (c) { c.put('./', copy); });
          }
          return r;
        })
        .catch(function () {
          return caches.match('./').then(function (hit) {
            return hit || caches.match('index.html') || new Response('', { status: 503, statusText: 'Offline' });
          });
        })
    );
    return;
  }

  if (isNetworkFirstPath(url.pathname)) {
    e.respondWith(
      fetch(req)
        .then(function (r) {
          if (r.ok && r.type === 'basic') {
            var copy = r.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copy); });
          }
          return r;
        })
        .catch(function () {
          return caches.match(req).then(function (hit) {
            return hit || new Response('', { status: 503, statusText: 'Offline' });
          });
        })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (r) {
        if (r.ok && r.type === 'basic') {
          var copy = r.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return r;
      }).catch(function () {
        return hit || new Response('', { status: 503, statusText: 'Offline' });
      });
      return hit || net;
    })
  );
});
