// Inert service worker — clears stale caches only; never reloads tabs.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      } catch (e) {
        /* ignore */
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', () => {});
