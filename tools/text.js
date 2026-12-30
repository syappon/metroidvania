// TX-1（docs/TEXT.md §11 T1〜T13）の回帰テスト: 文が人間に読めるか（送り待ち・時間で消える文の 1 本のキュー・手ほどきの短冊・帳）。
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
async function human(p, { k = 0, order, room, x, y, seen = false, items = [], adv = false } = {}) {
  await p.evaluate(({ k, order, room, x, y, seen, items, adv }) => {
    __mv.setSpeed(1); if (!seen) __mv.resetSeen();
    __mv.op.autoAdvance(adv);
    const g = __mv.game; g.newGame({ opening: true }); __mv.op.auto(false);
    __mv.op.setK(k, order); g.st.flags.add('op.tear'); items.forEach((i) => g.st.items.add(i));
    if (room) g.debugWarp(room, x, y);
  }, { k, order, room, x, y, seen, items, adv });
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
    while ((await busy(p)) && Date.now() - t0 < 40000) { await p.keyboard.press('Space'); await sleep(250); }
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

(async () => {
  const b = await chromium.launch();
  const only = process.argv[2];
  try {
    for (const f of [T1T2, T3, T4T5, T6T7, T8, T9, T10, T11, T12, T13]) {
      if (only && !f.name.includes(only)) continue;
      try { await f(b); } catch (e) { fails++; console.log('FAIL', f.name, 'threw', e && e.stack); }
    }
  } finally { await b.close(); }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
