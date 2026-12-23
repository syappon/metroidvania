// MOBILE §9 T6・T6b・T7・T7b（Mobile-2 の ↓ 判定）を「雑な指」の自動試行で測る（実タッチ: CDP Input.dispatchTouchEvent）。
// 先に npm run build。実行: node tools/mobile/touch-down.js（試行回数は N_SCALE=0.2 などで縮められる）
//  T6  二段ジャンプを意図（スティックは横 ±20°、参考に ±45°）→ 重錘が出た率 ≤ 2%
//  T6b 重錘を意図（↓ は真下 ±25°、深さ 0.5〜1.3R）→ 重錘が出た率 ≥ 95%
//  T7  足場の上で横移動しながらジャンプ（横 ±20°）→ すり抜けた率 ≤ 2%
//  T7b 足場で ↓＋跳（真下 ±25°、深さ 0.5〜1.3R）→ すり抜け ≥ 95%。天上糸の溜め（↓ を揺らしながら 0.8 秒 → 跳）の失敗 ≤ 5%
const { chromium, devices } = require('playwright');
const URL = process.env.URL || 'file://' + require('path').resolve(__dirname, '../../dist/index.html');
const SCALE = Number(process.env.N_SCALE || 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const uni = (a, b) => a + (b - a) * rnd();
const results = [];
const report = (name, n, k, cond, info = '') => { const r = `${cond ? 'PASS' : 'FAIL'} ${name} ${k}/${n} (${(100 * k / n).toFixed(1)}%) ${info}`; results.push(r); console.log(r); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13 landscape'] });
  await ctx.addInitScript(() => localStorage.setItem('tsumugi_touch_v1', JSON.stringify({ version: 1, tutorialDone: true, iosHint: true })));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(URL); await sleep(400);
  const cdp = await ctx.newCDPSession(page);
  const pts = new Map();
  let c0 = null; // 左の指を置いた点（浮動スティックの中心）
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts.entries()].map(([id, p]) => ({ x: p.x, y: p.y, id })) });
  const T = {
    async down(id, x, y) { pts.set(id, { x, y }); if (id === 1) c0 = { x, y }; await send('touchStart'); },
    async move(id, x, y) { pts.set(id, { x, y }); await send('touchMove'); },
    // 1 本だけ離す: touchMove から点を抜いても Chromium は離さないので、touchEnd に離す点を入れる
    async up(id) { const p = pts.get(id); pts.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: pts.size && p ? [{ x: p.x, y: p.y, id }] : [] }); },
    async tap(id, x, y, hold = 60) { await T.down(id, x, y); await sleep(hold); await T.up(id); },
  };
  const v = await page.evaluate(() => ({ ...__mv.view }));
  const s = Math.max(0.9, Math.min(1.25, v.H / 375)), R = 56 * s;
  const stick = { x: v.safeL + 100 * s, y: v.H - v.safeB - 100 * s };
  const jump = { x: v.W - v.safeR - 64 * s, y: v.H - v.safeB - 60 * s };
  await T.tap(9, v.W / 2, v.H / 2); await sleep(1800);
  await T.tap(9, v.x + 170 * v.css, v.y + 131 * v.css); await sleep(400);
  await page.evaluate(() => {
    __mv.give(['A01', 'A02', 'A03', 'A04', 'A09']);
    // 能力の使用を記録（A01 二段・A04 重錘・A09 天上糸）、毎フレーム すり抜け（dropT）と溜め（downHold）の最大を記録
    const P = Object.getPrototypeOf(__mv.game.player), u = P.use;
    P.use = function (g, id) { window.__w.uses.push(id); return u.call(this, g, id); };
    window.__w = { uses: [], drop: false, hold: 0 };
    const tick = () => { const p = __mv.game.player; if (p.dropT > 0) __w.drop = true; __w.hold = Math.max(__w.hold, p.downHold); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const reset = () => page.evaluate(() => { window.__w = { uses: [], drop: false, hold: 0 }; });
  const W = () => page.evaluate(() => window.__w);
  // 雑な指: 中心付近に置き → 3 歩（16ms ごと、各 ±2pt の揺れ）で目標へ
  // 深さ・角度は指を置いた点（＝浮動スティックの中心）から測る。途中の 2 歩は ±2pt 揺れ、最後は目標に置く
  const fingerTo = async (deg, k) => {
    const a = deg * Math.PI / 180, c = c0 || stick;
    const tx = c.x + R * k * Math.sin(a), ty = c.y + R * k * Math.cos(a);
    const p0 = pts.get(1) || { x: c.x, y: c.y };
    for (let i = 1; i <= 3; i++) { const e = i < 3 ? 2 : 0; await T.move(1, p0.x + (tx - p0.x) * i / 3 + uni(-e, e), p0.y + (ty - p0.y) * i / 3 + uni(-e, e)); await sleep(16); }
  };
  // 角度は「真下から」の度。横は ±90° 付近
  const lateral = (jit) => (rnd() < 0.5 ? 90 : -90) + uni(-jit, jit);
  const place = async (room, tx, ty) => { await page.evaluate(([r, x, y]) => { __mv.warp(r, x, y); __mv.game.enemies = []; __mv.game.player.inv = 1e9; }, [room, tx, ty]); await sleep(350); };
  const grounded = () => page.evaluate(() => __mv.game.player.b.onGround);

  // ---------------------------------------------------------------- T6 / T6b（空中で ↓＋跳 → 重錘 / 横＋跳 → 二段）
  // 跳を押したまま上昇 → 頂点の手前で左の指を目標へ → 跳を離す → すぐ跳をもう一度。2 度目の跳の時点で着地していた回は数えずやり直す
  async function airTrial(deg, k) {
    for (let tries = 0; tries < 5; tries++) {
      await place('A1_04', 20, 14);
      for (let i = 0; i < 20 && !(await grounded()); i++) await sleep(30);
      await reset();
      await T.down(1, stick.x + uni(-3, 3), stick.y + uni(-3, 3)); await sleep(30);
      await T.down(2, jump.x, jump.y); await sleep(uni(90, 140));
      await fingerTo(deg, k);
      await T.up(2); await sleep(uni(10, 40));
      const air = !(await grounded());
      await T.tap(2, jump.x + uni(-6, 6), jump.y + uni(-6, 6), 60); await sleep(200);
      await T.up(1);
      const w = await W();
      if (!air && !w.uses.length) continue;
      return { slam: w.uses.includes('A04'), dbl: w.uses.includes('A01') };
    }
    return { slam: false, dbl: false, invalid: true };
  }
  const N6 = Math.round(200 * SCALE), N6b = Math.round(100 * SCALE);
  for (const jit of [20, 45]) {
    let slam = 0, dbl = 0;
    for (let i = 0; i < N6; i++) { const r = await airTrial(lateral(jit), uni(0.5, 1.3)); if (r.slam) slam++; if (r.dbl) dbl++; }
    report(`T6 二段を意図・横 ±${jit}° → 重錘の暴発${jit === 45 ? '（参考）' : ''}`, N6, slam, jit === 45 || slam / N6 <= 0.02, `二段 ${dbl}`);
  }
  {
    let slam = 0, dbl = 0;
    for (let i = 0; i < N6b; i++) { const d = uni(-25, 25), k = uni(0.5, 1.3); const r = await airTrial(d, k); if (r.slam) slam++; else console.log('  T6b miss', d.toFixed(1), k.toFixed(2), JSON.stringify(r)); if (r.dbl) dbl++; }
    report('T6b 重錘を意図・真下 ±25°・深さ 0.5〜1.3R → 重錘', N6b, slam, slam / N6b >= 0.95, `二段に化けた ${dbl}`);
  }

  // ---------------------------------------------------------------- T7 / T7b（足場 = の上）
  const plat = await page.evaluate(() => {
    let best = null;
    for (const id of __mv.rooms()) {
      __mv.warp(id); const r = __mv.game.room;
      for (let ty = 3; ty < r.th - 3; ty++) {
        let run = 0;
        for (let tx = 1; tx < r.tw - 1; tx++) {
          const okc = r.get(tx, ty) === '=' && r.get(tx, ty - 1) === '.' && r.get(tx, ty - 2) === '.' && r.get(tx, ty - 3) === '.' && r.get(tx, ty + 1) === '.' && r.get(tx, ty + 2) === '.';
          run = okc ? run + 1 : 0;
          if (run >= 7 && (!best || run > best.run)) best = { id, tx: tx - Math.floor(run / 2), ty, run };
        }
      }
      if (best && best.run >= 9) break;
    }
    return best;
  });
  if (!plat) { console.log('FAIL no platform found'); }
  else {
    console.log('platform', JSON.stringify(plat));
    async function platTrial(deg, k, walkMs) {
      await place(plat.id, plat.tx, plat.ty - 1);
      for (let i = 0; i < 20 && !(await grounded()); i++) await sleep(30);
      await reset();
      await T.down(1, stick.x + uni(-3, 3), stick.y + uni(-3, 3)); await sleep(30);
      await fingerTo(deg, k); await sleep(walkMs);
      await T.tap(2, jump.x + uni(-6, 6), jump.y + uni(-6, 6), 80); await sleep(250);
      await T.up(1); await sleep(50);
      const w = await W();
      return { drop: w.drop };
    }
    const N7 = Math.round(200 * SCALE), N7b = Math.round(100 * SCALE);
    {
      let drop = 0;
      for (let i = 0; i < N7; i++) { const r = await platTrial(lateral(20), uni(0.5, 1.3), uni(60, 200)); if (r.drop) drop++; }
      report('T7 足場で横移動しながら跳（横 ±20°）→ すり抜けの暴発', N7, drop, drop / N7 <= 0.02);
    }
    {
      let drop = 0;
      for (let i = 0; i < N7b; i++) { const r = await platTrial(uni(-25, 25), uni(0.5, 1.3), uni(20, 70)); if (r.drop) drop++; }
      report('T7b 足場で ↓＋跳（真下 ±25°・深さ 0.5〜1.3R）→ すり抜け', N7b, drop, drop / N7b >= 0.95);
    }
    // 天上糸の溜め: 平地で ↓ を 0.8 秒保ってから跳。最初に真下 ±25°・深さ 0.5〜1.3R へ倒し、その後 50ms ごとに揺れる。
    //  主: 揺れは最初の位置から ±10°・±0.1R（親指を置いたまま震える）。参考: 毎回 ±25°・0.5〜1.3R の中を跳び回る（浮動スティックの中心が
    //  深く倒したときに引きずられ、浅く戻すと ↓ が切れる）。失敗 = 溜めが満ちない、または跳の時点で溜めが切れていて天上糸が出ない
    for (const [label, wob, main] of [['揺れ ±10°・±0.1R', true, true], ['揺れ 毎回 ±25°・0.5〜1.3R（参考）', false, false]]) {
      let fail = 0, charged = 0;
      for (let i = 0; i < N7b; i++) {
        await place('A1_04', 20, 14);
        for (let j = 0; j < 20 && !(await grounded()); j++) await sleep(30);
        await reset();
        await T.down(1, stick.x + uni(-3, 3), stick.y + uni(-3, 3)); await sleep(30);
        const t0 = Date.now(), d0 = uni(-25, 25), k0 = uni(0.5, 1.3);
        await fingerTo(d0, k0);
        while (Date.now() - t0 < 800) { if (wob) await fingerTo(d0 + uni(-10, 10), Math.max(0.5, k0 + uni(-0.1, 0.1))); else await fingerTo(uni(-25, 25), uni(0.5, 1.3)); await sleep(20); }
        const pre = await page.evaluate(() => { const p = __mv.game.player; return [__mv.game.input.held('down'), p.b.onGround, +p.downHold.toFixed(2)]; });
        await T.tap(2, jump.x, jump.y, 80); await sleep(150);
        await T.up(1);
        const w = await W();
        if (w.hold >= 0.6) charged++;
        if (!w.uses.includes('A09')) { fail++; console.log(`  T7b sky miss (${label}) d0 ${d0.toFixed(1)} k0 ${k0.toFixed(2)} maxHold ${w.hold.toFixed(2)} before 跳 [down,onGround,downHold]=${JSON.stringify(pre)}`); }
      }
      report(`T7b 天上糸の溜め→発動の失敗（${label}）`, N7b, fail, !main || fail / N7b <= 0.05, `溜めが満ちた ${charged}/${N7b}`);
    }
  }
  console.log(errs.length ? 'FAIL page errors ' + errs.join('|') : 'PASS no page errors');
  await b.close();
  console.log(results.filter((r) => r.startsWith('FAIL')).length, 'failures of', results.length);
})();
