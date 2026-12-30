// 手ほどきの短冊（初めて雑魚を実際に斬る → 上切り → 下突き）と、中断 → 詞書の帳を実キーで
const L = require('./lib');
const { sleep, until, page, shot, S } = L;
const keyset = process.argv[2] || 'B';
(async () => {
  const b = await L.chromium.launch();
  const { ctx, p, errs } = await page(b);
  const pre = `lesson-${keyset}`;
  const JUMP = keyset === 'A' ? 'KeyZ' : 'Space', UP = keyset === 'A' ? 'ArrowUp' : 'KeyW', DOWN = keyset === 'A' ? 'ArrowDown' : 'KeyS';
  const atk = keyset === 'A' ? () => p.keyboard.press('KeyX') : () => p.mouse.click(480, 300);
  await p.keyboard.press(JUMP); await sleep(300);
  // 導入を読んで送った人の状態を作る: S0・S2 を自動送り 1 秒で通す
  await p.evaluate(() => { __mv.op.autoAdvance(1.0); });
  await L.human(p, { k: 0, room: 'A1_05' });
  await p.evaluate(() => { __mv.op.autoAdvance(1.0); });
  await sleep(500);
  const en = await p.evaluate(() => __mv.game.enemies.filter((e) => !e.isBoss && !e.dead).map((e) => ({ kind: e.kind || e.type, x: Math.round(e.cx), y: Math.round(e.cy) })));
  console.log('enemies', JSON.stringify(en));
  await p.evaluate(() => { window.__god = setInterval(() => { const g = __mv.game; g.st.hp = g.st.maxHp; }, 50); });
  // 最寄りの敵の隣へ置いて斬る
  let killed = false; const t0 = Date.now();
  while (Date.now() - t0 < 15000 && !killed) {
    killed = await p.evaluate(() => { const g = __mv.game; const e = g.enemies.find((q) => !q.isBoss && !q.dead); if (!e) return true; if (g.st.flags.has('strikeTaught')) return true; const pl = g.player; pl.b.x = e.cx - 22 - pl.b.w / 2; pl.b.y = e.cy + 4 - pl.b.h; pl.b.vy = 0; pl.facing = 1; return false; });
    await atk(); await sleep(150);
  }
  await sleep(400);
  let s = await S(p); console.log('lesson after first kill:', s.lesson, 'toast', s.toast);
  await shot(p, `${pre}-1-strikeUp`);
  // 60 秒ふつうに遊ぶ（左右へ歩き跳ぶ、正面に攻撃）: 短冊が邪魔か・残るか
  const R = keyset === 'A' ? 'ArrowRight' : 'KeyD', Lk = keyset === 'A' ? 'ArrowLeft' : 'KeyA';
  for (let i = 0; i < 12; i++) { const k = i % 2 ? R : Lk; await p.keyboard.down(k); await sleep(1500); await p.keyboard.press(JUMP); await sleep(800); await atk(); await sleep(400); await p.keyboard.up(k); await sleep(1500); }
  s = await S(p); console.log('after ~50s play:', s.lesson, s.room);
  await shot(p, `${pre}-2-after50s`);
  // ↑+攻撃
  await p.keyboard.down(UP); await sleep(80); await atk(); await sleep(80); await p.keyboard.up(UP); await sleep(800);
  s = await S(p); console.log('after up-strike:', s.lesson); await shot(p, `${pre}-3-strikeDown`);
  // 下突き: 跳んで空中で ↓+攻撃
  await p.keyboard.press(JUMP); await sleep(250); await p.keyboard.down(DOWN); await sleep(50); await atk(); await sleep(100); await p.keyboard.up(DOWN); await sleep(1000);
  s = await S(p); console.log('after down-strike:', s.lesson);
  // 中断 → 詞書の帳（実キー: Esc → ↓ で選ぶ → 決定）
  await p.keyboard.press('Escape'); await sleep(400); await shot(p, `${pre}-4-pause`);
  const opts = await p.evaluate(() => __mv.menus && __mv.menus.api ? __mv.menus.api.pauseOptions() : null);
  console.log('pause options', opts);
  const idx = (opts || []).indexOf('詞書の帳');
  for (let i = 0; i < idx; i++) { await p.keyboard.press(DOWN); await sleep(120); }
  await shot(p, `${pre}-5-pause-sel`);
  await p.keyboard.press(JUMP); await sleep(400); await shot(p, `${pre}-6-log`);
  await p.keyboard.press(DOWN); await sleep(200); await shot(p, `${pre}-7-log-down`);
  await p.keyboard.press(UP); await sleep(200);
  for (let i = 0; i < 6; i++) { await p.keyboard.press(DOWN); await sleep(150); }
  await shot(p, `${pre}-8-log-down6`);
  const lg = await p.evaluate(() => __mv.op.log().map((e) => e.id + (e.mark ? '(' + e.mark + ')' : '')));
  console.log('log', lg.length, lg.join(' '));
  await p.keyboard.press('Escape'); await sleep(300); s = await S(p); console.log('after Esc in log: mode', s.mode);
  console.log('errs', errs);
  await b.close();
})();
