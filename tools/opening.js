// 導入演出（docs/OPENING.md OP-1・OP-2）の回帰テスト。実際の page.keyboard / page.mouse / タッチ（CDP）/ 偽のゲームパッドで操作する。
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
  if (opts.seed !== undefined) await ctx.addInitScript((raw) => { const nav = performance.getEntriesByType('navigation')[0]; if (!(nav && nav.type === 'reload') && !sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.clear(); for (const [k, v] of Object.entries(raw)) localStorage.setItem(k, v); } }, opts.seed);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(URL + hash); await sleep(400);
  return { ctx, p, errs };
}
/** A1_02 の S2 の起点の手前（x15）に立たせて、人間と同じ導入（opening: true）で始める。
 *  TX-1: 送り待ちの文は押すまで進まない。adv（秒）を渡すと「送れるようになって adv 秒で送る人」（__mv.op.autoAdvance）、false で何も押さない */
async function toS2(p, { seen = false, adv = 0.3 } = {}) {
  await p.evaluate(({ seen, adv }) => { __mv.op.autoAdvance(adv); if (!seen) __mv.resetSeen(); __mv.game.newGame({ opening: true }); __mv.game.debugWarp('A1_02', 14, 14); }, { seen, adv });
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
/** 送れるようになる（印 ▼）たびに key を押して、id の文が出るまで進める */
async function sendTo(p, id, key = 'Space', ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await p.evaluate(() => ({ ids: __mv.op.state().captions.map((c) => c.id), wait: ((__mv.op.view() || {}).captions || []).some((c) => c.wait) }));
    if (s.ids.includes(id)) return true;
    if (s.wait) await p.keyboard.press(key);
    await sleep(120);
  }
  return false;
}
/** 送れるようになるたびに押して、ロックが解けるまで */
async function sendAll(p, press, ms = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await p.evaluate(() => ({ locked: __mv.op.state().locked, wait: ((__mv.op.view() || {}).captions || []).some((c) => c.wait) }));
    if (!s.locked) return true;
    if (s.wait) await press();
    await sleep(120);
  }
  return false;
}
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
  // TEXT §9: S0 は送り待ち（ロック）。押さなければ残り、送ると解除
  await sleep(3000);
  const s0w = await p.evaluate(() => ({ s: __mv.op.state(), v: ((__mv.op.view() || {}).captions || [])[0] }));
  ok('S0 は送り待ち（4 秒押さなくても出たまま・ロック・印 ▼）', s0w.s.locked && s0w.s.captions.some((c) => c.id === 's0') && s0w.v && s0w.v.wait, { locked: s0w.s.locked, wait: s0w.v && s0w.v.wait });
  await p.keyboard.press('Space'); await sleep(300);
  ok('Space で S0 を送ると解除', !(await op(p)).locked);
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
  // 飛ばし方の札（§14-3）: ロックの間ずっと右下に α0.6（キーボードはセット A・B とも Esc）
  const card = await p.evaluate(() => { const v = __mv.op.view() || {}; return { txt: v.skipText, k: v.skipHint }; });
  ok('PC: ロック中ずっと「Esc 2回で飛ばす」の札（α0.6）', card.txt === 'Esc 2回で飛ばす' && Math.abs(card.k - 0.4) < 1e-6, card);
  // ロック中の Esc 1 回は中断メニューを開かない
  await p.keyboard.press('Escape'); await sleep(100);
  const m = await p.evaluate(() => ({ mode: __mv.game.mode, arm: __mv.op.state().skipArmed, txt: (__mv.op.view() || {}).skipText }));
  ok('ロック中の Esc は中断を開かず「もう一度で飛ばす」', m.mode === 'play' && m.arm && m.txt === 'もう一度 Esc で飛ばす', m);
  await shot(p, '04-s2-skiphint');
  // 台詞をキーボード（Space）で送る（語り s2a は送るまで残る）
  await sendTo(p, 's2b');
  await sleep(300); await shot(p, '05-s2-yori-say');
  const s2b = (await op(p)).captions.find((c) => c.id === 's2b');
  ok('s2b は 2 行「要の結び目を、大鼠が！」「盗まれると、里がほどける」', s2b && s2b.lines.join('/') === '要の結び目を、大鼠が！/盗まれると、里がほどける', s2b && s2b.lines);
  await sleep(1900); // 札は 1 回目の Esc の「もう一度」が消えた後も出ている
  const card2 = await p.evaluate(() => { const s = __mv.op.state(), v = __mv.op.view() || {}; return { locked: s.locked, arm: s.skipArmed, txt: v.skipText, k: v.skipHint }; });
  ok('PC: 「もう一度」が消えた後も札が出ている', card2.locked && !card2.arm && card2.txt === 'Esc 2回で飛ばす' && Math.abs(card2.k - 0.4) < 1e-6, card2);
  await sendAll(p, () => p.keyboard.press('Space'));
  const done = await until(p, () => { const s = __mv.op.state(); return !s.locked && s.objective && s; }, 4000);
  const noCard = await p.evaluate(() => (__mv.op.view() || {}).skipText);
  ok('ロック解除で札が消える', !noCard, String(noCard));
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
  ok('↑ でヨリが「東じゃ。林の先の巣へ」（話しかけた吹き出し: TEXT §5.1）', talk.captions.some((c) => c.id === 's2d') && talk.talk === 's2d', talk.captions.map((c) => c.id).join(','));
  await sleep(5000);
  ok('話しかけた台詞は時間では消えない（5 秒）', (await op(p)).talk === 's2d');
  await p.keyboard.press('KeyW'); await sleep(200);
  ok('↑ で送ると閉じる（1 行の台詞）', !(await op(p)).talk);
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
  const full = await endState(p); // 送れるようになって 0.3 秒で送る人（TX-1: 自動では進まない）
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
  console.log('--- マウス（左クリック＝攻撃は送らない。TEXT §2.2: Space・W・Enter で送る）とゲームパッド（A で送り / Start 2 回で飛ばす）');
  const { ctx, p } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  await toS2(p, { adv: false });
  await until(p, () => __mv.op.state().captions.some((c) => c.id === 's2a'), 8000);
  const n0 = (await evs(p, 'captionAdvance')).length;
  for (let i = 0; i < 16; i++) { await p.mouse.click(480, 300); await sleep(250); }
  const m0 = await op(p);
  ok('マウスの左クリックの連打 4 秒では送らない', m0.locked && m0.captions.some((c) => c.id === 's2a') && (await evs(p, 'captionAdvance')).length === n0, m0.captions.map((c) => c.id));
  await sendAll(p, () => p.keyboard.press('Space'));
  const m = await op(p);
  ok('マウスの人は左手の Space で送って最後まで', !m.locked && m.objective, m.objective);
  const sw = await p.evaluate(() => __mv.game.player.attackT);
  ok('ロック中のクリックが攻撃にならない', !(sw > 0), String(sw));
  // ゲームパッド
  await p.evaluate(() => {
    const pad = { index: 0, id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad; navigator.getGamepads = () => [pad];
    window.__btn = (i, on) => { pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
  });
  const press = async (i) => { await p.evaluate((i) => __btn(i, true), i); await sleep(70); await p.evaluate((i) => __btn(i, false), i); await sleep(70); };
  await press(1); await sleep(200);
  await toS2(p, { adv: false });
  await until(p, () => __mv.op.state().captions.some((c) => c.id === 's2a'), 8000);
  const padCard = await p.evaluate(() => (__mv.op.view() || {}).skipText);
  ok('パッド: ロック中ずっと「Start 2回で飛ばす」の札', padCard === 'Start 2回で飛ばす', String(padCard));
  await sendAll(p, () => press(0));
  const g1 = await op(p);
  ok('ゲームパッド A で台詞を送って最後まで', !g1.locked && g1.objective, g1.objective);
  await toS2(p, { adv: false }); await sleep(300);
  await press(9); await sleep(100);
  const arm = await p.evaluate(() => ({ s: __mv.op.state(), txt: (__mv.op.view() || {}).skipText, mode: __mv.game.mode }));
  ok('Start 1 回: 中断を開かず「もう一度 Start で飛ばす」', arm.mode === 'play' && arm.s.skipArmed && arm.txt === 'もう一度 Start で飛ばす', arm.txt);
  await press(9); await sleep(150);
  const g2 = await op(p);
  ok('Start 2 回で飛ばす', !g2.locked && g2.objective, g2.objective);
  await ctx.close();
}

async function touch(b) {
  console.log('--- タッチ: 画面のタップで送り（スティック・ボタンの範囲は除く: TEXT §2.2）/ 「飛ばす ▸▸」札 1 タップ');
  const { ctx, p, errs } = await page(b, { ...devices['iPhone 13 landscape'], seed: {} });
  const cdp = await ctx.newCDPSession(p);
  const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await sleep(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const v = await p.evaluate(() => ({ ...__mv.view }));
  await tap(v.W / 2, v.H / 2); await sleep(1900); // 画面に触れて開く
  await p.evaluate(() => { __mv.resetSeen(); });
  await toS2(p, { seen: false, adv: false });
  await until(p, () => __mv.op.state().captions.some((c) => c.id === 's2a'), 8000);
  await sleep(1500);
  const tagShown = await p.evaluate(() => !!(__mv.op.view() || {}).skipTag);
  const tCard = await p.evaluate(() => (__mv.op.view() || {}).skipText);
  ok('タッチのロック中は「飛ばす ▸▸」札（PC の札は出さない）', tagShown && !tCard, String(tCard));
  await shot(p, '09-touch-skiptag');
  const nA = (await evs(p, 'captionAdvance')).length;
  for (let i = 0; i < 6; i++) { await tap(v.W * 0.2, v.H * 0.75); await sleep(250); }
  ok('スティックの範囲のタップでは送らない', (await evs(p, 'captionAdvance')).length === nA && (await op(p)).captions.some((c) => c.id === 's2a'));
  await sendAll(p, () => tap(v.W * 0.6, v.H * 0.3));
  const a = await op(p);
  ok('画面のタップで台詞を送って最後まで', !a.locked && a.objective, a.objective);
  await toS2(p, { seen: false, adv: false }); await sleep(500);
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
      const e = g.ents.find((x) => x.kind === 'save'); g.interact(e); g.mode = 'title'; // 以後ゲームが書き直さないように止める
      return !!localStorage.getItem('tsumugi_save_v1');
    });
    const d = mut(await p.evaluate(() => JSON.parse(localStorage.getItem('tsumugi_save_v1'))));
    delete d.flags;
    await p.evaluate((d) => localStorage.setItem('tsumugi_save_v1', JSON.stringify(d)), d);
    await p.reload(); await until(p, () => typeof __mv === 'object' && __mv.game.mode === 'title', 5000); await sleep(200);
    const saved = await p.evaluate(() => { const x = JSON.parse(localStorage.getItem('tsumugi_save_v1') || 'null'); return x && { flags: x.flags, visited: (x.visited || []).length, room: x.saveRoom }; });
    await p.evaluate(() => __mv.continueGame({ opening: true })); await sleep(600);
    const s = await op(p);
    if (!(JSON.stringify(s.flags.sort()) === JSON.stringify(want))) console.log('  diag', JSON.stringify({ saved, state: s }));
    ok('古いセーブ: ' + name, wrote && JSON.stringify(s.flags.sort()) === JSON.stringify(want) && s.objective === obj && s.scene !== 's2', { flags: s.flags, obj: s.objective, scene: s.scene });
    await ctx.close();
  }
}

