/* =====================================================
   Math Sadhana — Service Worker  v1.0
   Cache-first for app shell, network-first for fonts
   ===================================================== */

const CACHE_NAME   = 'math-sadhana-v1';
const FONT_CACHE   = 'math-sadhana-fonts-v1';

/* App shell — everything we need to work fully offline */
const PRECACHE = [
  '/',
  '/index.html',
  '/manifest.json'
];

/* Google Fonts CDN origin */
const FONT_ORIGINS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

/* ── INSTALL: precache the app shell ── */
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE))
  );
});

/* ── ACTIVATE: clear old caches ── */
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME && k !== FONT_CACHE)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

/* ── FETCH: routing strategy ── */
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') return;

  // Skip chrome-extension and other non-http requests
  if (!url.protocol.startsWith('http')) return;

  // Google Fonts → stale-while-revalidate (cache font files long-term)
  if (FONT_ORIGINS.some(o => request.url.startsWith(o))) {
    event.respondWith(fontStrategy(request));
    return;
  }

  // App shell + icons + manifest → cache-first (instant load)
  event.respondWith(cacheFirst(request));
});

/* Cache-first: serve from cache, fall back to network and update cache */
async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && response.status === 200 && response.type !== 'opaque') {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    // If the request is for a page, return the cached index.html (SPA fallback)
    if (request.destination === 'document') {
      return caches.match('/index.html');
    }
    return new Response('Offline — resource not cached', { status: 503 });
  }
}

/* Font strategy: serve from cache, silently refresh in background */
async function fontStrategy(request) {
  const cached = await caches.match(request);
  const fetchPromise = fetch(request).then(response => {
    if (response && response.status === 200) {
      caches.open(FONT_CACHE).then(cache => cache.put(request, response.clone()));
    }
    return response;
  }).catch(() => null);

  return cached || (await fetchPromise) || new Response('Font unavailable', { status: 503 });
}

/* ── PUSH NOTIFICATIONS (future-ready) ── */
self.addEventListener('push', event => {
  const data = event.data ? event.data.json() : {};
  self.registration.showNotification(data.title || 'Math Sadhana', {
    body: data.body || 'Time to study! 📐',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-96x96.png',
    tag: 'math-sadhana-reminder',
    renotify: true
  });
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(clients.openWindow('/'));
});
