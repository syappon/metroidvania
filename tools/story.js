// 物語の背骨（docs/STORY.md ST-1 の P0: SW1〜SW6）の回帰テスト。実際の page.keyboard / page.mouse / タッチ（CDP）/ 偽のゲームパッドで操作する。
// 実行: npm run build && node tools/story.js（playwright は別途用意されたものを使う。install しない）
// スクリーンショットは docs/story/impl/ に書く
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');
const URL = process.env.URL || 'file://' + path.resolve(__dirname, '../dist/index.html');
const OUT = path.resolve(__dirname, '../docs/story/impl');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (n, c, i = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, typeof i === 'string' ? i : JSON.stringify(i)); };
const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png') });
const op = (p) => p.evaluate(() => __mv.op.state());
const evs = (p, re) => p.evaluate((re) => __mv.events.filter((e) => new RegExp(re).test(e.type)).map((e) => ({ ...e })), re);
async function until(p, fn, ms = 10000, arg) {
  const t0 = Date.now();
  for (;;) { const v = await p.evaluate(fn, arg); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(40); }
}
async function page(b, opts = {}, hash = '') {
  const ctx = await b.newContext({ viewport: { width: 960, height: 544 }, ...opts });
  if (opts.seed !== undefined) await ctx.addInitScript((raw) => { const nav = performance.getEntriesByType('navigation')[0]; if (!(nav && nav.type === 'reload') && !sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.clear(); for (const [k, v] of Object.entries(raw)) localStorage.setItem(k, v); } }, opts.seed);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(URL + hash); await sleep(400);
  return { ctx, p, errs };
}
/** 人間と同じ（opening: true・演出を止めない）で始め、k を n にして部屋へ */
async function human(p, { k = 0, order, room, x, y, seen = false, items = [] } = {}) {
  await p.evaluate(({ k, order, room, x, y, seen, items }) => {
    if (!seen) __mv.resetSeen();
    const g = __mv.game; g.newGame({ opening: true }); __mv.op.auto(false);
    __mv.op.setK(k, order); g.st.flags.add('op.tear'); items.forEach((i) => g.st.items.add(i));
    if (room) g.debugWarp(room, x, y);
  }, { k, order, room, x, y, seen, items });
}
/** 演出の場面の秒・ロックの秒（cutsceneEnd） */
const lastEnd = async (p, id) => (await evs(p, 'cutsceneEnd')).filter((e) => e.id === id).pop();

// STORY §5.2・§5.3 の文（テストの期待値）
const GUARD = { B2: '「水は、また里へ流れる」', B3: '「機を……織り手様の機を」', B4: '「繭の子らを、頼みます」', B5: '「朱も藍も、もとは一本の糸」', B6: '「風よ、里へ吹け」', B7: '「門は開く。行け、針の子」' };
const MEMORY = { 2: 'はじめに、ひとりの織り手。', 3: '布地ごとに、守り手を置き', 4: 'やがて織り手は、布をほどく。', 5: '針の子は、糸口を里へ運び', 6: '老いた手は、糸口の糸で', 7: '擦り切れた布を、織り手は' };
const VOICE = { 2: '端の布が、まだ逆らうか', 3: '針の子よ。なぜ縫う', 4: 'その糸口、返してもらう', 5: 'おまえの糸も、我が糸', 6: '擦り切れた布を、なぜ繕う', 7: '来るがいい。' };
// STORY §6.1 のロック上限（初回 / 2 回目以降）
const LOCK = { a2: [2.0, 0], a3: [2.5, 0.8], a5: [2.0, 0.8], a6: [2.0, 1.0], y7: [6.0, 2.0], b8pre: [3.0, 1.0] };
const EVENT_AT = {
  a2: { room: 'A2_02', x: 40, y: 14, k: 1 }, a3: { room: 'A3_03', k: 2 }, a5: { room: 'A5_19', x: 88, y: 14, k: 4, order: ['B3', 'B4', 'B5'] },
  a6: { room: 'A6_15', x: 3, y: 14, k: 5 }, y7: { room: 'A7_13', k: 7 }, b8pre: { room: 'A8_11', x: 58, y: 25, k: 7 },
};

/** 撃破後の三段（SW1）を、帯が出るたびに読んで返す（文と順序） */
async function watchPost(p, until_) {
  return p.evaluate((until_) => new Promise((res) => {
    const seen = [], t0 = performance.now();
    const f = () => {
      const s = __mv.op.state();
      for (const c of s.captions) if (c.kind !== 'say' && !seen.some((x) => x.id === c.id)) seen.push({ id: c.id, kind: c.kind, line: c.lines[0], lines: c.lines, t: Math.round(performance.now() - t0) });
      if (s.objective === until_ || performance.now() - t0 > 25000) res({ seen, obj: s.objective, stage: s.stage, k: s.k }); else requestAnimationFrame(f);
    };
    f();
  }), until_);
}

