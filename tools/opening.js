// 導入演出（docs/OPENING.md OP-1）の回帰テスト。実際の page.keyboard / page.mouse / タッチ（CDP）/ 偽のゲームパッドで操作する。
// 実行: npm run build && node tools/opening.js（playwright は別途用意されたものを使う。install しない）
// スクリーンショットは docs/opening/impl/ に書く
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');
const URL = process.env.URL || 'file://' + path.resolve(__dirname, '../dist/index.html');
const OUT = path.resolve(__dirname, '../docs/opening/impl');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (n, c, i = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, typeof i === 'string' ? i : JSON.stringify(i)); };
const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png') });
const op = (p) => p.evaluate(() => __mv.op.state());
const evs = (p, re) => p.evaluate((re) => __mv.events.filter((e) => new RegExp(re).test(e.type)).map((e) => ({ ...e })), re);
/** 条件が真になるまで待つ（ミリ秒）。真になった時の値を返す */
async function until(p, fn, ms = 10000, arg) {
  const t0 = Date.now();
  for (;;) { const v = await p.evaluate(fn, arg); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(50); }
}
async function page(b, opts = {}, hash = '') {
  const ctx = await b.newContext({ viewport: { width: 960, height: 544 }, ...opts });
  if (opts.seed !== undefined) await ctx.addInitScript((raw) => { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.clear(); for (const [k, v] of Object.entries(raw)) localStorage.setItem(k, v); } }, opts.seed);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(URL + hash); await sleep(400);
  return { ctx, p, errs };
}
/** A1_02 の S2 の起点の手前（x15）に立たせて、人間と同じ導入（opening: true）で始める */
async function toS2(p, { seen = false } = {}) {
  await p.evaluate((seen) => { if (!seen) __mv.resetSeen(); __mv.game.newGame({ opening: true }); __mv.game.debugWarp('A1_02', 14, 14); }, seen);
  await sleep(500);
  await p.evaluate(() => { const pl = __mv.game.player; pl.b.x = 16.5 * 16 - pl.b.w / 2; });
  return until(p, () => __mv.op.state().scene === 's2', 3000);
}
/** ゲームの終わりの状態（W1 の完了条件で比べる）。ロックが解けた最初のフレームで、ページの中で取る */
const endState = (p) => p.evaluate(() => new Promise((res) => {
  const take = () => {
    const g = __mv.game, s = __mv.op.state();
    if (s.locked) { requestAnimationFrame(take); return; }
    res({ flags: s.flags.sort(), obj: s.objective, rift: s.rift, enemies: g.enemies.map((e) => [e.kind, Math.round(e.b.x / 4) * 4, Math.round(e.b.y / 4) * 4]).sort(), npcs: s.npcs, kaname: (__mv.op.view() || {}).kaname?.state, locked: s.locked, cam: !!g.story.camOv });
  };
  take();
}));
// 敵は同じ出現位置から。ロック解除の最初の描画までに数フレーム進むことがあるので 1 タイルまでのずれは許す
// （E2 は空中で上下に揺れる飛行敵なので縦は 2 タイルまで）
const sameEnd = (a, b) => { const strip = (x) => JSON.stringify({ ...x, enemies: x.enemies.map((e) => e[0]) }); return strip(a) === strip(b) && a.enemies.every((e, i) => Math.abs(e[1] - b.enemies[i][1]) <= 16 && Math.abs(e[2] - b.enemies[i][2]) <= (e[0] === 'E2' ? 32 : 16)); };

