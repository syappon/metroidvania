// MOBILE §9 の自動確認（実タッチ: CDP Input.dispatchTouchEvent）。先に npm run build。実行: node tools/mobile/touch-play.js
const { chromium, devices } = require('playwright');
const fs = require('fs');
const OUT = require('path').resolve(__dirname, '../../docs/mobile/impl');
fs.mkdirSync(OUT, { recursive: true });
const URL = process.env.URL || 'file://' + require('path').resolve(__dirname, '../../dist/index.html');
const results = [];
const ok = (name, cond, info = '') => { results.push([cond ? 'PASS' : 'FAIL', name, info]); console.log(cond ? 'PASS' : 'FAIL', name, info); };
const { TEXT_HOOK, inputTexts, judge } = require('./input-texts');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function setup(b, dev, opts = {}) {
  const ctx = await b.newContext({ ...dev, ...opts });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  if (opts.safe) await page.addInitScript((s) => { document.addEventListener('DOMContentLoaded', () => { const r = document.documentElement.style; r.setProperty('--sim-safe-l', s[0] + 'px'); r.setProperty('--sim-safe-r', s[1] + 'px'); r.setProperty('--sim-safe-b', s[2] + 'px'); }); }, opts.safe);
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(400);
  const cdp = await ctx.newCDPSession(page);
  const pts = new Map();
  const send = async (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts.entries()].map(([id, p]) => ({ x: p.x, y: p.y, id })) });
  const T = {
    async down(id, x, y) { const t = pts.size ? 'touchMove' : 'touchStart'; pts.set(id, { x, y }); await send(pts.size === 1 ? 'touchStart' : 'touchStart'); },
    async move(id, x, y) { pts.set(id, { x, y }); await send('touchMove'); },
    async up(id) { pts.delete(id); if (pts.size) await send('touchMove'); else await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); },
    async tap(x, y, hold = 60) { await T.down(99, x, y); await sleep(hold); await T.up(99); },
  };
  const V = () => page.evaluate(() => ({ ...__mv.view }));
  const geo = async () => {
    const v = await V(); const s = Math.max(0.9, Math.min(1.25, v.H / 375));
    const br = (dx, dy) => ({ x: v.W - v.safeR - dx * s, y: v.H - v.safeB - dy * s });
    return { v, s, jump: br(64, 60), attack: br(150, 48), dash: br(84, 140), hook: br(166, 120), dye: br(236, 40), heal: br(60, 214),
      pause: { x: v.W - v.safeR - 28 * s, y: v.safeT + 26 * s }, map: { x: v.W - v.safeR - 78 * s, y: v.safeT + 26 * s },
      stick: { x: v.safeL + 100 * s, y: v.H - v.safeB - 100 * s } };
  };
  const st = () => page.evaluate(() => __mv.getState());
  const held = (a) => page.evaluate((a) => __mv.game.input.held(a), a);
  return { ctx, page, cdp, T, geo, st, held, errs, V };
}

