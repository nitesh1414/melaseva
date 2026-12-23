/* Mela Seva Staff — service worker
 *
 * Makes the staff app installable and usable offline:
 *  - shell precache on install (offline fallback for navigations)
 *  - cache-first for hashed build assets, network-first for pages
 *  - never touches /api, /uploads or /socket.io (live data needs network)
 *  - handles Web Push: shows a device notification and deep-links into the app
 */
const VERSION = 'staff-v1';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isLive = (url) =>
  url.includes('/api/') || url.includes('/socket.io/') || url.includes('/uploads/');

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (isLive(request.url)) return;

  // Page navigations: network first, fall back to the cached shell offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(VERSION).then((c) => c.put('./index.html', clone)).catch(() => {});
          return response;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // Static assets: cache first, refresh in the background.
  event.respondWith(
    caches.match(request).then((cached) => {
      const fresh = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(VERSION).then((c) => c.put(request, clone)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);
      return cached || fresh;
    })
  );
});

/* ── Web Push ─────────────────────────────────────────────────────────── */
self.addEventListener('push', (event) => {
  let payload = { title: 'Mela Seva Staff', body: 'You have a new update' };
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
      icon: './icon-192.png',
      badge: './icon-192.png',
      tag: payload.tag || 'mela-seva',
      renotify: true,
      data: { url: payload.url || './' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './', self.registration.scope).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      return clients.openWindow(target);
    })
  );
});
