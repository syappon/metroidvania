// ★主軸イベント A2_02・A3_03・A7_13・b8pre を入室で起こし、人格で通す。終わった立ち位置で ↑（話す/セーブの取り違え）
const L = require('./lib');
const { sleep, until, page, shot, S, drive } = L;
const id = process.argv[2] || 'a3', persona = process.argv[3] || 'reader', keyset = process.argv[4] || 'B';
const AT = { a2: { room: 'A2_02', x: 40, y: 14, k: 1 }, a3: { room: 'A3_03', k: 2 }, y7: { room: 'A7_13', k: 7 }, b8pre: { room: 'A8_11', x: 58, y: 25, k: 7 }, a5: { room: 'A5_19', x: 88, y: 14, k: 4, order: ['B3', 'B4', 'B5'] }, a6: { room: 'A6_15', x: 3, y: 14, k: 5 } };
(async () => {
  const b = await L.chromium.launch();
  const { ctx, p, errs } = await page(b);
  const pre = `ev-${id}-${keyset}-${persona}`;
  const JUMP = keyset === 'A' ? 'KeyZ' : 'Space', UP = keyset === 'A' ? 'ArrowUp' : 'KeyW';
  const press = () => p.keyboard.press(JUMP);
  const atk = keyset === 'A' ? () => p.keyboard.press('KeyX') : () => p.mouse.click(480, 300);
  await p.keyboard.press(JUMP); await sleep(300);
  await L.human(p, AT[id]);
  const st = await until(p, (id) => __mv.op.state().scene === id, 6000, id);
  console.log('scene started', !!st);
  const r = await drive(p, persona, press, { atk, limit: persona === 'watch' ? 30 : 70, shots: [
    { name: `${pre}-1`, when: (s, c, t) => t > 1.0 },
    { name: `${pre}-mark`, when: (s, c) => c && c.mark !== null },
    { name: `${pre}-card`, when: (s, c) => c && c.card !== null },
    { name: `${pre}-2nd`, when: (s, c) => c && r2(c) },
  ] });
  function r2(c) { return false; }
  console.log(JSON.stringify(r));
  const s = await S(p); console.log('after', s.scene, s.locked, s.talk, s.q, s.toast);
  // 終わりの立ち位置で ↑ を押す（初見の人は話しかけたくなる）
  let upRes = null;
  if (!s.scene) {
    await sleep(800); await shot(p, `${pre}-end`);
    const geo = await p.evaluate(() => { const g = __mv.game, pl = g.player, v = __mv.op.view() || {}; const sv = g.ents.find((e) => e.kind === 'save'); return { px: Math.round(pl.cx), npcs: (v.npcs || []).map((n) => ({ id: n.id, x: Math.round(n.x), mark: n.mark })), save: sv ? sv.x + 8 : null }; });
    const n0 = await L.nEv(p, '^save$'), t0 = await L.nEv(p, 'npcTalk');
    await p.keyboard.press(UP); await sleep(700); await shot(p, `${pre}-up`);
    upRes = { geo, save: (await L.nEv(p, '^save$')) - n0, talk: (await L.nEv(p, 'npcTalk')) - t0, toast: (await S(p)).toast, talkOpen: (await S(p)).talk };
    console.log('UP', JSON.stringify(upRes));
  }
  L.fs.writeFileSync(`/tmp/res-${pre}.json`, JSON.stringify({ r, upRes, errs }, null, 1));
  console.log('errs', errs);
  await b.close();
})();
