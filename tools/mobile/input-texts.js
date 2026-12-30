// 入力源ごとの案内文（地図の「閉じる」・渡し機の操作・染め台/風切りの塔の手ほどきの短冊・能力取得の手ほどきの短冊）を実際の画面から集める。
// TX-1（TEXT §4）: 染め台・風の塔の案内はトーストから「部屋に入った時の手ほどきの短冊」に、能力の案内は「取得帯が消えた直後の短冊」になった
// touch-play.js / pc-classic-pwa.js から使う。ページには TEXT_HOOK を addInitScript で入れておく（fillText の文字列を記録）
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TEXT_HOOK = () => {
  window.__txt = new Set();
  const f = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { window.__txt.add(String(s)); return f.call(this, s, ...a); };
};
async function collect(p, setup, re) {
  await p.evaluate(setup); await p.evaluate(() => window.__txt.clear()); await sleep(300);
  return p.evaluate((re) => [...window.__txt].filter((s) => new RegExp(re).test(s)), re);
}
/** 今の入力源のまま各案内文を集める（入力源は呼び出し側で決めておく） */
async function inputTexts(p) {
  const src = await p.evaluate(() => __mv.game.input.source);
  const map = await collect(p, () => { const g = __mv.game; g.mapWarp = false; g.mode = 'map'; }, '閉じる');
  const warp = await collect(p, () => { const g = __mv.game; for (const a of ['A1', 'A2']) g.st.warps.add(a); g.mapWarp = true; g.mapSel = 0; g.mode = 'map'; }, '移動');
  await p.evaluate(() => { const g = __mv.game; g.mapWarp = false; g.mode = 'play'; });
  const lesson = async (id, key) => { await p.evaluate((id) => { const g = __mv.game; g.lesson = null; g.lessonQ = []; __mv.warp(id); const r = g.room; __mv.warp(id, Math.floor(r.tw / 2), r.th - 4); g.player.inv = 1e9; }, id); await sleep(1500); return p.evaluate((key) => { const l = __mv.game.lesson; return l && l.key === key ? l.text : null; }, key); };
  const dye = await lesson('A5_15', 'dyeField'), wind = await lesson('A6_19', 'windField');
  await p.evaluate(() => __mv.warp('A1_04')); await sleep(200);
  await p.evaluate(() => { const g = __mv.game; g.lesson = null; g.lessonQ = []; g.st.items.delete('A01'); g.collectItem('A01', false); g.freezeT = 0; if (g.textQ.cur) g.textQ.cur.t = 99; });
  await sleep(300);
  const tut = await p.evaluate(() => { const g = __mv.game, l = g.lesson, t = l && l.key === 'tut:A01' ? l.text : null; g.lesson = null; g.lessonQ = []; return t; });
  const srcAfter = await p.evaluate(() => __mv.game.input.source);
  return { src, srcAfter, map, warp, dye, wind, tut };
}
const EXPECT = {
  keyboard: { map: 'M / Esc で閉じる', warp: 'Z 移動', dye: ': F で', wind: 'Z 長押し', tut: '空中でもう一度 Z' },
  touch: { map: '右上の × で閉じる', warp: null, dye: ': 染 で', wind: '跳 を長押し', tut: '空中でもう一度 跳' },
  gamepad: { map: 'Back / Start で閉じる', warp: 'A 移動', dye: ': RB で', wind: 'A 長押し', tut: '空中でもう一度 A' },
};
/** 期待どおりか（他の入力源の文が混じらない）を [合否, 説明] で返す */
function judge(r, src) {
  const e = EXPECT[src], others = Object.keys(EXPECT).filter((k) => k !== src).map((k) => EXPECT[k]);
  const has = (arr, s) => (Array.isArray(arr) ? arr : [arr || '']).some((t) => t.includes(s));
  const good = r.src === src && r.srcAfter === src && has(r.map, e.map) && (e.warp === null ? r.warp.length === 0 : has(r.warp, e.warp)) && has(r.dye, e.dye) && has(r.wind, e.wind) && has(r.tut, e.tut)
    && !others.some((o) => has(r.map, o.map) || has(r.dye, o.dye) || has(r.tut, o.tut));
  return [good, JSON.stringify(r)];
}
module.exports = { TEXT_HOOK, inputTexts, judge };
