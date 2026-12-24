import { build } from 'esbuild';
import fs from 'fs';
import crypto from 'crypto';
import { genIcons } from './tools/gen-icons.mjs';
const r = await build({ entryPoints: ['src/main.ts'], bundle: true, write: false, format: 'iife', target: 'es2020', minify: false, legalComments: 'none' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<title>綻び織りのツムギ</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="apple-touch-icon-180.png">
<meta name="theme-color" content="#1e1a17">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="ツムギ">
<meta name="claude:search" content="ほどけかけた巨大な織物の世界を糸巻き人形で探索する、2D横スクロールのメトロイドヴァニア。8つのエリアを巡り、二段ジャンプ・ダッシュ・グラップル・色の染め替えなどの能力を集めて道を開き、8体のボスを倒す。キーボードで遊ぶ、図形で描いたシンプルなアクション探索ゲーム。">
<style>
html,body{margin:0;height:100%;background:#0b0907;overflow:hidden;overscroll-behavior:none;touch-action:none;
  -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
body{position:fixed;inset:0}
canvas{image-rendering:pixelated;image-rendering:crisp-edges;display:block;touch-action:none}
</style>
</head>
<body>
<canvas id="game" width="960" height="544"></canvas>
<script>
${js}
</script>
</body>
</html>
`;
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(1) + ' KB');

// ---------------------------------------------------------------- PWA（MOBILE §6）: index.html 単体でも遊べる。以下は dist/ に並べたときだけ効く上乗せ
const manifest = {
  name: '綻び織りのツムギ', short_name: 'ツムギ', lang: 'ja', start_url: './index.html', scope: './',
  display: 'fullscreen', display_override: ['fullscreen', 'standalone'], orientation: 'landscape',
  background_color: '#0b0907', theme_color: '#1e1a17',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
fs.writeFileSync('dist/manifest.webmanifest', JSON.stringify(manifest, null, 2));
const ICONS = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon-180.png'];
const haveIcons = () => ICONS.every((f) => fs.existsSync('dist/' + f));
if (process.env.SKIP_ICONS !== '1' || !haveIcons()) {
  try { await genIcons('dist'); } catch (e) { console.warn('gen-icons: 失敗（アイコン無しで続ける）', e && e.message); }
}
// キャッシュ名にビルドの版（index.html の中身とビルド時刻のハッシュ）を入れる
const ver = crypto.createHash('sha1').update(html).update(String(Date.now())).digest('hex').slice(0, 10);
const sw = `// Service Worker（MOBILE §6.2）: ページ本体はネット優先（オフライン時だけキャッシュ）、アイコン等はキャッシュ優先＋裏で更新。新版はすぐ有効にする
const CACHE = 'tsumugi-${ver}';
const FILES = ['./', './index.html', './manifest.webmanifest', ${ICONS.map((f) => `'./${f}'`).join(', ')}];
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
`;
fs.writeFileSync('dist/sw.js', sw);
console.log('dist/ PWA:', ['manifest.webmanifest', 'sw.js', ...ICONS.filter((f) => fs.existsSync('dist/' + f))].join(' '));
