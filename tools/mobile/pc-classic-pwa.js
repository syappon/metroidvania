// PC（#classic・キーボード・整数倍）が従来どおりか、PWA（SW 登録・オフライン起動）。実行: node tools/mobile/pc-classic-pwa.js
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const OUT = require('path').resolve(__dirname, '../../docs/mobile/impl');
const DIST = require('path').resolve(__dirname, '../../dist');
const { TEXT_HOOK, inputTexts, judge } = require('./input-texts');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (n, c, i = '') => console.log(c ? 'PASS' : 'FAIL', n, i);
const overlayInk = (p) => p.evaluate(() => { const c = document.getElementById('touch'); if (!c || !c.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
/** レビュー mobile-1 中-3: PC の地図（通常・渡し機）で操作レイヤーに何も描かれない */
async function pcMapOverlay(p, label) {
  await p.evaluate(() => { __mv.warp('A1_04'); }); await sleep(300);
  await p.keyboard.press('m'); await sleep(300);
  const m1 = await p.evaluate(() => __mv.game.mode), ink1 = await overlayInk(p);
  await p.keyboard.press('m'); await sleep(300);
  await p.evaluate(() => { const g = __mv.game; for (const a of ['A1', 'A2']) g.st.warps.add(a); g.mapWarp = true; g.mapSel = 0; g.mode = 'map'; }); await sleep(300);
  const ink2 = await overlayInk(p);
  await p.keyboard.press('Escape'); await sleep(300);
  ok(`M1 中-3 PC map draws nothing on touch overlay (${label})`, m1 === 'map' && ink1 === 0 && ink2 === 0, `map ink ${ink1} warp-map ink ${ink2}`);
}
(async () => {
  const b = await chromium.launch();
  // 1) PC #classic + キーボード（従来どおり）
  {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto('file://' + DIST + '/index.html#classic'); await sleep(300);
    await p.keyboard.press('z'); await sleep(300);
    // TX-1: 冒頭の語り S0 は送り待ち（ロック）。印が出たら跳で送ってから跳ぶ
    for (let i = 0; i < 40; i++) { const w = await p.evaluate(() => ((__mv.op.view() || {}).captions || []).some((c) => c.wait)); if (w) { await p.keyboard.press('z'); break; } await sleep(100); }
    await sleep(300);
    const s0 = await p.evaluate(() => __mv.getState());
    await p.keyboard.down('z'); await sleep(150); const s1 = await p.evaluate(() => __mv.getState()); await p.keyboard.up('z');
    ok('PC keyboard start + jump', s0.mode === 'play' && s1.y < s0.y && s1.inputSource === 'keyboard' && s1.coyote === 0.1, `${s0.y}->${s1.y}`);
    // レビュー mobile-1 重-1: パッドを押したまま切断 → 押していた入力はすべて離れる（getGamepads が null / connected=false / gamepaddisconnected）
    for (const how of ['null', 'connected-false', 'event']) {
      await p.evaluate(() => { const pad = { index: 0, connected: true, mapping: 'standard', axes: [1, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 2, value: i === 2 ? 1 : 0 })) }; window.__pad = pad; navigator.getGamepads = () => [pad]; });
      await sleep(200);
      const h0 = await p.evaluate(() => ['right', 'attack'].map((a) => __mv.game.input.held(a)));
      if (how === 'null') await p.evaluate(() => { navigator.getGamepads = () => [null]; });
      else if (how === 'connected-false') await p.evaluate(() => { __pad.connected = false; });
      else await p.evaluate(() => { const pad = __pad; navigator.getGamepads = () => []; const e = new Event('gamepaddisconnected'); e.gamepad = pad; window.dispatchEvent(e); });
      await sleep(200);
      const h1 = await p.evaluate(() => ['right', 'attack'].map((a) => __mv.game.input.held(a)));
      const xa = (await p.evaluate(() => __mv.getState())).x; await sleep(300); const xb = (await p.evaluate(() => __mv.getState())).x;
      // キーで → を押して離しても残らない
      await p.keyboard.down('ArrowRight'); await sleep(80); await p.keyboard.up('ArrowRight'); await sleep(80);
      const h2 = await p.evaluate(() => __mv.game.input.held('right'));
      ok(`M1 重-1 gamepad disconnect (${how}) releases held`, h0[0] && h0[1] && !h1[0] && !h1[1] && Math.abs(xb - xa) < 2 && !h2, `before ${h0} after ${h1} x ${xa}->${xb} keyAfter ${h2}`);
      await p.evaluate(() => { navigator.getGamepads = () => []; }); await sleep(100);
    }
    await pcMapOverlay(p, '#classic');
    const v = await p.evaluate(() => ({ ...__mv.view }));
    ok('PC integer scale unchanged', !v.mobile && v.css === 2 && v.rs === 2);
    ok('PC no overlay controls (hud.on false)', !(await p.evaluate(() => __mv.hud.on)));
    ok('PC no errors', errs.length === 0, errs.join('|'));
    await p.close();
  }
  // 1b) PC 既定（絵巻）でも地図に操作レイヤーの描き足しが無い
  {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.addInitScript(TEXT_HOOK);
    await p.goto('file://' + DIST + '/index.html'); await sleep(300);
    await p.keyboard.press('z'); await sleep(300);
    await pcMapOverlay(p, 'art');
    // 案内文: キーボード → 従来の文、ゲームパッド → パッドのボタン名（保留事項「キー前提の文言」）
    let [g1, i1] = judge(await inputTexts(p), 'keyboard'); ok('M1 texts by input source: keyboard', g1, i1);
    await p.evaluate(() => { const pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; window.__pad = pad; navigator.getGamepads = () => [pad]; });
    await p.evaluate(() => { __pad.buttons[2] = { pressed: true, value: 1 }; }); await sleep(100); await p.evaluate(() => { __pad.buttons[2] = { pressed: false, value: 0 }; }); await sleep(100);
    [g1, i1] = judge(await inputTexts(p), 'gamepad'); ok('M1 texts by input source: gamepad', g1, i1);
    await p.evaluate(() => { navigator.getGamepads = () => []; }); await sleep(100);
    // プレイテスト mobile-1 §2（スマホ版と無関係）: A1_08 のほつれ水の穴（A05 なし）からキーボードの跳＋横で出られる（左右・短押し/長押し）
    {
      const res = [];
      for (const dir of ['ArrowRight', 'ArrowLeft']) for (const hold of [250, 400]) {
        await p.evaluate(() => { __mv.warp('A1_08', 13, 14); __mv.game.enemies = []; }); await sleep(600);
        await p.keyboard.down(dir); await p.keyboard.down('z'); await sleep(hold); await p.keyboard.up('z'); await sleep(500); await p.keyboard.up(dir); await sleep(300);
        const s1 = await p.evaluate(() => __mv.getState());
        res.push(s1.room === 'A1_08' && s1.onGround && s1.y <= 208 && (s1.x < 192 || s1.x > 256) && s1.hp > 0);
      }
      ok('PT A1_08 water pit escapable without A05 (4/4)', res.every(Boolean), JSON.stringify(res));
    }
    ok('PC (art) no errors', errs.length === 0, errs.join('|'));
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
