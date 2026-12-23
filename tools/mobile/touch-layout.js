// MOBILE T1（3 構成の画面適応・HUD との重なり）・地図の渡し機・刺繍文・エンディングのタップ。実行: node tools/mobile/touch-layout.js
// T1 画面適応（3 構成×{通常,ボス,地図,中断}）＋ 地図の渡し機タップ・刺繍文・エンディング
const { chromium, devices } = require('playwright');
const fs = require('fs');
const OUT = require('path').resolve(__dirname, '../../docs/mobile/impl');
const URL = 'file://' + require('path').resolve(__dirname, '../../dist/index.html');
const results = [];
const ok = (n, c, i = '') => { results.push([c ? 'PASS' : 'FAIL', n, i]); console.log(c ? 'PASS' : 'FAIL', n, i); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CONFIGS = [
  { name: 'se', viewport: { width: 667, height: 375 }, dpr: 2, ua: devices['iPhone SE'].userAgent, safe: [0, 0, 0] },
  { name: 'iphone14', viewport: { width: 844, height: 390 }, dpr: 3, ua: devices['iPhone 13'].userAgent, safe: [47, 47, 21] },
  { name: 'android', viewport: { width: 640, height: 360 }, dpr: 3, ua: devices['Pixel 5'].userAgent, safe: [0, 0, 0] },
];
(async () => {
  const b = await chromium.launch();
  for (const C of CONFIGS) {
    const ctx = await b.newContext({ viewport: C.viewport, deviceScaleFactor: C.dpr, isMobile: true, hasTouch: true, userAgent: C.ua });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.addInitScript((s) => { localStorage.setItem('tsumugi_touch_v1', JSON.stringify({ version: 1, tutorialDone: true, iosHint: true })); const set = () => { const r = document.documentElement.style; r.setProperty('--sim-safe-l', s[0] + 'px'); r.setProperty('--sim-safe-r', s[1] + 'px'); r.setProperty('--sim-safe-b', s[2] + 'px'); }; document.addEventListener('DOMContentLoaded', set); }, C.safe);
    await page.goto(URL); await sleep(300);
    await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await sleep(100);
    const cdp = await ctx.newCDPSession(page);
    const tap = async (x, y, hold = 60) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await sleep(hold); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    let v = await page.evaluate(() => ({ ...__mv.view }));
    ok(`${C.name} safe area read`, v.safeL === C.safe[0] && v.safeB === C.safe[2], JSON.stringify([v.safeL, v.safeR, v.safeB, v.css.toFixed(3), v.rs]));
    await tap(v.W / 2, v.H / 2); await sleep(1700);
    const tl = (lx, ly) => [v.x + lx * v.css, v.y + ly * v.css];
    await tap(...tl(170, 131)); await sleep(300);
    await page.evaluate(() => { __mv.give(['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'H01', 'H02', 'H03']); __mv.warp('A1_04'); }); await sleep(4200);
    v = await page.evaluate(() => ({ ...__mv.view }));
    // 幾何の検査（T1）: 操作部品がセーフエリア内＋8pt、下端から 16pt 以上。HUD と重ならない
    const s = Math.max(0.9, Math.min(1.25, v.H / 375));
    const btn = [[64, 60, 38], [150, 44, 32], [84, 140, 30], [166, 120, 28], [236, 40, 24], [60, 214, 24]].map(([dx, dy, r]) => ({ x: v.W - v.safeR - dx * s, y: v.H - v.safeB - dy * s, r: r * s }));
    const cor = [[28, 26, 18], [78, 26, 18]].map(([dx, dy, r]) => ({ x: v.W - v.safeR - dx * s, y: v.safeT + dy * s, r: r * s }));
    const stick = { x: v.safeL + 100 * s, y: v.H - v.safeB - 100 * s, r: 56 * s };
    const all = [...btn, ...cor, stick];
    const bad = all.map((c, i) => [i, +(c.x - c.r - v.safeL).toFixed(1), +(v.W - v.safeR - c.x - c.r).toFixed(1), +(c.y - c.r - v.safeT).toFixed(1), +(v.H - v.safeB - c.y - c.r).toFixed(1)]).filter(([i, l, r, t, bm]) => l < 8 * Math.min(1, s) - 0.01 || r < 8 * Math.min(1, s) - 0.01 || t < 8 * Math.min(1, s) - 0.01 || bm < 16 * Math.min(1, s) - 0.01);
    ok(`${C.name} T1 controls inside safe+8s / bottom>=16s`, bad.length === 0, JSON.stringify(bad) + ' s=' + s.toFixed(2));
    const hud = await page.evaluate(() => ({ ...__mv.hud, pw: Math.ceil(Math.max(__mv.game.st.maxHp * 12 + 6, __mv.game.st.maxEnergy * 1.3 + 22) + 10) }));
    const hudRect = { x0: v.x + 4 * v.css, y0: v.y + 4 * v.css, x1: v.x + (4 + hud.pw) * v.css, y1: v.y + 36 * v.css };
    const labelR = v.x + (480 - 5 - hud.roomShift) * v.css, labelB = v.y + 22 * v.css;
    const hit = (c, R) => { const cx = Math.max(R.x0, Math.min(c.x, R.x1)), cy = Math.max(R.y0, Math.min(c.y, R.y1)); return Math.hypot(c.x - cx, c.y - cy) < c.r; };
    ok(`${C.name} T1 HUD strip not under controls`, !all.some((c) => hit(c, hudRect)));
    ok(`${C.name} T1 room label clear of 止・図`, !cor.some((c) => hit(c, { x0: labelR - 200 * v.css, y0: v.y + 5 * v.css, x1: labelR, y1: labelB })), `shift ${hud.roomShift.toFixed(1)}`);
    await page.screenshot({ path: `${OUT}/t1-${C.name}-play.png` });
    // ボス（帯は上端。操作部と重ならない）
    await page.evaluate(() => { __mv.warp('A1_17', 14, 14); __mv.game.player.inv = 1e9; }); await sleep(2200);
    ok(`${C.name} boss active`, !!(await page.evaluate(() => __mv.getState().boss)));
    const bossB = v.y + 42 * v.css; // 帯の段の下端（名札まで）
    ok(`${C.name} T1 boss bar (top) clear of buttons`, btn.every((c) => c.y - c.r > bossB) && stick.y - stick.r > bossB);
    await page.screenshot({ path: `${OUT}/t1-${C.name}-boss.png` });
    // 地図（渡し機の選択をタップで）
    await page.evaluate(() => { __mv.warp('A1_04'); const st = __mv.game.st; ['A1', 'A2', 'A3'].forEach((a) => st.warps.add(a)); ['A1_04', 'A2_13'].forEach((r) => st.visited.add(r)); __mv.game.openMap(true); }); await sleep(300);
    const icons = await page.evaluate(() => { const m = __mv.game; return m.warpList().length; });
    // ▶ ボタン
    const sel0 = await page.evaluate(() => __mv.game.mapSel);
    await tap(v.W / 2 + 130 * s, v.H - v.safeB - 16 * s - 28 * s); await sleep(120);
    const sel1 = await page.evaluate(() => __mv.game.mapSel);
    ok(`${C.name} T11 map ▶ changes warp selection`, sel1 === (sel0 + 1) % icons, `${sel0}->${sel1} of ${icons}`);
    await page.screenshot({ path: `${OUT}/t1-${C.name}-map.png` });
    // 「渡る」の札をタップ → ワープ
    const target = await page.evaluate(() => __mv.game.warpList()[__mv.game.mapSel].room);
    const iconPos = await page.evaluate(() => { const v = __mv.view; return null; });
    // 同じアイコンの 2 度目のタップでも決定できるが、ここでは札
    const tagPos = await page.evaluate(() => {
      const g = __mv.game, v = __mv.view; const out = [];
      return out;
    });
    await page.evaluate(() => 0);
    // 札の位置は overlay から計算: アイコン位置は map.ts の mapView から
    const pos = await page.evaluate((s) => {
      // eslint-disable-next-line
      const g = __mv.game, v = __mv.view; const list = g.warpList(); const w = list[g.mapSel];
      return w; }, s);
    ok(`${C.name} map warp list`, !!pos);
    await page.keyboard.press('Escape'); await sleep(150); // 閉じる（キー併用の確認）
    await tap(v.W / 2, v.H / 2); await sleep(250); // タッチに戻す（捨てられる）
    // 中断
    await tap(cor[0].x, cor[0].y); await sleep(150);
    ok(`${C.name} pause by 止`, (await page.evaluate(() => __mv.getState().mode)) === 'pause');
    await page.screenshot({ path: `${OUT}/t1-${C.name}-pause.png` });
    await tap(...tl(40, 240)); await sleep(200);
    // 刺繍文: 開いて 0.25 秒前のタップは無視、後で閉じる
    await page.evaluate(() => { __mv.game.loreText = 'テスト用の刺繍文。'; __mv.game.mode = 'lore'; }); await sleep(60);
    await tap(v.W / 2, v.H / 2, 30); await sleep(60);
    const m1 = await page.evaluate(() => __mv.game.mode);
    await sleep(300); await tap(v.W / 2, v.H / 2); await sleep(120);
    const m2 = await page.evaluate(() => __mv.game.mode);
    ok(`${C.name} T11 lore closes by tap after 0.25s`, m1 === 'lore' && m2 === 'play', `${m1} ${m2}`);
    // エンディング: 7 秒後のタップでタイトル
    await page.evaluate(() => { __mv.game.mode = 'ending'; __mv.game.endingT = 7.5; }); await sleep(60);
    await tap(v.W / 2, v.H / 2); await sleep(150);
    ok(`${C.name} T11 ending tap → title`, (await page.evaluate(() => __mv.game.mode)) === 'title');
    ok(`${C.name} no page errors`, errs.length === 0, errs.join('|'));
    await ctx.close();
  }
  // 地図の渡し機: 「渡る」の札でワープ（iPhone 14 相当、キー無し）
  {
    const ctx = await b.newContext({ ...devices['iPhone 13 landscape'] });
    const page = await ctx.newPage();
    await page.addInitScript(() => localStorage.setItem('tsumugi_touch_v1', JSON.stringify({ version: 1, tutorialDone: true, iosHint: true })));
    await page.goto(URL); await sleep(300);
    const cdp = await ctx.newCDPSession(page);
    const tap = async (x, y, hold = 60) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await sleep(hold); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    let v = await page.evaluate(() => ({ ...__mv.view }));
    await tap(v.W / 2, v.H / 2); await sleep(1700);
    await tap(v.x + 170 * v.css, v.y + 131 * v.css); await sleep(300);
    await page.evaluate(() => { const st = __mv.game.st; ['A1', 'A2'].forEach((a) => st.warps.add(a)); st.visited.add('A2_13'); __mv.game.openMap(true); }); await sleep(300);
    // アイコンの位置: mapView は main バンドルの内部。地図描画に合わせて計算するため、ROOMS と mapView 相当を evaluate で再現
    const icons = await page.evaluate(() => {
      const g = __mv.game, v = __mv.view, out = [];
      return g.warpList().map((w) => w.room);
    });
    // 2 番目（A2）を選ぶ: ▶
    const s = Math.max(0.9, Math.min(1.25, v.H / 375));
    await tap(v.W / 2 + 130 * s, v.H - v.safeB - 16 * s - 28 * s); await sleep(120);
    const target = await page.evaluate(() => __mv.game.warpList()[__mv.game.mapSel].room);
    await page.screenshot({ path: `${OUT}/12-map-warp-select.png` });
    const ic = await page.evaluate(() => { const g = __mv.game, m = __mv.mapView, v = __mv.view; const w = g.warpList()[g.mapSel]; const r = __mv.room(w.room); return { x: v.x + (m.ox + r.gx * m.CW + w.x / 30 * m.CW) * v.css, y: v.y + (m.oy + r.gy * m.CH + w.y / 17 * m.CH) * v.css }; });
    await tap(ic.x, ic.y - 26 * s); await sleep(300);
    const st = await page.evaluate(() => __mv.getState());
    ok('T11 map 渡る tag warps', st.mode === 'play' && st.room === target, `${st.mode} ${st.room} target ${target}`);
    ok('map ▶ selects A2 warp', target.startsWith('A2'), target);
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync(require('os').tmpdir() + '/results2.json', JSON.stringify(results, null, 1));
  console.log(results.filter((r) => r[0] === 'FAIL').length, 'failures of', results.length);
})();
