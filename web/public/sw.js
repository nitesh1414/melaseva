const CACHE_NAME = 'mela-seva-v1';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only handle GET requests
  if (request.method !== 'GET') return;

  // Skip API calls and socket — let them go through directly
  if (request.url.includes('/api/') || request.url.includes('/socket.io/')) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      // Return cache hit immediately, but also update cache in background
      const fetchPromise = fetch(request).then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      }).catch(() => null);

      // Return cached version if available, otherwise wait for network
      if (cached) return cached;
      return fetchPromise.then((response) => {
        if (response) return response;
        // For navigation requests, return the cached index.html as fallback
        if (request.mode === 'navigate') {
          return caches.match('/index.html');
        }
        return response;
      });
    })
  );
});
