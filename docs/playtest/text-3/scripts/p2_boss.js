// ボスを実際に斬って倒す → 報酬を拾う → 取得帯 → 撃破後の三段（S10/postBn）。人格 × キーセット
const L = require('./lib');
const { sleep, until, page, shot, S } = L;
const boss = process.argv[2] || 'B2', persona = process.argv[3] || 'reader', keyset = process.argv[4] || 'B', seen = process.argv[5] === 'seen';
const ROOM = { B1: 'A1_17', B2: 'A2_19', B3: 'A3_25', B4: 'A4_25', B5: 'A5_15', B6: 'A6_19', B7: 'A7_11' };
(async () => {
  const b = await L.chromium.launch();
  const { ctx, p, errs } = await page(b);
  const pre = `boss-${boss}-${keyset}-${persona}${seen ? '-seen' : ''}`;
  const JUMP = keyset === 'A' ? 'KeyZ' : 'Space';
  const press = () => p.keyboard.press(JUMP);
  const atk = keyset === 'A' ? () => p.keyboard.press('KeyX') : () => p.mouse.click(480, 300);
  await p.keyboard.press(JUMP); await sleep(300); // タイトル（表記を決める）
  const n = +boss.slice(1);
  await L.human(p, { k: boss === 'B1' ? 0 : n - 1, room: ROOM[boss], seen });
  if (seen) await p.evaluate((boss) => { const S = __mv.game.story; for (const id of ['s9', 's10', 'post' + boss, 'memory' + boss.slice(1)]) S.markSeen && S.markSeen(id); }, boss);
  await p.evaluate(() => { window.__god = setInterval(() => { const g = __mv.game; g.st.hp = g.st.maxHp; g.player.inv = Math.max(g.player.inv, 1); }, 50); });
  await sleep(600);
  // S9（B1）は送りで抜ける
  if (boss === 'B1') { for (let i = 0; i < 30 && (await S(p)).scene; i++) { await sleep(400); await press(); } }
  // 戦いを始める: ボスへ寄る
  const t0 = Date.now(); let act = false;
  while (Date.now() - t0 < 15000) { act = await p.evaluate(() => { const g = __mv.game; if (!g.bossActive) { const e = g.enemies.find((q) => q.isBoss); if (e) { g.player.b.x = e.cx - 60; } } return g.bossActive; }); if (act) break; await sleep(200); }
  console.log('bossActive', act);
  await sleep(1500); // ボス名
  const tl = []; const T = () => +((Date.now() - tk) / 1000).toFixed(2); let tk = Date.now();
  // とどめ: HP を 1 にしてボスの隣で攻撃を連打（人間は戦っている最中）
  let killed = false; const ta = Date.now();
  while (Date.now() - ta < 20000) {
    killed = await p.evaluate(() => { const g = __mv.game; const e = g.boss; if (!g.bossActive) return true; if (e) { e.hp = Math.min(e.hp, 1); const pl = g.player; pl.b.x = e.cx - 24 - pl.b.w / 2; pl.b.y = Math.min(pl.b.y, e.cy); pl.facing = 1; } return false; });
    if (killed) break; if (Date.now() - ta > 6000) await p.evaluate(() => { const g = __mv.game; if (g.boss) { g.boss.hp = 0; g.bossDefeated(g.boss); } }); await atk(); if (persona === 'mashJump') await press(); await sleep(180);
  }
  tk = Date.now(); console.log('killed', killed);
  // 撃破後: 人格ごとの入力を続けながら、1.5 秒で報酬へ歩いた扱い
  let window_left = false; let picked = false, lastA = 0, lastJ = 0; const lines = []; let cur = null; const shotDone = new Set();
  const want = [['banner', (s) => s.banner], ['lesson', (s) => s.lesson && !s.scene], ['post1', (s) => s.waitCap && s.caps.some((c) => c.wait)], ['card', (s) => s.caps.some((c) => c.next)], ['mem', (s) => s.caps.some((c) => c.kind === 'memory' && c.full)], ['turn4', (s) => s.waitCap && /turn4/.test(s.waitCap.id) && s.caps.some((c) => c.wait)], ['lockroom', (s) => s.locked && s.room !== '__'], ['after', (s, t) => cur && !s.scene && t > 3 && lines.length]];
  let unlockAt = null, lockAt = null, bannerAt = null, bannerGone = null, lessonAt = null;
  while ((Date.now() - tk) / 1000 < (persona === 'watch' ? 45 : 70)) {
    const now = (Date.now() - tk) / 1000;
    if (!picked && now > 1.5) { picked = true; await p.evaluate(() => { const g = __mv.game; const it = g.ents.find((e) => e.kind === 'item'); if (it) { g.player.b.x = it.x; g.player.b.y = it.y + 16 - g.player.b.h; } }); }
    if (persona === 'leave' && picked && !window_left && now > 2.5) { window_left = true; await p.evaluate(() => { const g = __mv.game, ex = g.room.def.exits.find((e) => e.side === 'R') || g.room.def.exits[0]; const pl = g.player; if (ex.side === 'R') { pl.b.x = g.room.pw - 24; pl.b.y = (ex.at + 1) * 16 - pl.b.h; } else if (ex.side === 'L') { pl.b.x = 8; pl.b.y = (ex.at + 1) * 16 - pl.b.h; } }); await p.keyboard.down(keyset === 'A' ? 'ArrowRight' : 'KeyD'); await sleep(1200); await p.keyboard.up(keyset === 'A' ? 'ArrowRight' : 'KeyD'); console.log('room now', (await S(p)).room); }
    const s = await S(p);
    if (s.banner && bannerAt === null) bannerAt = now; if (bannerAt !== null && !s.banner && bannerGone === null) bannerGone = now;
    if (s.lesson && lessonAt === null) lessonAt = now;
    if (s.locked && lockAt === null) lockAt = now; if (lockAt !== null && !s.locked && unlockAt === null) unlockAt = now;
    const id = s.waitCap && s.waitCap.id;
    if (id && (!cur || cur.id !== id)) { if (cur) cur.gone = now; cur = { id, n: s.waitCap.n, full: null, mark: null, card: null, press: null }; lines.push(cur); }
    if (cur && s.waitCap && s.waitCap.full && cur.full === null) cur.full = now;
    if (cur && s.caps.some((c) => c.wait) && cur.mark === null) cur.mark = now;
    if (cur && s.caps.some((c) => c.next) && cur.card === null) cur.card = now;
    for (const [nm, f] of want) if (!shotDone.has(nm) && f(s, now)) { shotDone.add(nm); await shot(p, `${pre}-${nm}`); }
    if ((persona === 'reader' || persona === 'leave') && cur && cur.full !== null && cur.press === null && now - cur.full >= 0.8 + cur.n / 4) { cur.press = now; await press(); }
    if ((persona === 'mashAtk' || persona === 'mashJump') && now - lastA >= 0.2) { lastA = now; await atk(); }
    if (persona === 'mashJump' && now - lastJ >= 0.25) { lastJ = now; await press(); }
    if (unlockAt !== null && now - unlockAt > 2.5) break;
    await sleep(30);
  }
  if (cur && !cur.gone) cur.gone = (Date.now() - tk) / 1000;
  const lg = await p.evaluate(() => __mv.op.log().slice(0, 8).map((e) => e.id + (e.mark ? '(' + e.mark + ')' : '')));
  const out = { boss, persona, keyset, seen, bannerAt, bannerGone, lessonAt, lockAt, unlockAt, lockedFor: unlockAt && lockAt ? +(unlockAt - lockAt).toFixed(2) : null, lines, log: lg, errs, end: await S(p) };
  console.log(JSON.stringify(out));
  L.fs.writeFileSync(`/tmp/res-${pre}.json`, JSON.stringify(out, null, 1));
  await b.close();
})();
