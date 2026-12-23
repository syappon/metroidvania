// PC（#classic・キーボード・整数倍）が従来どおりか、PWA（SW 登録・オフライン起動）。実行: node tools/mobile/pc-classic-pwa.js
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const OUT = require('path').resolve(__dirname, '../../docs/mobile/impl');
const DIST = require('path').resolve(__dirname, '../../dist');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (n, c, i = '') => console.log(c ? 'PASS' : 'FAIL', n, i);
(async () => {
  const b = await chromium.launch();
  // 1) PC #classic + キーボード（従来どおり）
  {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto('file://' + DIST + '/index.html#classic'); await sleep(300);
    await p.keyboard.press('z'); await sleep(300);
    const s0 = await p.evaluate(() => __mv.getState());
    await p.keyboard.down('z'); await sleep(150); const s1 = await p.evaluate(() => __mv.getState()); await p.keyboard.up('z');
    ok('PC keyboard start + jump', s0.mode === 'play' && s1.y < s0.y && s1.inputSource === 'keyboard' && s1.coyote === 0.1, `${s0.y}->${s1.y}`);
    const v = await p.evaluate(() => ({ ...__mv.view }));
    ok('PC integer scale unchanged', !v.mobile && v.css === 2 && v.rs === 2);
    ok('PC no overlay controls (hud.on false)', !(await p.evaluate(() => __mv.hud.on)));
    ok('PC no errors', errs.length === 0, errs.join('|'));
    await p.close();
  }
  // 2) スマホ #classic
  {
    const ctx = await b.newContext({ ...devices['Pixel 5 landscape'] }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto('file://' + DIST + '/index.html#classic'); await sleep(300);
    await p.touchscreen.tap(400, 200); await sleep(300);
    await p.evaluate(() => { __mv.newGame(); __mv.give(['A02', 'A06']); __mv.warp('A1_17', 14, 14); __mv.game.player.inv = 1e9; }); await sleep(2000);
    await p.screenshot({ path: `${OUT}/13-classic-android-boss.png` });
    ok('classic mobile no errors', errs.length === 0, errs.join('|'));
    await ctx.close();
  }
  // 3) PWA: localhost で SW 登録 → オフラインで再読み込み
  {
    const srv = spawn('python3', ['-m', 'http.server', '8765', '--bind', '127.0.0.1'], { cwd: DIST, stdio: 'ignore' });
    await sleep(800);
    const ctx = await b.newContext({ ...devices['Pixel 5 landscape'] }); const p = await ctx.newPage();
    await p.goto('http://localhost:8765/index.html'); await sleep(1500);
    const reg = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && (r.active || r.installing || r.waiting)); });
    ok('T15 SW registered on localhost', reg);
    await p.evaluate(() => navigator.serviceWorker.ready); await sleep(500);
    const man = await p.evaluate(async () => (await fetch('manifest.webmanifest')).json());
    ok('T15 manifest served', man.display === 'fullscreen' && man.icons.length === 3);
    await ctx.setOffline(true);
    await p.reload(); await sleep(800);
    ok('T15 offline reload works', await p.evaluate(() => typeof __mv === 'object' && __mv.getState().mode === 'title'));
    await ctx.close(); srv.kill();
  }
  await b.close();
})();
