// 離線快取：App 本體先取網路、失敗再用快取；字型用快取優先
const CACHE = 'tpos-v29';
const CORE = ['./', 'index.html', 'style.css', 'app.js', 'menu-editor.js', 'pending.js', 'todo.js', 'edit.js','numpad.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isFont = url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com';
  if (isFont) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res;
    })));
    return;
  }
  if (url.origin !== location.origin) return;
  // 一律向伺服器確認最新版（避免瀏覽器快取拿到舊檔），沒網路時才用離線快取
  e.respondWith(fetch(new Request(url.href, {cache: 'no-cache', credentials: 'same-origin'})).then(res => {
    const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res;
  }).catch(() => caches.match(url.pathname.endsWith('/') ? url.href : req, {ignoreSearch: true}).then(hit => hit || caches.match('index.html'))));
});
