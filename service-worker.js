/* ============================================================================
   TUNTASIN — Unified Service Worker (PWA Caching + Web Push / FCM Background)
   ---------------------------------------------------------------------------
   Satu Service Worker terpadu agar cache offline dan notifikasi background
   tidak saling bertabrakan. Tidak menyimpan data pribadi pengguna ke cache.
   ============================================================================ */

const CACHE_NAME = 'tuntasin-shell-v2';

const APP_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/css/style.css',
  '/css/components.css',
  '/css/responsive.css',
  '/js/app.js',
  '/js/auth.js',
  '/js/firebase-config.js',
  '/js/priority.js',
  '/js/storage.js',
  '/js/ui.js',
  '/js/tasks.js',
  '/js/schedule.js',
  '/js/progress.js',
  '/js/notifications.js',
  '/js/notification-settings.js',
  '/pages/login.html',
  '/pages/register.html',
  '/pages/dashboard.html',
  '/pages/tasks.html',
  '/pages/priority.html',
  '/pages/schedule.html',
  '/pages/progress.html',
  '/pages/profile.html',
  '/assets/images/logo-tuntasin.svg',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/assets/icons/badge-96.png',
  '/assets/icons/favicon-32.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .then(() => self.skipWaiting())
      .catch((err) => {
        console.warn('[Tuntasin SW] Beberapa aset gagal dicache:', err);
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Jangan cache request lintas origin (Firestore, Auth, FCM, Analytics, dll.)
  if (url.origin !== self.location.origin) return;

  // Navigasi HTML: network-first, fallback cache, lalu offline.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match('/offline.html'))
        )
    );
    return;
  }

  // Aset statis app shell: stale-while-revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});

/* ----------------------------------------------------------------------------
   Web Push / Firebase Cloud Messaging Background Notification Handler
   ---------------------------------------------------------------------------- */
self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { notification: { title: 'Pengingat Tuntasin', body: event.data.text() } };
    }
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || 'Pengingat Tuntasin';
  const body = notif.body || data.body || 'Ada tugas atau jadwal belajar yang perlu perhatianmu.';
  const targetUrl = data.url || '/pages/dashboard.html';
  const tag = data.dedupKey || data.tag || `tuntasin-${data.taskId || 'general'}`;
  const isUrgent = data.urgency === 'danger';

  const options = {
    body,
    icon: '/assets/icons/icon-192.png',
    badge: '/assets/icons/badge-96.png',
    tag,
    renotify: false,
    requireInteraction: isUrgent,
    data: { url: targetUrl, taskId: data.taskId || '' },
    actions: [
      { action: 'open', title: 'Lihat Tugas' },
    ],
  };

  if (data.vibrate === 'true') {
    options.vibrate = isUrgent ? [200, 100, 200] : [120, 60, 120];
  }

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/pages/dashboard.html';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
