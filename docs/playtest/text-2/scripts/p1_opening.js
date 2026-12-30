// 導入 S0〜S2 を実際のキーで: タイトル → はじめから。3 人格 × PC キー A / B-マウス
const L = require('./lib');
const { sleep, until, page, shot, S, drive } = L;
const persona = process.argv[2] || 'watch';
const keyset = process.argv[3] || 'B';
(async () => {
  const b = await L.chromium.launch();
  const { ctx, p, errs } = await page(b);
  const pre = `op-${keyset}-${persona}`;
  await shot(p, `${pre}-00-title`);
  const JUMP = keyset === 'A' ? 'KeyZ' : 'Space';
  const press = () => p.keyboard.press(JUMP);
  const atk = keyset === 'A' ? () => p.keyboard.press('KeyX') : () => p.mouse.click(480, 300);
  // タイトル: 人間は表示の指示に従う
  await p.keyboard.press(keyset === 'A' ? 'KeyZ' : 'Space'); await sleep(300);
  let s = await S(p); console.log('after title press', s.mode, s.scene, s.room);
  if (s.mode === 'title') { await p.keyboard.press('Enter'); await sleep(300); s = await S(p); console.log('after Enter', s.mode, s.scene); }
  const res = {};
  const shots = (tag) => [
    { name: `${pre}-${tag}-mark`, when: (s, c) => c && c.mark !== null },
    { name: `${pre}-${tag}-card`, when: (s, c) => c && c.card !== null },
  ];
  res.s0 = await drive(p, persona, press, { atk, limit: persona === 'watch' ? 12 : 40, shots: shots('s0') });
  console.log('S0', JSON.stringify(res.s0));
  if (persona === 'watch') { await shot(p, `${pre}-s0-12s`); await press(); await sleep(700); await press(); await sleep(1000); }
  await until(p, () => !__mv.op.state().scene, 8000); s = await S(p); console.log('after S0', JSON.stringify(s));
  // S1: 家の中を右へ歩く（D or →）
  const R = keyset === 'A' ? 'ArrowRight' : 'KeyD';
  await p.keyboard.down(R); const tw = Date.now();
  while (Date.now() - tw < 15000) { s = await S(p); if (s.scene) break; await sleep(50); }
  await p.keyboard.up(R);
  console.log('S2 start?', s.room, s.scene, (Date.now() - tw) / 1000);
  res.s2 = await drive(p, persona, press, { atk, limit: persona === 'watch' ? 25 : 60, shots: [{ name: `${pre}-s2-a`, when: (s, c, t) => t > 2 }, { name: `${pre}-s2-mark`, when: (s, c) => c && c.mark !== null && c.id === 's2a' }, { name: `${pre}-s2-card`, when: (s, c) => c && c.card !== null }] });
  console.log('S2', JSON.stringify(res.s2));
  s = await S(p); console.log('after', JSON.stringify(s));
  await sleep(1000); await shot(p, `${pre}-s2-after`);
  L.fs.writeFileSync(`/tmp/res-${pre}.json`, JSON.stringify({ res, errs }, null, 1));
  console.log('errs', errs);
  await b.close();
})();
