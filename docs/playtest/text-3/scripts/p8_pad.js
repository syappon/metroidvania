// パッド: タイトル → S0（A で送る・X 連打で送られない・札が「A で次へ」）→ 三段（B3）を A 連打 → エンディングを十字上で
const L = require('./lib');
const { sleep, until, page, shot, S, drive, padInit, padPress } = L;
(async () => {
  const b = await L.chromium.launch();
  const { ctx, p, errs } = await page(b);
  await padInit(p); await sleep(300);
  await padPress(p, 0); await sleep(500); // A: タイトル
  let s = await S(p); console.log('mode', s.mode, s.scene, await p.evaluate(() => __mv.game.input.source));
  if (s.mode === 'title') { await padPress(p, 0); await sleep(500); s = await S(p); console.log('mode2', s.mode, s.scene); }
  const press = () => padPress(p, 0); const atk = () => padPress(p, 2, 50); const up = () => padPress(p, 12);
  const r0 = await drive(p, 'mashAtk', press, { atk, limit: 8, shots: [{ name: 'pad-s0-card', when: (s, c) => c && c.card !== null }] });
  console.log('S0 X mash', JSON.stringify(r0.lines));
  const r1 = await drive(p, 'reader', press, { limit: 20 });
  console.log('S0 A reader', JSON.stringify(r1.lines));
  // 十字上で送る
  await L.human(p, { k: 7, room: 'A7_13' }); await until(p, () => __mv.op.state().scene === 'y7', 5000);
  const r2 = await drive(p, 'reader', up, { limit: 30, shots: [{ name: 'pad-y7-card', when: (s, c) => c && c.card !== null }] });
  console.log('y7 dpad-up reader', JSON.stringify(r2.lines));
  const s2 = await S(p); console.log('after y7', s2.scene, s2.toast, s2.talk);
  console.log('errs', errs);
  await b.close();
})();
