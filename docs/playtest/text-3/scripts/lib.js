// text-3 プレイテスト共通（text-2 から流用）
const { chromium, devices } = require('playwright');
const path = require('path'); const fs = require('fs');
const URL = 'file:///home/user/metroidvania/dist/index.html';
const OUT = '/home/user/metroidvania/docs/playtest/text-3';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(p, fn, ms = 10000, arg) { const t0 = Date.now(); for (;;) { const v = await p.evaluate(fn, arg); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(40); } }
async function page(b, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 960, height: 544 }, ...opts });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('__s')) { sessionStorage.setItem('__s', '1'); localStorage.clear(); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(URL); await sleep(600);
  return { ctx, p, errs };
}
const shot = (p, n) => p.screenshot({ path: path.join(OUT, n + '.png') });
// 今「読むべき文」の状態（送り待ち・印・札・時間で消える文・手ほどき）
const S = (p) => p.evaluate(() => {
  const g = __mv.game, st = __mv.op.state(), v = __mv.op.view() || {}, Sy = g.story;
  const caps = (v.captions || []).map((c) => ({ kind: c.kind, text: c.lines.join(''), n: c.lines.join('').replace(/\s/g, '').length, full: c.chars >= c.lines.join('').length, wait: !!c.wait, next: c.next || null, out: c.outK > 0 }));
  const e = Sy.endingLines && Sy.endingLines();
  return { rt: g.tele.rt, mode: g.mode, scene: st.scene, locked: st.locked, waiting: st.waiting, waitT: st.waitT, talk: st.talk, caps,
    end: e ? { id: e.id, voice: !!e.voice, wait: e.wait, next: e.next, text: (e.voice || e.lines).join('') } : null,
    waitCap: Sy.waitCap ? { id: Sy.waitCap.id, full: Sy.waitCap.full, n: Sy.waitCap.lines.join('').replace(/\s/g, '').length } : null,
    banner: g.banner ? g.banner.title : null, bannerWait: !!(g.banner && g.banner.wait), bannerNext: g.banner && g.banner.wait ? g.banner.wait.next : null, skipArmed: st.skipArmed, toast: g.toast ? g.toast.text : null, lesson: g.lesson ? g.lesson.text : null,
    room: g.room && g.room.def.id, q: st.queued };
});
async function human(p, { k = 0, order, room, x, y, seen = false, items = [] } = {}) {
  await p.evaluate(({ k, order, room, x, y, seen, items }) => {
    __mv.setSpeed(1); if (!seen) __mv.resetSeen(); __mv.op.autoAdvance(false);
    const g = __mv.game; g.newGame({ opening: true }); __mv.op.auto(false);
    __mv.op.setK(k, order); g.st.flags.add('op.tear'); items.forEach((i) => g.st.items.add(i));
    if (room) g.debugWarp(room, x, y);
  }, { k, order, room, x, y, seen, items });
}
const nEv = (p, re) => p.evaluate((re) => __mv.events.filter((e) => new RegExp(re).test(e.type)).length, re);
const evs = (p, re) => p.evaluate((re) => __mv.events.filter((e) => new RegExp(re).test(e.type)).map((e) => ({ ...e })), re);
/**
 * 送り待ちの場面を人格で通す。persona: 'reader'（全文＋0.8＋n/4 秒で press）、'watch'（押さない、limit 秒で打ち切り）、
 * 'mashJump'（0.25 秒ごとに press）、'mashAtk'（攻撃を 0.2 秒ごと、advance は press）。press: 送りに使う関数。
 * 返り値: 文ごとの記録・合計秒
 */