async function postBoss(b) {
  console.log('--- SW1 撃破後の三段（守り手の礼 → 結び目の記憶 → ほどく者の声）を k ごとに');
  const { ctx, p, errs } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  const order = ['B2', 'B3', 'B4', 'B5', 'B6', 'B7'];
  for (let k = 2; k <= 7; k++) {
    const boss = order[k - 2];
    await human(p, { k: k - 1, order, room: 'A1_09' }); await sleep(500);
    await p.evaluate(() => __mv.setSpeed(3));
    await p.evaluate((b) => __mv.op.kill(b), boss);
    const want = k === 7 ? '芯の門へ ― 結び目 7/7' : `芯へ ― 結び目 ${k}/7`;
    const r = await watchPost(p, want);
    await p.evaluate(() => __mv.setSpeed(1));
    const ids = r.seen.map((x) => x.id);
    const wantIds = ['guard' + boss, 'memory' + k, 'voice' + k, ...(k === 4 ? ['turn4'] : [])];
    ok(`k${k}（${boss}）: 帯の順 ${wantIds.join('→')}`, JSON.stringify(ids) === JSON.stringify(wantIds), ids);
    const line = (id) => (r.seen.find((x) => x.id === id) || {}).line;
    ok(`k${k}: 守り手「${GUARD[boss]}」・記憶「${MEMORY[k]}」・声「${VOICE[k]}」`, line('guard' + boss) === GUARD[boss] && line('memory' + k) === MEMORY[k] && line('voice' + k) === VOICE[k], r.seen.map((x) => x.line));
    if (k === 4) {
      const t4 = r.seen.find((x) => x.id === 'turn4') || {};
      ok('k4: 語り 2 行「里の要が、また鳴る。」／「長老の姿が、ない。」（§15.2）', JSON.stringify(t4.lines) === JSON.stringify(['里の要が、また鳴る。', '長老の姿が、ない。']), t4.lines);
      const m4 = r.seen.find((x) => x.id === 'memory4') || {};
      ok('k4: 記憶 4 の 2 行目「昔の針の子が、糸口を断った。」（§15.4-2）', m4.lines && m4.lines[1] === '昔の針の子が、糸口を断った。', m4.lines);
    }
    ok(`k${k}: 目的の短冊は三段の後に「${want}」`, r.obj === want, r.obj);
    if (k === 4) { await sleep(100); await shot(p, '01-post-k4'); }
  }
  // 順不同: A3 を先に（B3 が 2 体目）でも k2 の記憶と声
  await human(p, { k: 1, room: 'A1_09' }); await sleep(400);
  await p.evaluate(() => __mv.setSpeed(3)); await p.evaluate(() => __mv.op.kill('B3'));
  const r2 = await watchPost(p, '芯へ ― 結び目 2/7'); await p.evaluate(() => __mv.setSpeed(1));
  ok('順不同: B3 が 2 体目でも「守り手 B3 → 記憶 2 → 声 2」', JSON.stringify(r2.seen.map((x) => x.id)) === JSON.stringify(['guardB3', 'memory2', 'voice2']), r2.seen.map((x) => x.id));
  // 撮影用: 実時間で各帯
  await human(p, { k: 2, room: 'A3_25' }); await sleep(500);
  await p.evaluate(() => __mv.op.kill('B4'));
  for (const [id, name] of [['guardB4', '02-post-guard'], ['memory3', '03-post-memory'], ['voice3', '04-post-voice']]) {
    await until(p, (id) => __mv.op.state().captions.some((c) => c.id === id), 9000, id); await sleep(500); await shot(p, name);
  }
  // 部屋を出ても帯は次の部屋で最後まで（OPENING §14-1 と同じ規則）
  await human(p, { k: 3, room: 'A4_25' }); await sleep(500);
  await p.evaluate(() => { __mv.op.kill('B5'); });
  await until(p, () => __mv.op.state().captions.some((c) => c.id === 'guardB5'), 3000);
  await p.evaluate(() => __mv.game.debugWarp('A4_24'));
  const left = await op(p);
  ok('部屋を出た時点で終わりの状態（目的 4/7・段は転）', left.objective === '芯へ ― 結び目 4/7' && left.stage === 'ten' && !left.scene, left);
  const rl = await p.evaluate(() => new Promise((res) => { const seen = [], t0 = performance.now(); const f = () => { for (const c of __mv.op.state().captions) if (!seen.includes(c.id)) seen.push(c.id); if (seen.includes('turn4') || performance.now() - t0 > 15000) res(seen); else requestAnimationFrame(f); }; f(); }));
  const room = await p.evaluate(() => __mv.game.room.def.id);
  ok('部屋を出ても記憶・声・語りが次の部屋で続く', ['memory4', 'voice4', 'turn4'].every((id) => rl.includes(id)) && room === 'A4_24', { seen: rl, room });
  // 計測（SW6）
  const beats = await evs(p, 'storyBeat|worldStage');
  const sb = beats.filter((e) => e.type === 'storyBeat' && e.id === 'memory4').pop();
  ok('計測: storyBeat { id, kind, k, room }', sb && sb.kind === 'memory' && sb.k === 4 && typeof sb.room === 'string', sb);
  ok('計測: worldStage { k } が変わった時', beats.some((e) => e.type === 'worldStage' && e.k === 4 && e.stage === 'ten'), beats.filter((e) => e.type === 'worldStage').map((e) => e.k + e.stage).join(' '));
  // 2 回目以降の周回: 同じ k の記憶は文を出さない（守り手と声は出る）
  await human(p, { k: 1, room: 'A1_09' }); await sleep(400);
  await p.evaluate(() => __mv.setSpeed(3)); await p.evaluate(() => __mv.op.kill('B2'));
  await watchPost(p, '芯へ ― 結び目 2/7'); await p.evaluate(() => __mv.setSpeed(1));
  await human(p, { k: 1, room: 'A1_09', seen: true }); await sleep(400);
  await p.evaluate(() => __mv.setSpeed(3)); await p.evaluate(() => __mv.op.kill('B2'));
  const r3 = await watchPost(p, '芯へ ― 結び目 2/7'); await p.evaluate(() => __mv.setSpeed(1));
  ok('2 回目の周回: 記憶の文なし（守り手・声だけ）', JSON.stringify(r3.seen.map((x) => x.id)) === JSON.stringify(['guardB2', 'voice2']), r3.seen.map((x) => x.id));
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/** k4 の帯（turn4）が出る瞬間と消えるまでを実時間で見る（ST-2 §15.2） */
async function watchTurn4(p, id) {
  return p.evaluate((id) => new Promise((res) => {
    const t0 = performance.now(); let prev = __mv.sfxCount.rumble || 0, on = null, r = null;
    const f = () => {
      const s = __mv.op.state(), c = s.captions.find((x) => x.id === id), now = __mv.sfxCount.rumble || 0;
      if (c && !on) {
        const v = (__mv.op.view() || {}).captions || [];
        on = performance.now();
        r = { lines: c.lines, kind: c.kind, rumble: now - prev, shake: __mv.game.shakeT, scene: (v.find((x) => x.kind === 'narr') || {}).scene, locked: s.locked, obj: s.objective, others: s.captions.filter((x) => x.kind !== 'say').map((x) => x.id) };
      }
      prev = now;
      if (on && !c) { r.ms = Math.round(performance.now() - on); r.lockedAfter = __mv.op.state().locked; res(r); return; }
      if (performance.now() - t0 > 25000) { res(r || { timeout: true, seen: s.captions.map((x) => x.id) }); return; }
      requestAnimationFrame(f);
    };
    f();
  }), id);
}
async function turn4(b) {
  console.log('--- ST-2 k4 の転: 里の小窓付きの語り 2 行（初回 3.0 秒・2 回目 1.5 秒、ロックなし、rumble と揺れ 0.2、目的は不変）');
  const { ctx, p, errs } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  await human(p, { k: 3, room: 'A4_25' }); await sleep(500);
  await p.evaluate(() => __mv.op.kill('B5'));
  const r = await watchTurn4(p, 'turn4');
  ok('k4: 帯 turn4 は語り（narr）2 行', r && r.kind === 'narr' && JSON.stringify(r.lines) === JSON.stringify(['里の要が、また鳴る。', '長老の姿が、ない。']), r);
  ok('k4: 帯の小窓 CaptionView.scene = sato4', r && r.scene === 'sato4', r && r.scene);
  ok('k4: 帯が出る瞬間に sfx(rumble) 1 回・揺れ 0.2', r && r.rumble === 1 && r.shake > 0.15 && r.shake <= 0.2 + 1e-9, r && { rumble: r.rumble, shake: r.shake });
  ok('k4: ロックなし（出ている間もその後も）', r && !r.locked && !r.lockedAfter, r);
  ok('k4: 初回の尺 3.0 秒（＋消え 0.3）', r && r.ms >= 3100 && r.ms <= 3700, r && r.ms);
  await until(p, () => __mv.op.state().objective === '芯へ ― 結び目 4/7', 4000);
  ok('k4: 目的の短冊は「芯へ ― 結び目 4/7」のまま', (await op(p)).objective === '芯へ ― 結び目 4/7', (await op(p)).objective);
  const sb = (await evs(p, 'storyBeat')).filter((e) => e.id === 'turn4').pop();
  ok('計測: storyBeat { id: turn4, kind: turn, k: 4, scene: sato4 }', sb && sb.kind === 'turn' && sb.k === 4 && sb.scene === 'sato4', sb);
  // 撮影（小窓の位置の確認用）
  await human(p, { k: 3, room: 'A4_25' }); await sleep(500);
  await p.evaluate(() => __mv.op.kill('B5'));
  await until(p, () => __mv.op.state().captions.some((c) => c.id === 'turn4'), 15000); await sleep(1200); await shot(p, '20-post-k4-sato4');
  // 2 回目以降の周回（tsumugi_seen_v1 に turn4）: 2 行目だけ 1.5 秒
  await until(p, () => !__mv.op.state().captions.length, 6000);
  await human(p, { k: 3, room: 'A4_25', seen: true }); await sleep(500);
  ok('2 回目: 一度見た記録に turn4', (await op(p)).seen.includes('turn4'), (await op(p)).seen);
  await p.evaluate(() => __mv.op.kill('B5'));
  const r2 = await watchTurn4(p, 'turn4s');
  ok('2 回目: 帯 turn4s は「長老の姿が、ない。」1 行・小窓あり', r2 && JSON.stringify(r2.lines) === JSON.stringify(['長老の姿が、ない。']) && r2.scene === 'sato4', r2);
  ok('2 回目: 尺 1.5 秒（＋消え 0.3）・rumble・ロックなし', r2 && r2.ms >= 1600 && r2.ms <= 2200 && r2.rumble === 1 && !r2.locked, r2 && { ms: r2.ms, rumble: r2.rumble });
  const sb2 = (await evs(p, 'storyBeat')).filter((e) => e.id === 'turn4').pop();
  ok('2 回目: 計測の id は turn4 のまま', sb2 && sb2.scene === 'sato4' && sb2.k === 4, sb2);
  // 4 体目が B2 でも同じ（順 B）
  await human(p, { k: 3, order: ['B3', 'B4', 'B5'], room: 'A2_19' }); await sleep(500);
  await p.evaluate(() => __mv.op.kill('B2'));
  const r3 = await watchTurn4(p, 'turn4');
  ok('順 B（B2 が 4 体目）でも k4 の帯と小窓', r3 && r3.scene === 'sato4' && r3.lines.length === 2, r3);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

async function a2more(b) {
  console.log('--- ST-2 §15.4-3 A2_02 の水門番: x42・一言「引かれる……逃げな」（ロックは 2.0 のまま）・糸は空へ・献花 x43.2・解除直後の被弾');
  const { ctx, p, errs } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  await human(p, { ...EVENT_AT.a2 });
  const npcX = await p.evaluate(() => { const n = __mv.game.story.npcs.find((q) => q.id === 'suimon'); return n && n.x; });
  ok('a2: 水門番の npc は x42（中心 680px）', npcX === 42 * 16 + 8, npcX);
  await until(p, () => __mv.op.state().scene === 'a2', 6000);
  const say = await until(p, () => { const s = __mv.op.state(), c = s.captions.find((x) => x.id === 'a2s'); return c ? { lines: c.lines, locked: s.locked, t: s.t } : null; }, 3000);
  ok('a2: 手を伸ばす間に水門番「引かれる……逃げな」（ロック中・吹き出し）', say && say.lines[0] === '引かれる……逃げな' && say.locked && say.t <= 0.7, say);
  // 粒が出る瞬間は描画の重さで前後するので、出るまで待って取る
  const ps = (await until(p, () => { const a = __mv.game.particles.filter((q) => q.color === '#3a4a78').map((q) => ({ vx: q.vx, vy: q.vy })); return a.length ? a : null; }, 3000)) || [];
  ok('a2: ほどけた糸は真上〜右上へ昇る（vx 0〜30・vy < 0）', ps.length > 0 && ps.every((q) => q.vx >= 0 && q.vx <= 30 && q.vy < 0), ps.slice(0, 3));
  await until(p, () => !__mv.op.state().scene, 4000);
  const e = await lastEnd(p, 'a2');
  ok('a2: ロックは延ばさない（≤ 2.0 秒）', e && e.lock <= 2.05, e);
  const a2a = await until(p, () => __mv.op.state().captions.find((c) => c.id === 'a2a'), 3000);
  ok('a2: 続けて語り a2a', !!a2a, a2a);
  // 抜け殻と献花（B2 の後）
  await human(p, { k: 2, order: ['B2'], room: 'A2_02', x: 40, y: 14, seen: true }); await sleep(500);
  const v = await p.evaluate(() => { const v = __mv.op.view() || {}; return { deco: (v.deco || []).filter((d) => d.k === 'offering').map((d) => d.x), husk: (v.tale || []).filter((t) => t.who === 'husk').map((t) => t.x) }; });
  ok('a2 の後: 抜け殻は x42（680px）・献花は x43.2', JSON.stringify(v.deco) === '[43.2]' && JSON.stringify(v.husk) === '[680]', v);
  // 歩いて入る: 起点は x≈29.5（npc が画面の内側 32px）。解除直後 1.5 秒の被弾を見る
  await human(p, { ...EVENT_AT.a2, x: 20 }); await sleep(300);
  await p.keyboard.down('KeyD'); await until(p, () => __mv.op.state().scene === 'a2', 8000); await p.keyboard.up('KeyD');
  const hp0 = await p.evaluate(() => __mv.getState().hp); // 歩いて来る途中の E1 との接触は数えない（ST-1 の x46 でも同じ）
  const at = await p.evaluate(() => __mv.game.player.cx / 16);
  ok('a2: 歩いて入ると起点は x≈29.5', Math.abs(at - 29.5) < 1.5, at.toFixed(2));
  await until(p, () => !__mv.op.state().locked, 4000); await sleep(1500);
  const hp1 = await p.evaluate(() => __mv.getState().hp);
  ok('a2: 解除直後 1.5 秒、その場で被弾しない', hp1 === hp0, { hp0, hp1 });
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

async function village(b) {
  console.log('--- SW2 里（A1）が k で変わる（k4: ヨリがいない・干し布が東へ・紅の大糸・見張りの一言）');
  const { ctx, p, errs } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  const look = () => p.evaluate(() => { const s = __mv.op.state(), v = __mv.op.view() || {}; return { npcs: s.npcs.map((n) => n.id), fp: v.folkPull, pull: v.rift && v.rift.pull, crowd: (v.npcs || []).filter((n) => n.who === 'crowd').map((n) => n.pose), stage: s.stage }; });
  await human(p, { k: 3, room: 'A1_04', x: 4, y: 14 }); await sleep(700);
  const k3 = await look();
  ok('k3: 広場にヨリ（k3 の台詞）・干し布は垂れる', k3.npcs.includes('yori3') && k3.fp === 'limp' && !k3.pull, k3);
  await p.evaluate(() => { const pl = __mv.game.player; pl.b.x = 2 * 16 + 8 - pl.b.w / 2 + 4; __mv.game.enemies = []; }); await sleep(200);
  await p.keyboard.press('ArrowUp'); await sleep(300);
  const y3 = await until(p, () => __mv.op.state().captions.find((c) => c.id === 'yk3a'), 2000);
  ok('k3: ヨリ「守り手どもも、もとは善い者」', y3 && y3.lines[0] === '守り手どもも、もとは善い者', y3);
  await until(p, () => __mv.op.state().captions.some((c) => c.id === 'yk3b'), 4000);
  await sleep(300); await shot(p, '05-village-k3-yori');
  // k3 → k4: 撃破で転ずる
  await p.evaluate(() => __mv.setSpeed(3)); await p.evaluate(() => __mv.op.kill('B5'));
  await watchPost(p, '芯へ ― 結び目 4/7'); await p.evaluate(() => __mv.setSpeed(1));
  await p.evaluate(() => __mv.game.debugWarp('A1_04', 4, 14)); await sleep(700);
  const k4 = await look();
  ok('k4: ヨリがいない・干し布が東へ引かれる（pulled）・紅の大糸が張る（pull 0.3）・群衆がおびえる', !k4.npcs.some((n) => n.startsWith('yori')) && k4.fp === 'pulled' && Math.abs(k4.pull - 0.3) < 1e-6 && k4.crowd.includes('cower') && k4.stage === 'ten', k4);
  await shot(p, '06-village-k4-plaza');
  await p.evaluate(() => __mv.game.debugWarp('A1_03', 18, 31)); await sleep(900);
  const m = await until(p, () => __mv.op.state().captions.find((c) => c.id === 'm4a'), 4000);
  ok('k4: 見張りの入室の一言「長老が、東へ発った」', m && m.lines[0] === '長老が、東へ発った', m);
  await sleep(300); await shot(p, '07-village-k4-mihari');
  await p.evaluate(() => __mv.game.debugWarp('A1_02', 40, 14)); await sleep(700);
  const k4b = await look();
  ok('k4: A1_02 の干し布も東へ', k4b.fp === 'pulled', k4b);
  await shot(p, '08-village-k4-kaname');
  // k3 では見張りは導入の台詞のまま、k7 は糸車番が「要が、芯へ引かれとる」
  await human(p, { k: 7, room: 'A1_09' }); await sleep(900);
  const it = await until(p, () => __mv.op.state().captions.find((c) => c.id === 'it7a'), 4000);
  ok('k7: 糸車番「要が、芯へ引かれとる」', !!it, it);
  // 避難者（その守り手の後だけ）
  await human(p, { k: 3, order: ['B2', 'B3'], room: 'A1_04', x: 30, y: 14 }); await sleep(900);
  const ref = await look();
  ok('避難者: B2 の後に渡し守が広場に', ref.npcs.includes('watashi'), ref.npcs);
  const wa = await until(p, () => __mv.op.state().captions.find((c) => c.kind === 'say' && /^wa/.test(c.id)), 3000);
  ok('渡し守: k3 の入室の一言は「水が、里へ戻ってきた」', wa && wa.id === 'wa1' && wa.lines[0] === '水が、里へ戻ってきた', wa);
  await human(p, { k: 4, order: ['B2', 'B3', 'B4'], room: 'A1_04', x: 30, y: 14 }); await sleep(900);
  const wa4 = await until(p, () => __mv.op.state().captions.find((c) => c.kind === 'say' && /^wa/.test(c.id)), 3000);
  ok('渡し守: k≥4 の入室の一言は「長老を、東の道で見た」（wa1 は出さない。§15.4-1）', wa4 && wa4.id === 'wa4' && wa4.lines[0] === '長老を、東の道で見た' && (await op(p)).npcs.some((n) => n.id === 'watashi'), wa4);
  await p.evaluate(() => { const pl = __mv.game.player, n = __mv.op.state().npcs.find((q) => q.id === 'watashi'); pl.b.x = n.x - pl.b.w / 2 - 6; __mv.game.enemies = []; });
  await until(p, () => !__mv.op.state().captions.some((c) => c.kind === 'say'), 5000); await sleep(300);
  await p.keyboard.press('ArrowUp');
  const wt = await until(p, () => { const c = __mv.op.state().captions.filter((c) => c.kind === 'say').map((c) => c.id); return c.length ? c : null; }, 3000);
  const wq = await p.evaluate(() => __mv.op.state());
  ok('渡し守: k≥4 で ↑ は「長老を…」→「古井戸の底が光っとった」', wt && wt[0] === 'wa4', { wt, caps: wq.captions.map((c) => c.id) });
  await human(p, { k: 2, order: ['B3'], room: 'A1_04', x: 30, y: 14 }); await sleep(700);
  const ref2 = await look();
  ok('避難者: B2 前は渡し守はいない', !ref2.npcs.includes('watashi'), ref2.npcs);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/** ★の終わりの状態（見ても飛ばしても同じか比べる） */
const endState = (p) => p.evaluate(() => new Promise((res) => {
  const take = () => { const s = __mv.op.state(); if (s.locked || s.scene) { requestAnimationFrame(take); return; } res({ flags: s.flags.filter((f) => f.startsWith('st.')).sort(), npcs: s.npcs.map((n) => n.id + ':' + n.x).sort(), cam: !!__mv.game.story.camOv }); };
  take();
}));

async function events(b) {
  console.log('--- SW3・SW4 主軸イベント（A2_02・A3_03・A5_19・A6_15・A7_13・A8_11）: ロック秒・終わりの状態・2 回目の短縮');
  const { ctx, p, errs } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  const locks = { first: {}, second: {} };
  const shots = { a2: [1100, '09-a2-unravel'], a3: [1500, '10-a3-nametag'], a5: [900, '11-a5-stage'], a6: [1000, '12-a6-pulled'], y7: [4400, '13-y7-yori'], b8pre: [1600, '14-b8pre'] };
  for (const id of Object.keys(LOCK)) {
    const at = EVENT_AT[id];
    // 初回（入力なしで最後まで）
    await human(p, { ...at });
    const st = await until(p, (id) => __mv.op.state().scene === id, 6000, id);
    if (id === 'a2' && !st) { // 水門番が画面に入る位置まで歩く
      await p.keyboard.down('KeyD'); await until(p, () => __mv.op.state().scene === 'a2', 6000); await p.keyboard.up('KeyD');
    }
    const started = (await op(p)).scene === id;
    ok(`${id}: ${at.room} の初回入室で始まる（ロック）`, started && (await op(p)).locked, await op(p));
    if (shots[id]) { await sleep(shots[id][0]); await shot(p, shots[id][1]); }
    const full = await endState(p);
    const e1 = await lastEnd(p, id);
    locks.first[id] = e1 ? e1.lock : 99;
    ok(`${id}: 初回のロック ${e1 && e1.lock} 秒 ≤ ${LOCK[id][0]}`, e1 && !e1.skipped && e1.lock <= LOCK[id][0] + 0.05 && e1.lock >= LOCK[id][0] - 0.8, e1);
    if (id === 'a3') { // お針は ↑ で a3b
      await p.evaluate(() => { const pl = __mv.game.player, n = __mv.game.story.npcs.find((q) => q.id === 'ohari'); pl.b.x = n.x - pl.b.w / 2 - 6; pl.b.y = n.feet - pl.b.h - 2; __mv.game.enemies = []; }); await sleep(300);
      await p.keyboard.press('ArrowUp');
      const t = await until(p, () => __mv.op.state().captions.find((c) => c.id === 'a3b1'), 3000);
      ok('a3: お針に ↑ で「女工はみな、芯へ引かれた」', t && t.lines[0] === '女工はみな、芯へ引かれた', t);
    }
    if (id === 'y7') {
      await p.evaluate(() => { const pl = __mv.game.player, n = __mv.game.story.npcs.find((q) => q.id === 'yori7'); pl.b.x = n.x - pl.b.w / 2 - 6; __mv.game.enemies = []; }); await sleep(300);
      await p.keyboard.press('ArrowUp');
      const t = await until(p, () => __mv.op.state().captions.find((c) => c.id === 'y7d1'), 3000);
      ok('y7: 以後ヨリは ↑ で「引かれても、縫い留めよ」', !!t, t);
    }
    if (id === 'a2') {
      const a2a = await until(p, () => __mv.op.state().captions.find((c) => c.id === 'a2a'), 3000);
      ok('a2: 解除後に語り「ほどけた糸は、芯へ流れた。」（ロックなし）', a2a && a2a.lines[0] === 'ほどけた糸は、芯へ流れた。' && !(await op(p)).locked, a2a);
    }
    // 飛ばす（Esc 2 回）: 終わりの状態が同じ
    await human(p, { ...at });
    if (id === 'a2') { await p.keyboard.down('KeyD'); await until(p, () => __mv.op.state().scene === 'a2', 6000); await p.keyboard.up('KeyD'); }
    else await until(p, (id) => __mv.op.state().scene === id, 6000, id);
    await sleep(150); await p.keyboard.press('Escape'); await sleep(60); await p.keyboard.press('Escape');
    const skip = await endState(p);
    const e2 = await lastEnd(p, id);
    ok(`${id}: Esc 2 回で飛ばせて、終わりの状態が同じ`, e2 && e2.skipped && JSON.stringify(full) === JSON.stringify(skip), { full, skip });
    // 2 回目以降の周回（一度見た記録あり）
    await human(p, { ...at, seen: true });
    await sleep(id === 'a2' ? 400 : 0);
    if (id === 'a2') {
      await sleep(600);
      const s2 = await op(p);
      ok('a2: 2 回目は 0 秒（入った時から水門番はいない・st.a2）', !s2.scene && s2.flags.includes('st.a2') && !s2.npcs.some((n) => n.id === 'suimon'), s2.npcs);
      locks.second[id] = 0;
    } else {
      await until(p, (id) => __mv.op.state().scene === id, 6000, id);
      const short = await endState(p);
      const e3 = await lastEnd(p, id);
      locks.second[id] = e3 ? e3.lock : 99;
      ok(`${id}: 2 回目のロック ${e3 && e3.lock} 秒 ≤ ${LOCK[id][1]}（終わりの状態は同じ）`, e3 && e3.lock <= LOCK[id][1] + 0.05 && JSON.stringify(short) === JSON.stringify(full), { e3, short });
    }
  }
  // B8: 開戦前は死んで再挑戦では出ない
  await human(p, { ...EVENT_AT.b8pre }); await until(p, () => __mv.op.state().scene === 'b8pre', 6000);
  await p.evaluate(() => __mv.op.skip());
  await p.evaluate(() => { const g = __mv.game; g.debugWarp('A8_10'); }); await sleep(400);
  await p.evaluate(() => { const g = __mv.game; g.debugWarp('A8_11', 58, 25); }); await sleep(1200);
  const re = await op(p);
  const n = (await evs(p, 'cutsceneStart')).filter((e) => e.id === 'b8pre').length;
  ok('B8: 一度出た後（死んで再挑戦・入り直し）は開戦前が出ない', !re.scene && re.flags.includes('st.b8pre'), { scene: re.scene, starts: n });
  // ロックの合計（STORY §6.1: 全編 35 秒以下＝OPENING の S2・S9 を含む、2 回目 12 秒以下）
  const opFirst = await measureOpening(p, false), opSecond = await measureOpening(p, true);
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const f = sum(locks.first) + opFirst, s = sum(locks.second) + opSecond;
  ok(`ロック合計（初回）${f.toFixed(2)} 秒 ≤ 35（本書分 ${sum(locks.first).toFixed(2)} ≤ 21・OPENING ${opFirst.toFixed(2)}）`, f <= 35 && sum(locks.first) <= 21, locks.first);
  ok(`ロック合計（2 回目以降）${s.toFixed(2)} 秒 ≤ 12（OPENING ${opSecond.toFixed(2)}）`, s <= 12, locks.second);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}
/** OPENING の S2・S9 のロック（入力なしで最後まで） */
async function measureOpening(p, seen) {
  await p.evaluate((seen) => { if (!seen) __mv.resetSeen(); else ['s2', 's9'].forEach((x) => __mv.game.story.markSeen(x)); __mv.game.newGame({ opening: true }); __mv.game.debugWarp('A1_02', 14, 14); }, seen);
  await sleep(500);
  await p.evaluate(() => { const pl = __mv.game.player; pl.b.x = 16.5 * 16 - pl.b.w / 2; });
  await until(p, () => __mv.op.state().scene === 's2', 3000);
  await until(p, () => !__mv.op.state().scene, 15000);
  const s2 = await lastEnd(p, 's2');
  await p.evaluate(() => { __mv.game.st.items.add('A02'); __mv.game.debugWarp('A1_17', 14, 14); });
  await until(p, () => __mv.op.state().scene === 's9', 3000);
  await until(p, () => !__mv.op.state().scene, 6000);
  const s9 = await lastEnd(p, 's9');
  return (s2 ? s2.lock : 99) + (s9 ? s9.lock : 99);
}

async function inputs(b) {
  console.log('--- 全入力で送り・飛ばし（キー A/B・マウス・パッド・タッチ）');
  const { ctx, p } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  const toY7 = async () => { await human(p, { ...EVENT_AT.y7 }); await until(p, () => __mv.op.state().scene === 'y7', 6000); await until(p, () => __mv.op.state().captions.some((c) => c.id === 'y7a'), 3000); };
  const sendAll = async (fn) => { const t0 = Date.now(); for (let i = 0; i < 20; i++) { await fn(); await sleep(200); if (!(await op(p)).locked) break; } return (Date.now() - t0) / 1000; };
  for (const [name, key] of [['キー A（Z）', 'KeyZ'], ['キー A（X）', 'KeyX'], ['キー B（Space）', 'Space'], ['キー B（Enter）', 'Enter'], ['↑', 'ArrowUp']]) {
    await toY7();
    const sec = await sendAll(() => p.keyboard.press(key));
    const e = await lastEnd(p, 'y7');
    ok(`y7 の告白を ${name} で送って最後まで`, !(await op(p)).locked && e && e.lock < 5.3, `${sec.toFixed(1)}s lock=${e && e.lock}`);
  }
  await toY7();
  await sendAll(() => p.mouse.click(480, 300));
  ok('マウスの左クリックで送って最後まで', !(await op(p)).locked);
  await toY7(); await p.keyboard.press('KeyP'); await sleep(60); await p.keyboard.press('KeyP'); await sleep(100);
  ok('P 2 回で飛ばす', !(await op(p)).locked && (await lastEnd(p, 'y7')).skipped);
  await p.evaluate(() => {
    const pad = { index: 0, id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad; navigator.getGamepads = () => [pad];
    window.__btn = (i, on) => { pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
  });
  const press = async (i) => { await p.evaluate((i) => __btn(i, true), i); await sleep(70); await p.evaluate((i) => __btn(i, false), i); await sleep(70); };
  await press(1); await sleep(200);
  await toY7();
  await sendAll(() => press(0));
  ok('パッド A で送って最後まで', !(await op(p)).locked);
  await toY7(); await press(9); await sleep(60); await press(9); await sleep(150);
  ok('パッド Start 2 回で飛ばす', !(await op(p)).locked && (await lastEnd(p, 'y7')).skipped);
  await ctx.close();
  // タッチ
  const t = await page(b, { ...devices['iPhone 13 landscape'], seed: {} });
  const cdp = await t.ctx.newCDPSession(t.p);
  const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await sleep(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const v = await t.p.evaluate(() => ({ ...__mv.view }));
  await tap(v.W / 2, v.H / 2); await sleep(1900);
  const P = t.p;
  await human(P, { ...EVENT_AT.y7 }); await until(P, () => __mv.op.state().scene === 'y7', 6000); await sleep(800);
  await P.screenshot({ path: path.join(OUT, '15-touch-y7.png') });
  for (let i = 0; i < 20; i++) { await tap(v.W * 0.45, v.H * 0.5); await sleep(200); if (!(await op(P)).locked) break; }
  ok('タッチ: 画面のタップで送って最後まで', !(await op(P)).locked);
  await human(P, { ...EVENT_AT.a3 }); await until(P, () => __mv.op.state().scene === 'a3', 6000); await sleep(300);
  const tag = await P.evaluate(() => { const v = __mv.view, r = __mv.op.tagRect(); return { x: v.x + (r.x + r.w / 2) * v.css, y: v.y + (r.y + r.h / 2) * v.css }; });
  await tap(tag.x, tag.y); await sleep(150);
  ok('タッチ: 「飛ばす ▸▸」札の 1 タップで飛ばす', !(await op(P)).locked && (await lastEnd(P, 'a3')).skipped);
  // 撃破後の三段をタッチの最小画面で撮る（帯が HUD・ボタンと重ならないかは AD 確認用）
  await human(P, { k: 3, room: 'A4_25' }); await sleep(500); await P.evaluate(() => __mv.op.kill('B5'));
  await until(P, () => __mv.op.state().captions.some((c) => c.id === 'memory4'), 9000); await sleep(400);
  await P.screenshot({ path: path.join(OUT, '16-touch-post-memory.png') });
  ok('タッチ: ページエラーなし', t.errs.length === 0, t.errs.join(' | '));
  await t.ctx.close();
}

async function ending(b) {
  console.log('--- SW5 エンディングの 3 枚（初回 8.0 秒・2 回目 2.0 秒、送り・飛ばし）');
  const { ctx, p, errs } = await page(b, { seed: {} });
  await p.keyboard.press('Space'); await sleep(300);
  const begin = async (seen) => { await human(p, { k: 7, room: 'A8_11', x: 58, y: 25, seen }); await p.evaluate(() => { const g = __mv.game; g.story.setFlag('st.b8pre'); g.st.bosses.add('B8'); g.beginEnding(); }); };
  await begin(false);
  const e0 = await op(p);
  ok('初回: 3 枚 3.0 / 2.5 / 2.5（計 8.0 秒）', e0.endingPre && JSON.stringify(e0.endingPre.sheets) === '[3,2.5,2.5]' && Math.abs(e0.endingPre.dur - 8) < 1e-6, e0.endingPre);
  const marks = [];
  for (const [i, name] of [[0, '17-ending-1'], [1, '18-ending-2'], [2, '19-ending-3']]) {
    await until(p, (i) => { const e = __mv.op.state().endingPre; return e && e.sheet === i && e.sheetT > 1.6; }, 9000, i);
    await shot(p, name); marks.push(i);
  }
  const done = await until(p, () => !__mv.op.state().endingPre, 4000);
  const ce = await lastEnd(p, 'end');
  ok('入力なしで 3 枚が順に出て既存のエンディングへ（8.0 秒）', done && ce && !ce.skipped && Math.abs(ce.dur - 8) < 0.25 && marks.length === 3, ce);
  const beats = (await evs(p, 'storyBeat')).filter((e) => e.kind === 'ending').map((e) => e.id);
  ok('計測: storyBeat end1・end2・end3', JSON.stringify(beats.slice(-3)) === '["end1","end2","end3"]', beats);
  // 2 回目
  await begin(true);
  const e2 = await op(p);
  ok('2 回目: 0.7 / 0.6 / 0.7（計 2.0 秒）', e2.endingPre && Math.abs(e2.endingPre.dur - 2) < 1e-6, e2.endingPre);
  await until(p, () => !__mv.op.state().endingPre, 4000);
  // 送り（跳）で 1 枚ずつ、中断で全部
  await begin(false); await sleep(400);
  await p.keyboard.press('Space'); await sleep(150);
  const s1 = await op(p);
  ok('跳（Space）で次の枚へ', s1.endingPre && s1.endingPre.sheet === 1, s1.endingPre);
  await sleep(350); await p.mouse.click(480, 300); await sleep(150);
  const s2 = await op(p);
  ok('マウスの左クリックで次の枚へ', s2.endingPre && s2.endingPre.sheet === 2, s2.endingPre);
  await sleep(350); await p.keyboard.press('Enter'); await sleep(150);
  const s3 = await p.evaluate(() => ({ pre: __mv.op.state().endingPre, mode: __mv.game.mode }));
  ok('Enter（攻）で最後の枚を閉じて既存のエンディングへ', !s3.pre && s3.mode === 'ending', s3);
  await begin(false); await sleep(400);
  await p.keyboard.press('Escape'); await sleep(150);
  const s4 = await p.evaluate(() => ({ pre: __mv.op.state().endingPre, mode: __mv.game.mode }));
  ok('Esc 1 回で 3 枚を全部飛ばす', !s4.pre && s4.mode === 'ending' && (await lastEnd(p, 'end')).skipped, s4);
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
  // タッチ（タップで次の枚）
  const t = await page(b, { ...devices['iPhone 13 landscape'], seed: {} });
  const cdp = await t.ctx.newCDPSession(t.p);
  const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await sleep(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const v = await t.p.evaluate(() => ({ ...__mv.view }));
  await tap(v.W / 2, v.H / 2); await sleep(1900);
  await human(t.p, { k: 7, room: 'A8_11', x: 58, y: 25 }); await t.p.evaluate(() => { const g = __mv.game; g.story.setFlag('st.b8pre'); g.st.bosses.add('B8'); g.beginEnding(); });
  await sleep(500); await tap(v.W / 2, v.H / 2); await sleep(200);
  const ts = await op(t.p);
  ok('タッチ: タップで次の枚へ', ts.endingPre && ts.endingPre.sheet === 1, ts.endingPre);
  // パッド
  await t.p.evaluate(() => {
    const pad = { index: 0, id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [pad]; window.__btn = (i, on) => { pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
  });
  await sleep(300); await t.p.evaluate(() => __btn(0, true)); await sleep(80); await t.p.evaluate(() => __btn(0, false)); await sleep(150);
  const tp = await op(t.p);
  ok('パッド A で次の枚へ', tp.endingPre && tp.endingPre.sheet === 2, tp.endingPre);
  await t.ctx.close();
}

async function oldSave(b) {
  console.log('--- 古いセーブ（ST-1 より前: story の欄なし）の救済');
  const { ctx, p } = await page(b, { seed: {} });
  const wrote = await p.evaluate(() => {
    __mv.newGame(); const g = __mv.game; __mv.warp('A2_01');
    ['A1_02', 'A1_03', 'A2_02', 'A3_03'].forEach((r) => g.st.visited.add(r)); g.st.bosses.add('B1'); g.st.bosses.add('B2');
    const e = g.ents.find((x) => x.kind === 'save'); if (e) { g.interact(e); } else { g.story.setFlag('op.tear'); }
    g.mode = 'title'; // 以後ゲームが書き直さないように止める
    return !!localStorage.getItem('tsumugi_save_v1');
  });
  const d = await p.evaluate(() => JSON.parse(localStorage.getItem('tsumugi_save_v1')));
  ok('いまのセーブは story: 1 を持つ', d.story === 1, d.story);
  delete d.story; d.flags = (d.flags || []).filter((f) => !f.startsWith('st.'));
  await p.evaluate((d) => localStorage.setItem('tsumugi_save_v1', JSON.stringify(d)), d);
  await p.reload(); await until(p, () => typeof __mv === 'object' && __mv.game.mode === 'title', 5000); await sleep(200);
  const cont = await p.evaluate(() => { __mv.resetSeen(); const r = __mv.continueGame({ opening: true }); __mv.op.auto(false); return r; }); await sleep(600);
  const s = { ...(await op(p)), cont };
  ok('古いセーブ: 入ったことのある A2_02・A3_03 の★は済み（st.a2・st.a3）、まだの A5_19 は未', wrote && s.flags.includes('st.a2') && s.flags.includes('st.a3') && !s.flags.includes('st.a5'), { flags: s.flags, cont: s.cont });
  await p.evaluate(() => __mv.game.debugWarp('A3_03')); await sleep(800);
  ok('古いセーブ: A3_03 に戻っても★は出ない', !(await op(p)).scene);
  // OP-1 より前（flags も無い）でも同じ
  const d2 = { ...d }; delete d2.flags;
  await p.evaluate((d) => { __mv.game.mode = 'title'; localStorage.setItem('tsumugi_save_v1', JSON.stringify(d)); }, d2);
  await p.reload(); await until(p, () => typeof __mv === 'object' && __mv.game.mode === 'title', 5000); await sleep(200);
  await p.evaluate(() => { __mv.continueGame({ opening: true }); }); await sleep(500);
  const s2 = await op(p);
  ok('flags も無いセーブ: op.* と st.* の両方を救済', s2.flags.includes('op.tear') && s2.flags.includes('op.knot1') && s2.flags.includes('st.a2'), s2.flags);
  await ctx.close();
}

async function bot(b) {
  console.log('--- ボットの既定（__mv.newGame）: ★も三段も止めない');
  const { ctx, p, errs } = await page(b, { seed: {} });
  const r = await p.evaluate(async () => {
    __mv.newGame(); __mv.op.setK(1); __mv.warp('A3_03');
    await new Promise((r) => setTimeout(r, 700));
    const a = __mv.op.state();
    __mv.warp('A7_13'); await new Promise((r) => setTimeout(r, 700));
    const b = __mv.op.state();
    __mv.op.kill('B2'); await new Promise((r) => setTimeout(r, 300));
    const c = __mv.op.state();
    return { a: { locked: a.locked, flags: a.flags, scene: a.scene }, b: { locked: b.locked, flags: b.flags }, c: { caps: c.captions.length, q: c.queued.length, obj: c.objective, locked: c.locked } };
  });
  ok('ボット: A3_03 は止まらずに終わりの状態（st.a3）', !r.a.locked && !r.a.scene && r.a.flags.includes('st.a3'), r.a);
  ok('ボット: A7_13 も止まらない（st.y7）', !r.b.locked && r.b.flags.includes('st.y7'), r.b);
  ok('ボット: 撃破後の三段は帯を出さず目的だけ更新', r.c.caps === 0 && r.c.q === 0 && !r.c.locked && r.c.obj === '芯へ ― 結び目 2/7', r.c);
  ok('__mv.op.k() で k と段', JSON.stringify(await p.evaluate(() => __mv.op.k())) === '{"k":2,"stage":"ha1"}', await p.evaluate(() => __mv.op.k()));
  ok('ページエラーなし', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  const only = process.argv[2];
  try {
    for (const f of [postBoss, turn4, village, events, a2more, inputs, ending, oldSave, bot]) {
      if (only && f.name !== only) continue;
      try { await f(b); } catch (e) { fails++; console.log('FAIL', f.name, 'threw', e && e.stack); }
    }
  } finally { await b.close(); }
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
