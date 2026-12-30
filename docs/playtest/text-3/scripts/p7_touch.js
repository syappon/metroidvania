// スマホ 667×375 タッチ: 導入 S0・S2、三段、手ほどき、帳、話しかけ
const L = require('./lib');
const { sleep, until, shot, S } = L;
(async () => {
  const b = await L.chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('__s')) { sessionStorage.setItem('__s', '1'); localStorage.clear(); localStorage.setItem('tsumugi_touch_v1', JSON.stringify({ version: 1, tutorialDone: true, iosHint: true })); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(L.URL); await sleep(600);
  const cdp = await ctx.newCDPSession(p);
  const pts = new Map();
  const send = async (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts.entries()].map(([id, q]) => ({ x: q.x, y: q.y, id })) });
  const T = { async down(id, x, y) { pts.set(id, { x, y }); await send('touchStart'); }, async move(id, x, y) { pts.set(id, { x, y }); await send('touchMove'); },
    async up(id) { pts.delete(id); if (pts.size) await send('touchMove'); else await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); },
    async tap(x, y, hold = 60) { await T.down(99, x, y); await sleep(hold); await T.up(99); } };
  const sh = (n) => p.screenshot({ path: `${L.OUT}/touch-${n}.png` });
  const V = await p.evaluate(() => ({ ...__mv.view })); const s = Math.max(0.9, Math.min(1.25, V.H / 375));
  const br = (dx, dy) => ({ x: V.W - V.safeR - dx * s, y: V.H - V.safeB - dy * s });
  const G = { jump: br(64, 60), attack: br(150, 48), pause: { x: V.W - V.safeR - 28 * s, y: V.safeT + 26 * s }, stick: { x: V.safeL + 100 * s, y: V.H - V.safeB - 100 * s } };
  console.log('view', JSON.stringify(V), JSON.stringify(G));
  const out = {};
  await sh('00-title'); await T.tap(V.W / 2, V.H / 2); await sleep(1900); await sh('00b-after-tap');
  const tl = (lx, ly) => ({ x: V.x + lx * V.css, y: V.y + ly * V.css });
  let q = tl(170, 131); await T.tap(q.x, q.y); await sleep(300);
  let st = await S(p); console.log('after title tap', st.mode, st.scene);
  // S0: 眺める
  const t0 = Date.now(); let mark = null, card = null;
  while (Date.now() - t0 < 6000) { st = await S(p); const c = st.caps.find((c) => c.wait); if (c && mark === null) { mark = (Date.now() - t0) / 1000; await sh('01-s0-mark'); } if (c && c.next && card === null) { card = (Date.now() - t0) / 1000; out.card = c.next; await sh('02-s0-card'); } await sleep(40); }
  console.log('S0 mark', mark, 'card', card, out.card);
  // 針（攻撃）を連打しても送られない
  const a0 = await L.nEv(p, 'captionAdvance');
  for (let i = 0; i < 12; i++) { await T.tap(G.attack.x, G.attack.y); await sleep(200); }
  console.log('attack mash advances', (await L.nEv(p, 'captionAdvance')) - a0);
  // 帯の上をタップ
  await T.tap(V.W / 2, 30); await sleep(500); st = await S(p); console.log('tap on band -> scene', st.scene, st.caps.length);
  await until(p, () => !__mv.op.state().scene, 6000);
  // S1→S2: スティックを右に倒し続ける
  await T.down(1, G.stick.x, G.stick.y); await T.move(1, G.stick.x + 40 * s, G.stick.y);
  const tw = Date.now(); while (Date.now() - tw < 12000) { st = await S(p); if (st.scene) break; await sleep(60); }
  await T.up(1);
  console.log('S2?', st.room, st.scene);
  await until(p, () => (((__mv.op.view() || {}).captions) || []).some((c) => c.wait), 6000); await sh('03-s2-mark');
  await sleep(2600); await sh('04-s2-card');
  // 跳ボタンで送る（読み終えた人）
  for (let i = 0; i < 6; i++) { st = await S(p); if (!st.scene) break; await T.tap(G.jump.x, G.jump.y); await sleep(1600); await sh(`05-s2-jump-${i}`); }
  // 三段（B2）をタッチで（text-3）: ボスを針で斬り、報酬へスティックで歩いて拾う → 1 枚目の窓で跳を連打 → 札・ボタンの重なり
  await L.human(p, { k: 1, room: 'A2_19', items: ['A01'] }); await sleep(500);
  await p.evaluate(() => { window.__god = setInterval(() => { const g = __mv.game; g.st.hp = g.st.maxHp; g.player.inv = Math.max(g.player.inv, 1); }, 50); const g = __mv.game, e = g.enemies.find((q) => q.isBoss); g.player.b.x = e.cx - 60; });
  await until(p, () => __mv.game.bossActive, 6000); await sleep(1200);
  for (let i = 0; i < 40; i++) { const k = await p.evaluate(() => { const g = __mv.game, e = g.boss; if (!g.bossActive) return true; if (e) { e.hp = Math.min(e.hp, 1); const pl = g.player; pl.b.x = e.cx - 24 - pl.b.w / 2; pl.facing = 1; } return false; }); if (k) break; if (i === 30) await p.evaluate(() => { const g = __mv.game; g.boss.hp = 0; g.bossDefeated(g.boss); }); await T.tap(G.attack.x, G.attack.y); await sleep(150); }
  await sleep(1000);
  const ix = await p.evaluate(() => { const g = __mv.game, it = g.ents.find((e) => e.kind === 'item'); if (it) { g.player.b.x = it.x + 40; g.player.b.y = it.y + 16 - g.player.b.h; } return !!it; }); await sleep(300);
  await T.down(1, G.stick.x, G.stick.y); await T.move(1, G.stick.x - 40 * s, G.stick.y);
  const tl0 = Date.now(); let jumps = 0;
  while (Date.now() - tl0 < 4000) { if ((await S(p)).locked) break; await sleep(30); }
  const lockT = Date.now(); console.log('touch locked', (await S(p)).locked, ix);
  await T.up(1);
  // 1 秒の窓に跳ボタンを 4 回（急ぐ人）→ 何か変わるか
  const a1 = await L.nEv(p, 'captionAdvance');
  for (let i = 0; i < 4; i++) { await T.tap(G.jump.x, G.jump.y); jumps++; await sleep(220); if (i === 1) await sh('06-banner-window'); }
  console.log('window jumps advanced', (await L.nEv(p, 'captionAdvance')) - a1);
  await sleep(400); await sh('06b-banner-mark');
  await T.tap(G.attack.x, G.attack.y); await sleep(150); await sh('06c-banner-needle-card');
  const bst = await p.evaluate(() => { const s = __mv.op.state(); return s.banner; }); console.log('banner card', JSON.stringify(bst && { next: bst.next, nextRect: bst.nextRect, rect: bst.rect }));
  const av = await p.evaluate(() => { const v = __mv.view; return v; }); console.log('view', JSON.stringify(av));
  await sleep(700); await T.tap(G.jump.x, G.jump.y); await sleep(1500);
  const rects = [];
  for (let i = 0; i < 4; i++) { const ok = await until(p, () => ((__mv.op.view() || {}).captions || []).some((c) => c.next), 6000); const r = await p.evaluate(() => ((__mv.op.view() || {}).captions || []).filter((c) => c.next).map((c) => ({ kind: c.kind, next: c.next, rect: c.rect, nextRect: c.nextRect }))); rects.push(r); await sh(`07-post-card-${i}`); if (!ok) break; await T.tap(V.W / 2, V.H / 2); await sleep(1300); if (!(await S(p)).scene) break; }
  console.log('post cards', JSON.stringify(rects));
  await sleep(800); await sh('10-after-post-lesson');
  // ★ y7 の吹き出し（スマホ）
  await L.human(p, { k: 7, room: 'A7_13' }); await until(p, () => __mv.op.state().scene === 'y7', 5000);
  await until(p, () => ((__mv.op.view() || {}).captions || []).some((c) => c.next), 8000); await sh('12-y7-card');
  console.log('y7 card', JSON.stringify(await p.evaluate(() => ((__mv.op.view() || {}).captions || []).map((c) => ({ next: c.next, rect: c.rect, nextRect: c.nextRect })))));
  for (let i = 0; i < 6; i++) { if (!(await S(p)).scene) break; await T.tap(V.W / 2, V.H / 3); await sleep(1500); }
  // 帳: 止 → 詞書の帳
  await T.tap(G.pause.x, G.pause.y); await sleep(500); await sh('11-pause');
  console.log('mode', (await S(p)).mode);
  const opts = await p.evaluate(() => __mv.menus && __mv.menus.api ? __mv.menus.api.pauseOptions() : null);
  console.log('opts', opts);
  console.log('errs', errs);
  await b.close();
})();
