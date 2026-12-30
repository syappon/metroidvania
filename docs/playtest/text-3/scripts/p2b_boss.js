// text-3: ボスを本物の攻撃入力で倒し、報酬へ「本物のキーで歩いて」拾う → 三段（S10/postBn）。
// persona: reader | watch | hop（跳 0.25 秒連打で走り続ける。lock 後も stopAfter 秒続ける）| hop05（0.5 秒間隔）| hurry（跳連打で走り、止まったと気づいて 1.0 秒後に手を止め、印が出たら 0.3 秒で押す。以降も印＋0.3 秒）
//          | mashAtk（攻撃 0.2 秒連打で歩き、送りは reader と同じ）| leave（拾わずに左の出口から出る）| mashWin（ロック直後の 1 秒窓に跳を 4 回押し、その後は手を止めて読む＝「壊れた？」の観察）
const L = require('./lib'); const { sleep, page, shot, S } = L;
const boss = process.argv[2] || 'B2', persona = process.argv[3] || 'reader', keyset = process.argv[4] || 'B', stopAfter = +(process.argv[5] || 12);
const ROOM = { B1: 'A1_17', B2: 'A2_19', B3: 'A3_25', B4: 'A4_25', B5: 'A5_15', B6: 'A6_19', B7: 'A7_11' };
(async () => {
  const b = await L.chromium.launch(); const { p, errs } = await page(b);
  const pre = `boss-${boss}-${keyset}-${persona}${persona.startsWith('hop') ? '-' + stopAfter : ''}`; const jt = [];
  const JUMP = keyset === 'A' ? 'KeyZ' : 'Space', R = keyset === 'A' ? 'ArrowRight' : 'KeyD', Lk = keyset === 'A' ? 'ArrowLeft' : 'KeyA';
  const press = () => p.keyboard.press(JUMP);
  const atk = keyset === 'A' ? () => p.keyboard.press('KeyX') : () => p.mouse.click(480, 300);
  await press(); await sleep(300);
  const n = +boss.slice(1);
  const ITEMS = { B1: [], B2: ['A01'], B3: ['A01', 'A02', 'A03'], B4: ['A01', 'A02', 'A03', 'A04'], B5: ['A01', 'A02', 'A03', 'A04'], B6: ['A01', 'A02', 'A03', 'A04'], B7: ['A01', 'A02', 'A03', 'A04'] };
  await L.human(p, { k: boss === 'B1' ? 0 : n - 1, room: ROOM[boss], items: ITEMS[boss] });
  await p.evaluate(() => { window.__god = setInterval(() => { const g = __mv.game; g.st.hp = g.st.maxHp; g.player.inv = Math.max(g.player.inv, 1); }, 50); });
  await sleep(600);
  if (boss === 'B1') { for (let i = 0; i < 40 && (await S(p)).scene; i++) { await sleep(400); await press(); } }
  // ボスへ歩いて寄る（本物のキー）。届かなければ寄せる
  await p.keyboard.down(R); const tw = Date.now(); let act = false;
  while (Date.now() - tw < 8000) { act = await p.evaluate(() => __mv.game.bossActive); if (act) break; await sleep(100); }
  await p.keyboard.up(R);
  if (!act) { await p.evaluate(() => { const g = __mv.game, e = g.enemies.find((q) => q.isBoss); if (e) g.player.b.x = e.cx - 60; }); await sleep(1500); act = await p.evaluate(() => __mv.game.bossActive); }
  console.log('bossActive', act);
  await sleep(1500);
  // とどめ（HP を 1 にして隣で本物の攻撃）
  const ta = Date.now();
  while (Date.now() - ta < 20000) {
    const k = await p.evaluate(() => { const g = __mv.game, e = g.boss; if (!g.bossActive) return true; if (e) { e.hp = Math.min(e.hp, 1); const pl = g.player; pl.b.x = e.cx - 24 - pl.b.w / 2; pl.b.y = Math.min(pl.b.y, e.cy); pl.facing = 1; } return false; });
    if (k) break; if (Date.now() - ta > 6000) await p.evaluate(() => { const g = __mv.game; if (g.boss) { g.boss.hp = 0; g.bossDefeated(g.boss); } });
    await atk(); if (persona.startsWith('hop') || persona === 'hurry') await press(); await sleep(180);
  }
  const tk = Date.now(); const T = () => (Date.now() - tk) / 1000;
  await sleep(300);
  const item = await p.evaluate(() => { const g = __mv.game, it = g.ents.find((e) => e.kind === 'item'); return it ? { x: it.x + 8, y: it.y, px: g.player.cx } : null; });
  console.log('item', JSON.stringify(item));
  // 1.0 秒で報酬へ歩き出す（人は撃破の演出を見てから動く）
  await sleep(700);
  const dirKey = persona === 'leave' ? Lk : (item && item.x < item.px ? Lk : R);
  await p.keyboard.down(dirKey); let held = true;
  let lockAt = null, unlockAt = null, lastJ = 0, lastA = 0, stopT = null, notice = null; const mash = persona === 'hop' ? 0.25 : persona === 'hop05' ? 0.5 : persona === 'hurry' || persona === 'mashWin' ? 0.25 : 0;
  let cur = null; const lines = []; const shotDone = new Set(); let winPress = 0;
  const want = [['first', (s) => s.locked], ['first-mark', (s) => s.caps.some((c) => c.wait) || (s.bannerWait)], ['card', (s) => s.caps.some((c) => c.next) || s.bannerNext], ['mem', (s) => s.caps.some((c) => c.kind === 'memory' && c.full)], ['turn4', (s) => s.waitCap && /turn4/.test(s.waitCap.id) && s.caps.some((c) => c.wait)], ['after', (s) => unlockAt !== null && T() - unlockAt > 1.5], ['room-after-leave', (s) => persona === 'leave' && s.room !== ROOM[boss]]];
  const limit = persona === 'watch' ? 45 : 60;
  while (T() < limit) {
    const now = T(); const s = await S(p);
    if (persona === 'leave' && s.room !== ROOM[boss] && held && now > 3) { /* 次の部屋でも少し歩く */ if (now > 6) { await p.keyboard.up(dirKey); held = false; } }
    if (s.locked && lockAt === null) { lockAt = now; if (held && persona !== 'hop' && persona !== 'hop05') { /* 止まった */ } }
    if (lockAt !== null && !s.locked && unlockAt === null && !s.scene) unlockAt = now;
    const id = s.waitCap && s.waitCap.id;
    if (id && (!cur || cur.id !== id)) { if (cur) cur.gone = now; cur = { id, n: s.waitCap.n, full: null, mark: null, card: null, press: null, cardWhy: null, retries: 0 }; lines.push(cur); }
    if (cur && s.waitCap && s.waitCap.full && cur.full === null) cur.full = now;
    if (cur && (s.caps.some((c) => c.wait) || s.bannerWait) && cur.mark === null) cur.mark = now;
    if (cur && (s.caps.some((c) => c.next) || s.bannerNext) && cur.card === null) cur.card = now;
    for (const [nm, f] of want) if (!shotDone.has(nm) && f(s)) { shotDone.add(nm); await shot(p, `${pre}-${nm}`); }
    // 歩き: ロックしたら reader/watch/mashAtk/hurry は離す（人は止まる）。hop は stopAfter 秒まで押し続ける
    if (held && lockAt !== null && persona !== 'leave') { const keep = (persona === 'hop' || persona === 'hop05') ? stopAfter : persona === 'hurry' || persona === 'mashWin' ? 1.0 : 0.15; if (now - lockAt > keep) { await p.keyboard.up(dirKey); held = false; } }
    if (mash && now - lastJ >= mash) {
      let go = true;
      if ((persona === 'hop' || persona === 'hop05') && lockAt !== null && now - lockAt > stopAfter) go = false;
      if ((persona === 'hurry' || persona === 'mashWin') && lockAt !== null && now - lockAt > 1.0) go = false;
      if (go) { lastJ = now; jt.push(+now.toFixed(2)); await press(); if (lockAt !== null && now - lockAt <= 1.0) winPress++; }
    }
    if (persona === 'mashAtk' && now - lastA >= 0.2 && (lockAt === null || now - lockAt < 3)) { lastA = now; await atk(); }
    const reading = persona === 'reader' || persona === 'mashAtk' || persona === 'mashWin' || ((persona === 'hop' || persona === 'hop05') && lockAt !== null && now - lockAt > stopAfter);
    if (reading && cur && cur.full !== null && cur.mark !== null && cur.press === null && now - cur.full >= 0.8 + cur.n / 4) { cur.press = now; await press(); }
    if (persona === 'hurry' && lockAt !== null && now - lockAt > 1.0 && cur && cur.mark !== null && cur.press === null && now - cur.mark >= 0.3) { cur.press = now; await press(); }
    if (cur && s.waitCap && s.waitCap.id === cur.id && cur.press !== null && now - (cur.lastTry ?? cur.press) >= 0.8 && persona !== 'watch') { cur.lastTry = now; cur.retries++; await press(); }
    if (persona === 'leave' && held && now - lastJ >= 0.9 && await p.evaluate(() => __mv.game.player.b.onGround)) { lastJ = now; await p.keyboard.down(JUMP); await sleep(260); await p.keyboard.up(JUMP); await sleep(40); await p.keyboard.down(JUMP); await sleep(260); await p.keyboard.up(JUMP); }
    if (unlockAt !== null && now - unlockAt > 2.5) break;
    if (persona === 'leave' && now > 16) break;
    await sleep(25);
  }
  if (persona === 'leave') await shot(p, pre + '-end');
  if (held) await p.keyboard.up(dirKey);
  if (cur && !cur.gone) cur.gone = T();
  const ev = await p.evaluate(() => __mv.events.filter((e) => /bossKill|itemGet|cutsceneStart|cutsceneEnd|captionAdvance|nextCardShown|postLeft|captionShown/.test(e.type)).map((e) => { const o = { ...e }; delete o.t; delete o.run; return o; }));
  const lg = await p.evaluate(() => __mv.op.log().slice(0, 8).map((e) => e.id + (e.mark ? '(' + e.mark + ')' : '')));
  const out = { jt, boss, persona, keyset, stopAfter, lockAt, unlockAt, lockedFor: unlockAt && lockAt ? +(unlockAt - lockAt).toFixed(2) : null, winPress, lines, ev, log: lg, errs, end: await S(p) };
  console.log(JSON.stringify(out));
  L.fs.writeFileSync(`/tmp/claude-0/s/400865414725/scratchpad/res-${pre}.json`, JSON.stringify(out, null, 1));
  await b.close();
})();
