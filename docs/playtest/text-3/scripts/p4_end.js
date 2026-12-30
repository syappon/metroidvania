// エンディング（B8 撃破の直後）を人格で。seen で 2 回目
const L = require('./lib');
const { sleep, until, page, shot, S, drive } = L;
const persona = process.argv[2] || 'reader', keyset = process.argv[3] || 'B', seen = process.argv[4] === 'seen', esc = process.argv[4] === 'esc';
(async () => {
  const b = await L.chromium.launch();
  const { ctx, p, errs } = await page(b);
  const pre = `end-${keyset}-${persona}${seen ? '-seen' : ''}${esc ? '-esc' : ''}`;
  const JUMP = keyset === 'A' ? 'KeyZ' : 'Space';
  const press = () => p.keyboard.press(JUMP);
  const atk = keyset === 'A' ? () => p.keyboard.press('KeyX') : () => p.mouse.click(480, 300);
  await p.keyboard.press(JUMP); await sleep(300);
  await L.human(p, { k: 7, room: 'A8_11', x: 58, y: 25 });
  await p.evaluate((seen) => { const g = __mv.game; if (seen) g.story.markSeen('end'); g.story.setFlag('st.b8pre'); g.st.bosses.add('B8'); g.beginEnding(); }, seen);
  if (esc) {
    await sleep(1500); await shot(p, `${pre}-0`);
    await p.keyboard.press('Escape'); await sleep(250); let s = await S(p); console.log('after 1 Esc', s.mode, !!s.end, 'armed', s.skipArmed); await shot(p, `${pre}-1`);
    await sleep(2800); s = await S(p); console.log('3s after 1 Esc', s.mode, !!s.end, 'armed', s.skipArmed); await shot(p, `${pre}-2`);
    await p.keyboard.press('Escape'); await sleep(500); await p.keyboard.press('Escape'); await sleep(1200); s = await S(p); console.log('after 2 Esc', s.mode, !!s.end); await shot(p, `${pre}-3`);
    console.log(JSON.stringify(await p.evaluate(() => __mv.op.log().slice(0, 6).map((e) => e.id + ':' + e.mark)))); await b.close(); return; }
  const r = await drive(p, persona, press, { atk, limit: persona === 'watch' ? 25 : 60, shots: [
    { name: `${pre}-a`, when: (s, c, t) => t > 1.2 },
    { name: `${pre}-mark`, when: (s, c) => c && c.mark !== null },
    { name: `${pre}-card`, when: (s, c) => c && c.card !== null },
    { name: `${pre}-v`, when: (s, c) => c && c.id === 'end1v' && c.mark !== null },
    { name: `${pre}-e3`, when: (s, c) => c && c.id === 'end3' && c.mark !== null },
  ] });
  console.log(JSON.stringify(r));
  await sleep(1500); await shot(p, `${pre}-after`); const s = await S(p); console.log('mode', s.mode);
  console.log('errs', errs);
  await b.close();
})();