// ---------------------------------------------------------------- レビュー mobile-1 の回帰テスト
/** 起動前に localStorage へ設定を入れたページ（Pixel 7 横。iOS の札は出ない）。画面に触れて開いた状態で返す */
async function setupCfg(b, raw, dev = devices['Pixel 7 landscape']) {
  const ctx = await b.newContext({ ...dev });
  await ctx.addInitScript(TEXT_HOOK);
  if (raw !== undefined) await ctx.addInitScript((raw) => { const nav = performance.getEntriesByType('navigation')[0]; if (!(nav && nav.type === 'reload') && !sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.clear(); if (raw !== null) localStorage.setItem('tsumugi_touch_v1', raw); } }, raw);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(URL); await sleep(400);
  const cdp = await ctx.newCDPSession(page);
  const pts = new Map();
  const send = async (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts.entries()].map(([id, p]) => ({ x: p.x, y: p.y, id })) });
  const T = {
    async down(id, x, y) { pts.set(id, { x, y }); await send('touchStart'); },
    async move(id, x, y) { pts.set(id, { x, y }); await send('touchMove'); },
    async up(id) { pts.delete(id); if (pts.size) await send('touchMove'); else await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); },
    async tap(x, y, hold = 60) { await T.down(99, x, y); await sleep(hold); await T.up(99); },
  };
  const v = await page.evaluate(() => ({ ...__mv.view }));
  const s = Math.max(0.9, Math.min(1.25, v.H / 375));
  const br = (dx, dy) => ({ x: v.W - v.safeR - dx * s, y: v.H - v.safeB - dy * s });
  const G = { v, s, jump: br(64, 60), attack: br(150, 48), stick: { x: v.safeL + 100 * s, y: v.H - v.safeB - 100 * s }, tl: (lx, ly) => ({ x: v.x + lx * v.css, y: v.y + ly * v.css }) };
  await T.tap(v.W / 2, v.H / 2); await sleep(1900); // 画面に触れて開く
  return { ctx, page, T, G, errs, st: () => page.evaluate(() => __mv.getState()), presses: (id) => page.evaluate((id) => __mv.touch.buttons[id].presses, id) };
}

