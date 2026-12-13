const CACHE = 'listik-cache-v11';
const FILES = ['./', './index.html', './styles.css', './app.js', './reminders.js', './chat.js', './breath.js', './planet.js', './backup.js', './extra.css', './manifest.webmanifest', './assets/mascot.svg', './assets/icon.svg', './assets/apple-touch-icon.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));

self.addEventListener('activate', (e) =>
  e.waitUntil(Promise.all([caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))), self.clients.claim()])),
);

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(
      (cached) =>
        cached ||
        fetch(e.request)
          .then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
            return res;
          })
          .catch(() => caches.match('./index.html')),
    ),
  );
});

// ---- Push-напоминания ----
self.addEventListener('push', (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    data = { body: e.data ? e.data.text() : '' };
  }
  e.waitUntil(
    self.registration.showNotification(data.title || 'Листик 🌱', {
      body: data.body || 'Загляни к своим делам — маленький шаг уже ждёт.',
      icon: './assets/apple-touch-icon.png',
      tag: data.tag || 'listik-reminder', // новое напоминание заменяет предыдущее, а не копится
      renotify: true,
      data: { url: data.url || './' },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow(url);
    }),
  );
});
