/* TRUTHLINE v16.3 Lightweight PWA Service Worker
 * - Same-origin HTML & live JSON: Network-First (never serves stale market data when online; graceful offline fallback)
 * - Same-origin static assets (CSS/JS/PNG/SVG): Stale-While-Revalidate for instant launch
 * - Cross-origin requests (TradingView, Cloudflare Worker, fonts): untouched (browser native)
 */
const CACHE_NAME = 'truthline-shell-v16-3';
const SHELL_ASSETS = [
  './',
  './index.html',
  './truthline-tokens.css',
  './styles.css',
  './assets/css/truthline-v15.css',
  './assets/js/nebula-engine.js',
  './assets/js/truthline-v16-3.js',
  './app.js',
  './manifest.webmanifest',
  './assets/png/truthline-icon-192.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS).catch(() => null))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isDataOrDoc =
    req.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.json') ||
    url.pathname.includes('/data/');

  if (isDataOrDoc) {
    // Network-First: fresh live market & breaking news data always wins when online
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => null);
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // Stale-While-Revalidate for static shell assets
  event.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => null);
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});