async function bossAndAfter(b) {
  console.log('--- S9 巣の主 → B1 撃破 → S10 縫い留め → S11 ヨリ / ほどく者の声 / 空の裂け目の段階 / エンディングの一段');
  const { ctx, p, errs } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  await p.evaluate(() => { __mv.op.autoAdvance(1.0); __mv.resetSeen(); __mv.game.newGame({ opening: true }); __mv.op.setFlag('op.tear'); __mv.game.st.items.add('A02'); __mv.game.debugWarp('A1_17', 14, 14); });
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
  const s10l = s10 && s10.captions.find((c) => c.id === 's10');
  ok('取得の帯が消えた後に S10 の語り「…されど結び目は、あと六つ。」（§14-2）', s10l && s10l.lines[1] === 'されど結び目は、あと六つ。', s10 && s10.captions.map((c) => c.lines.join('/')).join(' | '));
  await sleep(800); await shot(p, '13-s10-narr');
  const voice = await until(p, () => { const s = __mv.op.state(); return s.captions.find((c) => c.id === 'voiceB1'); }, 5000);
  ok('ほどく者の声「……ひとつ、締まったか」', !!voice && voice.lines[0] === '……ひとつ、締まったか', voice && voice.lines[0]);
  await sleep(300); await shot(p, '14-s10-voice');
  const after = await until(p, () => { const s = __mv.op.state(); return s.flags.includes('op.knot1') && s; }, 5000);
  ok('S10 の後 op.knot1・目的「芯へ ― 結び目 1/7」・裂け目段階 2', after && after.objective === '芯へ ― 結び目 1/7' && after.rift === 2, after && { o: after.objective, r: after.rift });
  // S11: 広場のヨリ
  await p.evaluate(() => { __mv.game.debugWarp('A1_04', 2, 14); }); await sleep(700);
  const yori = await p.evaluate(() => __mv.op.state().npcs);
  ok('B1 の後、ヨリは広場（A1_04）に', yori.some((n) => n.who === 'yori'), yori);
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
  // STORY ST-1 §5.2: ボスごとの声は k ごとの声に置き換わった（守り手の礼 → 結び目の記憶 → ほどく者の声）。B2 が 2 体目なら k2
  const v2 = await until(p, () => __mv.op.state().captions.find((c) => c.id === 'voice2'), 10000);
  ok('B2 撃破（k2）でほどく者の声（STORY §5.2 の k ごと）', v2 && v2.lines[0] === '端の布が、まだ逆らうか', v2 && v2.lines[0]);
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
  // STORY ST-1 §8: 一段は 3 枚（3.0 / 2.5 / 2.5 秒）に置き換わった。跳で 1 枚ずつ送る（tools/story.js で詳しく見る）
  ok('エンディングの前の 3 枚（STORY §8。TEXT §2.6: 絵の尺 3.0/2.5/2.5）', e1.mode === 'ending' && e1.pre && e1.pre.dur === 8, e1);
  await p.evaluate(() => __mv.op.autoAdvance(false));
  for (let i = 0; i < 60 && (await op(p)).endingPre; i++) { if (await p.evaluate(() => { const e = __mv.game.story.endingLines(); return e && e.wait >= 0; })) await p.keyboard.press('Space'); await sleep(120); }
  const e2 = await p.evaluate(() => ({ mode: __mv.game.mode, pre: __mv.op.state().endingPre, t: __mv.game.endingT }));
  ok('跳で 3 枚を送って既存のエンディングへ', e2.mode === 'ending' && !e2.pre, e2);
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

/** S2 を見て、1 フレームごとに文の帯・うなずき・終わりを記録する（シーン時刻） */
const recordS2 = (p) => p.evaluate(() => new Promise((res) => {
  const out = { caps: {}, nod: null, nodCap: null, dur: null };
  const f = () => {
    const S = __mv.game.story, sc = S.scene;
    if (!sc || sc.id !== 's2') { const e = __mv.events.filter((e) => e.type === 'cutsceneEnd' && e.id === 's2').pop(); out.dur = e && e.dur; out.end = e; res(out); return; }
    for (const c of S.caps) {
      if (c.gone >= 0) continue;
      const r = out.caps[c.id] || (out.caps[c.id] = { first: +(sc.t - c.t).toFixed(3), full: null, last: 0, n: c.lines.join('').length, lines: c.lines });
      if (c.full && r.full === null) r.full = sc.t; r.last = sc.t;
    }
    const nod = S.sv.tsumugi && S.sv.tsumugi.nod;
    if (nod > 0 && out.nod === null) { out.nod = sc.t; out.nodCap = S.caps.filter((c) => c.kind === 'say' && c.gone < 0).map((c) => c.id); }
    requestAnimationFrame(f);
  };
  f();
}));

async function sayTiming(b) {
  console.log('--- TEXT §2.1: S2 の時刻表（絵は文と並んで進み、次の文のステップで送りを待つ）・演出の尺（lock − wait）');
  const { ctx, p, errs } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  await toS2(p, { adv: 1.0 }); // 送れるようになって 1 秒で送る人
  const r = await recordS2(p);
  const a2 = r.caps.s2a, b2 = r.caps.s2b, c2 = r.caps.s2c;
  ok('s2a は送るまで出ている（全文＋0.5＋1.0 秒以上）', a2 && a2.last - a2.full >= 1.45, a2 && { full: a2.full, last: a2.last });
  ok('s2b は s2a を送った後、絵の 3.6 秒のステップで出る（送りが早ければ 3.6 秒、遅ければ送ったフレーム）', a2 && b2 && Math.abs(b2.first - Math.max(3.6, a2.last)) < 0.08, b2 && { a2last: a2.last, b2first: b2.first });
  ok('s2b・s2c は全文＋1.5 秒まで出ている（23 字）', b2 && c2 && b2.n === 23 && c2.n === 23 && b2.last - b2.full >= 1.45 && c2.last - c2.full >= 1.45, { b: b2 && +(b2.last - b2.full).toFixed(2), c: c2 && +(c2.last - c2.full).toFixed(2) });
  ok('うなずきは s2c を送った後', r.nod !== null && c2 && r.nod >= c2.last - 0.02, { nod: r.nod, c2last: c2 && c2.last });
  const show = r.end && +(r.end.lock - r.end.wait).toFixed(2);
  ok('S2 の演出の尺（lock − wait）≤ 4.5 秒（TEXT §11 T12）', show !== undefined && show <= 4.5, r.end);
  // S9 と合わせた演出の尺 ≤ 12 秒
  await p.evaluate(() => { const g = __mv.game; g.newGame({ opening: true }); __mv.op.setFlag('op.tear'); g.st.items.add('A02'); g.debugWarp('A1_17', 14, 14); });
  await until(p, () => __mv.op.state().scene === 's9', 3000);
  await until(p, () => !__mv.op.state().locked, 5000);
  const s9 = (await evs(p, 'cutsceneEnd')).filter((e) => e.id === 's9').pop();
  ok('初回の演出の尺 S2＋S9 ≤ 12 秒', s9 && show + (s9.lock - s9.wait) <= 12.0, s9 && `${show} + ${s9.lock - s9.wait}`);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

async function advanceRules(b) {
  console.log('--- TEXT §2.3: 送りの規則（① 1 字目から 0.2 秒後で全部出す ② 全文から 0.5 秒後に次へ / 押しっぱなし・ロック開始時に押していた入力は数えない / 自動で進まない）');
  const { ctx, p } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  const cap = () => p.evaluate(() => { const c = __mv.game.story.waitCap; return c && { id: c.id, t: c.t, full: c.full, fullT: c.fullT }; });
  const capT = (id, t) => until(p, ({ id, t }) => { const c = __mv.game.story.waitCap; return c && c.id === id && c.t >= t && { id: c.id, t: c.t }; }, 8000, { id, t });
  await toS2(p, { adv: false });
  // 絵の部分の送りは効かない
  await sleep(1000); await p.keyboard.press('Space'); await sleep(100);
  const pic = await op(p);
  ok('絵の部分の送りは効かない（ロックのまま、台詞なし）', pic.locked && !pic.captions.some((c) => c.kind === 'say'), pic.captions.map((c) => c.id));
  // 30 秒何も押さない: s2a が出たまま（自動で進まない）
  await capT('s2a', 0.05);
  await sleep(8000);
  const idle = await op(p);
  ok('何も押さなければ s2a が出たまま（8 秒、waiting）', idle.locked && idle.captions.some((c) => c.id === 's2a') && idle.waiting, { caps: idle.captions.map((c) => c.id), waiting: idle.waiting, waitT: idle.waitT });
  await p.keyboard.press('Space'); await sleep(60);
  ok('s2a を送ると s2b', (await cap()).id === 's2b');
  await capT('s2b', 0.25);
  await p.keyboard.press('Space'); await sleep(40);
  const a1 = await cap();
  ok('① 1 字ずつ出ている間（0.2 秒より後）の送り → 全部出す（同じ台詞のまま）', a1 && a1.id === 's2b' && a1.full, a1);
  await p.keyboard.press('Space'); await sleep(40);
  const a2 = await cap();
  ok('② は全文から 0.5 秒たつまで受け付けない', a2 && a2.id === 's2b', a2);
  await until(p, () => { const c = __mv.game.story.waitCap; return c && c.full && c.t - c.fullT >= 0.52; }, 3000);
  await p.keyboard.press('KeyX'); await sleep(60);
  ok('攻撃（X）は送らない', (await cap()).id === 's2b');
  await p.keyboard.press('Space');
  const a3 = await until(p, () => { const c = __mv.game.story.waitCap; return c && c.id === 's2c' && { id: c.id, t: c.t, full: c.full }; }, 1000);
  ok('② 全文から 0.5 秒以降の送り → 次の台詞', a3 && a3.t < 0.2, a3);
  const ev = (await evs(p, 'captionAdvance')).filter((e) => e.id === 's2b').pop();
  ok('計測: captionAdvance { id, input, tFull, tPress }（tPress − tFull ≥ 0.5）', ev && ev.input === 'jump' && ev.tPress - ev.tFull >= 0.5, ev);
  await capT('s2c', 0.25); await p.keyboard.press('Enter'); await sleep(40);
  await until(p, () => { const c = __mv.game.story.waitCap; return c && c.full && c.t - c.fullT >= 0.52; }, 3000);
  await p.keyboard.press('Enter'); await sleep(60);
  const nod = await p.evaluate(() => { const S = __mv.game.story; return { locked: S.locked, nod: S.sv.tsumugi && S.sv.tsumugi.nod }; });
  ok('Enter で送れる・最後の台詞の ② → うなずき → 0.4 秒で解除', nod.locked && nod.nod > 0, nod);
  await until(p, () => !__mv.op.state().locked, 2000);
  ok('解除', !(await op(p)).locked);
  // 押しっぱなし: 跳を押したまま S2 に入ると、離すまで送らない
  await p.evaluate(() => { __mv.op.autoAdvance(false); __mv.resetSeen(); __mv.game.newGame({ opening: true }); __mv.game.debugWarp('A1_02', 14, 14); });
  await sleep(500);
  await p.keyboard.down('Space');
  await p.evaluate(() => { const pl = __mv.game.player; pl.b.x = 16.5 * 16 - pl.b.w / 2; });
  await until(p, () => __mv.op.state().scene === 's2', 3000);
  const n0 = (await evs(p, 'captionAdvance')).length;
  await sleep(6000);
  const h = await op(p);
  ok('押しっぱなしは数えない（6 秒たっても s2a のまま）', h.locked && h.captions.some((c) => c.id === 's2a') && (await evs(p, 'captionAdvance')).length === n0, h.captions.map((c) => c.id));
  await p.keyboard.up('Space'); await sleep(100);
  await p.keyboard.press('Space'); await sleep(100);
  ok('離してから押せば送る', (await cap()).id === 's2b');
  await ctx.close();
}

async function voiceAcross(b) {
  console.log('--- TEXT §TX-2.1: S10 は報酬を拾った瞬間にボス部屋の中で（取得帯が 1 枚目）。撃破直後に部屋を出たら三段は流さず、帳に「読まずに出た」');
  const { ctx, p, errs } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  await p.evaluate(() => { __mv.op.autoAdvance(0.3); __mv.resetSeen(); __mv.game.newGame({ opening: true }); __mv.op.setFlag('op.tear'); __mv.game.st.items.add('A02'); __mv.game.debugWarp('A1_17', 14, 14); });
  await until(p, () => __mv.op.state().scene === 's9', 3000);
  await until(p, () => !__mv.op.state().locked, 6000);
  await p.evaluate(() => { const g = __mv.game; g.boss.die(g); }); await sleep(600);
  await p.evaluate(() => { const g = __mv.game; const it = g.ents.find((e) => e.kind === 'item'); if (it) { g.player.b.x = it.x; g.player.b.y = it.y; } });
  const st = await until(p, () => { const s = __mv.op.state(); return s.scene === 's10' && s; }, 3000);
  ok('拾ったフレームで S10（ロック・取得帯が 1 枚目の送り待ち・キューに積まない）', st && st.locked && st.banner && st.banner.id === 'A01' && !st.queued.some((q) => /^banner:/.test(q)), st && { scene: st.scene, banner: st.banner && st.banner.id, q: st.queued });
  const v = await until(p, () => { const s = __mv.op.state(); return s.captions.find((c) => c.id === 'voiceB1') && s; }, 15000);
  const room = await p.evaluate(() => __mv.game.room.def.id);
  ok('S10 の声「……ひとつ、締まったか」はボス部屋（A1_17）で出る', !!v && room === 'A1_17', { room, caps: v && v.captions.map((c) => c.id) });
  await sleep(200); await shot(p, '22-s10-voice-next-room');
  await until(p, () => !__mv.op.state().locked, 6000);
  const st2 = await op(p);
  ok('S10 の後 op.knot1・目的 1/7', st2.flags.includes('op.knot1') && st2.objective === '芯へ ― 結び目 1/7', { f: st2.flags, o: st2.objective });
  const lesson = await p.evaluate(() => __mv.game.lesson && __mv.game.lesson.key);
  ok('手ほどきの短冊は取得帯を送った後に（A01）', lesson === 'tut:A01', lesson);
  // 他のボス（B2）: 撃破直後に部屋を出たら、三段は次の部屋で始めない
  await p.evaluate(() => { __mv.game.debugWarp('A2_01'); }); await sleep(400);
  const n0 = await p.evaluate(() => __mv.events.length);
  await p.evaluate(() => { const g = __mv.game; g.st.bosses.add('B2'); g.story.onBossKilled('B2'); g.debugWarp('A1_04', 25, 14); });
  await sleep(2500);
  const ev = await p.evaluate((n0) => __mv.events.slice(n0).filter((e) => e.type === 'cutsceneStart' || e.type === 'postLeft'), n0);
  const log = await p.evaluate(() => __mv.op.log().slice(0, 6).map((e) => e.id + ':' + (e.mark || '')));
  const s3 = await op(p);
  ok('B2: 撃破直後に部屋を出たら三段は流さない（postLeft）・帳に「読まずに出た」・目的 2/7', !ev.some((e) => e.type === 'cutsceneStart') && ev.some((e) => e.type === 'postLeft') && ['guardB2:left', 'memory2:left', 'voice2:left'].every((x) => log.includes(x)) && s3.objective === '芯へ ― 結び目 2/7', { ev, log, o: s3.objective });
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

async function s11NoE1(b) {
  console.log('--- OP-2 §14-4: S11 のヨリは A1_04 の E1 の巡回から 4 タイル以上離れ、会話中に E1 に触れない');
  const { ctx, p } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  await p.evaluate(() => { const g = __mv.game; g.newGame({ opening: true }); ['op.tear', 'op.nest', 'op.knot1'].forEach((f) => __mv.op.setFlag(f)); g.st.bosses.add('B1'); g.st.items.add('A01'); g.debugWarp('A1_04', 2, 14); });
  await sleep(600);
  // E1 を 10 倍速で巡回させて範囲を実測し、左端に来たところで等速に戻して話しかける
  const range = await p.evaluate(() => new Promise((res) => {
    const g = __mv.game; let mn = 1e9, mx = -1e9; const t0 = performance.now(); __mv.setSpeed(10);
    const f = () => { g.st.hp = g.st.maxHp; const e = g.enemies.find((e) => e.kind === 'E1'); if (e) { mn = Math.min(mn, e.b.x); mx = Math.max(mx, e.b.x + e.b.w); }
      if (performance.now() - t0 > 9000 && e && e.b.x < 12 * 16) { __mv.setSpeed(1); res({ mn: mn / 16, mx: mx / 16 }); } else requestAnimationFrame(f); };
    f();
  }));
  const yx = await p.evaluate(() => { const n = __mv.op.state().npcs.find((n) => n.who === 'yori'); return n && n.x / 16; });
  ok('ヨリの x は E1 の実測の巡回範囲の左端から 4 タイル以上', yx !== undefined && range.mn - yx >= 4, { yori: yx, e1: range });
  const hp0 = await p.evaluate(() => __mv.game.st.hp);
  await p.keyboard.press('ArrowUp');
  // 話しかけた台詞は ↑ で送る（TEXT §5.1）: 1.5 秒ごとに ↑
  const pressing = (async () => { for (let i = 0; i < 4; i++) { await sleep(1500); await p.keyboard.press('ArrowUp'); } })();
  const r = await p.evaluate(() => new Promise((res) => {
    const g = __mv.game, pl = g.player.b; let touch = 0, was = false, said = new Set(); const t0 = performance.now();
    const f = () => { const s = __mv.op.state(); s.captions.forEach((c) => said.add(c.id));
      const hit = g.enemies.some((e) => e.kind === 'E1' && e.b.x < pl.x + pl.w && pl.x < e.b.x + e.b.w && e.b.y < pl.y + pl.h && pl.y < e.b.y + e.b.h);
      if (hit && !was) touch++; was = hit;
      const talking = s.captions.some((c) => c.id === 's11a' || c.id === 's11b');
      if (performance.now() - t0 > 1000 && !talking || performance.now() - t0 > 12000) res({ touch, said: [...said], hp: g.st.hp }); else requestAnimationFrame(f); };
    f();
  }));
  await pressing;
  ok('S11 の会話（2 行）中に E1 に触れた回数 0', r.said.includes('s11a') && r.said.includes('s11b') && r.touch === 0 && r.hp === hp0, r);
  await ctx.close();
}

async function mobileYori(b) {
  console.log('--- OP-2 §14-5: スマホ S2 のヨリの体と s2b/s2c の短冊が左スティックの輪に重ならない');
  const CONFIGS = [
    { name: 'se', viewport: { width: 667, height: 375 }, dpr: 2, ua: devices['iPhone SE'].userAgent, safe: [0, 0, 0] },
    { name: 'ip13', viewport: { width: 844, height: 390 }, dpr: 3, ua: devices['iPhone 13'].userAgent, safe: [47, 47, 21] },
  ];
  for (const C of CONFIGS) {
    const ctx = await b.newContext({ viewport: C.viewport, deviceScaleFactor: C.dpr, isMobile: true, hasTouch: true, userAgent: C.ua });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.addInitScript((s) => { const nav = performance.getEntriesByType('navigation')[0]; if (!(nav && nav.type === 'reload') && !sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.clear(); } localStorage.setItem('tsumugi_touch_v1', JSON.stringify({ version: 1, tutorialDone: true, iosHint: true })); const set = () => { const r = document.documentElement.style; r.setProperty('--sim-safe-l', s[0] + 'px'); r.setProperty('--sim-safe-r', s[1] + 'px'); r.setProperty('--sim-safe-b', s[2] + 'px'); }; document.addEventListener('DOMContentLoaded', set); }, C.safe);
    await p.goto(URL); await sleep(400);
    await p.evaluate(() => window.dispatchEvent(new Event('resize'))); await sleep(100);
    const cdp = await ctx.newCDPSession(p);
    const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await sleep(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const v = await p.evaluate(() => ({ ...__mv.view }));
    await tap(v.W / 2, v.H / 2); await sleep(1900);
    await toS2(p);
    // s2b の 1 字目から解除まで毎フレーム: スティックの輪（MOBILE §2.2 の既定の位置・半径）と、止まったヨリの体・台詞の短冊
    const r = await p.evaluate(() => new Promise((res) => {
      const V = __mv.view, s = Math.max(0.9, Math.min(1.25, V.H / 375));
      const ring = { x: (V.safeL + 100 * s - V.x) / V.css, y: (V.H - V.safeB - 100 * s - V.y) / V.css, R: 56 * s / V.css };
      const hitC = (q) => { const cx = Math.max(q.x, Math.min(ring.x, q.x + q.w)), cy = Math.max(q.y, Math.min(ring.y, q.y + q.h)); return Math.hypot(cx - ring.x, cy - ring.y) < ring.R; };
      const out = { ring, frames: 0, bodyHits: 0, capHits: 0, stopX: null, worst: null };
      const f = () => {
        const g = __mv.game, S = g.story, st = __mv.op.state();
        if (!st.locked) { out.end = st.npcs.find((n) => n.who === 'yori'); res(out); return; }
        if (S.caps.some((c) => c.kind === 'say')) {
          out.frames++;
          const y = ((__mv.op.view() || {}).npcs || []).find((n) => n.who === 'yori');
          if (y && y.pose !== 'hurry') { out.stopX = y.x; const body = { x: y.x - g.cam.x - 8, y: y.yFeet - 31 - g.cam.y, w: 16, h: 31 }; if (hitC(body)) out.bodyHits++; }
          for (const c of __mvArt.op.captionRects()) if (c.kind === 'say') { const q = { x: c.x, y: c.y - 7, w: c.w, h: c.h + 7 }; if (hitC(q)) { out.capHits++; out.worst = q; } }
        }
        requestAnimationFrame(f);
      };
      f();
    }));
    ok(`${C.name}: S2 のヨリの体・短冊が左スティックの輪に重ならない`, r.frames > 100 && r.bodyHits === 0 && r.capHits === 0, { frames: r.frames, body: r.bodyHits, cap: r.capHits, worst: r.worst, stopX: r.stopX, ring: { x: +r.ring.x.toFixed(1), y: +r.ring.y.toFixed(1), R: +r.ring.R.toFixed(1) } });
    // 見た場合と飛ばした場合でヨリの位置が同じ（W1）
    await toS2(p); await sleep(300);
    const tag = await p.evaluate(() => { const v = __mv.view, r = __mv.op.tagRect(); return { x: v.x + (r.x + r.w / 2) * v.css, y: v.y + (r.y + r.h / 2) * v.css }; });
    await tap(tag.x, tag.y); await sleep(200);
    const sk = await op(p);
    const ys = sk.npcs.find((n) => n.who === 'yori');
    ok(`${C.name}: ヨリの終わりの位置が見た場合と飛ばした場合で同じ`, !sk.locked && r.end && ys && r.end.x === ys.x, { watched: r.end && r.end.x, skipped: ys && ys.x });
    await toS2(p);
    await until(p, () => __mv.game.story.caps.some((c) => c.id === 's2c' && c.full), 12000);
    await shot(p, `23-${C.name}-s2-yori-stick`);
    ok(`${C.name}: ページエラーなし`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
}

async function mobileHoshite(b) {
  console.log('--- OP-2 §14-6: スマホで A1_02 の干し手が主要な立ち位置から針・跳などのボタン域・スティックの輪に入らない');
  const CONFIGS = [
    { name: 'ip13', viewport: { width: 844, height: 390 }, dpr: 3, ua: devices['iPhone 13'].userAgent, safe: [47, 47, 21] },
    { name: '667x375', viewport: { width: 667, height: 375 }, dpr: 2, ua: devices['iPhone SE'].userAgent, safe: [0, 0, 0] },
    { name: '640x360', viewport: { width: 640, height: 360 }, dpr: 3, ua: devices['Pixel 5'].userAgent, safe: [0, 0, 0] },
  ];
  for (const C of CONFIGS) {
    const ctx = await b.newContext({ viewport: C.viewport, deviceScaleFactor: C.dpr, isMobile: true, hasTouch: true, userAgent: C.ua });
    const p = await ctx.newPage();
    await p.addInitScript((s) => { localStorage.setItem('tsumugi_touch_v1', JSON.stringify({ version: 1, tutorialDone: true, iosHint: true })); const set = () => { const r = document.documentElement.style; r.setProperty('--sim-safe-l', s[0] + 'px'); r.setProperty('--sim-safe-r', s[1] + 'px'); r.setProperty('--sim-safe-b', s[2] + 'px'); }; document.addEventListener('DOMContentLoaded', set); }, C.safe);
    await p.goto(URL); await sleep(400);
    await p.evaluate(() => window.dispatchEvent(new Event('resize'))); await sleep(100);
    const cdp = await ctx.newCDPSession(p);
    const v = await p.evaluate(() => ({ ...__mv.view }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: v.W / 2, y: v.H / 2, id: 1 }] }); await sleep(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(1900);
    const bad = [];
    // 主要な立ち位置: 入口・S2 の起点の手前と起点・S2 の後に立つ所・塚の上（x19〜24。アーティストの報告の範囲）。S2 の前（pre）と後（chase）の両方
    for (const tear of [false, true]) for (const tx of [2, 8, 12, 15, 16.5, 19, 20, 21, 22, 23, 24]) {
      if (!tear && tx >= 16) continue; // S2 の前は x16 で S2 が始まる
      const r = await p.evaluate(({ tx, tear }) => {
        const g = __mv.game; g.newGame({ opening: false }); if (tear) __mv.op.setFlag('op.tear'); g.debugWarp('A1_02', Math.floor(tx), 11); g.enemies = [];
        const pl = g.player; pl.b.x = tx * 16 - pl.b.w / 2; return true;
      }, { tx, tear });
      await sleep(450);
      const m = await p.evaluate(() => {
        const g = __mv.game, V = __mv.view, s = Math.max(0.9, Math.min(1.25, V.H / 375));
        const L = (cx, cy, r) => ({ x: (cx - V.x) / V.css, y: (cy - V.y) / V.css, R: r / V.css });
        const circ = [[64, 60, 38], [150, 48, 32], [60, 214, 24]].map(([dx, dy, r]) => L(V.W - V.safeR - dx * s, V.H - V.safeB - dy * s, r * s));
        if (g.st.has('A02')) circ.push(L(V.W - V.safeR - 84 * s, V.H - V.safeB - 140 * s, 30 * s));
        circ.push(L(V.safeL + 100 * s, V.H - V.safeB - 100 * s, 56 * s)); // 左スティックの輪
        const h = ((__mv.op.view() || {}).npcs || []).find((n) => n.who === 'hoshite');
        if (!h) return { none: true };
        const q = { x: h.x - g.cam.x - 9, y: h.yFeet - 24 - g.cam.y, w: 18, h: 24 };
        const hits = circ.filter((c) => { const cx = Math.max(q.x, Math.min(c.x, q.x + q.w)), cy = Math.max(q.y, Math.min(c.y, q.y + q.h)); return Math.hypot(cx - c.x, cy - c.y) < c.R; }).length;
        return { hits, sx: Math.round(q.x), pl: +(g.player.cx / 16).toFixed(1) };
      });
      if (m.none || m.hits) bad.push({ tx, tear, ...m });
    }
    await shot(p, `24-${C.name}-hoshite`);
    ok(`${C.name}: 干し手がボタン域・スティックの輪に入らない（主要な立ち位置 11 か所 × S2 前後）`, bad.length === 0, bad);
    await ctx.close();
  }
}

(async () => {
  const b = await chromium.launch();
  try {
    for (const f of [pcKeyboard, sayTiming, advanceRules, equalEndStates, mouseAndPad, touch, mobileYori, mobileHoshite, oldSave, bossAndAfter, voiceAcross, s11NoE1, classic, bot]) {
      try { await f(b); } catch (e) { fails++; console.log('FAIL', f.name, 'threw', e && e.stack); }
    }
  } finally { await b.close(); }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