async function pcKeyboard(b) {
  console.log('--- PC キーボード: 新規開始 → S0 → S2 → 目的の短冊');
  const { ctx, p, errs } = await page(b, { seed: {} });
  const t0 = Date.now();
  await p.keyboard.press('Space'); // タイトル「はじめから」
  const s0 = await until(p, () => { const s = __mv.op.state(); return s.scene === 's0' && s.captions.some((c) => c.id === 's0') && s; }, 3000);
  ok('S0 の語りが出る', !!s0, s0 && s0.captions[0].lines.join(' / '));
  await sleep(1200); await shot(p, '01-s0-narr');
  await p.keyboard.down('KeyD');
  const s2 = await until(p, () => __mv.op.state().scene === 's2', 15000);
  await p.keyboard.up('KeyD');
  ok('A1_02 を東へ歩くと S2 が始まる（ロック）', !!s2 && (await op(p)).locked);
  // 1.6 秒: 裂け目と語り
  await sleep(1700); await shot(p, '02-s2-rift');
  const a = await op(p);
  ok('S2 の語り「芯にて…」', a.captions.some((c) => c.id === 's2a'), a.captions.map((c) => c.id).join(','));
  await sleep(1500); await shot(p, '03-s2-hami-bite');
  // ロック中の移動入力は効かない
  const x0 = await p.evaluate(() => __mv.game.player.b.x);
  await p.keyboard.down('KeyA'); await sleep(300); await p.keyboard.up('KeyA');
  const x1 = await p.evaluate(() => __mv.game.player.b.x);
  ok('ロック中は移動しない', Math.abs(x1 - x0) < 0.5, `${x0}->${x1}`);
  // ロック中の Esc 1 回は中断メニューを開かない
  await p.keyboard.press('Escape'); await sleep(100);
  const m = await p.evaluate(() => ({ mode: __mv.game.mode, arm: __mv.op.state().skipArmed }));
  ok('ロック中の Esc は中断を開かず「もう一度で飛ばす」', m.mode === 'play' && m.arm, m);
  await shot(p, '04-s2-skiphint');
  // 台詞をキーボード（Space）で送る
  await until(p, () => __mv.op.state().captions.some((c) => c.id === 's2b'), 4000);
  await sleep(300); await shot(p, '05-s2-yori-say');
  for (let i = 0; i < 6; i++) { await p.keyboard.press('Space'); await sleep(250); if (!(await op(p)).locked) break; }
  const done = await until(p, () => { const s = __mv.op.state(); return !s.locked && s.objective && s; }, 4000);
  const sec = (Date.now() - t0) / 1000;
  ok('目的の短冊「大鼠ハミカジリを追え ― 東へ」が 60 秒以内', !!done && done.objective === '大鼠ハミカジリを追え ― 東へ' && sec < 60, `${sec.toFixed(1)}s ${done && done.objective}`);
  const jumped = await p.evaluate(() => !__mv.game.player.b.onGround);
  ok('送りの押下がジャンプにならない（解除直後 0.2 秒は捨てる）', !jumped);
  await sleep(400); await shot(p, '06-objective-guide');
  const ev = await evs(p, 'cutscene|objective|caption');
  const end = ev.find((e) => e.type === 'cutsceneEnd' && e.id === 's2');
  ok('計測: cutsceneStart/End・captionShown・objective', ev.some((e) => e.type === 'cutsceneStart' && e.id === 's2' && e.first) && end && !end.skipped && ev.some((e) => e.type === 'objective' && e.id === 'chase'), ev.map((e) => e.type + ':' + (e.id || '')).join(' '));
  const st = await p.evaluate(() => ({ flags: __mv.flags(), seen: __mv.seen(), save: JSON.parse(localStorage.getItem('tsumugi_save_v1') || '{}').flags, enemies: __mv.game.enemies.length }));
  ok('フラグ op.tear がセーブに入り、一度見たに s0・s2', st.flags.includes('op.tear') && (st.save || []).includes('op.tear') && st.seen.includes('s0') && st.seen.includes('s2'), st);
  ok('A1_02 の敵 3 体は S2 の中で出る', st.enemies === 3, String(st.enemies));
  // ヨリに ↑ で話しかける
  await p.evaluate(() => { const pl = __mv.game.player; pl.b.x = 13.5 * 16 - pl.b.w / 2 + 6; __mv.game.enemies = []; });
  await sleep(300);
  const mark = await p.evaluate(() => (__mv.op.view().npcs || []).find((n) => n.who === 'yori')?.mark);
  ok('NPC の頭上に「↑」の印（キーボード A: ↑ / B: W）', mark === '↑' || mark === 'W', String(mark));
  await p.keyboard.press('KeyW'); await sleep(300);
  const talk = await op(p);
  ok('↑ でヨリが「東じゃ。林の先の巣へ」', talk.captions.some((c) => c.id === 's2d'), talk.captions.map((c) => c.id).join(','));
  await sleep(200); await shot(p, '07-yori-talk');
  // 広場（S4）
  await p.evaluate(() => __mv.game.debugWarp('A1_04', 25, 14)); await sleep(800);
  const s4 = await until(p, () => __mv.flags().includes('op.plaza'), 5000);
  await sleep(300); await shot(p, '08-s4-plaza');
  ok('S4 広場の騒ぎ → op.plaza', !!s4);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

async function equalEndStates(b) {
  console.log('--- W1: 最後まで見た / 0.1 秒で飛ばした の終わりの状態が同じ');
  const { ctx, p } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  await toS2(p);
  const full = await endState(p); // 入力なしで最後まで（台詞は自動で進む）
  await toS2(p);
  await sleep(100);
  await p.keyboard.press('Escape'); await sleep(60); await p.keyboard.press('Escape');
  const skip = await endState(p);
  const evs1 = await evs(p, 'cutsceneEnd');
  ok('Esc 2 回で飛ばす', evs1.some((e) => e.id === 's2' && e.skipped), evs1.map((e) => `${e.id}:${e.skipped}:${e.dur}`).join(' '));
  ok('終わりの状態が一致（フラグ・敵・目的・裂け目・要・NPC）', sameEnd(full, skip), { full, skip });
  // 2 回目以降（短縮 2.5 秒・台詞なし）
  await toS2(p, { seen: true });
  const says = await p.evaluate(() => new Promise((res) => { let n = 0; const f = () => { const s = __mv.op.state(); if (s.captions.some((c) => c.kind === 'say' || c.id === 's2a')) n++; if (!s.locked) res(n); else requestAnimationFrame(f); }; f(); }));
  const short = await endState(p);
  const e2 = (await evs(p, 'cutsceneEnd')).filter((e) => e.id === 's2').pop();
  ok('2 回目以降の S2 は 2.5 秒・台詞なし', e2 && !e2.skipped && Math.abs(e2.dur - 2.5) < 0.2 && says === 0, e2 && `${e2.dur}s says=${says}`);
  ok('短縮版も終わりの状態が同じ', sameEnd(full, short), short);
  await ctx.close();
}

async function mouseAndPad(b) {
  console.log('--- マウス（左クリックで送り）とゲームパッド（A で送り / Start 2 回で飛ばす）');
  const { ctx, p } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  await toS2(p);
  await until(p, () => __mv.op.state().captions.some((c) => c.id === 's2b'), 8000);
  for (let i = 0; i < 8; i++) { await p.mouse.click(480, 300); await sleep(250); if (!(await op(p)).locked) break; }
  const m = await op(p);
  ok('マウスの左クリックで台詞を送って最後まで', !m.locked && m.objective, m.objective);
  const sw = await p.evaluate(() => __mv.game.player.attackT);
  ok('送りのクリックが攻撃にならない', !(sw > 0), String(sw));
  // ゲームパッド
  await p.evaluate(() => {
    const pad = { index: 0, id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad; navigator.getGamepads = () => [pad];
    window.__btn = (i, on) => { pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
  });
  const press = async (i) => { await p.evaluate((i) => __btn(i, true), i); await sleep(70); await p.evaluate((i) => __btn(i, false), i); await sleep(70); };
  await press(1); await sleep(200);
  await toS2(p);
  await until(p, () => __mv.op.state().captions.some((c) => c.id === 's2b'), 8000);
  for (let i = 0; i < 8; i++) { await press(0); await sleep(200); if (!(await op(p)).locked) break; }
  const g1 = await op(p);
  ok('ゲームパッド A で台詞を送って最後まで', !g1.locked && g1.objective, g1.objective);
  await toS2(p); await sleep(300);
  await press(9); await sleep(100);
  const arm = await p.evaluate(() => ({ s: __mv.op.state(), txt: (__mv.op.view() || {}).skipText, mode: __mv.game.mode }));
  ok('Start 1 回: 中断を開かず「もう一度 Start で飛ばす」', arm.mode === 'play' && arm.s.skipArmed && arm.txt === 'もう一度 Start で飛ばす', arm.txt);
  await press(9); await sleep(150);
  const g2 = await op(p);
  ok('Start 2 回で飛ばす', !g2.locked && g2.objective, g2.objective);
  await ctx.close();
}

async function touch(b) {
  console.log('--- タッチ: どこでもタップで送り / 「飛ばす ▸▸」札 1 タップ');
  const { ctx, p, errs } = await page(b, { ...devices['iPhone 13 landscape'], seed: {} });
  const cdp = await ctx.newCDPSession(p);
  const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await sleep(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const v = await p.evaluate(() => ({ ...__mv.view }));
  await tap(v.W / 2, v.H / 2); await sleep(1900); // 画面に触れて開く
  await p.evaluate(() => { __mv.resetSeen(); });
  await toS2(p, { seen: false });
  await until(p, () => __mv.op.state().captions.some((c) => c.id === 's2b'), 8000);
  await sleep(200);
  const tagShown = await p.evaluate(() => !!(__mv.op.view() || {}).skipTag);
  ok('タッチのロック中は「飛ばす ▸▸」札', tagShown);
  await shot(p, '09-touch-skiptag');
  for (let i = 0; i < 8; i++) { await tap(v.W * 0.4, v.H * 0.55); await sleep(250); if (!(await op(p)).locked) break; }
  const a = await op(p);
  ok('画面のタップで台詞を送って最後まで', !a.locked && a.objective, a.objective);
  await toS2(p, { seen: false }); await sleep(500);
  const tag = await p.evaluate(() => { const v = __mv.view, r = __mv.op.tagRect(); return { x: v.x + (r.x + r.w / 2) * v.css, y: v.y + (r.y + r.h / 2) * v.css }; });
  await tap(tag.x, tag.y); await sleep(150);
  const s = await op(p);
  const e = (await evs(p, 'cutsceneEnd')).pop();
  ok('札の 1 タップで飛ばす', !s.locked && s.objective && e && e.skipped, `${s.objective} skipped=${e && e.skipped}`);
  await shot(p, '10-touch-after-skip');
  ok('タッチ: ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

async function oldSave(b) {
  console.log('--- 古いセーブ（flags なし）の救済');
  const cases = [
    ['A1_02 より先に進んだセーブ → op.tear', (d) => d, ['op.tear'], '大鼠ハミカジリを追え ― 東へ'],
    ['B1 撃破済み → op.tear・op.nest・op.knot1', (d) => ({ ...d, bosses: ['B1'], items: [...new Set([...(d.items || []), 'A01'])] }), ['op.knot1', 'op.nest', 'op.tear'], '芯へ ― 結び目 1/7'],
    ['A1_01 だけ → フラグなし', (d) => ({ ...d, visited: ['A1_01'], saveRoom: 'A1_01' }), [], null],
  ];
  for (const [name, mut, want, obj] of cases) {
    const { ctx, p } = await page(b, { seed: {} });
    // 現行の書式で糸車に触れて書いてから flags を消す（= OP-1 より前のセーブ）
    const wrote = await p.evaluate(() => {
      __mv.newGame(); __mv.warp('A1_09'); const g = __mv.game;
      ['A1_02', 'A1_03', 'A1_04'].forEach((r) => g.st.visited.add(r));
      const e = g.ents.find((x) => x.kind === 'save'); g.interact(e); g.mode = 'play';
      return !!localStorage.getItem('tsumugi_save_v1');
    });
    const d = mut(await p.evaluate(() => JSON.parse(localStorage.getItem('tsumugi_save_v1'))));
    delete d.flags;
    await p.evaluate((d) => localStorage.setItem('tsumugi_save_v1', JSON.stringify(d)), d);
    await p.reload(); await sleep(400);
    await p.evaluate(() => __mv.continueGame({ opening: true })); await sleep(600);
    const s = await op(p);
    ok('古いセーブ: ' + name, wrote && JSON.stringify(s.flags.sort()) === JSON.stringify(want) && s.objective === obj && s.scene !== 's2', { flags: s.flags, obj: s.objective, scene: s.scene });
    await ctx.close();
  }
}

async function bossAndAfter(b) {
  console.log('--- S9 巣の主 → B1 撃破 → S10 縫い留め → S11 ヨリ / ほどく者の声 / 空の裂け目の段階 / エンディングの一段');
  const { ctx, p, errs } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  await p.evaluate(() => { __mv.resetSeen(); __mv.game.newGame({ opening: true }); __mv.op.setFlag('op.tear'); __mv.game.st.items.add('A02'); __mv.game.debugWarp('A1_17', 14, 14); });
  const s9 = await until(p, () => __mv.op.state().scene === 's9', 3000);
  ok('A1_17 で S9（ロック）', !!s9 && (await op(p)).locked);
  await sleep(1300); await shot(p, '11-s9-gnaw');
  await until(p, () => !__mv.op.state().locked, 4000);
  const f9 = await p.evaluate(() => ({ flags: __mv.flags(), boss: !!__mv.game.boss && __mv.game.enemies.includes(__mv.game.boss) }));
  ok('S9 の後 op.nest・ボスが戻る', f9.flags.includes('op.nest') && f9.boss, f9);
  await sleep(1200);
  await shot(p, '12-b1-fight-nestknot');
  // 撃破
  await p.evaluate(() => { const g = __mv.game; g.boss.die(g); });
  await sleep(600);
  const hold = await op(p);
  ok('撃破〜声の間は目的・裂け目を止める', hold.objective === '大鼠ハミカジリを追え ― 東へ' && hold.rift === 1, hold);
  // 取得: A01 の帯 → 消えたら S10
  await p.evaluate(() => { const g = __mv.game; const it = g.ents.find((e) => e.kind === 'item'); if (it) { g.player.b.x = it.x; g.player.b.y = it.y; } });
  await until(p, () => !!__mv.game.banner, 4000);
  const s10 = await until(p, () => { const s = __mv.op.state(); return s.captions.some((c) => c.id === 's10') && s; }, 8000);
  ok('取得の帯が消えた後に S10 の語り', !!s10, s10 && s10.captions.map((c) => c.lines.join('/')).join(' | '));
  await sleep(800); await shot(p, '13-s10-narr');
  const voice = await until(p, () => { const s = __mv.op.state(); return s.captions.find((c) => c.id === 'voiceB1'); }, 5000);
  ok('ほどく者の声「……ひとつ、締まったか」', !!voice && voice.lines[0] === '……ひとつ、締まったか', voice && voice.lines[0]);
  await sleep(300); await shot(p, '14-s10-voice');
  const after = await until(p, () => { const s = __mv.op.state(); return s.flags.includes('op.knot1') && s; }, 5000);
  ok('S10 の後 op.knot1・目的「芯へ ― 結び目 1/7」・裂け目段階 2', after && after.objective === '芯へ ― 結び目 1/7' && after.rift === 2, after && { o: after.objective, r: after.rift });
  // S11: 広場のヨリ
  await p.evaluate(() => { __mv.game.debugWarp('A1_04', 19, 14); }); await sleep(700);
  const yori = await p.evaluate(() => __mv.op.state().npcs);
  ok('B1 の後、ヨリは広場（A1_04）に', yori.some((n) => n.who === 'yori'), yori);
  await p.keyboard.press('ArrowUp'); await sleep(200);
  await p.keyboard.press('ArrowUp'); await sleep(200);
  const s11 = await until(p, () => __mv.op.state().captions.some((c) => c.id === 's11a' || c.id === 's11b'), 2000);
  await sleep(300); await shot(p, '15-s11-yori');
  ok('S11 ヨリの 2 行（↑）', !!s11);
  // 里の空・要の柱の後
  await p.evaluate(() => { __mv.game.debugWarp('A1_02', 40, 14); __mv.game.enemies = []; }); await sleep(700);
  const k = await p.evaluate(() => (__mv.op.view() || {}).kaname);
  ok('要の柱に結び目が戻る（restored）', k && k.state === 'restored', k);
  await shot(p, '16-kaname-restored');
  // 各ボスの声（B2）
  await p.evaluate(() => { __mv.game.debugWarp('A2_01'); }); await sleep(400);
  await p.evaluate(() => { const g = __mv.game; g.st.bosses.add('B2'); g.story.onBossKilled('B2'); });
  const v2 = await until(p, () => __mv.op.state().captions.find((c) => c.id === 'voiceB2'), 5000);
  ok('B2 撃破でほどく者の声（ボスごと）', v2 && v2.lines[0] === '水の結び目まで、縫うか', v2 && v2.lines[0]);
  await sleep(400); await shot(p, '17-voice-b2');
  // 裂け目の段階
  const stages = [];
  for (const n of [0, 2, 5, 7]) {
    stages.push(await p.evaluate((n) => { const g = __mv.game; g.story.hold = null; g.st.bosses = new Set(['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7'].slice(0, Math.max(1, n))); if (n === 0) g.st.bosses.delete('B1'); g.knotCount = () => n; return g.story.riftStage(); }, n));
  }
  ok('空の裂け目の段階（結び目 0→1、1〜2→2、3〜5→3、6〜7→4）', JSON.stringify(stages) === JSON.stringify([1, 2, 3, 4]), stages);
  await p.evaluate(() => { __mv.game.debugWarp('A1_02', 40, 14); __mv.game.enemies = []; }); await sleep(600);
  await shot(p, '18-rift-stage4');
  // エンディングの一段
  await p.evaluate(() => { const g = __mv.game; g.st.bosses.add('B8'); g.beginEnding(); });
  await sleep(1200);
  const e1 = await p.evaluate(() => ({ mode: __mv.game.mode, pre: __mv.op.state().endingPre }));
  ok('エンディングの前の一段（里の朝）', e1.mode === 'ending' && e1.pre && e1.pre.dur === 2.5, e1);
  await shot(p, '19-ending-village');
  await p.keyboard.press('Space'); await sleep(200);
  const e2 = await p.evaluate(() => ({ mode: __mv.game.mode, pre: __mv.op.state().endingPre, t: __mv.game.endingT }));
  ok('跳で一段を飛ばして既存のエンディングへ', e2.mode === 'ending' && !e2.pre, e2);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

async function classic(b) {
  console.log('--- #classic でも演出は進む');
  const { ctx, p, errs } = await page(b, { seed: {} }, '#classic');
  await p.keyboard.press('Space'); await sleep(300);
  await toS2(p);
  await sleep(1800); await shot(p, '20-classic-s2');
  await until(p, () => __mv.op.state().captions.some((c) => c.id === 's2b'), 6000);
  await sleep(300); await shot(p, '21-classic-say');
  const s = await until(p, () => { const s = __mv.op.state(); return !s.locked && s.objective && s; }, 8000);
  ok('#classic: S2 が最後まで進み目的が出る', !!s, s && s.objective);
  ok('#classic: ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

async function bot(b) {
  console.log('--- ボット: __mv.newGame() の既定は演出を飛ばす');
  const { ctx, p } = await page(b, { seed: {} });
  await p.evaluate(() => { __mv.newGame(); __mv.warp('A1_02', 20, 14); }); await sleep(400);
  const s = await p.evaluate(() => ({ ...__mv.op.state(), en: __mv.game.enemies.length }));
  ok('auto: ロックせず、敵はそのまま、一度見たを記録しない', !s.locked && s.en === 3 && s.seen.length === 0 && s.auto, s);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  try {
    for (const f of [pcKeyboard, equalEndStates, mouseAndPad, touch, oldSave, bossAndAfter, classic, bot]) {
      try { await f(b); } catch (e) { fails++; console.log('FAIL', f.name, 'threw', e && e.stack); }
    }
  } finally { await b.close(); }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