async function drive(p, persona, press, { limit = 90, atk, tag = '', shots = [] } = {}) {
  const t0 = Date.now(); const lines = []; let cur = null; let lastMash = 0; const shotDone = new Set();
  while ((Date.now() - t0) / 1000 < limit) {
    const s = await S(p);
    const busy = s.scene || s.end || s.mode === 'ending';
    if (!busy && (Date.now() - t0) > 1500) break;
    let id = null, n = 0, full = false, wait = false, next = null;
    if (s.end) { id = s.end.id + (s.end.voice ? 'v' : ''); n = s.end.text.replace(/\s/g, '').length; wait = s.end.wait >= 0; next = s.end.next; }
    else if (s.waitCap) { id = s.waitCap.id; n = s.waitCap.n; full = s.waitCap.full; const c = s.caps.find((c) => c.wait); wait = !!c; next = c ? c.next : null; }
    const now = (Date.now() - t0) / 1000;
    if (id && (!cur || cur.id !== id)) { if (cur) cur.gone = now; cur = { id, n, appear: now, full: null, mark: null, card: null, press: null, gone: null }; lines.push(cur); }
    if (cur && s.end) { if (s.end.wait >= 0 && cur.mark === null) cur.mark = now; if (cur.full === null && cur.mark !== null) cur.full = now - 0.5; }
    if (cur && !s.end) { if (full && cur.full === null) cur.full = now; if (wait && cur.mark === null) { cur.mark = now; cur.locked = s.locked; } }
    if (cur && next && cur.card === null) { cur.card = now; cur.cardText = next; }
    for (const sh of shots) if (!shotDone.has(sh.name) && sh.when(s, cur, now)) { shotDone.add(sh.name); await shot(p, sh.name); }
    // text-3: hurry＝始まりから 1.0 秒は跳を 0.25 秒ごと、その後は手を止め、印が出て 0.3 秒で押す（効かなければ 0.8 秒ごとに押し直す）
    //        hop05＝跳を 0.5 秒ごとに 4 秒続け、その後は reader
    const mashing = (persona === 'mashJump') || (persona === 'hurry' && now < 1.0) || (persona === 'hop05' && now < 4.0);
    const iv = persona === 'hop05' ? 0.5 : 0.25;
    if (persona !== 'mashJump' && mashing && now - lastMash >= iv) { lastMash = now; await press(); }
    const readerNow = persona === 'reader' || (persona === 'hop05' && now >= 4.0);
    if (readerNow && cur && cur.full !== null && cur.press === null && now - cur.full >= 0.8 + cur.n / 4) { cur.press = now; await press(); }
    if (persona === 'hurry' && now >= 1.0 && cur && cur.mark !== null && cur.press === null && now - cur.mark >= 0.3) { cur.press = now; await press(); }
    if ((readerNow || (persona === 'hurry' && now >= 1.0)) && cur && cur.press !== null && cur.id === id && now - (cur.lastTry ?? cur.press) >= 0.8) { cur.lastTry = now; cur.retries = (cur.retries || 0) + 1; await press(); }
    if (persona === 'mashJump' && now - lastMash >= 0.25) { lastMash = now; await press(); if (cur && cur.press === null) cur.firstMash = cur.firstMash ?? now; }
    if (persona === 'mashAtk' && now - lastMash >= 0.2) { lastMash = now; await atk(); }
    await sleep(30);
  }
  if (cur && cur.gone === null) cur.gone = (Date.now() - t0) / 1000;
  return { total: +((Date.now() - t0) / 1000).toFixed(2), lines };
}
const padInit = (p) => p.evaluate(() => {
  const pad = { index: 0, id: 'Xbox pad (STANDARD GAMEPAD)', connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; navigator.getGamepads = () => [pad, null, null, null];
  window.__btn = (i, on) => { pad.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }; pad.timestamp++; };
  window.dispatchEvent(new Event('gamepadconnected'));
});
const padPress = async (p, i, ms = 70) => { await p.evaluate((i) => __btn(i, true), i); await sleep(ms); await p.evaluate((i) => __btn(i, false), i); };
module.exports = { chromium, devices, URL, OUT, sleep, until, page, shot, S, human, nEv, evs, drive, padInit, padPress, fs, path };
