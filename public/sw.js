// Service worker for the installable app (/) and admin studio (/admin).
// Never touches the API or the OBS overlay pages, so live data is always fresh.
const VERSION = 'sp-v1';
const SHELL = '/index.html';
const PRECACHE = [SHELL, '/logo.svg', '/icon-192.png', '/icon-512.png', '/manifest.webmanifest', '/admin.webmanifest'];

// Clone before the page consumes the body.
const stash = (key, res) => {
  const copy = res.clone();
  caches.open(VERSION).then((c) => c.put(key, copy));
};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.endsWith('/preview')) return;

  // Pages: network first so deploys show up immediately; cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) stash(SHELL, res);
          return res;
        })
        .catch(() => caches.match(SHELL)),
    );
    return;
  }

  // Hashed build assets never change: cache first.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) stash(request, res);
            return res;
          }),
      ),
    );
    return;
  }

  // Icons, logo, manifests: serve cached, refresh in the background.
  event.respondWith(
    caches.match(request).then((hit) => {
      const net = fetch(request)
        .then((res) => {
          if (res.ok) stash(request, res);
          return res;
        })
        .catch(() => hit);
      return hit || net;
    }),
  );
});
