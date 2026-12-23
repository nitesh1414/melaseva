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

/* ── Web Push ───────────────────────────────────────────────────────────
 * Subscriptions are created from the notifications panel; without these
 * handlers the browser would receive pushes silently and show nothing.
 */
self.addEventListener('push', (event) => {
  let payload = { title: 'Mela Seva', body: 'You have a new update' };
  try {
    const data = event.data?.json();
    if (data) payload = { ...payload, ...data };
  } catch {
    const text = event.data?.text();
    if (text) payload.body = text;
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/mela-seva-icon-192.png',
      badge: '/mela-seva-icon-192.png',
      tag: payload.tag || 'mela-seva',
      renotify: true,
      data: { url: payload.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.registration.scope).href;
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      return clients.openWindow(target);
    })
  );
});
