// プレイテスト text-1: 画面に出る文の「全文が出てから消えるまで」を実機（dist/index.html）で時系列に測る。
// 実行: node docs/playtest/text-1/measure.js（playwright は別途用意されたもの。install しない）。結果は同じ所に timeline.json とスクショ
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const URL = 'file://' + path.resolve(__dirname, '../../../dist/index.html');
const OUT = __dirname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = {};
async function until(p, fn, ms = 10000, arg) { const t0 = Date.now(); for (;;) { const v = await p.evaluate(fn, arg); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(40); } }
async function page(b) {
  const ctx = await b.newContext({ viewport: { width: 960, height: 544 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('__s')) { sessionStorage.setItem('__s', '1'); localStorage.clear(); } });
  const p = await ctx.newPage(); await p.goto(URL); await sleep(500);
  return { ctx, p };
}
// ページの中の記録器: 毎フレーム、見えている文を集めて区間にする
async function rec(p) {
  await p.evaluate(() => {
    const R = window.__rec = { t0: performance.now(), items: {}, lock: [], conc: 0, concAt: [] }; let lockOn = null;
    const mark = (k, full, out, extra) => { const t = (performance.now() - R.t0) / 1000; const it = R.items[k] || (R.items[k] = { first: t, full: null, out: null, last: t, ...extra }); it.last = t; if (full && it.full === null) it.full = t; if (out && it.out === null) it.out = t; };
    const f = () => {
      if (!R.stop) requestAnimationFrame(f);
      const g = __mv.game, v = __mv.op.view() || {}, s = __mv.op.state(), t = (performance.now() - R.t0) / 1000; const vis = [];
      for (const c of v.captions || []) { const n = c.lines.join('').length, full = c.chars >= n; const k = c.kind + ':' + c.lines.join('／'); mark(k, full, c.outK > 0, { kind: c.kind, wait: !!c.wait, speaker: c.speaker }); if (full && c.outK <= 0) vis.push(k); }
      if (g.banner) { const b = g.banner; if ((b.t > 0 || g.freezeT > 0) && b.t < 3.2) { const k = 'banner:' + b.title + '／' + b.desc; mark(k, b.t > 0 || g.freezeT < 0.6, b.t > 2.9, { kind: 'banner' }); vis.push(k); }
        if (b.tutorial && b.t > 0.8 && b.t < 4.0) { const k = 'tut:' + b.tutorial; mark(k, true, false, { kind: 'tut' }); vis.push(k); } }
      if (g.toast) { const k = 'toast:' + g.toast.text; mark(k, true, false, { kind: 'toast' }); vis.push(k); }
      if (g.bossBannerT > 0 && g.boss) { const k = 'boss:' + g.boss.name; mark(k, g.bossBannerT < 1.45, false, { kind: 'boss' }); vis.push(k); }
      const e = g.story.endingPre; if (e) { const el = g.story.endingLines(); const d = e.sheets[e.sheet]; const k = 'end:' + el.lines.join('／'); mark(k, e.st >= 0.45, false, { kind: 'ending' }); vis.push(k); if (el.voice) { if (e.st > d * 0.5) { const kv = 'endv:' + el.voice.join(''); mark(kv, e.st > d * 0.5 + 0.3, false, { kind: 'ending' }); vis.push(kv); } } }
      if (vis.length > R.conc) { R.conc = vis.length; R.concAt = vis.slice(); }
      if (vis.length >= 2) (R.multi || (R.multi = [])).push([Math.round(t * 100) / 100, vis.join(' ＋ ')]);
      if (s.locked && lockOn === null) lockOn = t; if (!s.locked && lockOn !== null) { R.lock.push([lockOn, t]); lockOn = null; }
    };
    f();
  });
}
async function stopRec(p, name) {
  const r = await p.evaluate(() => { const R = window.__rec; R.stop = true; const multi = []; let last = ''; for (const [t, s] of R.multi || []) { if (s !== last) multi.push([t, s]); last = s; } return { items: R.items, lock: R.lock, conc: R.conc, concAt: R.concAt, multi }; });
  for (const it of Object.values(r.items)) { it.visibleFull = it.full === null ? 0 : +((it.out ?? it.last) - it.full).toFixed(2); }
  results[name] = r; return r;
}
const shot = (p, n) => p.screenshot({ path: path.join(OUT, n + '.png') });
async function human(p, { k = 0, order, room, x, y, seen = false } = {}) {
  await p.evaluate(({ k, order, room, x, y, seen }) => { if (!seen) __mv.resetSeen(); const g = __mv.game; g.newGame({ opening: true }); __mv.op.auto(false); __mv.op.setK(k, order); g.st.flags.add('op.tear'); if (room) g.debugWarp(room, x, y); }, { k, order, room, x, y, seen });
}
const idle = (p, ms = 1500) => until(p, (ms) => { const R = window.__rec; const s = __mv.op.state(), g = __mv.game; const busy = s.scene || s.captions.length || s.queued.length || g.banner || g.toast || g.story.endingPre; if (busy) R.idleAt = performance.now(); else if (!R.idleAt) R.idleAt = performance.now(); return !busy && performance.now() - R.idleAt > ms; }, 40000, ms);