async function regressionM1(b) {
  // 中-1・軽-1: 壊れた設定でも起動して遊べる（壊れた項目は既定値）
  const cases = [
    ['layout jump=5', '{"layout":{"jump":5}}'],
    ['layout jump={}', '{"layout":{"jump":{}}}'],
    ['layout attack="ab"', '{"layout":{"attack":"ab"}}'],
    ['layout attack=[null,null]', '{"layout":{"attack":[null,null]}}'],
    ['layout attack=[1]', '{"layout":{"attack":[1]}}'],
    ['layout = array', '{"layout":[1,2]}'],
    ['mirror="false"', '{"mirror":"false"}'],
    ['types all wrong', '{"size":"1.3","opacity":"x","quality":5,"stick":7,"vibrate":"yes","tutorialDone":1,"iosHint":"true"}'],
    ['not JSON', '{oops'],
    ['JSON null', 'null'],
    ['JSON array', '[1,2,3]'],
  ];
  for (const [name, raw] of cases) {
    const E = await setupCfg(b, raw);
    const { page, T, G } = E;
    await page.evaluate(() => { __mv.newGame(); __mv.warp('A1_04'); __mv.game.enemies = []; }); await sleep(600);
    const t0 = (await E.st()).playTimeSec; await sleep(400); const s1 = await E.st();
    const j0 = await E.presses('jump'), a0 = await E.presses('attack');
    await T.tap(G.jump.x, G.jump.y); await sleep(80); await T.tap(G.attack.x, G.attack.y); await sleep(80);
    const j1 = await E.presses('jump'), a1 = await E.presses('attack');
    ok(`M1 中-1/軽-1 broken settings (${name}) → playable, default buttons`, s1.playTimeSec > t0 + 0.2 && j1 === j0 + 1 && a1 === a0 + 1 && E.errs.length === 0,
      `time ${t0}->${s1.playTimeSec} jump ${j0}->${j1} attack ${a0}->${a1} errs ${E.errs.slice(0, 1).join('|')}`);
    await E.ctx.close();
  }
  // 中-2: iOS の「ホーム画面に追加」の札を閉じずにプレイへ進んでも、札の外のタッチはスティック・ボタンに届く
  {
    const E = await setupCfg(b, null, devices['iPhone 13 landscape']);
    const { page, T, G } = E;
    const hint0 = await page.evaluate(() => __mv.menus.iosHint);
    let p = G.tl(170, 131); await T.tap(p.x, p.y); await sleep(400); // はじめから（札は閉じない）
    await page.evaluate(() => { __mv.warp('A1_04'); __mv.game.enemies = []; }); await sleep(500);
    const s0 = await E.st();
    await T.down(1, G.stick.x, G.stick.y); await sleep(50); await T.move(1, G.stick.x + 45, G.stick.y + 4); await sleep(600);
    const s1 = await E.st(); await T.up(1); await sleep(300);
    const j0 = await E.presses('jump'); await T.tap(G.jump.x, G.jump.y); await sleep(80); const j1 = await E.presses('jump');
    const hint1 = await page.evaluate(() => __mv.menus.iosHint);
    await page.screenshot({ path: `${OUT}/m1-ios-hint-play.png` });
    ok('M1 中-2 iOS hint open during play: stick and jump still work', hint0 && hint1 && s0.mode === 'play' && s1.x > s0.x + 30 && j1 === j0 + 1, `hint ${hint0}/${hint1} mode ${s0.mode} x ${s0.x}->${s1.x} jump ${j0}->${j1}`);
    // 札の中のタッチは札を閉じるだけ（跳にならない）
    await sleep(300);
    const y0 = (await E.st()).y;
    await T.tap(G.v.W / 2, G.v.H - G.v.safeB - 60); await sleep(150);
    const hint2 = await page.evaluate(() => __mv.menus.iosHint);
    ok('M1 中-2 tap inside hint closes it without jumping', !hint2 && (await E.presses('jump')) === j1 && Math.abs((await E.st()).y - y0) < 2 && E.errs.length === 0, `hint ${hint2}`);
    await E.ctx.close();
  }
  // 案内文（保留事項「キー前提の文言」）: タッチ中はボタン名の文
  {
    const E = await setupCfg(b, null);
    await E.page.evaluate(() => { __mv.newGame(); }); await sleep(300);
    const [g1, i1] = judge(await inputTexts(E.page), 'touch'); ok('M1 texts by input source: touch', g1 && E.errs.length === 0, i1);
    await E.page.screenshot({ path: `${OUT}/m1-touch-texts.png` });
    await E.ctx.close();
  }
  // プレイテスト mobile-1 §5-3: タイトルに 2 秒以上いても、プレイ最初の重いフレームで画質が落ちない。部屋の切替直後も窓を初期化
  {
    const E = await setupCfg(b, null);
    const { page, T, G } = E;
    const qd = () => page.evaluate(() => __mv.events.filter((e) => e.type === 'qualityDown' || e.name === 'qualityDown' || JSON.stringify(e).includes('qualityDown')).length);
    const q = () => page.evaluate(() => JSON.parse(localStorage.getItem('tsumugi_touch_v1') || '{}').quality || 'std');
    await sleep(2500); // タイトルで 2.5 秒
    let p = G.tl(170, 131); await T.tap(p.x, p.y); await sleep(1200);
    const a = [await E.st().then((s) => s.mode), await qd(), await q()];
    await page.evaluate(() => __mv.warp('A1_08')); await sleep(1200);
    const c = [await qd(), await q()];
    ok('M1 PT§5-3 no quality drop right after title / room change', a[0] === 'play' && a[1] === 0 && a[2] === 'std' && c[0] === 0 && c[1] === 'std', `start ${a} afterWarp ${c}`);
    // 本当に重い（毎フレーム 20ms）ときは 2 秒＋で 1 段下がる（仕組みが止まっていない）
    await page.evaluate(() => { const c = document.querySelector('canvas:not(#touch)'); const x = c.getContext('2d'); const f = x.setTransform; x.setTransform = function (...a) { const t = performance.now(); while (performance.now() - t < 20); return f.apply(this, a); }; });
    await sleep(3500);
    const d = [await qd(), await q()];
    ok('M1 PT§5-3 sustained heavy frames still lower quality one step', d[0] === 1 && d[1] === 'low', `${d}`);
    await E.ctx.close();
  }
  // 正しい layout は使われる（検証で捨てられない）
  {
    const E = await setupCfg(b, '{"layout":{"jump":[120,100]},"mirror":false}');
    const { page, T, G } = E;
    await page.evaluate(() => { __mv.newGame(); __mv.warp('A1_04'); __mv.game.enemies = []; }); await sleep(600);
    const p = { x: G.v.W - G.v.safeR - 120 * G.s, y: G.v.H - G.v.safeB - 100 * G.s };
    const j0 = await E.presses('jump'); await T.tap(p.x, p.y); await sleep(80);
    ok('M1 valid layout is kept', (await E.presses('jump')) === j0 + 1);
    await E.ctx.close();
  }
}

