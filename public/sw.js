// No-op Service Worker to effectively purge/disable previous caching logic
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          console.log('[Service Worker] Purging cache:', cacheName);
          return caches.delete(cacheName);
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Explicitly do NOT intercept fetch events
self.addEventListener('fetch', (event) => {
  // Let browser handle all requests directly
  return;
});
