// 攻撃の向き（DESIGN §3.5 CB-1）の回帰テスト: 上切り・下突きの跳ね返り（頂点固定）・棘で跳ねない・二段回復・接触の猶予・
// ヒットストップ・調べるの優先・タッチの上切り・操作一覧・初撃破の手ほどき。
// 実行: npm run build && node tools/combat.js（playwright は別途用意されたものを使う）
// 物理の検査はゲームの主ループを止め（speed 0）、__mv.game.step(1/60) を 1 フレームずつ呼んで決定的に測る。
const { chromium, devices } = require('playwright');
const DIST = require('path').resolve(__dirname, '../dist');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (n, c, i = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, i); };

/** ページ内の道具: 部屋を平らに削る、敵を置く、1 フレーム進める */
const TOOLS = () => {
  window.__txt = new Set();
  const f = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { window.__txt.add(String(s)); return f.call(this, s, ...a); };
  window.__peak = { up: 0, side: 0, down: 0 };
  const loop = () => { const p = window.__mv && __mv.game.player; if (p && p.attackT > 0) __peak[p.attackDir]++; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  window.T = {
    g: () => __mv.game,
    /** 主ループを止める */
    stop() { __mv.game.speed = 0; },
    step(n = 1) { const g = __mv.game; for (let i = 0; i < n; i++) { g.input.beginStep(); g.step(1 / 60); } },
    press(a) { __mv.game.input.vPress(a, 'test:' + a); },
    release(a) { __mv.game.input.vRelease(a, 'test:' + a); },
    releaseAll() { __mv.game.input.releaseAll(); __mv.game.input.clearAll(); },
    /** 敵の型を集める（その種類がいる部屋へ一度入る） */
    ctors: {},
    grab(kind) {
      if (T.ctors[kind]) return;
      for (const id of __mv.rooms()) {
        const r = __mv.room(id); if (!r.entities.some((e) => e.kind === kind)) continue;
        __mv.warp(id); const e = __mv.game.enemies.find((x) => x.kind === kind); if (e) { T.ctors[kind] = e.constructor; return; }
      }
    },
    /** A1_10 を x 3..26・y 1..13 で空にし、y 14 を床にする。敵・NPC なし、無敵 */
    arena(items = []) {
      const g = __mv.game;
      __mv.warp('A1_10');
      g.st.items = new Set(items); g.st.flags.add('strikeTaught');
      const r = g.room;
      for (let y = 1; y <= 13; y++) for (let x = 3; x <= 26; x++) r.set(x, y, '.');
      for (let x = 2; x <= 27; x++) r.set(x, 14, '#');
      g.enemies = []; g.projs = []; g.ents = g.ents.filter((e) => e.kind !== 'item');
      const p = g.player; p.place(14 * 16 + 2, 14 * 16 - 24); p.inv = 0; p.facing = 1; p.attackCd = 0;
      T.releaseAll(); g.fadeT = 0; g.story.postUnlockT = 0; T.step(2);
      g.tele.events.length = 0;
      return r;
    },
    /** 動かない敵を置く（左上 px）。hp を大きくして倒れないように */
    foe(kind, x, y, hp = 99) {
      const g = __mv.game, e = new T.ctors[kind](kind, 0, 0, 'A1', {});
      e.b.x = x; e.b.y = y; e.hp = e.maxHp = hp; e.update = () => {}; e.contactActive = () => true;
      g.enemies.push(e); return e;
    },
    ev(type) { return __mv.game.tele.events.filter((e) => e.type === type); },
  };
};
const texts = (p, re) => p.evaluate((re) => [...window.__txt].filter((s) => new RegExp(re).test(s)), re);

/** 跳ね返りの頂点を測る: 敵の上端から d px 上に足元を置き、落下中に ↓＋攻撃。戻り値は頂点の高さ（敵の上端からのタイル数） */
async function apex(p, items, d, kind = 'E1') {
  return p.evaluate(({ items, d, kind }) => {
    const g = T.g(); T.arena(items);
    const e = T.foe(kind, 14 * 16, 14 * 16 - 16);
    const top = e.b.y, pl = g.player;
    // 1 フレームで y が vy/60 進むので、押すフレームの移動後に足元が top - d になるように置く
    pl.b.x = e.cx - pl.b.w / 2; pl.b.vy = 60; pl.b.y = top - d - 24 - (60 + 30) / 60; pl.b.onGround = false;
    T.press('down'); T.press('attack'); T.step(1); T.release('attack');
    const hitFeet = pl.feet;
    let minFeet = pl.feet, vy0 = 0, f = 0;
    const ev = T.ev('pogo')[0];
    vy0 = ev ? ev.vy : 0;
    for (; f < 120; f++) { T.step(1); minFeet = Math.min(minFeet, pl.feet); if (pl.b.vy > 0 && f > 5) break; }
    T.release('down');
    return { apex: (top - minFeet) / 16, hitD: top - hitFeet, vy: vy0, pogo: !!ev };
  }, { items, d, kind });
}

(async () => {
  const b = await chromium.launch();
  for (const hash of ['', '#classic']) {
    const label = hash || 'art';
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.addInitScript(TOOLS);
    await p.goto('file://' + DIST + '/index.html' + hash); await sleep(400);
    await p.evaluate(() => { localStorage.clear(); __mv.newGame(); T.grab('E1'); T.grab('E2'); T.grab('E6'); T.stop(); });

    // --- 上切り: 頭上の敵に当たる（横切りでは当たらない）
    let r = await p.evaluate(() => {
      const g = T.g(); T.arena();
      const pl = g.player, e = T.foe('E2', pl.cx - 6, pl.b.y - 12 - 14); // 頭上 14px（上切りの届く 20px の内）
      T.press('attack'); T.step(1); T.release('attack'); T.step(10);
      const side = e.hp;
      pl.attackCd = 0; g.tele.events.length = 0;
      T.press('up'); T.step(1); T.press('attack'); T.step(1); const box = pl.attackBox(g); T.release('attack'); T.step(2); T.release('up');
      return { side, after: e.hp, max: e.maxHp, dir: T.ev('attackHit').map((x) => x.dir), box, py: pl.b.y, cx: pl.cx };
    });
    ok(`[${label}] up-slash hits overhead foe (side slash misses)`, r.side === r.max && r.after < r.max && r.dir.includes('up')
      && r.box && r.box.w === 20 && r.box.h === 24 && Math.abs(r.box.y + r.box.h - (r.py + 4)) < 0.01 && Math.abs(r.box.x - (r.cx - 10)) < 0.01, JSON.stringify(r));
    // 上切りは自分の動きを変えない（地上で vy=0 のまま、向きも変えない）
    r = await p.evaluate(() => {
      const g = T.g(); T.arena(); const pl = g.player; pl.facing = -1;
      const y0 = pl.b.y; T.press('up'); T.step(1); T.press('attack'); T.step(1); T.release('attack');
      const s = { up: pl.attackUp, vy: pl.b.vy, dy: pl.b.y - y0, facing: pl.facing }; T.step(3); T.release('up'); return s;
    });
    ok(`[${label}] up-slash keeps motion and facing`, r.up && r.vy === 0 && r.dy === 0 && r.facing === -1, JSON.stringify(r));
    // W02 で頭上 32px
    r = await p.evaluate(() => { const g = T.g(); T.arena(['W02']); const pl = g.player; T.press('up'); T.step(1); T.press('attack'); T.step(1); const box = pl.attackBox(g); T.release('attack'); T.release('up'); T.step(8); return { box, py: pl.b.y }; });
    ok(`[${label}] up-slash reach with W02 = 32px above head`, r.box.h === 36 && Math.abs(r.py - r.box.y - 32) < 0.01, JSON.stringify(r));

    // --- 上切りで天井の隠し壁を壊す
    r = await p.evaluate(() => {
      const g = T.g(), rm = T.arena(), pl = g.player;
      const tx = Math.floor(pl.cx / 16), ty = Math.floor((pl.b.y - 10) / 16);
      rm.set(tx, ty, 'h'); rm.set(tx + 1, ty, 'h');
      T.press('up'); T.step(1); T.press('attack'); T.step(1); T.release('attack'); T.release('up'); T.step(8);
      return { a: rm.raw(tx, ty), b: rm.raw(tx + 1, ty), ev: T.ev('hiddenWallBreak').length };
    });
    ok(`[${label}] up-slash breaks hidden wall h above`, r.a === '.' && r.b === '.' && r.ev === 1, JSON.stringify(r));

    // --- B4 繭母の第1段階: 上切りは弾かれる（attackHit blocked）、上からの下突きは効いて跳ねる
    r = await p.evaluate(() => {
      const g = T.g(); const id = __mv.rooms().find((i) => __mv.room(i).entities.some((e) => e.kind === 'boss' && e.props && e.props.id === 'B4'));
      __mv.warp(id); T.releaseAll(); g.fadeT = 0; g.story.postUnlockT = 0; T.step(2);
      const bs = g.boss; bs.init && bs.init(); g.bossActive = true; bs.introT = 0; bs.update = () => {};
      g.enemies = g.enemies.filter((e) => e === bs); g.tele.events.length = 0;
      const pl = g.player; pl.inv = 1e9;
      // 真下から上切り
      pl.b.x = bs.cx - 6; pl.b.y = bs.b.y + bs.b.h + 8; pl.b.vy = 0; pl.b.onGround = false; pl.attackCd = 0; const hp0 = bs.hp;
      T.press('up'); T.step(1); T.press('attack'); pl.b.x = bs.cx - 6; pl.b.y = bs.b.y + bs.b.h + 8; pl.b.vy = 0; T.step(1); T.release('attack'); T.release('up');
      const up = { hits: T.ev('attackHit').map((e) => ({ dir: e.dir, blocked: !!e.blocked, target: e.target })), hp: bs.hp, hp0, phase: bs.phase };
      // 真上から下突き
      g.tele.events.length = 0; pl.attackCd = 0; T.step(20);
      pl.b.x = bs.cx - 6; pl.b.y = bs.b.y - 24 - 6; pl.b.vy = 60; pl.b.onGround = false; pl.coyote = 0;
      T.press('down'); T.press('attack'); T.step(1); T.release('attack'); T.release('down');
      const down = { hits: T.ev('attackHit').map((e) => ({ dir: e.dir, blocked: !!e.blocked, target: e.target })), pogo: T.ev('pogo').map((e) => e.target), hp: bs.hp };
      return { id, up, down };
    });
    ok(`[${label}] B4 phase 1: up-slash is blocked, down-thrust works and bounces`, r.up.hits.length === 1 && r.up.hits[0].dir === 'up' && r.up.hits[0].blocked && r.up.hp === r.up.hp0
      && r.down.hits.length === 1 && !r.down.hits[0].blocked && r.down.pogo[0] === 'B4' && r.down.hp < r.up.hp, JSON.stringify(r));

    // --- 向きの優先（空中 ↑↓ 同時=下突き、空中 ↑=上切り、空中なし=横、地上 ↓=横）
    r = await p.evaluate(() => {
      const g = T.g(), out = {};
      const air = (keys) => {
        T.arena(); const pl = g.player; pl.b.y -= 80; pl.b.onGround = false; pl.b.vy = 0;
        keys.forEach((k) => T.press(k)); T.step(1); T.press('attack'); T.step(1);
        const d = pl.attackDir; T.release('attack'); keys.forEach((k) => T.release(k)); return d;
      };
      out.airUpDown = air(['up', 'down']); out.airUp = air(['up']); out.airDown = air(['down']); out.air = air([]);
      T.arena(); T.press('down'); T.step(1); T.press('attack'); T.step(1); out.groundDown = g.player.attackDir; T.release('attack'); T.release('down');
      T.arena(); T.press('up'); T.step(1); T.press('attack'); T.step(1); out.groundUp = g.player.attackDir; T.release('attack'); T.release('up');
      return out;
    });
    ok(`[${label}] direction priority (air ↑↓=down, air ↑=up, air ↓=down, none=side, ground ↓=side, ground ↑=up)`,
      r.airUpDown === 'down' && r.airUp === 'up' && r.airDown === 'down' && r.air === 'side' && r.groundDown === 'side' && r.groundUp === 'up', JSON.stringify(r));

    // --- 地上で ↑ を押した瞬間は「調べる」を優先（A1_04 の刺繍文の前）。刺繍文は攻撃で閉じ、↑ を押したまま攻撃は上切り
    r = await p.evaluate(() => {
      const g = T.g(); __mv.warp('A1_04'); T.releaseAll(); g.fadeT = 0; g.story.postUnlockT = 0; T.step(2);
      const lo = g.ents.find((e) => e.kind === 'lore' || e.kind === 'save');
      const pl = g.player; g.enemies = []; pl.place(lo.x + 8 - pl.b.w / 2, lo.y + 16 - pl.b.h); pl.attackCd = 0; T.step(5);
      g.tele.events.length = 0;
      T.press('up'); T.press('attack'); T.step(1); T.release('attack');
      const first = { atk: pl.attackT > 0, read: T.ev('loreRead').length + T.ev('save').length, mode: g.mode };
      T.press('attack'); T.step(1); T.release('attack'); T.step(1); // 刺繍文を攻撃で閉じる
      const closed = g.mode;
      T.step(25); pl.attackCd = 0;
      T.press('attack'); T.step(1); const second = { atk: pl.attackT > 0, dir: pl.attackDir, mode: g.mode }; T.release('attack'); T.release('up'); T.step(10);
      return { kind: lo.kind, first, closed, second };
    });
    ok(`[${label}] ground ↑ press = examine wins; ↑ held + attack = up-slash`, !r.first.atk && r.first.read === 1 && r.closed === 'play' && r.second.atk && r.second.dir === 'up', JSON.stringify(r));

    // --- 跳ね返りの頂点: 当てた高さによらず一定（3.0 / W02 で最大 3.5 / W05 3.75）
    const tol = 2 / 16;
    for (const [items, want, ds] of [[[], 3.0, [1, 8, 15, 19]], [['W05'], 3.75, [1, 10, 19]], [['W05', 'W02'], 3.75, [2, 18, 30]]]) {
      const res = []; for (const d of ds) res.push(await apex(p, items, d));
      ok(`[${label}] pogo apex fixed at ${want} tiles ${items.join('+') || '(none)'} for hit depths ${ds.join('/')}`,
        res.every((x) => x.pogo && Math.abs(x.apex - want) <= tol), JSON.stringify(res.map((x) => [x.hitD.toFixed(1), x.apex.toFixed(3), x.vy])));
    }
    {
      const res = []; for (const d of [2, 12, 22]) res.push(await apex(p, ['W02'], d));
      const deep = await apex(p, ['W02'], 31);
      ok(`[${label}] pogo apex W02: 3.0 when within base reach, max 3.5 at full reach`, res.every((x) => Math.abs(x.apex - 3.0) <= tol) && deep.pogo && deep.apex <= 3.5 + tol && deep.apex > 3.0 + tol,
        JSON.stringify(res.map((x) => x.apex.toFixed(3)).concat([deep.hitD.toFixed(1) + ':' + deep.apex.toFixed(3)])));
    }
    // 押しっぱなしでも変わらない（ジャンプ長押し／離し）
    r = await p.evaluate(() => {
      const res = [];
      for (const hold of [true, false]) {
        const g = T.g(); T.arena(); const e = T.foe('E1', 14 * 16, 14 * 16 - 16), pl = g.player, top = e.b.y;
        pl.b.x = e.cx - 6; pl.b.vy = 60; pl.b.y = top - 8 - 24 - 1.5; pl.b.onGround = false;
        if (hold) T.press('jump');
        T.press('down'); T.press('attack'); T.step(1); T.release('attack'); T.release('down');
        let m = pl.feet; for (let i = 0; i < 4; i++) T.step(1); if (hold) T.release('jump');
        for (let i = 0; i < 60; i++) { T.step(1); m = Math.min(m, pl.feet); }
        res.push((top - m) / 16);
      }
      return res;
    });
    ok(`[${label}] pogo height ignores jump hold/release`, Math.abs(r[0] - r[1]) < 0.02 && Math.abs(r[0] - 3) <= tol, JSON.stringify(r));

    // --- 棘では跳ねない
    r = await p.evaluate(() => {
      const g = T.g(), rm = T.arena(); const pl = g.player;
      for (let x = 10; x <= 18; x++) rm.set(x, 13, '^');
      pl.b.y = 13 * 16 - 24 - 12; pl.b.vy = 60; pl.b.onGround = false;
      T.press('down'); T.press('attack'); T.step(1); T.release('attack');
      let minVy = 1e9; for (let i = 0; i < 6; i++) { T.step(1); minVy = Math.min(minVy, pl.b.vy); }
      T.release('down'); T.step(20);
      return { down: pl.attackDir, pogo: T.ev('pogo').length, minVy, spike: T.ev('hurt').filter((e) => e.src === 'spike').length + T.ev('spikeReturn').length };
    });
    ok(`[${label}] no bounce on spikes (^)`, r.pogo === 0 && r.minVy >= 0 && r.spike >= 1, JSON.stringify(r));

    // --- 跳ね返りで二段ジャンプ・空中ダッシュが戻る（重錘は解ける）・ヒットストップ 3F・テレメトリ
    r = await p.evaluate(() => {
      const g = T.g(); T.arena(['A01', 'A02', 'A04']); const e = T.foe('E1', 14 * 16, 14 * 16 - 16), pl = g.player, top = e.b.y;
      pl.b.x = e.cx - 6; pl.b.vy = 60; pl.b.y = top - 8 - 24 - 1.5; pl.b.onGround = false; pl.canDouble = false; pl.airDashLeft = 0;
      T.press('down'); T.press('attack'); T.step(1); T.release('attack'); T.release('down');
      const s = { canDouble: pl.canDouble, ad: pl.airDashLeft, want: g.st.airDashes, stopF: g.hitStopF, vy: pl.b.vy };
      const y0 = pl.b.y; T.step(3); s.frozenDy = pl.b.y - y0; T.step(1); s.movedDy = pl.b.y - y0;
      // 二段ジャンプを実際に出せる
      T.step(10); T.press('jump'); T.step(1); s.dj = !pl.canDouble && pl.b.vy < 0; T.release('jump');
      s.pogoEv = T.ev('pogo').map((x) => ({ target: x.target, vy: x.vy })); s.hit = T.ev('attackHit').map((x) => x.dir);
      for (let i = 0; i < 90; i++) T.step(1);
      s.combo = (T.ev('airborneCombo').pop() || {}).abilities;
      return s;
    });
    ok(`[${label}] pogo restores double jump + air dash`, r.canDouble && r.ad === r.want && r.dj, JSON.stringify(r));
    ok(`[${label}] pogo hit-stop 3 frames then moves`, r.stopF === 3 && r.frozenDy === 0 && r.movedDy < 0, JSON.stringify({ stopF: r.stopF, f: r.frozenDy, m: r.movedDy }));
    ok(`[${label}] telemetry pogo / attackHit(down) / combo has pogo`, r.pogoEv.length === 1 && r.pogoEv[0].target === 'E1' && r.pogoEv[0].vy < 0 && r.hit.includes('down') && (r.combo || []).includes('pogo'), JSON.stringify({ p: r.pogoEv, h: r.hit, c: r.combo }));
    // ヒットストップ中に押したジャンプは明けた最初のフレームで効く
    r = await p.evaluate(() => {
      const g = T.g(); T.arena(['A01']); const e = T.foe('E1', 14 * 16, 14 * 16 - 16), pl = g.player, top = e.b.y;
      pl.b.x = e.cx - 6; pl.b.vy = 60; pl.b.y = top - 8 - 24 - 1.5; pl.b.onGround = false;
      T.press('down'); T.press('attack'); T.step(1); T.release('attack'); T.release('down');
      T.step(1); T.press('jump'); T.step(1); const during = pl.canDouble && g.hitStopF > 0; // 止まっている間（3F 中の 2F 目）に押す
      T.step(1); const stop = g.hitStopF; T.step(1); const after = pl.canDouble; T.release('jump');
      return { during, stop, after };
    });
    ok(`[${label}] input pressed during hit-stop is not dropped`, r.during === true && r.stop === 0 && r.after === false, JSON.stringify(r));

    // --- 接触ダメージの猶予（跳ねた直後 0.10 秒は敵の体に重なっても受けない。猶予が切れれば受ける）
    r = await p.evaluate(() => {
      const g = T.g(); T.arena(); const e = T.foe('E6', 14 * 16, 14 * 16 - 24), pl = g.player, top = e.b.y;
      e.b.vx = 0;
      pl.b.x = e.cx - 6; pl.b.vy = 60; pl.b.y = top + 4 - 24 - 1.5; pl.b.onGround = false; // 足元が敵の上端より 4px 下（体が重なる）
      T.press('down'); T.press('attack'); T.step(1); T.release('attack'); T.release('down');
      const pogo = T.ev('pogo').length;
      for (let i = 0; i < 5; i++) T.step(1);
      const hurtSoon = T.ev('hurt').length;
      // 対照: 猶予なしで重ねると受ける
      pl.pogoSafe = 0; pl.inv = 0; pl.b.y = top + 2; pl.b.vy = 0; T.step(1);
      return { pogo, hurtSoon, hurtCtl: T.ev('hurt').length };
    });
    ok(`[${label}] contact damage grace after pogo`, r.pogo === 1 && r.hurtSoon === 0 && r.hurtCtl === 1, JSON.stringify(r));

    // --- 初めて敵を倒したときに一度だけ手ほどきの短冊（TEXT §4: 上切り → できたら下突き。できるまで残る。表記差し込み）
    r = await p.evaluate(() => {
      const g = T.g(); T.arena(); g.st.flags.delete('strikeTaught'); g.lesson = null; g.lessonQ = []; g.input.setNotation('BM');
      const pl = g.player; const e = T.foe('E1', pl.b.x + 14, pl.b.y + 14, 1);
      T.press('attack'); T.step(1); T.release('attack'); T.step(2);
      const t1 = g.lesson && g.lesson.text, k1 = g.lesson && g.lesson.key;
      T.step(20); pl.attackCd = 0; const e2 = T.foe('E1', pl.b.x + 14, pl.b.y + 14, 1);
      T.press('attack'); T.step(1); T.release('attack'); T.step(2);
      const k2 = g.lesson && g.lesson.key, q2 = g.lessonQ.length;
      T.step(600); const still = g.lesson && g.lesson.key, lt = g.lesson && g.lesson.t; // 10 秒たっても残る
      pl.attackCd = 0; T.press('up'); T.press('attack'); T.step(1); T.release('attack'); T.release('up'); T.step(40);
      const t3 = g.lesson && g.lesson.text, k3 = g.lesson && g.lesson.key;
      return { dead: e.dead && e2.dead, t1, k1, k2, q2, still, lt, t3, k3, flag: g.st.flags.has('strikeTaught') };
    });
    ok(`[${label}] first kill shows the strikeUp lesson card once (B-mouse notation)`, r.dead && r.k1 === 'strikeUp' && r.t1 === 'W+クリック で上を斬る' && r.k2 === 'strikeUp' && r.q2 === 0 && r.flag, JSON.stringify(r));
    ok(`[${label}] lesson card stays until done (10 s, TEXT §4)`, r.still === 'strikeUp' && r.lt > 9.5, JSON.stringify(r));
    ok(`[${label}] up-strike completes it, then the strikeDown card`, r.k3 === 'strikeDown' && r.t3 === '空中で S+クリック で下突き（着地の直前に押すと敵で跳ねる）', JSON.stringify(r));
    const pad = await p.evaluate(() => { const g = T.g(), was = g.input.source; g.st.flags.delete('strikeTaught'); g.lesson = null; g.lessonQ = []; g.input.source = 'gamepad'; g.onEnemyKilled(); const r = g.lesson && g.lesson.text; g.input.source = was; g.lesson = null; return r; });
    ok(`[${label}] strike lesson pad wording`, pad === '↑+X で上を斬る', pad);
    // --- A7_15 の E2 の初期位置（STORY §15.4-6: (30,6) → (16,6)。他の敵は不変）
    const a7 = await p.evaluate(() => { const g = T.g(); g.debugWarp('A7_15'); return g.room.def.entities.filter((e) => /^E\d+$/.test(e.kind)).map((e) => e.kind + '@' + e.x + ',' + e.y).sort(); });
    ok(`[${label}] A7_15 enemies: E2 at (16,6), E10 at (50,10)`, JSON.stringify(a7) === JSON.stringify(['E10@50,10', 'E2@16,6']), JSON.stringify(a7));

    // --- 操作一覧（中断メニュー）に上切り・下突き
    await p.evaluate(() => { T.g().speed = 1; T.releaseAll(); __mv.warp('A1_04'); T.g().enemies = []; T.g().player.inv = 1e9; });
    await sleep(300);
    // 初めて開く中断メニューは 0 番（再開）から。再開・音・絵・操作一覧（PC はタッチ端末でないので「操作の設定」なし）→ 3 回下
    await p.keyboard.press('Escape'); await sleep(150);
    for (let i = 0; i < 3; i++) { await p.keyboard.press('KeyS'); await sleep(60); }
    await p.evaluate(() => window.__txt.clear()); await p.keyboard.press('KeyJ'); await sleep(250);
    const shown = await texts(p, '操作一覧|上切り|下突き|W\\+クリック|空中 S\\+クリック');
    ok(`[${label}] key table lists 上切り and 下突き`, shown.includes('― 操作一覧 ―') && shown.includes('上切り') && shown.includes('下突き（敵で跳ねる）') && shown.includes('W+クリック') && shown.includes('空中 S+クリック'), JSON.stringify(shown));
    await p.keyboard.press('Escape'); await sleep(120); await p.keyboard.press('Escape'); await sleep(120);
    ok(`[${label}] no errors`, errs.length === 0, errs.join('|'));
    await p.close();
  }

  // --- タッチ: スティック上＋針 で上切り、斜め上（↑ が入らない）は横切り、空中でスティック下＋針 は下突き
  {
    const ctx = await b.newContext({ ...devices['Pixel 7 landscape'] });
    await ctx.addInitScript(TOOLS);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto('file://' + DIST + '/index.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await sleep(400);
    const cdp = await ctx.newCDPSession(p);
    const pts = new Map();
    const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts.entries()].map(([id, q]) => ({ x: q.x, y: q.y, id })) });
    const Tc = {
      async down(id, x, y) { pts.set(id, { x, y }); await send('touchStart'); },
      async move(id, x, y) { pts.set(id, { x, y }); await send('touchMove'); },
      async up(id) { pts.delete(id); if (pts.size) await send('touchMove'); else await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); },
      async tap(x, y, hold = 60) { await Tc.down(99, x, y); await sleep(hold); await Tc.up(99); },
    };
    const v = await p.evaluate(() => ({ ...__mv.view }));
    const s = Math.max(0.9, Math.min(1.25, v.H / 375));
    const br = (dx, dy) => ({ x: v.W - v.safeR - dx * s, y: v.H - v.safeB - dy * s });
    const G = { attack: br(150, 48), stick: { x: v.safeL + 100 * s, y: v.H - v.safeB - 100 * s } };
    await Tc.tap(v.W / 2, v.H / 2); await sleep(1900); // 画面に触れて開く
    // 調べられる物（糸車・渡し機・刺繍文）のない部屋で（スティック上は地上で「調べる」を優先するため）
    await p.evaluate(() => { __mv.newGame(); __mv.warp('A1_10'); const g = __mv.game; g.enemies = []; g.player.inv = 1e9; g.st.flags.add('strikeTaught'); });
    await sleep(400);
    const trial = async (dx, dy, air) => {
      await p.evaluate((air) => { const g = __mv.game; const pl = g.player; pl.attackCd = 0; __peak.up = __peak.side = __peak.down = 0; if (air) { pl.b.y -= 90; pl.b.vy = -50; pl.b.onGround = false; } }, air);
      await Tc.down(1, G.stick.x, G.stick.y); await sleep(50);
      await Tc.move(1, G.stick.x + dx * s, G.stick.y + dy * s); await sleep(80);
      const held = await p.evaluate(() => ({ up: __mv.game.input.held('up'), down: __mv.game.input.held('down'), mode: __mv.game.mode }));
      await Tc.tap(G.attack.x, G.attack.y, 50); await sleep(150);
      await Tc.up(1); await sleep(400);
      return { held, peak: await p.evaluate(() => ({ ...__peak })), src: (await p.evaluate(() => __mv.getState())).inputSource };
    };
    const up = await trial(0, -70, false);
    ok('[touch] stick up + 針 = up-slash', up.held.up && up.peak.up > 0 && up.peak.side === 0 && up.src === 'touch', JSON.stringify(up));
    const upAir = await trial(0, -70, true);
    ok('[touch] stick up + 針 in air = up-slash', upAir.held.up && upAir.peak.up > 0, JSON.stringify(upAir));
    const diag = await trial(55, -40, false);
    ok('[touch] stick diagonal (↑ not on) + 針 = side slash', !diag.held.up && diag.peak.side > 0 && diag.peak.up === 0, JSON.stringify(diag));
    const dn = await trial(0, 70, true);
    ok('[touch] stick down + 針 in air = down-thrust', dn.held.down && dn.peak.down > 0, JSON.stringify(dn));
    // タッチの手ほどきの文
    const tt = await p.evaluate(() => { const g = __mv.game; g.st.flags.delete('strikeTaught'); g.lesson = null; g.lessonQ = []; g.onEnemyKilled(); return g.lesson && g.lesson.text; });
    ok('[touch] strike lesson uses touch wording', tt === 'スティック上+針 で上を斬る', tt);
    ok('[touch] no errors', errs.length === 0, errs.join('|'));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