(async () => {
  const b = await chromium.launch();
  const dev = devices['iPhone 13 landscape'];
  const E = await setup(b, dev);
  const { page, T, geo, st, held } = E;
  let G = await geo();
  // T11 gate → title → はじめから
  ok('gate shown on touch device', await page.evaluate(() => __mv.getState().mode === 'title'));
  await page.screenshot({ path: `${OUT}/01-gate-iphone13.png` });
  await T.tap(G.v.W / 2, G.v.H / 2);
  await sleep(1900);
  await page.screenshot({ path: `${OUT}/02-title-touch.png` });
  // iOS の札を閉じる
  await T.tap(G.v.W / 2, G.v.H - 60); await sleep(100);
  // はじめから（論理 148,136 付近）
  const tl = (lx, ly) => ({ x: G.v.x + lx * G.v.css, y: G.v.y + ly * G.v.css });
  let p = tl(170, 131); await T.tap(p.x, p.y); await sleep(300);
  let s = await st();
  ok('T11 title tap starts new game', s.mode === 'play', s.mode);
  ok('T12 touch coyote 0.15', s.inputSource === 'touch' && s.coyote === 0.15, `${s.inputSource} ${s.coyote}`);
  await sleep(400);
  await page.screenshot({ path: `${OUT}/03-play-a1-tutorial.png` });
  // stick move right
  await page.evaluate(() => { __mv.warp('A1_04'); }); await sleep(300);
  s = await st(); const x0 = s.x;
  await T.down(1, G.stick.x, G.stick.y); await sleep(50); await T.move(1, G.stick.x + 45, G.stick.y + 4); await sleep(600);
  s = await st(); ok('stick right moves player', s.x > x0 + 30, `${x0}->${s.x}`);
  ok('stick right is not down', !(await held('down')));
  // diagonal 45 deg down-right should not be "down"
  await T.move(1, G.stick.x + 40, G.stick.y + 40); await sleep(80);
  ok('T6 stick 45deg is not down', !(await held('down')) && await held('right'));
  await T.move(1, G.stick.x + 5, G.stick.y + 52); await sleep(80);
  ok('stick straight down is down', await held('down'));
  await T.up(1); await sleep(80);
  ok('stick release clears dirs', !(await held('down')) && !(await held('right')));
  // Mobile-2 §2.2.2 の ↓ 判定: ON = 真下から 37° 以内（ny/長さ ≥ 0.80）かつ長さ ≥ 0.50、OFF = 46° 超え（< 0.70）または長さ < 0.40
  {
    const R = 56 * G.s, c = { x: G.stick.x, y: G.stick.y };
    const at = (deg, k) => [c.x + R * k * Math.sin(deg * Math.PI / 180), c.y + R * k * Math.cos(deg * Math.PI / 180)];
    const seq = async (steps) => { const out = []; await T.down(1, c.x, c.y); await sleep(30); for (const [d, k] of steps) { await T.move(1, ...at(d, k)); await sleep(40); out.push(await held('down')); } await T.up(1); await sleep(40); return out; };
    let r = await seq([[0, 0.55]]); ok('M2 ↓ shallow straight down (0.55R) is ON', r[0] === true, JSON.stringify(r));
    r = await seq([[0, 0.45]]); ok('M2 ↓ 0.45R (< 0.50) stays OFF', r[0] === false, JSON.stringify(r));
    r = await seq([[40, 0.9]]); ok('M2 ↓ 40° deep is OFF (angle)', r[0] === false, JSON.stringify(r));
    r = await seq([[30, 0.6], [42, 0.6], [50, 0.6]]); ok('M2 ↓ hysteresis: 30° ON → 42° stays ON → 50° OFF', JSON.stringify(r) === '[true,true,false]', JSON.stringify(r));
    r = await seq([[0, 0.7], [0, 0.45], [0, 0.35]]); ok('M2 ↓ hysteresis: 0.70 ON → 0.45 stays ON → 0.35 OFF', JSON.stringify(r) === '[true,true,false]', JSON.stringify(r));
  }
  // jump button
  await sleep(300); s = await st(); const y0 = s.y;
  await T.down(2, G.jump.x, G.jump.y); await sleep(200);
  s = await st(); ok('jump button jumps', s.y < y0 - 20 && !s.onGround, `${y0}->${s.y}`);
  // slide jump -> attack keeps jump held (T10)
  const pres0 = await page.evaluate(() => __mv.touch.buttons.attack.presses);
  await T.move(2, (G.jump.x + G.attack.x) / 2, (G.jump.y + G.attack.y) / 2); await T.move(2, G.attack.x, G.attack.y); await sleep(60);
  ok('T10 slide jump->attack presses attack', (await page.evaluate(() => __mv.touch.buttons.attack.presses)) === pres0 + 1);
  ok('T10 jump stays held after slide', await held('jump') && await held('attack'));
  await T.up(2); await sleep(60);
  ok('T10 finger up releases jump', !(await held('jump')) && !(await held('attack')));
  // multi-touch: stick + jump simultaneously
  await sleep(500); s = await st(); const x1 = s.x;
  await T.down(3, G.stick.x, G.stick.y); await T.move(3, G.stick.x - 45, G.stick.y); await sleep(100);
  await T.down(4, G.jump.x, G.jump.y); await sleep(250);
  s = await st(); ok('T10 two-finger stick+jump', s.x < x1 - 10 && !s.onGround, `${x1}->${s.x} ground=${s.onGround}`);
  await T.up(4); await T.up(3); await sleep(500);
  // variable jump: short tap vs long hold
  s = await st(); const yb = s.y;
  await T.tap(G.jump.x, G.jump.y, 30); let minY = 1e9; for (let i = 0; i < 25; i++) { minY = Math.min(minY, (await st()).y); await sleep(16); }
  await sleep(500);
  await T.down(5, G.jump.x, G.jump.y); let minY2 = 1e9; for (let i = 0; i < 30; i++) { minY2 = Math.min(minY2, (await st()).y); await sleep(16); } await T.up(5);
  ok('T10 variable jump (short tap lower than hold)', yb - minY < yb - minY2 - 10, `short ${yb - minY} long ${yb - minY2}`);
  await sleep(500);
  // unacquired dash hidden: tap dash position → no press, touchMiss
  const miss0 = await page.evaluate(() => __mv.touch.misses);
  await T.tap(G.dash.x, G.dash.y); await sleep(50);
  ok('T unacquired dash has no hit', (await page.evaluate(() => __mv.touch.buttons.dash.presses)) === 0 && (await page.evaluate(() => __mv.touch.misses)) === miss0 + 1);
  await page.evaluate(() => __mv.give(['A02', 'A06', 'A07', 'A04', 'A01'])); await sleep(100);
  await T.tap(G.dash.x, G.dash.y); await sleep(50);
  ok('dash visible after A02', (await page.evaluate(() => __mv.touch.buttons.dash.presses)) === 1);
  await sleep(4000);
  await page.screenshot({ path: `${OUT}/04-play-all-buttons.png` });
  // map / pause corner buttons
  await T.tap(G.map.x, G.map.y); await sleep(150);
  ok('T11 map button opens map', (await st()).mode === 'map');
  await page.screenshot({ path: `${OUT}/05-map-touch.png` });
  await T.tap(G.map.x, G.map.y); await sleep(150);
  ok('T11 map close (x) returns to play', (await st()).mode === 'play');
  await sleep(300);
  await T.tap(G.pause.x, G.pause.y); await sleep(150);
  ok('T11 pause button opens pause', (await st()).mode === 'pause');
  await page.screenshot({ path: `${OUT}/06-pause-touch.png` });
  // 操作の設定（中断の 4 項目目: 論理 y=114+3*15）
  p = tl(220, 114 + 3 * 15 - 4); await T.tap(p.x, p.y); await sleep(150);
  ok('T11 settings screen opens', await page.evaluate(() => __mv.game.mode === 'pause') );
  await page.screenshot({ path: `${OUT}/07-settings.png` });
  // 不透明度の ▶ (行 1: x 26..236, 値の右側)
  const op0 = await page.evaluate(() => JSON.parse(localStorage.getItem('tsumugi_touch_v1') || '{}').opacity);
  p = tl(26 + 210 - 20, 54 + 42 + 19); await T.tap(p.x, p.y); await sleep(100);
  const op1 = await page.evaluate(() => JSON.parse(localStorage.getItem('tsumugi_touch_v1') || '{}').opacity);
  ok('settings opacity step saved', op1 === 0.5, `${op0}->${op1}`);
  p = tl(26 + 210 - 90, 54 + 42 + 19); await T.tap(p.x, p.y); await sleep(100);
  // 配置の編集
  p = tl(244 + 100, 54 + 2 * 42 + 19); await T.tap(p.x, p.y); await sleep(150);
  await page.screenshot({ path: `${OUT}/08-layout-edit.png` });
  // 完了
  await T.tap(G.v.W / 2 + 70 * G.s, G.v.safeT + 30 * G.s); await sleep(100);
  // 戻る (行 7: col 1 row 3)
  p = tl(244 + 100, 54 + 3 * 42 + 19); await T.tap(p.x, p.y); await sleep(100);
  // outside panel → resume
  p = tl(40, 240); await T.tap(p.x, p.y); await sleep(150);
  ok('T11 tap outside pause resumes', (await st()).mode === 'play');
  // closing tap does not become jump: tap jump right after close of pause
  await T.tap(G.pause.x, G.pause.y); await sleep(150);
  p = tl(40, 240); await T.down(6, p.x, p.y); await T.up(6); await sleep(30); s = await st(); const jp0 = await page.evaluate(() => __mv.touch.buttons.jump.presses);
  await T.tap(G.jump.x, G.jump.y); await sleep(30);
  ok('T11 0.2s after menu close presses ignored', (await page.evaluate(() => __mv.touch.buttons.jump.presses)) === jp0);
  await sleep(400);
  // keyboard switch → overlay hidden, coyote 0.10
  await page.keyboard.press('ArrowLeft'); await sleep(400);
  s = await st(); ok('T12 key → keyboard source, coyote 0.10', s.inputSource === 'keyboard' && s.coyote === 0.1, `${s.inputSource} ${s.coyote}`);
  const jp1 = await page.evaluate(() => __mv.touch.buttons.jump.presses);
  await T.tap(G.jump.x, G.jump.y); await sleep(50);
  s = await st(); ok('T12 first touch restores overlay and is discarded', s.inputSource === 'touch' && (await page.evaluate(() => __mv.touch.buttons.jump.presses)) === jp1);
  // drop-through: find '=' platform
  const plat = await page.evaluate(() => {
    for (const id of __mv.rooms()) { __mv.warp(id); const r = __mv.game.room; for (let ty = 2; ty < r.th - 1; ty++) for (let tx = 2; tx < r.tw - 2; tx++) if (r.get(tx, ty) === '=' && r.get(tx, ty - 1) === '.' && r.get(tx, ty - 2) === '.' && r.get(tx, ty + 1) === '.' && r.get(tx, ty + 2) === '.') return { id, tx, ty }; }
    return null;
  });
  if (plat) {
    await page.evaluate((p) => { __mv.warp(p.id, p.tx, p.ty - 1); __mv.game.enemies = []; }, plat); await sleep(500);
    s = await st(); const yp = s.y;
    await T.down(7, G.stick.x, G.stick.y); await T.move(7, G.stick.x + 4, G.stick.y + 52); await sleep(60);
    await T.tap(G.jump.x, G.jump.y); await sleep(300); await T.up(7);
    s = await st(); ok('T7 stick down + jump drops through platform', s.y > yp + 8, `${plat.id} ${yp}->${s.y}`);
  } else ok('platform found', false);
  // coyote under touch: measure via player after walking off ledge is complex; check value
  // auto-pause on visibility hidden
  await page.evaluate(() => __mv.warp('A1_04')); await sleep(300);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(100); ok('T13 hidden → pause', (await st()).mode === 'pause');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(200); ok('T13 visible → still paused', (await st()).mode === 'pause');
  p = tl(40, 240); await T.tap(p.x, p.y); await sleep(300);
  // portrait
  await page.setViewportSize({ width: dev.viewport.height, height: dev.viewport.width }); await sleep(300);
  s = await st(); ok('T2 portrait → pause', s.mode === 'pause' && (await E.V()).portrait);
  await page.screenshot({ path: `${OUT}/09-portrait.png` });
  await page.setViewportSize(dev.viewport); await sleep(300);
  ok('T2 landscape again → still paused', (await st()).mode === 'pause' && !(await E.V()).portrait);
  p = tl(40, 240); await T.tap(p.x, p.y); await sleep(300);
  // boss screenshot (HUD layout)
  await page.evaluate(() => { __mv.warp('A1_17', 14, 14); __mv.game.player.inv = 1e9; }); await sleep(2500);
  await page.screenshot({ path: `${OUT}/10-boss-touch.png` });
  ok('boss active for screenshot', !!(await st()).boss);
  // title overwrite confirm: quick tap on はい does not overwrite
  await T.tap(G.pause.x, G.pause.y); await sleep(150);
  p = tl(220, 114 + 4 * 15 - 4); await T.tap(p.x, p.y); await sleep(600); // タイトルへ
  ok('pause → title', (await st()).mode === 'title');
  await sleep(1600);
  p = tl(170, 131 + 22); await T.tap(p.x, p.y); await sleep(200); // はじめから (2 項目目)
  const items0 = (await st()).items.length;
  p = tl(162, 149); await T.tap(p.x, p.y, 60); await sleep(200);
  ok('T11 quick tap on はい does not overwrite', (await st()).mode === 'title');
  await page.screenshot({ path: `${OUT}/11-title-confirm.png` });
  p = tl(162, 149); await T.tap(p.x, p.y, 450); await sleep(300);
  s = await st(); ok('T11 hold はい 0.3s overwrites', s.mode === 'play' && s.items.length === 0, `${s.mode} items ${items0}->${s.items.length}`);
  // gamepad (fake standard pad)
  await page.evaluate(() => { const pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; window.__pad = pad; navigator.getGamepads = () => [pad]; });
  await sleep(500); s = await st(); const yg = s.y;
  await page.evaluate(() => { __pad.buttons[0] = { pressed: true, value: 1 }; }); await sleep(200);
  s = await st(); ok('T12 gamepad A jumps, source gamepad, coyote 0.10', s.y < yg - 10 && s.inputSource === 'gamepad' && s.coyote === 0.1, `${yg}->${s.y} ${s.inputSource}`);
  await page.evaluate(() => { __pad.buttons[0] = { pressed: false, value: 0 }; __pad.axes[0] = 1; }); await sleep(400);
  ok('gamepad stick right', await held('right'));
  await page.evaluate(() => { __pad.axes[0] = 0; }); await sleep(100);
  ok('no page errors', E.errs.length === 0, E.errs.join(' | '));
  console.log('touch stats', await page.evaluate(() => JSON.stringify(__mv.touch)));
  await E.ctx.close();
  await regressionM1(b);
  await b.close();
  fs.writeFileSync(require('os').tmpdir() + '/results.json', JSON.stringify(results, null, 1));
  console.log(results.filter((r) => r[0] === 'FAIL').length, 'failures of', results.length);
})();
