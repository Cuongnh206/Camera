// Ưu tiên mạng (để bản cập nhật có hiệu lực ngay), dùng cache khi mất mạng.
const CACHE = 'dauanh-v25';
const SHELL = ['./', 'index.html', 'styles.css?v=25', 'app.js?v=25', 'config.json', 'manifest.webmanifest',
  'icons/dastamp-favicon-v17.png', 'icons/dastamp-icon-180-v17.png', 'icons/dastamp-icon-192-v17.png', 'icons/dastamp-icon-512-v17.png', 'icons/dastamp-maskable-512-v17.png'];
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.allSettled(SHELL.map(u => c.add(u))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  let url;
  try { url = new URL(e.request.url); } catch { return; }
  if (url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
