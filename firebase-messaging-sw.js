importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyBuGNwUOnxq4S2WUNwXc-ZBhZzjtkMPFy8",
  authDomain: "taskkita-99193.firebaseapp.com",
  projectId: "taskkita-99193",
  storageBucket: "taskkita-99193.firebasestorage.app",
  messagingSenderId: "704969242694",
  appId: "1:704969242694:web:4f65907bad28fc72ab3247"
});

const messaging = firebase.messaging();

// Menangani pesan push dari server saat web ditutup
messaging.onBackgroundMessage((payload) => {
  const notificationTitle = payload.notification?.title || '⏰ Tenggat Tugas TaskKita';
  const notificationOptions = {
    body: payload.notification?.body || 'Ada tugas yang harus segera dikerjakan!',
    icon: 'https://cdn-icons-png.flaticon.com/512/3233/3233483.png',
    vibrate: [800, 300, 800, 300, 800],
    renotify: true,
    tag: 'fcm-task-reminder',
    requireInteraction: true
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

// Menangani klik atau tutup notifikasi dari bilah status Android
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        client.postMessage({ type: 'STOP_ALARM' });
        if ('focus' in client) return client.focus();
      }
      return clients.openWindow('/TaskKita.fixed/');
    })
  );
});

self.addEventListener('notificationclose', (event) => {
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      clientList.forEach(client => client.postMessage({ type: 'STOP_ALARM' }));
    })
  );
});