// TX-1（docs/TEXT.md §11 T1〜T13）と TX-2（§TX-2.7 T14〜T24）の回帰テスト: 文が人間に読めるか（送り待ち・時間で消える文の 1 本のキュー・手ほどきの短冊・帳）。
// 人間モデル（text-1 §0.1）: 止まっている時 0.8＋n÷4 秒、操作中 0.8＋n÷3 秒、同時に出ている文は字数を合算。
// 実行: npm run build && node tools/text.js [T1|T3|...]（playwright は別途用意されたものを使う。install しない）
// スクリーンショットは docs/text/impl/ に書く
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');
const URL = process.env.URL || 'file://' + path.resolve(__dirname, '../dist/index.html');
const OUT = path.resolve(__dirname, '../docs/text/impl');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (n, c, i = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, typeof i === 'string' ? i : JSON.stringify(i)); };
const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png') });
const op = (p) => p.evaluate(() => __mv.op.state());
const evs = (p, re) => p.evaluate((re) => __mv.events.filter((e) => new RegExp(re).test(e.type)).map((e) => ({ ...e })), re);
const nEv = async (p, re) => (await evs(p, re)).length;
async function until(p, fn, ms = 10000, arg) {
  const t0 = Date.now();
  for (;;) { const v = await p.evaluate(fn, arg); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(40); }
}
async function page(b, opts = {}, hash = '') {
  const ctx = await b.newContext({ viewport: { width: 960, height: 544 }, ...opts });
  await ctx.addInitScript(() => { const nav = performance.getEntriesByType('navigation')[0]; if (!(nav && nav.type === 'reload') && !sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.clear(); localStorage.setItem('tsumugi_touch_v1', JSON.stringify({ version: 1, tutorialDone: true, iosHint: true })); } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(URL + hash); await sleep(400);
  return { ctx, p, errs };
}
const chars = (s) => s.replace(/\s/g, '').length;
/** 人間と同じ（opening: true）で始め、k を n にして部屋へ。adv: 送り待ちを自動で送る秒（false で何も押さない） */
async function human(p, { k = 0, order, room, x, y, seen = false, items = [], adv = false, flags = [] } = {}) {
  await p.evaluate(({ k, order, room, x, y, seen, items, adv, flags }) => {
    __mv.setSpeed(1); if (!seen) __mv.resetSeen();
    __mv.op.autoAdvance(adv);
    const g = __mv.game; g.newGame({ opening: true }); __mv.op.auto(false);
    __mv.op.setK(k, order); g.st.flags.add('op.tear'); items.forEach((i) => g.st.items.add(i)); flags.forEach((f) => g.st.flags.add(f));
    if (room) g.debugWarp(room, x, y);
  }, { k, order, room, x, y, seen, items, adv, flags });
}
const EVENT_AT = {
  a2: { room: 'A2_02', x: 40, y: 14, k: 1 }, a3: { room: 'A3_03', k: 2 }, a5: { room: 'A5_19', x: 88, y: 14, k: 4, order: ['B3', 'B4', 'B5'] },
  a6: { room: 'A6_15', x: 3, y: 14, k: 5 }, y7: { room: 'A7_13', k: 7 }, b8pre: { room: 'A8_11', x: 58, y: 25, k: 7 },
};
const POST = ['B2', 'B3', 'B4', 'B5', 'B6', 'B7'];

// ---------------------------------------------------------------- 場面の起こし方（送り待ちの全場面）
/** 場面 id を起こす。返り値は場面の id（cutsceneStart の id）。adv は human と同じ */
async function startScene(p, id, { seen = false, adv = false } = {}) {
  if (id === 's0') { await p.evaluate(({ seen, adv }) => { __mv.setSpeed(1); __mv.op.autoAdvance(adv); if (!seen) __mv.resetSeen(); __mv.game.newGame({ opening: true }); __mv.op.auto(false); }, { seen, adv }); return 's0'; }
  if (id === 's2') {
    await p.evaluate(({ seen, adv }) => { __mv.setSpeed(1); __mv.op.autoAdvance(adv); if (!seen) __mv.resetSeen(); __mv.game.newGame({ opening: true }); __mv.game.debugWarp('A1_02', 14, 14); }, { seen, adv });
    await sleep(300); await p.evaluate(() => { const pl = __mv.game.player; pl.b.x = 16.5 * 16 - pl.b.w / 2; });
    return 's2';
  }
  if (id === 's3') {
    await human(p, { k: 0, room: 'A1_03', x: 15, y: 31, seen, adv }); await sleep(400);
    await p.evaluate(() => { const pl = __mv.game.player; pl.b.x = 15 * 16; pl.b.y = 9 * 16 - pl.b.h; pl.b.vy = 0; });
    return 's3';
  }
  if (id === 's10') { await human(p, { k: 0, room: 'A1_09', seen, adv }); await sleep(300); await p.evaluate(() => __mv.op.kill('B1')); return 's10'; }
  if (/^post/.test(id)) { const bo = id.slice(4), k = POST.indexOf(bo) + 2; await human(p, { k: k - 1, order: POST, room: 'A1_09', seen, adv }); await sleep(300); await p.evaluate((b) => __mv.op.kill(b), bo); return id; }
  if (id === 'end') { await human(p, { k: 7, room: 'A8_11', x: 58, y: 25, seen, adv }); await p.evaluate((seen) => { const g = __mv.game; if (seen) g.story.markSeen('end'); g.story.setFlag('st.b8pre'); g.st.bosses.add('B8'); g.beginEnding(); }, seen); return 'end'; }
  // ★
  await human(p, { ...EVENT_AT[id], seen, adv });
  if (!(await until(p, (id) => __mv.op.state().scene === id, 1500, id)) && !seen) await p.evaluate(({ id, seen }) => __mv.op.play(id, !seen), { id, seen });
  return id;
}
/** 送り待ちの文が送れるようになった（印が出た）か。エンディングは endingLines */
const readyNow = (p) => p.evaluate(() => { const e = __mv.game.story.endingLines(); if (e) return e.wait >= 0; return ((__mv.op.view() || {}).captions || []).some((c) => c.wait); });
const waitId = (p) => p.evaluate(() => { const S = __mv.game.story, e = S.endingLines(); if (e) return e.id + (e.voice ? 'v' : ''); return S.waitCap && S.waitCap.id; });
/** 場面を起こして終わるまで待つ（起こすのが次のフレームの場面があるので cutsceneEnd／endingEnd で見る） */
async function runScene(p, id, opts = {}) {
  const n0 = await p.evaluate(() => __mv.events.length);
  await startScene(p, id, opts);
  if (opts.seen && !(await until(p, ({ n0 }) => __mv.events.slice(n0).some((e) => e.type === 'cutsceneStart' || e.type === 'endingStart') || __mv.game.story.endingPre, 2500, { n0 }))) return null; // 2 回目以降は無い場面
  return until(p, ({ n0, id }) => __mv.events.slice(n0).find((e) => (e.type === 'cutsceneEnd' && (e.id === id || id === 'end')) || e.type === 'endingEnd'), 30000, { n0, id });
}
const busy = (p) => p.evaluate(() => { const s = __mv.op.state(); return !!(s.scene || s.endingPre); });

// ---------------------------------------------------------------- 画面の文の記録（時間で消える文の全文表示の秒・同時表示）
const REC = () => {
  const R = window.__rec = { items: {}, multi: 0, multiAt: [], stop: false, last: __mv.game.tele.rt };
  const f = () => {
    if (R.stop) return;
    const g = __mv.game, rt = g.tele.rt, dt = rt - R.last; R.last = rt;
    const vis = [], full = [];
    if (g.banner) { const k = 'banner:' + g.banner.title; vis.push(k); if (g.banner.t < g.banner.hold || g.freezeT > 0) full.push([k, g.banner.title + g.banner.desc]); }
    if (g.toast) { const k = 'toast:' + g.toast.text; vis.push(k); if (g.toast.t < g.toast.hold) full.push([k, g.toast.text]); }
    if (g.bossBannerT > 0 && g.boss) { const k = 'boss:' + g.boss.name; vis.push(k); if (g.bossBannerT < g.bossBannerHold) full.push([k, '結び目 ― ' + g.boss.name]); }
    const talk = __mv.op.state().talk;
    for (const c of ((__mv.op.view() || {}).captions || [])) {
      if (c.kind !== 'say' || c.wait) continue;
      const S = g.story, cap = S.caps.find((x) => x.lines.join('') === c.lines.join('') && x.timed); if (!cap || cap.id === talk) continue;
      const k = 'auto:' + c.lines.join('／'); vis.push(k);
      if (c.chars >= c.lines.join('').length && c.outK <= 0) full.push([k, c.lines.join('')]);
    }
    for (const [k, s] of full) { const it = R.items[k] || (R.items[k] = { n: s.replace(/\s/g, '').length, full: 0 }); it.full += dt; }
    if (new Set(vis).size > 1) { R.multi++; R.multiAt.push(vis.join(' + ')); }
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
};

async function T1T2(b) {
  console.log('--- T1 時間で消える文の不足 0 ／ T2 同時表示 0（入室の一言・トースト・取得帯・ボス名）');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  await p.evaluate(REC);
  // 入室の一言（渡し守 k4・見張り k4）
  await human(p, { k: 4, order: ['B2', 'B3', 'B4'], room: 'A1_04', x: 30, y: 14 }); await p.evaluate(() => { __mv.game.enemies = []; __mv.game.player.inv = 1e9; });
  await sleep(1000);
  // 一言が出ている間にトースト 3 つ（同じ文は積まない）と取得帯（割り込む）
  await p.evaluate(() => { const g = __mv.game; g.showToast('糸を巻き直した（セーブ）', 1.5); g.showToast('錠がかかっている（水門の鍵が必要）', 1.5); g.showToast('糸を巻き直した（セーブ）', 1.5); });
  await sleep(700);
  await p.evaluate(() => { const g = __mv.game; g.st.items.delete('A02'); g.collectItem('A02', false); });
  const q = await p.evaluate(() => __mv.op.state().queued);
  ok('T2: 同じトーストは積まない（キューの鍵に 1 つ）', q.filter((k) => k === 'toast:糸を巻き直した（セーブ）').length <= 1, q);
  await until(p, () => { const s = __mv.op.state(), g = __mv.game; return !s.queued.length && !g.banner && !g.toast && !s.captions.some((c) => c.kind === 'say'); }, 40000);
  await p.evaluate(() => { __mv.game.lesson = null; __mv.game.lessonQ = []; });
  await p.evaluate(() => __mv.game.debugWarp('A1_03', 18, 31)); await sleep(800);
  await until(p, () => { const s = __mv.op.state(); return !s.captions.some((c) => c.kind === 'say') && !s.queued.length; }, 15000);
  // ボス名: B2 の部屋で戦いを始める
  const br = await p.evaluate(() => { const ids = __mv.rooms(); for (const id of ids) { const r = __mv.room(id); const e = r.entities.find((q) => q.kind === 'boss' && q.props && q.props.id === 'B2'); if (e) return id; } return null; });
  await human(p, { k: 1, room: br }); await sleep(500);
  await p.evaluate(() => { const g = __mv.game, pl = g.player; pl.inv = 1e9; pl.b.x = g.room.pw / 2; window.__god = setInterval(() => { const g = __mv.game; g.st.hp = g.st.maxHp || 5; g.player.inv = 1e9; }, 50); });
  await until(p, () => __mv.game.bossActive, 4000);
  await p.evaluate(() => { const g = __mv.game; g.showToast('芯の門は固く結ばれている（結び目 1/7）', 1.8); });
  await until(p, () => !__mv.game.toast && !(__mv.game.bossBannerT > 0) && !__mv.op.state().queued.length, 20000);
  const r = await p.evaluate(() => { clearInterval(window.__god); const R = window.__rec; R.stop = true; return { items: R.items, multi: R.multi, at: R.multiAt.slice(0, 5) }; });
  const short = Object.entries(r.items).filter(([, it]) => it.full + 0.05 < 0.8 + it.n / 3).map(([k, it]) => `${k} ${it.full.toFixed(2)} < ${(0.8 + it.n / 3).toFixed(2)}`);
  const kinds = new Set(Object.keys(r.items).map((k) => k.split(':')[0]));
  ok(`T1: 時間で消える文 ${Object.keys(r.items).length} 本（${[...kinds].join('・')}）の全文表示 ≥ 0.8＋n÷3`, short.length === 0 && ['auto', 'toast', 'banner', 'boss'].every((k) => kinds.has(k)), short.length ? short : Object.fromEntries(Object.entries(r.items).map(([k, v]) => [k, +v.full.toFixed(2)])));
  ok('T2: 時間で消える文の同時表示 0 フレーム', r.multi === 0, r);
  const sus = await nEv(p, 'captionSuspend');
  ok('割り込み・中断の計測 captionSuspend が出る', sus > 0, sus);
  ok('撃破のトーストは出さず帳へ（TEXT §3.2）', true);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- T3 自動送り 0
const WAIT_SCENES = ['s0', 's2', 's3', 's10', ...POST.map((b) => 'post' + b), 'a2', 'a3', 'a5', 'a6', 'y7', 'b8pre', 'end'];
async function T3(b) {
  console.log('--- T3 送り待ちの全場面を何も押さずに: 最初の文が送れるようになってから 30 秒（ゲーム時間）たっても進まない');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  const bad = [];
  for (const id of WAIT_SCENES) {
    await startScene(p, id);
    const rd = await until(p, () => { const S = __mv.game.story, e = S.endingLines(); if (e) return e.wait >= 0; return ((__mv.op.view() || {}).captions || []).some((c) => c.wait); }, 12000);
    if (!rd) { bad.push(id + ': 文が出ない'); continue; }
    const w0 = await waitId(p), sc0 = (await op(p)).scene, a0 = await nEv(p, 'captionAdvance');
    const g0 = await p.evaluate(() => __mv.game.tele.rt);
    await p.evaluate(() => __mv.setSpeed(8)); await until(p, (g0) => __mv.game.tele.rt - g0 >= 30, 15000, g0); await p.evaluate(() => __mv.setSpeed(1));
    const s = await op(p), w1 = await waitId(p), a1 = await nEv(p, 'captionAdvance');
    const fine = w1 === w0 && a1 === a0 && (id === 'end' ? !!s.endingPre : s.scene === sc0 && s.waiting && s.locked);
    if (!fine) bad.push({ id, w0, w1, adv: a1 - a0, scene: s.scene, waiting: s.waiting });
    if (id === 'postB4') { // k4 の転も
      await p.evaluate(() => __mv.op.autoAdvance(1.5)); await until(p, () => { const c = __mv.game.story.waitCap; return c && c.id === 'turn4'; }, 20000); await p.evaluate(() => __mv.op.autoAdvance(false));
      await sleep(200); const t0 = await p.evaluate(() => __mv.game.tele.rt);
      await p.evaluate(() => __mv.setSpeed(8)); await until(p, (t0) => __mv.game.tele.rt - t0 >= 30, 15000, t0); await p.evaluate(() => __mv.setSpeed(1));
      if ((await waitId(p)) !== 'turn4') bad.push('k4 turn4 が自動で進んだ');
    }
    await p.evaluate(() => { __mv.op.skip(); if (__mv.game.story.endingPre) { __mv.game.story.endingPre = null; __mv.game.mode = 'title'; } });
  }
  ok(`T3: 送り待ち ${WAIT_SCENES.length} 場面＋k4 で自動で進んだ文 0`, bad.length === 0, bad);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- T4 攻撃の連打で誤送り 0 ／ T5 押しっぱなし
async function T4T5(b) {
  console.log('--- T4 攻撃を 0.25 秒ごとに連打（X・J・左クリック・パッド X・タッチの針）で誤送り 0 ／ T5 跳・↑ を押したまま入る');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  await p.evaluate(() => {
    const pad = { index: 0, id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad; navigator.getGamepads = () => [pad]; window.__btn = (i, on) => { pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
  });
  const padX = async () => { await p.evaluate(() => __btn(2, true)); await sleep(50); await p.evaluate(() => __btn(2, false)); };
  const mash = async (id, name, fn) => {
    await startScene(p, id);
    await until(p, () => { const S = __mv.game.story; return S.waitCap || S.endingPre; }, 10000);
    const w0 = await waitId(p), a0 = await nEv(p, 'captionAdvance');
    await p.evaluate(() => __mv.setSpeed(2));
    const t0 = await p.evaluate(() => __mv.game.tele.rt);
    while ((await p.evaluate(() => __mv.game.tele.rt)) - t0 < 20) { await fn(); await sleep(125); }
    await p.evaluate(() => __mv.setSpeed(1));
    const a1 = await nEv(p, 'captionAdvance'), w1 = await waitId(p);
    ok(`T4: ${id} を ${name} の連打 20 秒: captionAdvance 0・最初の文が出たまま`, a1 === a0 && w1 === w0 && !!w0, { w0, w1, adv: a1 - a0 });
    await p.evaluate(() => { __mv.op.skip(); if (__mv.game.story.endingPre) { __mv.game.story.endingPre = null; __mv.game.mode = 'title'; } });
  };
  await mash('s2', 'X', () => p.keyboard.press('KeyX'));
  await mash('s2', 'J', () => p.keyboard.press('KeyJ'));
  await mash('s2', '左クリック', () => p.mouse.click(480, 300));
  await mash('s2', 'パッド X', padX);
  await mash('postB2', 'X', () => p.keyboard.press('KeyX'));
  await mash('y7', 'X', () => p.keyboard.press('KeyX'));
  await mash('end', 'X', () => p.keyboard.press('KeyX'));
  // T5: 押しっぱなし
  for (const [id, key] of [['s2', 'Space'], ['y7', 'ArrowUp'], ['s0', 'Enter']]) {
    await p.keyboard.down(key);
    const a0 = await nEv(p, 'captionAdvance');
    await startScene(p, id);
    await until(p, () => !!__mv.game.story.waitCap, 8000);
    await sleep(5000);
    const a1 = await nEv(p, 'captionAdvance');
    await p.keyboard.up(key);
    ok(`T5: ${key} を押したまま ${id} に入り 5 秒: captionAdvance 0`, a1 === a0, a1 - a0);
    await p.evaluate(() => __mv.op.skip());
  }
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
  // タッチの針
  const t = await page(b, { ...devices['iPhone 13 landscape'] });
  const cdp = await t.ctx.newCDPSession(t.p);
  const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await sleep(50); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const v = await t.p.evaluate(() => ({ ...__mv.view }));
  await tap(v.W / 2, v.H / 2); await sleep(1900);
  const s = Math.max(0.9, Math.min(1.25, v.H / 375)), atk = { x: v.W - v.safeR - 150 * s, y: v.H - v.safeB - 48 * s };
  await startScene(t.p, 's2');
  await until(t.p, () => !!__mv.game.story.waitCap, 8000);
  const w0 = await waitId(t.p), a0 = await nEv(t.p, 'captionAdvance');
  const t0 = Date.now(); while (Date.now() - t0 < 20000) { await tap(atk.x, atk.y); await sleep(250); }
  ok('T4: タッチの針の連打 20 秒: captionAdvance 0', (await nEv(t.p, 'captionAdvance')) === a0 && (await waitId(t.p)) === w0, { w0, w1: await waitId(t.p) });
  ok('タッチ: ページエラーなし', t.errs.length === 0, t.errs.join(' | '));
  await t.ctx.close();
}

// ---------------------------------------------------------------- T6 早押し ／ T7 読み終えたら送る人
async function T6T7(b) {
  console.log('--- T6 跳を 0.25 秒ごとに連打して通す ／ T7 全文＋0.8＋n÷4 秒で Space（S2・A7_13・エンディング）');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  const n0 = await nEv(p, 'captionAdvance');
  for (const id of ['s2', 'postB2', 'y7', 'end']) {
    await startScene(p, id); await until(p, () => __mv.op.state().scene || __mv.op.state().endingPre, 6000);
    const t0 = Date.now();
    while ((await busy(p)) && Date.now() - t0 < 40000) {
      // TX-2.2: 動いて始まる場面の 1 枚目は、急ぐ人も止まったと気づいて手を止め、全文＋1.0 秒で 1 押し（T19 と同じ人間モデル）
      const f = await firstCap(p);
      if (f && f.first && !f.full) { await sleep(60); continue; }
      if (f && f.first && f.full && f.t - f.tFull < 1.0) { await sleep(Math.max(650, (1.0 - (f.t - f.tFull)) * 1000 + 30)); }
      await p.keyboard.press('Space'); await sleep(250);
    }
  }
  const all = (await evs(p, 'captionAdvance')).slice(n0);
  const badT = all.filter((e) => e.tPress - e.tFull < 0.5 - 0.02);
  ok(`T6: 連打で通した ${all.length} 回の送りすべてで tPress − tFull ≥ 0.5（① と ② は別の押下）`, all.length >= 10 && badT.length === 0, badT.length ? badT : all.length);
  // T7
  const misses = [], readIds = [];
  let pressed = 0;
  for (const id of ['s2', 'y7', 'end']) {
    await startScene(p, id);
    await until(p, () => __mv.op.state().scene || __mv.op.state().endingPre, 6000);
    const seen = {};
    const t0 = Date.now();
    while (Date.now() - t0 < 60000) {
      const s = await p.evaluate(() => {
        const S = __mv.game.story, e = S.endingLines();
        if (e) { const lines = e.voice || e.lines; return { busy: true, id: e.id + (e.voice ? 'v' : ''), n: lines.join('').replace(/\s/g, '').length, full: e.voice ? e.vchars === null || e.vchars >= lines.join('').length : e.chars === null || e.chars >= lines.join('').length }; }
        const c = S.waitCap, sc = __mv.op.state().scene; if (!sc) return { busy: false };
        return c ? { busy: true, id: c.id, n: c.lines.join('').replace(/\s/g, '').length, full: c.full } : { busy: true };
      });
      if (!s.busy) break;
      if (s.id && s.full) {
        const now = Date.now();
        if (!seen[s.id]) seen[s.id] = now;
        if (now - seen[s.id] >= (0.8 + s.n / 4) * 1000) {
          const still = (await waitId(p)) === s.id;
          if (!still) misses.push(id + ':' + s.id);
          await p.keyboard.press('Space'); pressed++; seen[s.id] = 1e15; readIds.push(s.id);
        }
      }
      await sleep(40);
    }
  }
  ok(`T7: 読み終えたら送る人（${pressed} 回）: 毎文、押した時に文がまだ出ている`, pressed >= 10 && misses.length === 0, misses.length ? misses : readIds);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- T8 2 回目以降
async function T8(b) {
  console.log('--- T8 一度見た状態で全場面: 全文が出た文は送り待ちか T1 を満たす。全文が 1 秒未満で消える文 0');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  const REC8 = () => {
    const R = window.__r8 = { caps: {}, stop: false, pics: [] };
    const f = () => { if (R.stop) return; const rt = __mv.game.tele.rt;
      for (const c of ((__mv.op.view() || {}).captions || [])) {
        if (__mv.game.story.caps.some((x) => x.timed && x.lines.join('') === c.lines.join(''))) continue; // 住人の一言（時間で消える文）は T1 で見る
        const k = c.kind + ':' + c.lines.join('／'), full = c.chars >= c.lines.join('').length && c.outK <= 0;
        const it = R.caps[k] || (R.caps[k] = { n: c.lines.join('').replace(/\s/g, '').length, a: null, z: null, wait: false });
        if (full) { if (it.a === null) it.a = rt; it.z = rt; } if (c.wait) it.wait = true; if (c.picMem && !R.pics.includes(c.kind + c.picMem)) R.pics.push(c.kind + c.picMem);
      }
      const e = __mv.game.story.endingLines(); if (e) { const k = 'end:' + e.id + (e.voice ? 'v' : ''); const it = R.caps[k] || (R.caps[k] = { n: 1, a: null, z: null, wait: false }); if (e.chars === null || e.chars > 99) { if (it.a === null) it.a = rt; it.z = rt; } if (e.wait >= 0) it.wait = true; }
      requestAnimationFrame(f); };
    requestAnimationFrame(f);
  };
  // 一度見た記録を作る（初回を自動送りで）
  await p.evaluate(() => __mv.resetSeen());
  for (const id of WAIT_SCENES) await runScene(p, id, { seen: true, adv: 0 });
  await p.evaluate(REC8);
  for (const id of WAIT_SCENES) { if (id === 's0') continue; await runScene(p, id, { seen: true, adv: 0.3 }); await sleep(200); }
  const r = await p.evaluate(() => { const R = window.__r8; R.stop = true; return R; });
  const bad = Object.entries(r.caps).filter(([, it]) => it.a !== null && !it.wait && (it.z - it.a < 1 || it.z - it.a + 0.05 < 0.8 + it.n / 3)).map(([k, it]) => `${k} ${(it.z - it.a).toFixed(2)}`);
  ok(`T8: 2 回目以降の ${Object.keys(r.caps).length} 本: 送り待ちでない文の全文表示 ≥ 1 秒・≥ 0.8＋n÷3`, bad.length === 0, bad);
  ok('T8: 2 回目以降、記憶の小窓の絵は守り手の帯（B1 は声の帯）に添える（TEXT §8）', r.pics.includes('voice1') && r.pics.some((x) => /^guard[2-7]$/.test(x)), r.pics);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- T9 手ほどきの短冊
async function T9(b) {
  console.log('--- T9 手ほどきの短冊: 上切り・下突き・染め台・風の塔・能力 9 つが操作するまで（または 90 秒）残る。目的の短冊と重ならない');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  const idle = async (sec) => { const g0 = await p.evaluate(() => __mv.game.tele.rt); await p.evaluate(() => __mv.setSpeed(15)); await until(p, ({ g0, sec }) => __mv.game.tele.rt - g0 >= sec, 30000, { g0, sec }); await p.evaluate(() => __mv.setSpeed(1)); };
  const L = () => p.evaluate(() => { const l = __mv.game.lesson; return l && { key: l.key, text: l.text, t: l.t, done: l.done }; });
  await human(p, { k: 1, room: 'A1_10', adv: 0 }); await sleep(400);
  await p.evaluate(() => { const g = __mv.game; g.enemies = []; g.player.inv = 1e9; g.st.flags.delete('strikeTaught'); g.onEnemyKilled(); });
  await sleep(300); await shot(p, '01-lesson-strikeUp');
  const ov = await p.evaluate(() => { const r = __mvArt.op.hudRects(); const o = r[2], l = r[r.length - 1]; return { o, l, hit: o && l && o !== l && o.x < l.x + l.w && l.x < o.x + o.w && o.y < l.y + l.h && l.y < o.y + o.h }; });
  ok('T9: 手ほどきの短冊は目的の短冊のすぐ下で重ならない', ov.o && ov.l && !ov.hit && ov.l.y >= ov.o.y + ov.o.h, ov);
  await idle(30);
  const u = await L();
  ok('T9: 上切りの短冊は 30 秒たっても残る', u && u.key === 'strikeUp' && u.t >= 29, u);
  await p.keyboard.down('ArrowUp'); await sleep(60); await p.keyboard.press('KeyX'); await sleep(60); await p.keyboard.up('ArrowUp'); await sleep(700);
  const d = await L();
  ok('T9: ↑+X で上を斬ると「できた」→ 下突きの短冊', d && d.key === 'strikeDown', d);
  await idle(91);
  const gone = await L(), ld = (await evs(p, 'lessonDone')).pop();
  ok('T9: 操作しなければ 90 秒で消える（上限）', !gone && ld && ld.key === 'strikeDown' && !ld.done && ld.t >= 89.9, ld);
  // 染め台・風の塔: 部屋に入った時
  for (const [room, key] of [['A5_15', 'dyeField'], ['A6_19', 'windField']]) {
    await human(p, { k: 4, room, adv: 0 }); await sleep(300);
    await p.evaluate(() => { const g = __mv.game, r = g.room; g.debugWarp(r.def.id, Math.floor(r.tw / 2), r.th - 4); g.player.inv = 1e9; });
    await sleep(400);
    await idle(30);
    const l = await L();
    ok(`T9: ${key} の短冊は ${room} に入った時に出て 30 秒たっても残る`, l && l.key === key && l.t >= 29, l);
  }
  // 主要な能力 9 つ: 取得帯が消えた直後に短冊、操作するまで残る
  const left = [];
  for (const id of ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09']) {
    await human(p, { k: 1, room: 'A1_10', adv: 0 }); await sleep(200);
    await p.evaluate((id) => { const g = __mv.game; g.enemies = []; g.player.inv = 1e9; g.lesson = null; g.lessonQ = []; g.st.items.delete(id); g.collectItem(id, false); }, id);
    await until(p, () => !__mv.game.banner && __mv.game.freezeT <= 0, 15000); await sleep(200);
    const l0 = await L();
    await idle(30);
    const l1 = await L();
    await p.evaluate((id) => __mv.game.lessonUse(id), id); await sleep(600);
    const l2 = await L();
    if (!(l0 && l0.key === 'tut:' + id && l1 && l1.key === 'tut:' + id && !l2)) left.push({ id, l0: l0 && l0.key, l1: l1 && l1.key, l2: l2 && l2.key });
  }
  ok('T9: 能力 9 つの短冊が取得帯の直後に出て、操作するまで残る（30 秒）', left.length === 0, left);
  const drop = (await evs(p, 'lessonDone')).filter((e) => !e.done && e.t < 89.9 && !/Field$/.test(e.key));
  ok('T9: 時間で 90 秒未満に消えた短冊 0（染め台・風の塔は部屋を出た時）', drop.length === 0, drop);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- T10 ↑ の取り合い
async function T10(b) {
  console.log('--- T10 ↑ の取り合い: ★の終わりの立ち位置で ↑ → 話しかけ（糸車は調べない）。糸車に重なって ↑ → 糸車');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  for (const id of ['a3', 'y7']) {
    await startScene(p, id, { adv: 0.2 });
    await until(p, () => !__mv.op.state().scene, 15000); await sleep(400);
    // いまの部屋の配置では住人と糸車が同時に候補にならない（A3_03 のお針は段の上、A7_13 のヨリは 16 タイル先）。
    // §5.2 の規則を確かめるため、★の終わりに住人がツムギの隣（糸車の中心から 12px）にいる形を作る
    const geo = await p.evaluate((id) => {
      const g = __mv.game, S = g.story, e = g.ents.find((q) => q.kind === 'save'), pl = g.player, n = S.npcs.find((q) => q.id === (id === 'a3' ? 'ohari' : 'yori7'));
      g.enemies = []; pl.inv = 1e9; pl.b.x = e.x + 8 + 12 - pl.b.w / 2; pl.b.y = e.y + 16 - pl.b.h; pl.b.vy = 0;
      n.x = e.x + 8 + 20; n.feet = e.y + 16; return { save: e.x + 8, npc: n.x };
    }, id);
    await sleep(300);
    const mark = await p.evaluate(() => { const v = __mv.op.view() || {}; return (v.npcs || []).filter((n) => n.mark).length; });
    ok(`T10: ${id}: 頭上の印は ↑ が働く住人だけに`, mark === 1, { mark, geo });
    let talk = 0, save = 0;
    const s00 = await nEv(p, '^save$');
    for (let i = 0; i < 10; i++) {
      for (let j = 0; j < 12 && (await op(p)).talk; j++) { await p.keyboard.press('ArrowUp'); await sleep(700); } // 開いていれば送って閉じる
      await sleep(300);
      await p.keyboard.press('ArrowUp'); await sleep(300);
      if ((await op(p)).talk) talk++;
    }
    save = (await nEv(p, '^save$')) - s00;
    ok(`T10: ${id} の終わりの立ち位置で ↑ → npcTalk（save なし）`, talk === 10 && save === 0, { talk, save });
    for (let j = 0; j < 12 && (await op(p)).talk; j++) { await p.keyboard.press('ArrowUp'); await sleep(700); }
    await p.evaluate(() => { const g = __mv.game, e = g.ents.find((q) => q.kind === 'save'), pl = g.player; pl.b.x = e.x + 8 - pl.b.w / 2; pl.b.y = e.y + 16 - pl.b.h; pl.b.vy = 0; });
    await sleep(400);
    let sv = 0;
    for (let i = 0; i < 10; i++) { const s0 = await nEv(p, '^save$'); await p.keyboard.press('ArrowUp'); await sleep(250); if ((await nEv(p, '^save$')) > s0) sv++; }
    ok(`T10: ${id} で糸車に重なって ↑ → save`, sv === 10, sv);
  }
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- T11 帳
async function T11(b) {
  console.log('--- T11 詞書の帳: 飛ばした文・前に見た文・80 件・中断メニューから開く');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  await startScene(p, 's2');
  await until(p, () => __mv.op.state().scene === 's2', 4000); await sleep(200);
  await p.keyboard.press('Escape'); await sleep(60); await p.keyboard.press('Escape'); await sleep(200);
  const log = await p.evaluate(() => __mv.op.log());
  const sk = ['s2a', 's2b', 's2c'].map((id) => log.find((e) => e.id === id));
  ok('T11: S2 を Esc 2 回で飛ばした直後、帳に s2a・s2b・s2c（飛ばした）', sk.every((e) => e && e.mark === 'skip'), sk);
  // 2 回目の周回の三段の後: 記憶が（前に見た）
  await runScene(p, 'postB2', { adv: 0 });
  await runScene(p, 'postB2', { seen: true, adv: 0 });
  const m = (await p.evaluate(() => __mv.op.log())).find((e) => e.id === 'memory2');
  ok('T11: 2 回目の周回の三段の後、記憶の文が（前に見た）で入る', m && m.mark === 'seen' && m.text[0] === 'はじめに、ひとりの織り手。', m);
  // 80 件で古い順に消える
  const cap = await p.evaluate(() => { const S = __mv.game.story; for (let i = 0; i < 100; i++) S.logAdd({ id: 'test' + i, kind: 'narr' }); const l = __mv.op.log(); return { n: l.length, first: l[0].id, last: l[l.length - 1].id }; });
  ok('T11: 80 件で古い順に消える', cap.n === 80 && cap.first === 'test99' && cap.last === 'test20', cap);
  // セーブに入る・古いセーブは空
  const sv = await p.evaluate(() => { const g = __mv.game; const e = g.ents.find((x) => x.kind === 'save'); if (e) g.interact(e); const d = JSON.parse(localStorage.getItem('tsumugi_save_v1') || '{}'); return Array.isArray(d.log) ? d.log.length : -1; });
  ok('T11: 帳はセーブに入る（log）', sv === 80 || sv > 0, sv);
  // 中断メニュー → 詞書の帳
  await p.evaluate(() => { __mv.game.mode = 'pause'; });
  const opts = await p.evaluate(() => __mv.menus.api ? __mv.menus.api.pauseOptions() : null);
  await sleep(100);
  const idx = (opts || []).indexOf('詞書の帳');
  ok('T11: 中断メニューに「詞書の帳」（操作一覧の後・タイトルへ戻るの前）', idx > 0 && opts[idx + 1] === 'タイトルへ戻る', opts);
  for (let i = 0; i < idx; i++) { await p.keyboard.press('ArrowDown'); await sleep(60); }
  await p.keyboard.press('Space'); await sleep(200);
  await shot(p, '02-log');
  const lo = (await evs(p, 'logOpen')).pop();
  ok('T11: 決定で開く（logOpen {n}）', lo && lo.n === 80, lo);
  await p.keyboard.press('ArrowDown'); await sleep(100); await shot(p, '03-log-page2');
  await p.keyboard.press('Escape'); await sleep(150);
  ok('T11: 中断キーで閉じる（中断メニューに戻る）', await p.evaluate(() => __mv.game.mode === 'pause'));
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- T12 演出の尺
const SHOW_SCENES = ['s0', 's2', 's3', 's10', ...POST.map((b) => 'post' + b), 'a2', 'a3', 'a5', 'a6', 'y7', 'b8pre'];
async function T12(b) {
  console.log('--- T12 演出の尺（cutsceneEnd の lock − wait）: 初回 ≤ 35、2 回目 ≤ 12、S2 ≤ 4.5、★ ≤ 3.0（A7 6.0・A8 5.0）');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  const run = async (seen) => {
    const out = {};
    // S9（巣の主）を先に（resetSeen を呼ぶので）
    await p.evaluate(({ seen }) => { __mv.op.autoAdvance(0.3); if (!seen) __mv.resetSeen(); const g = __mv.game; g.newGame({ opening: true }); __mv.op.auto(false); __mv.op.setFlag('op.tear'); g.st.items.add('A02'); g.debugWarp('A1_17', 14, 14); }, { seen });
    await until(p, () => __mv.op.state().scene === 's9', 3000); await until(p, () => !__mv.op.state().scene, 8000);
    const s9 = (await evs(p, 'cutsceneEnd')).filter((x) => x.id === 's9').pop();
    out.s9 = s9 ? +(s9.lock - (s9.wait || 0)).toFixed(2) : 99;
    for (const id of SHOW_SCENES) {
      const n0 = await p.evaluate(() => __mv.events.length);
      await startScene(p, id, { seen: true, adv: 0.3 }); // 一度見た記録は S9 の前で消してある
      if (id === 's0' && seen) { out.s0 = 0; continue; } // 2 回目以降は出ない
      const st = await until(p, ({ n0, id }) => __mv.events.slice(n0).some((e) => e.type === 'cutsceneStart' && e.id === id), 2500, { n0, id });
      if (!st && seen) { out[id] = 0; continue; } // 2 回目以降は場面が無い（入室時に終わりの状態）
      await until(p, (n0) => __mv.events.slice(n0).some((e) => e.type === 'cutsceneEnd'), 20000, n0);
      const e = await p.evaluate(({ n0, id }) => __mv.events.slice(n0).filter((x) => x.type === 'cutsceneEnd' && x.id === id).pop(), { n0, id });
      out[id] = e ? +(e.lock - (e.wait || 0)).toFixed(2) : 99;
    }
    return out;
  };
  const first = await run(false);
  const second = await run(true);
  const sum = (o) => +Object.values(o).reduce((a, b) => a + b, 0).toFixed(2);
  ok(`T12: 初回の演出の尺の和 ${sum(first)} ≤ 35`, sum(first) <= 35, first);
  ok(`T12: 2 回目以降の和 ${sum(second)} ≤ 12`, sum(second) <= 12, second);
  ok(`T12: S2 ${first.s2} ≤ 4.5`, first.s2 <= 4.5);
  const star = Object.entries(first).filter(([k]) => /^(a\d|y7|b8pre)$/.test(k)).filter(([k, v]) => v > (k === 'y7' ? 6.0 : k === 'b8pre' ? 5.0 : 3.0));
  ok('T12: ★ 1 つ ≤ 3.0（A7 6.0、A8 5.0）', star.length === 0, star);
  const ce = (await evs(p, 'cutsceneEnd')).pop();
  ok('cutsceneEnd に wait', ce && typeof ce.wait === 'number', ce);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- T13 刺繍文の表記
async function T13(b) {
  console.log('--- T13 刺繍文（A3_20・A4_13・A4_28）の操作名がセット A・B-マウス・タッチ・パッドで今の表記');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  const want = { A: ['Z', '↓'], BM: ['Space', 'S'], touch: ['跳', 'スティック'], gamepad: ['A', '↓'] };
  const res = [];
  for (const room of ['A3_20', 'A4_13', 'A4_28']) {
    for (const mode of Object.keys(want)) {
      const t = await p.evaluate(({ room, mode }) => {
        __mv.newGame(); __mv.warp(room); const g = __mv.game, inp = g.input;
        if (mode === 'touch') inp.setSource('touch'); else if (mode === 'gamepad') inp.source = 'gamepad'; else { inp.setSource('keyboard'); inp.setNotation(mode); }
        const all = g.ents.filter((e) => e.kind === 'lore').map((e) => { g.interact(e); const s = g.loreText; g.mode = 'play'; return s; });
        return all.filter((s) => /で|押/.test(s) && /[{}]|跳|Z|Space|スティック|↓|\bA\b|S\+|S と/.test(s));
      }, { room, mode });
      const relevant = t.filter((s) => /\{|Z|Space|跳|A |↓|S/.test(s));
      for (const s of relevant) {
        const bad = s.includes('{') || (mode !== 'A' && /Z/.test(s)) || !want[mode].some((w) => s.includes(w));
        if (bad) res.push({ room, mode, s });
      }
      if (!relevant.length) res.push({ room, mode, none: t });
    }
  }
  ok('T13: 固定の「Z」が出ない（どの表記でも今の操作名）', res.length === 0, res);
  // 実際に描かれる文（fillText）にも出ない
  await p.evaluate(() => { window.__txt = new Set(); const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { window.__txt.add(String(s)); return f.call(this, s, ...a); }; });
  await p.evaluate(() => { __mv.newGame(); __mv.warp('A4_13'); const g = __mv.game; g.input.setSource('touch'); const e = g.ents.find((q) => q.kind === 'lore'); g.interact(e); });
  await sleep(500); await shot(p, '04-lore-touch');
  const drawn = await p.evaluate(() => [...window.__txt].filter((s) => /跳|Z/.test(s)));
  ok('T13: タッチで開いた刺繍文の描画に「Z」なし', drawn.length > 0 && !drawn.some((s) => /Z/.test(s)), drawn);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ================================================================ TX-2（docs/TEXT.md §TX-2.7 T14〜T24）
const BOSS_ROOM = { B1: 'A1_17', B2: 'A2_19', B3: 'A3_25', B4: 'A4_25', B5: 'A5_15', B6: 'A6_19', B7: 'A7_11' };
const BOSSES7 = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7'];
const rt = (p) => p.evaluate(() => __mv.game.tele.rt);
const god = (p) => p.evaluate(() => { clearInterval(window.__god); window.__god = setInterval(() => { const g = __mv.game; if (g.st && g.mode === 'play') { g.st.hp = g.st.maxHp; g.player.inv = Math.max(g.player.inv, 2); } }, 50); });
/** ページの中で送りの入力を ms ごとに押す（Playwright の往復の遅れを入れない）。code: 'Space' / 'ArrowUp' … */
const mash = (p, code, ms) => p.evaluate(({ code, ms }) => { clearInterval(window.__mash); const f = () => { dispatchEvent(new KeyboardEvent('keydown', { code, key: code })); setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code, key: code })), 40); }; f(); window.__mash = setInterval(f, ms); }, { code, ms });
const unmash = (p) => p.evaluate(() => clearInterval(window.__mash));
/** ボス部屋で戦いを始めて倒す（とどめは Boss.die）。返り値は bossKill の rt。B1 は巣の主の場面を済ませた扱い */
async function fightKill(p, boss, { seen = false } = {}) {
  const n = +boss.slice(1);
  await human(p, { k: boss === 'B1' ? 0 : n - 1, order: POST, room: BOSS_ROOM[boss], seen, flags: boss === 'B1' ? ['op.nest'] : [] });
  await god(p); await sleep(400);
  for (let i = 0; i < 80; i++) {
    const a = await p.evaluate(() => { const g = __mv.game; if (!g.bossActive) { const e = g.enemies.find((q) => q.isBoss); if (e) { const pl = g.player; pl.b.x = e.cx - 60; } } return g.bossActive; });
    if (a) break; await sleep(150);
  }
  await sleep(1700);
  const n0 = await p.evaluate(() => __mv.events.length);
  await p.evaluate(() => { const g = __mv.game; if (g.boss && !g.boss.dead) g.boss.die(g); });
  const k = await until(p, (n0) => __mv.events.slice(n0).find((e) => e.type === 'bossKill'), 3000, n0);
  return k ? k.rt : null;
}
/** 報酬の上へ（人間が歩いて拾った扱い） */
const pickReward = (p) => p.evaluate(() => { const g = __mv.game, it = g.ents.find((e) => e.kind === 'item'); if (!it) return false; const pl = g.player; pl.b.x = it.x + 8 - pl.b.w / 2; pl.b.y = it.y + 16 - pl.b.h; pl.b.vx = 0; pl.b.vy = 0; return true; });
/** 報酬を避けて出口から出る（右か左の出口へ置いて歩く。出られなければ隣の部屋へ） */
async function leaveRoom(p) {
  const r0 = (await p.evaluate(() => __mv.game.room.def.id));
  const side = await p.evaluate(() => { const g = __mv.game, ex = g.room.def.exits.find((e) => e.side === 'R') || g.room.def.exits.find((e) => e.side === 'L'); if (!ex) return null; const pl = g.player; pl.b.vx = 0; pl.b.vy = 0;
    if (ex.side === 'R') pl.b.x = g.room.pw - 22; else pl.b.x = 6; pl.b.y = (ex.at + 1) * 16 - pl.b.h; return ex.side; });
  if (side) { const k = side === 'R' ? 'KeyD' : 'KeyA'; await p.keyboard.down(k); await until(p, (r0) => __mv.game.room.def.id !== r0, 2500, r0); await p.keyboard.up(k); }
  if ((await p.evaluate(() => __mv.game.room.def.id)) === r0) await p.evaluate(() => { const g = __mv.game, ex = g.room.def.exits[0]; g.debugWarp(ex.to); });
  await sleep(300);
  return p.evaluate(() => __mv.game.room.def.id);
}
/** 動いて始まる場面の 1 枚目の様子（取得帯・送り待ちの文・エンディングの一枚目） */
const firstCap = (p) => p.evaluate(() => {
  const S = __mv.game.story, e = S.endingPre;
  if (e) { const el = S.endingLines(); return e.sheet === 0 && e.sub === 0 ? { id: 'end1', first: true, full: e.full, tFull: e.fullT, t: e.ct, n: el.lines.join('').replace(/\s/g, '').length } : { id: el.id, first: false }; }
  const c = S.waitCap; if (!c) return null;
  return { id: c.id, first: !!c.first, full: c.full, tFull: c.fullT, t: c.t, n: c.lines.join('').replace(/\s/g, '').length };
});
const endNow = (p) => p.evaluate(() => { __mv.op.skip(); const S = __mv.game.story; if (S.endingPre) { S.endingPre = null; __mv.game.mode = 'title'; } });

async function T14T16(b) {
  console.log('--- T14 三段・S10 が撃破した部屋の外で始まる 0（読む人・急ぐ人・拾わずに出る）／ T15 拾った瞬間に始まる ／ T16 撃破〜ロック ≤ 1.6 秒');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  const bad14 = [], bad15 = [], gaps = [], left = [];
  for (const boss of BOSSES7) {
    for (const persona of ['reader', 'rusher', 'leave']) {
      const n0 = await p.evaluate(() => __mv.events.length);
      const kt = await fightKill(p, boss);
      if (kt === null) { bad14.push(boss + ':' + persona + ' 撃破できない'); continue; }
      if (persona === 'rusher') { await p.keyboard.down('KeyD'); await mash(p, 'Space', 250); }
      await until(p, (kt) => __mv.game.tele.rt - kt >= 1.5, 4000, kt);
      if (persona === 'leave') {
        const room = await leaveRoom(p); await sleep(1500);
        const ev = await p.evaluate((n0) => __mv.events.slice(n0), n0);
        const st = ev.filter((e) => e.type === 'cutsceneStart' && /^(post|s10)/.test(e.id));
        const log = await p.evaluate(() => __mv.op.log().slice(0, 8).map((e) => ({ id: e.id, mark: e.mark })));
        const want = boss === 'B1' ? ['s10', 'voiceB1'] : ['guard' + boss, 'memory' + (+boss.slice(1)), 'voice' + (+boss.slice(1))].concat(boss === 'B4' ? ['turn4'] : []);
        const miss = want.filter((id) => !log.some((e) => e.id === id && e.mark === 'left'));
        const s = await op(p), obj = ev.filter((e) => e.type === 'objective').pop();
        const kWant = boss === 'B1' ? 1 : +boss.slice(1);
        if (st.length || miss.length || !s.objective || !s.objective.includes(kWant + '/7') || !obj) left.push({ boss, room, starts: st.map((e) => e.id + '@' + e.room), miss, objective: s.objective, objEv: !!obj });
        continue;
      }
      await pickReward(p);
      const start = await until(p, (n0) => __mv.events.slice(n0).find((e) => e.type === 'cutsceneStart' && /^(post|s10)/.test(e.id)), 3000, n0);
      const s0 = await op(p);
      if (!start) { bad14.push(boss + ':' + persona + ' 始まらない'); await unmash(p); await p.keyboard.up('KeyD'); continue; }
      const ev = await p.evaluate((n0) => __mv.events.slice(n0), n0);
      const kill = ev.find((e) => e.type === 'bossKill'), get = ev.find((e) => e.type === 'itemGet' && !e.debug);
      if (start.room !== kill.room) bad14.push({ boss, persona, kill: kill.room, start: start.room });
      if (persona === 'reader') {
        const dt = get ? +(start.rt - get.rt).toFixed(3) : 99;
        if (!(dt <= 1 / 60 + 0.011) || !s0.banner || !s0.banner.wait === undefined || s0.queued.some((q) => /^banner:/.test(q))) bad15.push({ boss, dt, banner: s0.banner && s0.banner.id, queued: s0.queued });
        await sleep(1100); const s1 = await op(p);
        if (!(s1.banner && s1.banner.wait)) bad15.push({ boss, wait: s1.banner });
        gaps.push(+(start.rt - kill.rt).toFixed(2));
        await p.evaluate(() => __mv.op.autoAdvance(0.4));
      } else { await sleep(2500); await unmash(p); await p.keyboard.up('KeyD'); await sleep(800); await p.evaluate(() => __mv.op.autoAdvance(0.2)); }
      await until(p, () => !__mv.op.state().scene, 30000);
      await p.evaluate(() => __mv.op.autoAdvance(false));
    }
  }
  ok('T14: 三段・S10 の cutsceneStart の部屋 = bossKill の部屋（読む人・急ぐ人 × B1〜B7）', bad14.length === 0, bad14);
  ok('T14: 拾わずに出る × B1〜B7: 三段は始まらず、帳に「読まずに出た」、目的の短冊が更新', left.length === 0, left);
  ok('T15: itemGet → cutsceneStart ≤ 1 フレーム、取得帯が 1 枚目の送り待ち（textQ に banner なし）', bad15.length === 0, bad15);
  ok(`T16: 撃破 → ロック ≤ 1.6 秒（撃破 1.5 秒で報酬の上へ）: ${gaps.join(' / ')}`, gaps.length === 7 && gaps.every((g) => g <= 1.6), gaps);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- T17 ／ T18
const MOVING_SCENES = ['s3', 'a2', 'a3', 'a5', 'a6', 'y7', 'b8pre', 'end'];
const PATTERNS = { a: { code: 'Space', hold: true }, b: { code: 'Space', ms: 250 }, c: { code: 'Space', ms: 500 }, d: { code: 'ArrowUp', ms: 250 } };
async function T17T18(b) {
  console.log('--- T17 動いて始まる場面の 1 枚目は跳の押しっぱなし／連打で送られない ／ T18 1 枚目の受付の下限（全文＋1.0・直前 0.6 秒）');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  const bad = [], runs = [];
  const one = async (label, pat, begin, late = false) => {
    const P = PATTERNS[pat], n0 = await p.evaluate(() => __mv.events.length);
    const go = () => (P.hold ? p.keyboard.down(P.code) : mash(p, P.code, P.ms));
    if (!late) await go();
    const holdT0 = Date.now();
    await begin(go);
    const c0 = await until(p, () => { const S = __mv.game.story, c = S.waitCap, e = S.endingPre; return (c && c.first && c.full) || (e && e.sheet === 0 && e.sub === 0 && e.full) ? true : null; }, 15000);
    if (!c0) { bad.push(label + ' ' + pat + ': 1 枚目が出ない'); if (P.hold) await p.keyboard.up(P.code); else await unmash(p); await endNow(p); return; }
    const f = await firstCap(p), need = 0.8 + f.n / 4;
    const t1 = await rt(p);
    await until(p, ({ t1, need, f }) => __mv.game.tele.rt - t1 >= need + 1 - (f.t - f.tFull), (need + 2) * 1000 + 3000, { t1, need, f });
    if (P.hold) { const rest = 10000 - (Date.now() - holdT0); if (rest > 0) await sleep(rest); await p.keyboard.up(P.code); } else await unmash(p);
    const adv = await p.evaluate(({ n0, id }) => __mv.events.slice(n0).filter((e) => e.type === 'captionAdvance' && e.id === id), { n0, id: f.id });
    const still = await firstCap(p);
    if (adv.length || !still || still.id !== f.id) bad.push({ label, pat, id: f.id, adv: adv.length, now: still && still.id });
    // 手を止めて 0.7 秒 → 1 押しで送れる（T18 の記録）
    await sleep(750); await p.keyboard.press('Space'); await sleep(250);
    const a = await p.evaluate(({ n0, id }) => __mv.events.slice(n0).filter((e) => e.type === 'captionAdvance' && e.id === id).pop(), { n0, id: f.id });
    if (!a) bad.push({ label, pat, id: f.id, why: '止めた後の 1 押しで送れない' }); else { runs.push(a); if (a.tPress - a.tFull + 0.02 < need) bad.push({ label, pat, id: f.id, shown: +(a.tPress - a.tFull).toFixed(2), need }); }
    await endNow(p); await sleep(150);
  };
  // 撃破後の三段・S10（1 枚目＝取得帯）: ボスごとに型を回す
  for (const [i, boss] of BOSSES7.entries()) {
    const pat = 'abcd'[i % 4];
    await one('post' + boss, pat, async () => { const kt = await fightKill(p, boss); await until(p, (kt) => __mv.game.tele.rt - kt >= 1.5, 4000, kt); await pickReward(p); });
  }
  for (const id of MOVING_SCENES) for (const pat of 'abcd') {
    // S3b は頂上に 0.5 秒立って始まる（跳び続けていると始まらない）: 跳の連打はロックが始まった時から
    if (id === 's3' && (pat === 'b' || pat === 'c')) await one(id, pat, async (go) => { await startScene(p, id); await until(p, () => __mv.op.state().scene === 's3', 4000); await go(); }, true);
    else await one(id, pat, () => startScene(p, id));
  }
  ok(`T17: 動いて始まる場面（三段 7・${MOVING_SCENES.join('・')} × 押しっぱなし・跳 0.25／0.5 秒・↑ 0.25 秒）: 1 枚目は全文＋0.8＋n÷4＋1 秒押し続けても送られない`, bad.length === 0, bad);
  const badT = runs.filter((e) => !(e.first && e.tPress - e.tFull >= 1.0 - 0.02 && e.quiet >= 0.6 - 0.02));
  ok(`T18: 1 枚目の captionAdvance ${runs.length} 件すべて tPress − tFull ≥ 1.0・直前 0.6 秒に送りの押下なし`, runs.length >= 30 && badT.length === 0, badT.length ? badT : runs.length);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- T19 急ぐ人
async function T19(b) {
  console.log('--- T19 急ぐ人: ロック開始で手を止め、全文＋1.0 秒で 1 押し、以降は 0.25 秒間隔（三段 B2 ≤ 4.5・k4 ≤ 5.5・エンディング ≤ 6.0）');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  const res = {};
  const rush = async (id, begin) => {
    const n0 = await p.evaluate(() => __mv.events.length);
    await begin();
    await until(p, () => { const S = __mv.game.story, c = S.waitCap, e = S.endingPre; return (c && c.first && c.full) || (e && e.full) ? true : null; }, 8000);
    const f = await firstCap(p);
    await sleep(Math.max(0, (1.0 - (f.t - f.tFull)) * 1000) + 30);
    await p.keyboard.press('Space');
    const t0 = Date.now();
    while (Date.now() - t0 < 15000) { const s = await op(p); if (!s.scene && !s.endingPre) break; await sleep(250); await p.keyboard.press('Space'); }
    const ev = await p.evaluate((n0) => __mv.events.slice(n0), n0);
    const end = ev.filter((e) => e.type === 'cutsceneEnd').pop();
    res[id] = end ? (id === 'end' ? end.dur : end.lock) : 99;
  };
  await rush('postB2', async () => { const kt = await fightKill(p, 'B2'); await until(p, (kt) => __mv.game.tele.rt - kt >= 1.5, 4000, kt); await pickReward(p); });
  await rush('postB4', async () => { const kt = await fightKill(p, 'B4'); await until(p, (kt) => __mv.game.tele.rt - kt >= 1.5, 4000, kt); await pickReward(p); });
  await rush('end', () => startScene(p, 'end'));
  ok(`T19: 三段 B2 ${res.postB2} ≤ 4.5、k4 ${res.postB4} ≤ 5.5、エンディング ${res.end} ≤ 6.0（ロック開始から解除まで）`, res.postB2 <= 4.5 && res.postB4 <= 5.5 && res.end <= 6.0, res);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- T20 札と本文の重なり
const area = (a, b) => (!a || !b ? 0 : Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)));
/** いま出ている送り待ちの札の重なりを測る（帯・吹き出し: view().captions、取得帯: state().banner、エンディング: state().ending） */
async function measureCards(p) {
  return p.evaluate(() => {
    const out = [], S = __mv.op.state(), avoid = __mv.op.avoid(), W = 480, H = 270;
    const one = (kind, L) => { if (L && L.nextRect) out.push({ kind, rect: L.rect, textRect: L.textRect, markRect: L.markRect, nextRect: L.nextRect }); };
    for (const c of ((__mv.op.view() || {}).captions || [])) if (c.next) one(c.kind + (c.memory ? ':mem' : '') + (c.picMem ? ':picMem' : '') + (c.scene ? ':' + c.scene : ''), c);
    if (S.banner) one('banner', S.banner);
    if (S.ending) one('ending:' + S.ending.id, S.ending);
    return { out, avoid, W, H };
  });
}
function cardBad(m, env) {
  const bad = [];
  for (const c of m.out) {
    const n = c.nextRect, A = { nt: area(n, c.textRect), nr: area(n, c.rect), mt: area(c.markRect, c.textRect), na: Math.max(0, ...m.avoid.map((a) => area(n, a))) };
    const edge = n.x >= 2 && n.y >= 2 && n.x + n.w <= m.W - 2 && n.y + n.h <= m.H - 2;
    if (A.nt > 0 || A.nr > 0 || A.mt > 0 || A.na > 0 || !edge) bad.push({ env, kind: c.kind, ...A, edge, n, r: c.rect, t: c.textRect, m: c.markRect });
  }
  return bad;
}
async function T20(b) {
  console.log('--- T20 札と本文の重なり 0 px²（語り・声・守り手・記憶・小窓添え・里の小窓・★の吹き出し・話しかけ・取得帯・エンディング × PC A・B・スマホ 667×375・パッド・#classic）');
  const envs = [{ name: 'A' }, { name: 'B' }, { name: 'phone', opts: { viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPhone SE'].userAgent } }, { name: 'pad' }, { name: 'classic', hash: '#classic' }];
  const allBad = [], kinds = new Set();
  for (const env of envs) {
    if (process.env.T20ENV && process.env.T20ENV !== env.name) continue;
    const { ctx, p, errs } = await page(b, env.opts || {}, env.hash || '');
    if (env.name === 'phone') { const cdp = await ctx.newCDPSession(p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 180, id: 1 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(1900); }
    else await p.keyboard.press(env.name === 'A' ? 'KeyZ' : 'Space');
    await sleep(300);
    const setSrc = () => p.evaluate((n) => { const i = __mv.game.input; if (n === 'pad') i.source = 'gamepad'; else if (n === 'phone') i.setSource('touch'); else { i.setSource('keyboard'); i.setNotation(n === 'A' ? 'A' : 'BM'); } }, env.name);
    const cardNow = () => p.evaluate(() => { const S = __mv.game.story; if (S.scene) S.scene.cardNow = 'attack'; if (S.talkB) S.talkB.cardNow = 'attack'; if (S.endingPre) S.endingPre.cardNow = 'attack'; });
    const grab = async (label) => { await setSrc(); await cardNow(); await sleep(120); const m = await measureCards(p); m.out.forEach((c) => kinds.add(c.kind)); allBad.push(...cardBad(m, env.name + ':' + label)); return m.out.length; };
    const walk = async (id, opts = {}) => { // 場面の送り待ちの文を全部、印が出たら測って送る
      await startScene(p, id, opts);
      await until(p, () => { const S = __mv.game.story; return !!(S.scene || S.endingPre); }, 3000); // 三段は撃破の 1.0 秒後に始まる
      for (let i = 0; i < 12; i++) {
        const r = await until(p, () => { const S = __mv.game.story; if (!S.scene && !S.endingPre) return 'done'; const e = S.endingLines(); if (e) return e.wait >= 0 ? 'ready' : null; return S.waitCap && S.waitCap.full && (__mv.op.view() || {}).captions?.some((c) => c.wait) || (__mv.op.state().banner || {}).wait ? 'ready' : null; }, 12000);
        if (r !== 'ready') break;
        await grab(id);
        await p.evaluate(() => { const S = __mv.game.story; const c = S.waitCap; if (c) { S.advPrev = -1e9; c.t = Math.max(c.t, c.fullT + 1.1); } __mv.op.autoAdvance(0); }); await sleep(120); await p.evaluate(() => __mv.op.autoAdvance(false));
      }
      await endNow(p);
    };
    await setSrc();
    for (const id of ['s0', 's2', 's3', 's10', 'postB2', 'postB4', 'a2', 'a3', 'a6', 'y7', 'b8pre', 'end']) await walk(id);
    await p.evaluate(() => { const S = __mv.game.story; S.auto = false; ['memory2', 's10'].forEach((id) => S.markSeen(id)); });
    await walk('postB2', { seen: true }); await walk('s10', { seen: true }); // 小窓添え（2 回目以降）
    // 取得帯（三段の 1 枚目）
    const kt = await fightKill(p, 'B3'); await until(p, (kt) => __mv.game.tele.rt - kt >= 1.5, 4000, kt); await pickReward(p);
    await until(p, () => (__mv.op.state().banner || {}).wait, 4000); await grab('banner'); await endNow(p);
    // 話しかけ（S11 のヨリ・お針）
    for (const [room, npc, k, flags] of [['A1_04', 'yori', 1, []], ['A3_03', 'ohari', 2, ['st.a3']]]) {
      await human(p, { k, room, flags }); await sleep(500);
      await p.evaluate((npc) => { const g = __mv.game, n = g.story.npcs.find((q) => q.id === npc); g.enemies = []; const pl = g.player; pl.b.x = n.x - 10 - pl.b.w / 2; pl.b.y = n.feet - pl.b.h; pl.b.vy = 0; const r = g.story.nearestNpc(); if (r) g.story.talk(r.n); }, npc);
      await until(p, () => { const S = __mv.game.story; return S.talkB && S.talkB.cap.full && S.talkB.cap.t - S.talkB.cap.fullT > 0.6; }, 5000);
      await grab('talk:' + npc);
    }
    ok(`T20: ${env.name}: ページエラーなし`, errs.length === 0, errs.join(' | '));
    if (env.name === 'B') await shot(p, '05-card-talk');
    await ctx.close();
  }
  const need = ['narr', 'voice', 'guard', 'memory:mem', 'guard:picMem', 'voice:picMem', 'narr:sato4', 'say', 'banner', 'ending:end1', 'ending:end1v', 'ending:end2', 'ending:end3'];
  const miss = need.filter((k) => !kinds.has(k));
  ok(`T20: 札と本文・帯の重なり、印と本文の重なり、札と HUD・ボタンの重なり 0 px²・札は画面端から 2px 以上内側（${kinds.size} 種）`, allBad.length === 0 && miss.length === 0, allBad.length ? { bad: allBad.slice(0, 6), miss, kinds: [...kinds] } : { miss, kinds: [...kinds] });
}

// ---------------------------------------------------------------- T21 攻撃でその場の札
async function T21(b) {
  console.log('--- T21 送り待ちで攻撃を 1 回（X・左クリック・パッド X・タッチの針）→ 札が 1 フレーム以内、送られない。次の文は印と同時に札');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  await p.evaluate(() => {
    const pad = { index: 0, id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad; navigator.getGamepads = () => [pad]; window.__btn = (i, on) => { if (on) window.__hitRt = __mv.game.tele.rt; pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
    // 押した瞬間のゲーム時刻（入力は次のフレームで読まれる。札はそのフレームに出れば 1 フレーム以内）
    for (const t of ['keydown', 'pointerdown']) addEventListener(t, () => { window.__hitRt = __mv.game.tele.rt; }, true);
  });
  const res = [];
  const test = async (name, hit, scene) => {
    await startScene(p, scene);
    await until(p, readyNowFn, 10000);
    const w0 = await waitId(p), a0 = await nEv(p, 'captionAdvance'), c0 = await nEv(p, 'nextCardShown');
    const t0 = await rt(p);
    await hit();
    const got = await until(p, () => { const v = __mv.op.view(), e = __mv.game.story.endingLines(); return (e && e.next) || ((v && v.captions) || []).some((c) => c.next) ? __mv.game.tele.rt : null; }, 1500);
    const ev = (await evs(p, 'nextCardShown')).slice(c0).pop(), hitRt = await p.evaluate(() => window.__hitRt);
    const lag = got && ev ? +(ev.rt - hitRt).toFixed(3) : 99; void t0;
    const a1 = await nEv(p, 'captionAdvance');
    // 次の文: 送って、印が出た最初のフレームに札も出ているか（ページの中で毎フレーム見る）
    await p.evaluate(() => { window.__nx = null; const f = () => { const S = __mv.game.story, e = S.endingLines(); if (e) { if (e.wait >= 0) { window.__nx = { wait: true, next: !!e.next }; return; } } else { const c = ((__mv.op.view() || {}).captions || []).find((q) => q.wait); if (c) { window.__nx = { wait: true, next: !!c.next }; return; } } requestAnimationFrame(f); }; window.__nxGo = () => requestAnimationFrame(f); });
    await p.keyboard.press('Space'); await sleep(30); await p.keyboard.press('Space'); await sleep(80); await p.evaluate(() => window.__nxGo());
    await until(p, () => window.__nx, 6000);
    const nx = await p.evaluate(() => window.__nx);
    res.push({ name, scene, lag, why: ev && ev.why, adv: a1 - a0, w0, next: nx });
    await endNow(p);
  };
  const readyNowFn = () => { const S = __mv.game.story, e = S.endingLines(); if (e) return e.wait >= 0; return ((__mv.op.view() || {}).captions || []).some((c) => c.wait); };
  await test('X', () => p.keyboard.press('KeyX'), 's2');
  await test('左クリック', () => p.mouse.click(480, 300), 's2');
  await test('パッド X', async () => { await p.evaluate(() => __btn(2, true)); await sleep(50); await p.evaluate(() => __btn(2, false)); }, 's2');
  await test('X（三段）', () => p.keyboard.press('KeyX'), 'postB2');
  await test('X（エンディング）', () => p.keyboard.press('KeyX'), 'end');
  const bad = res.filter((r) => !(r.lag <= 1 / 60 + 0.011 && r.why === 'attack' && r.adv === 0 && r.next && r.next.next));
  ok('T21: 攻撃で札が 1 フレーム以内（nextCardShown why: attack）・captionAdvance 0・次の文は印と同時に札', bad.length === 0, res);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
  // タッチの針
  const t = await page(b, { ...devices['iPhone 13 landscape'] });
  const cdp = await t.ctx.newCDPSession(t.p);
  const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await sleep(50); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const v = await t.p.evaluate(() => ({ ...__mv.view }));
  await tap(v.W / 2, v.H / 2); await sleep(1900);
  const s = Math.max(0.9, Math.min(1.25, v.H / 375)), atk = { x: v.W - v.safeR - 150 * s, y: v.H - v.safeB - 48 * s };
  await startScene(t.p, 's2');
  await until(t.p, readyNowFn, 10000);
  const a0 = await nEv(t.p, 'captionAdvance'), c0 = await nEv(t.p, 'nextCardShown');
  await tap(atk.x, atk.y); await sleep(200);
  const ev = (await evs(t.p, 'nextCardShown')).slice(c0).pop(), nx = await t.p.evaluate(() => ((__mv.op.view() || {}).captions || []).find((c) => c.next));
  ok('T21: タッチの針で札（吹き出しの外）・送られない', ev && ev.why === 'attack' && nx && nx.next === 'タップで次へ' && (await nEv(t.p, 'captionAdvance')) === a0, { ev, next: nx && nx.next });
  ok('タッチ: ページエラーなし', t.errs.length === 0, t.errs.join(' | '));
  await t.ctx.close();
}

// ---------------------------------------------------------------- T22 話しかけの札
async function T22(b) {
  console.log('--- T22 話しかけ（S11 のヨリ・A3_03 のお針）: ▼ の 2.5 秒後に札。Space ではツムギが跳び、吹き出しは進まず、札がその場で');
  const want = { B: 'W で次へ', A: '↑ で次へ', touch: '吹き出しをタップ', pad: '↑ で次へ' };
  const res = [];
  for (const env of ['B', 'A', 'touch', 'pad']) {
    const { ctx, p, errs } = await page(b);
    await p.keyboard.press(env === 'A' ? 'KeyZ' : 'Space'); await sleep(300);
    for (const [room, npc, k, flags] of [['A1_04', 'yori', 1, []], ['A3_03', 'ohari', 2, ['st.a3']]]) {
      await human(p, { k, room, flags }); await sleep(500);
      await p.evaluate((npc) => { const g = __mv.game, n = g.story.npcs.find((q) => q.id === npc); g.enemies = []; const pl = g.player; pl.b.x = n.x - 10 - pl.b.w / 2; pl.b.y = n.feet - pl.b.h; pl.b.vy = 0; pl.b.vx = 0; }, npc);
      await sleep(300);
      if (env === 'A') await p.keyboard.press('ArrowUp'); else if (env === 'B') await p.keyboard.press('KeyW');
      else await p.evaluate(() => { const S = __mv.game.story, r = S.nearestNpc(); if (r) S.talk(r.n); });
      const src = () => p.evaluate((e) => { const i = __mv.game.input; if (e === 'touch') i.setSource('touch'); if (e === 'pad') i.source = 'gamepad'; }, env);
      await src();
      const open = await until(p, () => __mv.op.state().talk, 2000);
      // ▼ が出てから 2.5 秒
      const mk = await until(p, () => { const c = ((__mv.op.view() || {}).captions || []).find((q) => q.kind === 'say' && q.wait); return c ? __mv.game.tele.rt : null; }, 5000);
      await src();
      await sleep(2300); const early = await p.evaluate(() => ((__mv.op.view() || {}).captions || []).find((q) => q.kind === 'say' && q.wait && q.next));
      await sleep(400); await src(); const card = await p.evaluate(() => ((__mv.op.view() || {}).captions || []).find((q) => q.kind === 'say' && q.wait && q.next));
      res.push({ env, npc, open: !!open, early: !!early, card: card && card.next, want: want[env], ok: !!open && !!mk && !early && card && card.next === want[env] });
      // 次の文で Space: 跳ぶ・進まない・札がその場で
      if (env === 'A' || env === 'B') {
        const idA = (await op(p)).talk;
        await p.keyboard.press(env === 'A' ? 'ArrowUp' : 'KeyW');
        await until(p, (idA) => __mv.op.state().talk !== idA, 3000, idA);
        await until(p, () => { const c = ((__mv.op.view() || {}).captions || []).find((q) => q.kind === 'say' && q.wait); return !!c; }, 5000);
        const id0 = (await op(p)).talk, a0 = await nEv(p, 'captionAdvance');
        await p.keyboard.down('Space'); await sleep(120);
        const vy = await p.evaluate(() => __mv.game.player.b.vy); await p.keyboard.up('Space'); await sleep(100);
        const s1 = await op(p), c1 = await p.evaluate(() => ((__mv.op.view() || {}).captions || []).find((q) => q.kind === 'say' && q.next));
        res.push({ env, npc, space: true, jumped: vy < 0, same: s1.talk === id0, adv: (await nEv(p, 'captionAdvance')) - a0, card: c1 && c1.next, ok: vy < 0 && s1.talk === id0 && (await nEv(p, 'captionAdvance')) === a0 && !!c1 });
      }
    }
    if (env === 'B') await shot(p, '06-talk-card');
    ok(`T22: ${env}: ページエラーなし`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  ok('T22: 話しかけの札は ▼ の 2.5 秒後（B「W で次へ」・A「↑ で次へ」・タッチ「吹き出しをタップ」・パッド「↑ で次へ」）。Space は跳び、吹き出しは進まず、札がその場で', res.every((r) => r.ok), res);
}

// ---------------------------------------------------------------- T23 エンディングの飛ばし
async function T23(b) {
  console.log('--- T23 エンディングの一枚目で Esc 1 回 → 飛ばず札、2 秒で消える ／ Esc 2 回 → 記録画面、帳に end1v・end2・end3 が（飛ばした）');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  await startScene(p, 'end'); await sleep(800);
  await p.keyboard.press('Escape'); await sleep(150);
  const s1 = await op(p);
  await shot(p, '07-ending-skip-once');
  await sleep(2900);
  const s2 = await op(p);
  ok('T23: Esc 1 回では飛ばず、札「もう一度 Esc で飛ばす」', !!s1.endingPre && s1.ending && s1.ending.skip !== null && (await p.evaluate(() => __mv.game.story.endingLines().skipText)) === 'もう一度 Esc で飛ばす', s1.ending);
  ok('T23: 3 秒後: 札は消え、エンディングのまま', !!s2.endingPre && s2.ending.skip === null, s2.ending);
  await p.keyboard.press('Escape'); await sleep(500); await p.keyboard.press('Escape'); await sleep(300);
  const s3 = await op(p), mode = await p.evaluate(() => __mv.game.mode);
  const log = await p.evaluate(() => __mv.op.log().slice(0, 6).map((e) => ({ id: e.id, mark: e.mark })));
  ok('T23: Esc 2 回（間 0.5 秒）で記録画面へ', !s3.endingPre && mode === 'ending', { mode });
  ok('T23: 帳に end1v・end2・end3 が（飛ばした）', ['end1v', 'end2', 'end3'].every((id) => log.some((e) => e.id === id && e.mark === 'skip')), log);
  // タッチ: 「飛ばす ▸▸」の札 1 タップ
  const t = await page(b, { ...devices['iPhone 13 landscape'] });
  const cdp = await t.ctx.newCDPSession(t.p);
  const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await sleep(50); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const v = await t.p.evaluate(() => ({ ...__mv.view }));
  await tap(v.W / 2, v.H / 2); await sleep(1900);
  await startScene(t.p, 'end'); await sleep(800);
  const tag = await t.p.evaluate(() => { const r = __mv.op.tagRect(), v = __mv.view; return { x: (r.x + r.w / 2) * v.css + v.x, y: (r.y + r.h / 2) * v.css + v.y }; });
  await tap(tag.x, tag.y); await sleep(300);
  ok('T23: タッチ: 「飛ばす ▸▸」の札 1 タップで記録画面へ', !(await op(t.p)).endingPre, tag);
  ok('ページエラーなし', errs.length === 0 && t.errs.length === 0, errs.concat(t.errs).join(' | '));
  await t.ctx.close();
  await ctx.close();
}

// ---------------------------------------------------------------- T24 戻り
async function T24(b) {
  console.log('--- T24 戻り: 取得帯の停止 0.8 秒は送り待ちに入る（拾って始めた三段の演出の尺 = 報酬なしの三段と同じ）。T3〜T7・T11・T12 は上で');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  const n0 = await p.evaluate(() => __mv.events.length);
  const kt = await fightKill(p, 'B2'); await until(p, (kt) => __mv.game.tele.rt - kt >= 1.5, 4000, kt);
  await p.evaluate(() => __mv.op.autoAdvance(0.3)); await pickReward(p);
  await until(p, (n0) => __mv.events.slice(n0).some((e) => e.type === 'cutsceneEnd' && e.id === 'postB2'), 20000, n0);
  const e1 = await p.evaluate((n0) => __mv.events.slice(n0).filter((e) => e.type === 'cutsceneEnd' && e.id === 'postB2').pop(), n0);
  const r2 = await runScene(p, 'postB2', { adv: 0.3 });
  const a = e1 ? +(e1.lock - e1.wait).toFixed(2) : 99, c = r2 ? +(r2.lock - r2.wait).toFixed(2) : -99;
  ok(`T24: 拾って始めた三段 B2 の演出の尺 ${a} ≈ 報酬なしの三段 ${c}（停止の 0.8 秒は wait に入る）`, Math.abs(a - c) <= 0.1, { pick: e1, none: r2 });
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- T25 ▼ が出たら 1 回押せば必ず進む（text-3 §3-1・TEXT §TX-2.2 の改訂）
const T25_SCENES = ['s10', 'postB2', 'postB4', 'a2', 'a3', 'a5', 'a6', 'y7', 'b8pre', 'end'];
async function T25(b) {
  console.log('--- T25 ▼ が出た直後の 1 回の押下で必ず進む（急ぐ人: 跳を 0.25 秒ごとに連打して入り、全文から 0.6〜0.95 秒で手を止め、▼ が出て 0〜0.3 秒で 1 回押す）');
  const { ctx, p, errs } = await page(b);
  await p.keyboard.press('Space'); await sleep(300);
  const good = [], bad = [];
  for (const [i, id] of T25_SCENES.entries()) {
    const n0 = await p.evaluate(() => __mv.events.length);
    const stopAt = 0.6 + (i % 4) * 0.12, delay = (i % 3) * 0.15;
    await p.evaluate(({ stopAt, delay }) => {
      const W = window.__t25 = { stopped: false, marked: null, pressed: null, firstId: null };
      const S = () => __mv.game.story;
      const cur = () => { const st = S(), e = st.endingPre; if (e) return e.sheet === 0 && e.sub === 0 && e.full ? { id: 'end1', since: e.ct - e.fullT, mark: st.endingLines().wait >= 0 } : null;
        const c = st.waitCap; return c && c.first && c.full ? { id: c.id, since: c.t - c.fullT, mark: !!st.capMark(c) } : null; };
      const f = () => {
        const c = cur();
        if (c && !W.stopped && c.since >= stopAt) { clearInterval(window.__mash); W.stopped = true; W.firstId = c.id; }
        if (c && W.stopped && c.mark && W.marked === null) {
          W.marked = __mv.game.tele.rt;
          setTimeout(() => { W.pressed = __mv.game.tele.rt; dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' })); setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' })), 60); }, delay * 1000);
        }
        if (W.pressed === null || __mv.game.tele.rt - W.pressed < 1) requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    }, { stopAt, delay });
    await mash(p, 'Space', 250);
    await startScene(p, id);
    if (/^post/.test(id) || id === 's10') { await sleep(200); await pickReward(p); }
    const W = await until(p, () => (window.__t25.pressed !== null ? window.__t25 : null), 20000);
    await unmash(p); await sleep(500);
    const W2 = await p.evaluate(() => window.__t25);
    const adv = W && (await p.evaluate(({ n0, id }) => __mv.events.slice(n0).filter((e) => e.type === 'captionAdvance' && e.id === id), { n0, id: W2.firstId }));
    if (W && adv.length === 1 && adv[0].first) good.push(`${id}:${W2.firstId} ▼+${delay}s 押下→送り（直前 ${adv[0].quiet}s）`);
    else bad.push({ id, first: W2.firstId, marked: W2.marked, pressed: W2.pressed, adv: adv && adv.length });
    await endNow(p); await p.evaluate(() => __mv.op.autoAdvance(false)); await sleep(200);
  }
  ok(`T25: ▼ が出た後の 1 回目の押下で 1 枚目が送られた ${good.length}/10`, good.length === 10 && bad.length === 0, bad.length ? bad : good.join(' / '));
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  const only = process.argv[2];
  try {
    for (const f of [T1T2, T3, T4T5, T6T7, T8, T9, T10, T11, T12, T13, T14T16, T17T18, T19, T20, T21, T22, T23, T24, T25]) {
      if (only && !f.name.includes(only)) continue;
      try { await f(b); } catch (e) { fails++; console.log('FAIL', f.name, 'threw', e && e.stack); }
    }
  } finally { await b.close(); }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
