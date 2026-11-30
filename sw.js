const CACHE_NAME = 'taskkita-v1';
const urlsToCache = [
  './',
  './index.html',
  './style.css',
  './script.js'
];

// Install Event
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(urlsToCache).catch(() => {
        console.log('Cache sebagia gagal, beberapa resource offline tidak tersedia');
      });
    })
  );
  self.skipWaiting();
});

// Activate Event
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch Event - Offline Support
self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request).catch(() => {
        return caches.match('./index.html');
      });
    })
  );
});

// 🔔 NOTIFICATION CLICK HANDLER (Klik notifikasi)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const urlToOpen = new URL('./', self.location).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let i = 0; i < windowClients.length; i++) {
        const client = windowClients[i];
        if (client.url === urlToOpen && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    })
  );
});

// 🔔 NOTIFICATION CLOSE HANDLER
self.addEventListener('notificationclose', (event) => {
  console.log('Notifikasi ditutup:', event.notification.tag);
});

// 🔔 PUSH EVENT - Untuk push notifikasi dari server (opsional)
self.addEventListener('push', (event) => {
  if (!event.data) return;

  const data = event.data.json();
  const options = {
    body: data.body || 'Reminder dari TaskKita',
    icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect fill="%238b5cf6" width="192" height="192"/><text x="96" y="120" font-size="100" font-weight="bold" fill="white" text-anchor="middle">✓</text></svg>',
    badge: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect fill="%238b5cf6" width="192" height="192"/><text x="96" y="120" font-size="100" font-weight="bold" fill="white" text-anchor="middle">✓</text></svg>',
    tag: data.tag || 'task-notification',
    requireInteraction: true,
    vibrate: [300, 100, 300],
    actions: [
      { action: 'done', title: 'Selesai', icon: '✓' },
      { action: 'close', title: 'Tutup' }
    ]
  };

  event.waitUntil(self.registration.showNotification('⏰ ' + (data.title || 'TaskKita'), options));
});