(async () => {
  const b = await chromium.launch();
  // ---- 1. タイトル → はじめから → S0（何も押さない）
  { const { ctx, p } = await page(b); await shot(p, '00-title');
    await p.keyboard.press('Space'); await rec(p);
    for (const ms of [800, 1600, 2600, 3600]) { await sleep(ms - (ms > 800 ? [800, 1600, 2600][[1600, 2600, 3600].indexOf(ms)] : 0)); await shot(p, `01-s0-${ms}ms`); }
    await idle(p, 1000); await stopRec(p, 'S0_noPress'); await ctx.close(); }
  // ---- 2. S2（何も押さない）: 0.5 秒ごとに撮る
  { const { ctx, p } = await page(b);
    await p.evaluate(() => { __mv.resetSeen(); __mv.game.newGame({ opening: true }); __mv.game.debugWarp('A1_02', 14, 14); }); await sleep(500);
    await rec(p); await p.evaluate(() => { const pl = __mv.game.player; pl.b.x = 16.5 * 16 - pl.b.w / 2; });
    await until(p, () => __mv.op.state().scene === 's2', 3000); const t0 = Date.now();
    for (let i = 1; i <= 22; i++) { await sleep(Math.max(0, t0 + i * 500 - Date.now())); await shot(p, `02-s2-${String(i * 5).padStart(3, '0')}`); }
    await idle(p, 1000); await stopRec(p, 'S2_noPress'); await ctx.close(); }
  // ---- 3. S2（人間: 帯が出きってから「0.8 + 字数/4」秒で読み終え、そこで Space）
  { const { ctx, p } = await page(b);
    await p.evaluate(() => { __mv.resetSeen(); __mv.game.newGame({ opening: true }); __mv.game.debugWarp('A1_02', 14, 14); }); await sleep(500);
    await rec(p); await p.evaluate(() => { const pl = __mv.game.player; pl.b.x = 16.5 * 16 - pl.b.w / 2; });
    await until(p, () => __mv.op.state().scene === 's2', 3000);
    const log = []; const fullAt = {}; const done = new Set(); const t0 = Date.now();
    while (Date.now() - t0 < 14000) {
      const v = await p.evaluate(() => (__mv.op.view()?.captions || []).map((c) => ({ k: c.lines.join('／'), n: c.lines.join('').length, full: c.chars >= c.lines.join('').length, kind: c.kind })));
      const now = (Date.now() - t0) / 1000;
      for (const c of v) if (c.full && fullAt[c.k] === undefined) fullAt[c.k] = { t: now, need: 0.8 + c.n / 4, kind: c.kind };
      for (const [k, f] of Object.entries(fullAt)) if (!done.has(k) && now - f.t >= f.need) { done.add(k); const still = v.some((c) => c.k === k); log.push({ line: k, kind: f.kind, fullAt: +f.t.toFixed(2), readDone: +(f.t + f.need).toFixed(2), stillOnScreen: still }); if (still && f.kind === 'say') { await p.keyboard.press('Space'); } }
      if (!(await p.evaluate(() => __mv.op.state().scene)) && now > 3 && Object.keys(fullAt).length && [...Object.keys(fullAt)].every((k) => done.has(k))) break;
      await sleep(30);
    }
    for (const [k, f] of Object.entries(fullAt)) if (!done.has(k)) log.push({ line: k, fullAt: +f.t.toFixed(2), readDone: +(f.t + f.need).toFixed(2), stillOnScreen: false });
    results.S2_reader = log; await stopRec(p, 'S2_readerRec'); await ctx.close(); }
  // ---- 4. S2（急ぐ人: 攻撃 X を 0.25 秒ごとに連打）
  { const { ctx, p } = await page(b);
    await p.evaluate(() => { __mv.resetSeen(); __mv.game.newGame({ opening: true }); __mv.game.debugWarp('A1_02', 14, 14); }); await sleep(500);
    await rec(p); await p.evaluate(() => { const pl = __mv.game.player; pl.b.x = 16.5 * 16 - pl.b.w / 2; });
    await until(p, () => __mv.op.state().scene === 's2', 3000); const t0 = Date.now();
    while (await p.evaluate(() => __mv.op.state().locked) && Date.now() - t0 < 12000) { await p.keyboard.press('KeyX'); await sleep(250); }
    results.S2_mashDur = (Date.now() - t0) / 1000; await sleep(1500); await stopRec(p, 'S2_mashX'); await ctx.close(); }
  // ---- 5. A1_03 見張りの一言＋頂上の語り
  { const { ctx, p } = await page(b); await human(p, { k: 0, room: 'A1_03', x: 15, y: 31 }); await rec(p); await sleep(1200); await shot(p, '03-a103-mihari');
    await p.evaluate(() => { const pl = __mv.game.player; pl.b.x = 15 * 16; pl.b.y = 9 * 16 - pl.b.h; pl.b.vy = 0; });
    await until(p, () => __mv.op.state().captions.some((c) => c.id === 's3b'), 5000); await sleep(1300); await shot(p, '04-a103-s3b');
    await idle(p); await stopRec(p, 'A1_03'); await ctx.close(); }
  // ---- 6. ★主軸イベント（何も押さない）
  const EV = { a2: { room: 'A2_02', x: 40, y: 14, k: 1 }, a3: { room: 'A3_03', k: 2 }, a5: { room: 'A5_19', x: 88, y: 14, k: 4, order: ['B3', 'B4', 'B5'] }, a6: { room: 'A6_15', x: 3, y: 14, k: 5 }, y7: { room: 'A7_13', k: 7 }, b8pre: { room: 'A8_11', x: 58, y: 25, k: 7 } };
  const SH = { a2: [1900, 2600], a3: [1600, 2300], a5: [1500, 3000], a6: [900, 1700], y7: [1500, 3300, 4800], b8pre: [1500, 2600] };
  for (const [id, at] of Object.entries(EV)) { const { ctx, p } = await page(b); await rec(p); await human(p, at);
    await until(p, (id) => __mv.op.state().scene === id, 8000, id); const t0 = Date.now();
    for (const ms of SH[id]) { await sleep(Math.max(0, t0 + ms - Date.now())); await shot(p, `05-${id}-${ms}ms`); }
    if (id === 'a3' || id === 'y7') { await idle(p, 800); await p.keyboard.press('KeyW'); await sleep(1200); await shot(p, `05-${id}-talk`); }
    await idle(p); await stopRec(p, 'ev_' + id); await ctx.close(); }
  // ---- 7. 撃破後の三段（B1〜B7）と k4
  const POST = [['B1', 0, []], ['B2', 1], ['B3', 2, ['B2']], ['B4', 3, ['B2', 'B3']], ['B5', 4, ['B2', 'B3', 'B4']], ['B6', 5, ['B2', 'B3', 'B4', 'B5']], ['B7', 6, ['B2', 'B3', 'B4', 'B5', 'B6']]];
  for (const [boss, k, order] of POST) { const { ctx, p } = await page(b); await human(p, { k, order: order || ['B2', 'B3', 'B4', 'B5', 'B6'], room: 'A1_09', x: 8, y: 14 }); await sleep(600);
    await p.evaluate(() => { __mv.game.story.npcs = []; }); // 糸車番などの一言を外して三段だけ測る
    await rec(p); await p.evaluate((bb) => { if (bb === 'B1') __mv.game.st.flags.delete('op.knot1'); __mv.game.showToast(`結び目「${({ B1: 'ハミカジリ', B2: '澱ナマズ', B3: '杼の番人', B4: '繭母', B5: '二色の仕立て人', B6: '風切り凧', B7: '霜縫いの鷺' })[bb]}」を縫い留めた`, 3); __mv.op.kill(bb); }, boss);
    if (boss === 'B5') { await until(p, () => __mv.op.state().captions.some((c) => c.id === 'memory5'), 8000); await sleep(1500); await shot(p, '06-post-B5-memory'); }
    if (boss === 'B4') { await until(p, () => __mv.op.state().captions.some((c) => c.id === 'turn4'), 15000); await sleep(1100); await shot(p, '06-post-B4-turn4'); }
    if (boss === 'B2') { await sleep(1000); await shot(p, '06-post-B2-guard+toast'); }
    await idle(p); await stopRec(p, 'post_' + boss); await ctx.close(); }
  // ---- 8. アイテム取得の帯＋手ほどき（A02）・トースト（結び目〜）と重なる場合
  { const { ctx, p } = await page(b); await human(p, { k: 1, room: 'A1_09', x: 8, y: 14 }); await sleep(600); await p.evaluate(() => { __mv.game.story.npcs = []; }); await rec(p);
    await p.evaluate(() => { __mv.game.collectItem('A02', false); }); await sleep(1200); await shot(p, '07-banner-A02'); await sleep(1000); await shot(p, '07-banner-A02-tut');
    await idle(p); await stopRec(p, 'banner_A02'); await ctx.close(); }
  { const { ctx, p } = await page(b); await human(p, { k: 1, room: 'A1_09', x: 8, y: 14 }); await sleep(600); await p.evaluate(() => { __mv.game.story.npcs = []; }); await rec(p);
    await p.evaluate(() => { __mv.game.showHint('strike', 5); }); await sleep(1000); await shot(p, '08-hint-strike');
    await idle(p); await stopRec(p, 'hint_strike'); await ctx.close(); }
  { const { ctx, p } = await page(b); await human(p, { k: 4, order: ['B2', 'B3', 'B4'], room: 'A5_09', x: 4, y: 14 }); await sleep(600); await rec(p);
    await p.evaluate(() => { __mv.game.showHint('dyeField', 4); __mv.game.bossBannerT = 1.6; }); await sleep(700); await shot(p, '08-hint-dyeField');
    await idle(p); await stopRec(p, 'hint_dye'); await ctx.close(); }
  // ---- 9. NPC に話しかける（A1_04 のヨリ k1: 2 行×2）と入室の一言（A1_09 k4: 糸車番なし・お針）
  { const { ctx, p } = await page(b); await human(p, { k: 1, room: 'A1_04', x: 3, y: 14 }); await sleep(800); await rec(p);
    await p.keyboard.press('KeyW'); await sleep(900); await shot(p, '09-talk-yori-s11a'); await sleep(1900); await shot(p, '09-talk-yori-s11b');
    await idle(p); await stopRec(p, 'talk_yori'); await ctx.close(); }
  { const { ctx, p } = await page(b); await rec(p); await human(p, { k: 2, order: ['B3'], room: 'A1_09', x: 8, y: 14 }); await sleep(1500); await shot(p, '09-auto-A1_09');
    await idle(p); await stopRec(p, 'auto_A1_09'); await ctx.close(); }
  // ---- 10. エンディング（初回・2 回目）
  for (const first of [true, false]) { const { ctx, p } = await page(b); await human(p, { k: 7, room: 'A8_10', seen: !first }); await sleep(500);
    if (!first) await p.evaluate(() => { __mv.game.story.markSeen('end'); });
    await rec(p); await p.evaluate(() => __mv.game.beginEnding()); const t0 = Date.now();
    if (first) for (const ms of [1000, 2600, 4200, 6800]) { await sleep(Math.max(0, t0 + ms - Date.now())); await shot(p, `10-ending-${ms}ms`); }
    await until(p, () => !__mv.game.story.endingPre, 15000); await sleep(300); await stopRec(p, first ? 'ending_first' : 'ending_again'); await ctx.close(); }
  // ---- 11. セーブのトースト・刺繍文
  { const { ctx, p } = await page(b); await human(p, { k: 1, room: 'A1_09', x: 19, y: 14 }); await sleep(600); await p.evaluate(() => { __mv.game.story.npcs = []; }); await rec(p);
    await p.evaluate(() => __mv.game.showToast('糸を巻き直した（セーブ）', 1.5)); await sleep(500); await shot(p, '11-save-toast');
    await idle(p, 500); await stopRec(p, 'save_toast'); await ctx.close(); }
  await b.close();
  fs.writeFileSync(path.join(OUT, 'timeline.json'), JSON.stringify(results, null, 1));
  console.log('done');
})().catch((e) => { console.error(e); fs.writeFileSync(path.join(OUT, 'timeline.json'), JSON.stringify(results, null, 1)); process.exit(1); });
