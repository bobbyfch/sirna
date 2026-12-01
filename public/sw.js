/* Sirna v2 — service worker: static assets cache-first, navigation network-first. */
var CACHE = 'sirna-v7'; /* v7: Sirna v2 React 19 clean slate, no mascot assets */
var ASSETS = [
  'assets/logo.svg',
  'assets/og-image.png',
  'assets/logos/firefly.png', 'assets/logos/flux.png', 'assets/logos/gemini.png',
  'assets/logos/ideogram.png', 'assets/logos/kling.png', 'assets/logos/leonardo.png', 'assets/logos/luma.png',
  'assets/logos/metaai.png', 'assets/logos/midjourney.png', 'assets/logos/openai.png', 'assets/logos/runway.png',
  'assets/logos/sora.png', 'assets/logos/stability.png', 'assets/logos/veo.png',
  'assets/samples/portrait-studio.webp', 'assets/samples/matcha-cafe.webp',
  'assets/samples/tokyo-rain.webp', 'assets/samples/bali-villa.webp',
  'assets/icon-192.png', 'assets/icon-512.png', 'assets/icon-maskable-512.png', 'assets/apple-touch-icon.png',
  'assets/manifest.webmanifest'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (r) {
      var copy = r.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
      return r;
    }).catch(function () { return caches.match(req); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    return hit || fetch(req).then(function (r) {
      if (r.ok && new URL(req.url).origin === self.location.origin) {
        var copy = r.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return r;
    });
  }));
});
