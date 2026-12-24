// Service Worker（MOBILE §6.2）: ページ本体はネット優先（オフライン時だけキャッシュ）、アイコン等はキャッシュ優先＋裏で更新。新版はすぐ有効にする
const CACHE = 'tsumugi-d2ce087cc4';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon-180.png'];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => {})))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('tsumugi-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const pth = new URL(req.url).pathname, page = req.mode === 'navigate' || pth.endsWith('/') || pth.endsWith('/index.html');
  if (page) {
    e.respondWith(caches.open(CACHE).then((c) => fetch(req, { cache: 'no-store' }).then((res) => { if (res && res.ok) c.put(req, res.clone()).catch(() => {}); return res; })
      .catch(() => c.match(req, { ignoreSearch: true }).then((hit) => hit || c.match('./index.html')))));
    return;
  }
  e.respondWith(caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => {
    const net = fetch(req).then((res) => { if (res && res.ok) c.put(req, res.clone()).catch(() => {}); return res; }).catch(() => hit);
    if (hit) { e.waitUntil(net.then(() => {}, () => {})); return hit; }
    return net;
  })));
});
