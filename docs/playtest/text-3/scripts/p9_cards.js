// text-3: 札（「次へ」）の位置を種ごとに撮る。各文で札が出るのを待ち（眺める人）、全画面と矩形を保存 → crop.py で拡大
// 使い方: node p9_cards.js <A|B|pad> ; 出力: ../cards-<set>-<tag>.png と /tmp/.../cards-<set>.json
const L = require('./lib'); const { sleep, until, page, S } = L;
const set = process.argv[2] || 'B';
const RES = [];
(async () => {
  const b = await L.chromium.launch(); const { p, errs } = await page(b);
  if (set === 'pad') { await L.padInit(p); await sleep(300); await L.padPress(p, 0); await sleep(400); } else { await p.keyboard.press(set === 'A' ? 'KeyZ' : 'Space'); await sleep(300); }
  const RK = set === 'A' ? 'ArrowRight' : 'KeyD', LK = set === 'A' ? 'ArrowLeft' : 'KeyA';
  const hold = async (dir, on) => { if (set === 'pad') await p.evaluate(([i, on]) => __btn(i, on), [dir === 'R' ? 15 : 14, on]); else if (on) await p.keyboard.down(dir === 'R' ? RK : LK); else await p.keyboard.up(dir === 'R' ? RK : LK); };
  const press = set === 'pad' ? () => L.padPress(p, 0) : () => p.keyboard.press(set === 'A' ? 'KeyZ' : 'Space');
  const cv = await p.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.x, y: r.y, s: r.width / 480 }; });
  async function grab(tag) {
    const st = await p.evaluate(() => { const s = __mv.op.state(), v = __mv.op.view() || {}; return { caps: (v.captions || []).map((c) => ({ kind: c.kind, id: c.id, next: c.next, rect: c.rect, textRect: c.textRect, markRect: c.markRect, nextRect: c.nextRect })), banner: s.banner || null, ending: s.ending || null }; });
    await p.screenshot({ path: `${L.OUT}/cards-${set}-${tag}.png` });
    RES.push({ tag, cv, ...st });
  }
  // 札が出るまで待って撮り、送る
  async function each(tags, limit = 12) {
    for (const tag of tags) {
      const ok = await until(p, () => { const s = __mv.op.state(), v = __mv.op.view() || {}; return (v.captions || []).some((c) => c.next) || (s.banner && s.banner.next) || (s.ending && s.ending.next); }, limit * 1000);
      if (!ok) { console.log('no card', tag); continue; }
      await sleep(120); await grab(tag); await press(); await sleep(700);
    }
  }
  // S0
  if (set !== 'pad') { await each(['s0']); }
  else { await each(['s0']); }
  // 三段 B2（取得帯・守り手・記憶・声）。ボスは本物の攻撃で
  await L.human(p, { k: 1, room: 'A2_19', items: ['A01'] });
  await p.evaluate(() => { window.__god = setInterval(() => { const g = __mv.game; g.st.hp = g.st.maxHp; g.player.inv = Math.max(g.player.inv, 1); }, 50); });
  await sleep(500); await hold('R', true); await until(p, () => __mv.game.bossActive, 8000); await hold('R', false); await sleep(1500); console.log('active', await p.evaluate(() => __mv.game.bossActive));
  const atk = set === 'pad' ? () => L.padPress(p, 2, 50) : set === 'A' ? () => p.keyboard.press('KeyX') : () => p.mouse.click(480, 300);
  for (let i = 0; i < 60; i++) { const k = await p.evaluate(() => { const g = __mv.game, e = g.boss; if (!g.bossActive) return true; if (e) { e.hp = Math.min(e.hp, 1); const pl = g.player; pl.b.x = e.cx - 24 - pl.b.w / 2; pl.facing = 1; } return false; }); if (k) break; if (i === 35) await p.evaluate(() => { const g = __mv.game; if (g.boss) { g.boss.hp = 0; g.bossDefeated(g.boss); } }); await atk(); await sleep(180); }
  console.log('killed', await p.evaluate(() => [...__mv.game.st.bosses].join()));
  await sleep(1000); const ix = await p.evaluate(() => { const g = __mv.game, it = g.ents.find((e) => e.kind === 'item'); if (it) { g.player.b.x = it.x + 40; g.player.b.y = it.y + 16 - g.player.b.h; } return it ? it.x + 8 - g.player.cx : 0; }); await sleep(300); const dk = ix > 0 ? 'R' : 'L'; await hold(dk, true); await until(p, () => __mv.op.state().locked, 4000); await hold(dk, false); console.log('locked', (await S(p)).locked, ix, await p.evaluate(() => JSON.stringify([__mv.game.player.cx, __mv.game.player.b.y, __mv.game.ents.filter((e) => e.kind === 'item').map((e) => [e.x, e.y])]))); // 報酬の上（歩きは p2b で確認済み）
  await each(['banner', 'guard', 'memory', 'voice']);
  // k4 の転（里の小窓）
  await L.human(p, { k: 4, room: 'A4_25', items: ['A01', 'A02', 'A03', 'A04', 'A06'] }); await sleep(300);
  await p.evaluate(() => { __mv.game.story.markSeen('memory4'); __mv.op.kill('B4'); }); await sleep(400); console.log('k4', JSON.stringify(await S(p)).slice(0, 300)); // 報酬なしの撃破扱い（1.0 秒で守り手から）
  await each(['k4-guard', 'k4-voice', 'k4-turn'], 8);
  // ★ y7（吹き出し）・a2
  await L.human(p, { k: 7, room: 'A7_13' }); await until(p, () => __mv.op.state().scene === 'y7', 5000);
  await each(['y7a', 'y7b', 'y7c']);
  await L.human(p, { k: 1, room: 'A2_02', x: 40, y: 14 }); await until(p, () => __mv.op.state().scene === 'a2', 5000);
  await each(['a2s', 'a2a']);
  // 話しかけ（S11 のヨリ）: 寄って ↑、札は 2.5 秒
  await L.human(p, { k: 1, room: 'A1_04', x: 3, y: 14 }); await sleep(500);
  await p.evaluate(() => { const g = __mv.game, n = __mv.op.state().npcs.find((q) => q.id === 'yori'); g.player.b.x = n.x - 12; }); await sleep(400);
  if (set === 'pad') await L.padPress(p, 12); else await p.keyboard.press(set === 'A' ? 'ArrowUp' : 'KeyW');
  const ok = await until(p, () => ((__mv.op.view() || {}).captions || []).some((c) => c.next), 8000); if (ok) await grab('talk'); else console.log('no talk card');
  // エンディング
  await L.human(p, { k: 7, room: 'A8_11', x: 58, y: 25 });
  await p.evaluate(() => { const g = __mv.game; g.story.setFlag('st.b8pre'); g.st.bosses.add('B8'); g.beginEnding(); });
  await each(['end1', 'end1v', 'end2', 'end3']);
  L.fs.writeFileSync(`/tmp/claude-0/s/400865414725/scratchpad/t3/cards-${set}.json`, JSON.stringify(RES, null, 1));
  console.log('done', RES.length, errs); await b.close();
})();
