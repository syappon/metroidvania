// NPC: A1_04 ヨリ（k1・S11）に歩いて行って ↑ で話す。読み終えたら Space（学んだ送り）を押す人と ↑ を押す人。離れたら閉じる。入室の一言とキュー
const L = require('./lib');
const { sleep, until, page, shot, S } = L;
const mode = process.argv[2] || 'up', keyset = process.argv[3] || 'B';
(async () => {
  const b = await L.chromium.launch();
  const { ctx, p, errs } = await page(b);
  const pre = `talk-${keyset}-${mode}`;
  const JUMP = keyset === 'A' ? 'KeyZ' : 'Space', UP = keyset === 'A' ? 'ArrowUp' : 'KeyW', R = keyset === 'A' ? 'ArrowRight' : 'KeyD', Lk = keyset === 'A' ? 'ArrowLeft' : 'KeyA';
  await p.keyboard.press(JUMP); await sleep(300);
  await L.human(p, { k: 1, room: 'A1_04', x: 3, y: 14 });
  await sleep(500);
  const info = await p.evaluate(() => { const g = __mv.game; return { px: g.player.cx, npcs: __mv.op.state().npcs }; });
  console.log(JSON.stringify(info));
  const yori = info.npcs.find((n) => /yori/.test(n.id)) || info.npcs[0];
  // 歩いて寄る
  const dir = yori.x > info.px ? R : Lk;
  await p.keyboard.down(dir);
  for (let i = 0; i < 200; i++) { const x = await p.evaluate(() => __mv.game.player.cx); if (Math.abs(x - yori.x) < 14) break; await sleep(30); }
  await p.keyboard.up(dir); await sleep(400);
  await shot(p, `${pre}-near`);
  const t0 = Date.now(); const T = () => +((Date.now() - t0) / 1000).toFixed(2);
  await p.keyboard.press(UP);
  const log = [];
  let lastId = null, fullAt = null, pressed = 0;
  while (Date.now() - t0 < 25000) {
    const s = await S(p);
    const c = s.caps.find((c) => c.kind === 'say');
    if (!s.talk && T() > 1) { log.push([T(), 'closed']); break; }
    if (c) { if (c.text !== lastId) { lastId = c.text; fullAt = null; log.push([T(), 'line', c.text]); } if (c.full && fullAt === null) fullAt = T(); if (c.wait && !log.some((l) => l[1] === 'mark' && l[2] === c.text)) { log.push([T(), 'mark', c.text]); await shot(p, `${pre}-mark-${log.filter((l) => l[1] === 'mark').length}`); }
      if (fullAt !== null && T() - fullAt >= 0.8 + c.n / 4 && pressed < 8) {
        pressed++;
        if (mode === 'space') { await p.keyboard.press(JUMP); log.push([T(), 'press Space']); await sleep(900); const s2 = await S(p); log.push([T(), 'after Space: talk=' + s2.talk + ' same=' + (s2.caps.find((q) => q.kind === 'say') || {}).text]); await shot(p, `${pre}-afterSpace`); await p.keyboard.press(UP); log.push([T(), 'press UP']); }
        else { await p.keyboard.press(UP); log.push([T(), 'press UP']); }
        fullAt = 1e9;
      } }
    await sleep(40);
  }
  // 離れたら閉じる: もう一度話しかけて 1 行目で歩き去る
  await sleep(500); await p.keyboard.press(UP); await sleep(700);
  const before = (await S(p)).talk;
  await p.keyboard.down(dir === R ? Lk : R); await sleep(900); await p.keyboard.up(dir === R ? Lk : R); await sleep(300);
  const after = (await S(p)).talk;
  log.push(['walkaway', before, after]);
  await shot(p, `${pre}-walkaway`);
  const lg = await p.evaluate(() => __mv.op.log().slice(0, 6).map((e) => e.id + ':' + (e.text || []).join('')));
  console.log(JSON.stringify(log, null, 0)); console.log(lg); console.log('errs', errs);
  await b.close();
})();
