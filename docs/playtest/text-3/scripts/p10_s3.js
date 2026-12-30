const L = require('./lib');
(async () => { const b = await L.chromium.launch(); const { p } = await L.page(b);
 await p.keyboard.press('Space'); await L.sleep(300);
 await L.human(p, { k: 0, room: 'A1_03', x: 15, y: 31 });
 const t0 = Date.now(); let seenSay = null;
 while (Date.now() - t0 < 9000) { const s = await L.S(p); const c = s.caps.find((c) => c.kind === 'say'); if (c && c.full && !seenSay) { seenSay = (Date.now() - t0)/1000; await L.shot(p, 's3-mihari'); console.log('mihari', c.text, c.n); } if (seenSay && !c) { console.log('mihari visible full', ((Date.now()-t0)/1000 - seenSay).toFixed(2), 'need', ); break; } await L.sleep(40); }
 await p.evaluate(() => { const pl = __mv.game.player; pl.b.x = 15 * 16; pl.b.y = 9 * 16 - pl.b.h; pl.b.vy = 0; });
 await L.until(p, () => __mv.op.state().scene, 5000);
 const r = await L.drive(p, 'watch', () => p.keyboard.press('Space'), { limit: 6, shots: [{ name: 's3b-card', when: (s, c) => c && c.card !== null }] });
 console.log(JSON.stringify(r.lines), (await L.S(p)).locked);
 await p.keyboard.press('Space'); await L.sleep(1500); console.log('after', JSON.stringify(await L.S(p)).slice(0,200));
 await b.close(); })();
