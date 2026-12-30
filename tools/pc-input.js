// PC のキーボード＋マウス（DESIGN §3.1 PC-1）の回帰テスト。実際の page.mouse / page.keyboard で操作する。
// 実行: npm run build && node tools/pc-input.js（playwright は別途用意されたものを使う）
const { chromium, devices } = require('playwright');
const DIST = require('path').resolve(__dirname, '../dist');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (n, c, i = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, i); };
/** fillText の文字列を記録（案内文が実際に描かれたかを見る）＋ attackT / dashT の最大値を毎フレーム記録 */
const HOOKS = () => {
  window.__txt = new Set();
  const f = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { window.__txt.add(String(s)); return f.call(this, s, ...a); };
  window.__peak = { atk: 0, dash: 0 };
  const loop = () => { const p = window.__mv && window.__mv.game.player; if (p) { __peak.atk = Math.max(__peak.atk, p.attackT); __peak.dash = Math.max(__peak.dash, p.dashT); } requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  // ブラウザ既定動作が止められたか（バブリングの最後で defaultPrevented を見る）
  window.__def = {};
  for (const t of ['contextmenu', 'wheel', 'pointerdown', 'auxclick']) window.addEventListener(t, (e) => { (window.__def[t] = window.__def[t] || []).push({ b: e.button, prevented: e.defaultPrevented }); });
  // マウス由来の押下（タッチ端末で互換マウスイベントから暴発しないこと）
  window.__mouseTags = [];
};
const texts = (p, re) => p.evaluate((re) => [...window.__txt].filter((s) => new RegExp(re).test(s)), re);
const clearTexts = (p) => p.evaluate(() => window.__txt.clear());
const resetPeak = (p) => p.evaluate(() => { __peak.atk = 0; __peak.dash = 0; });
const peak = (p) => p.evaluate(() => ({ ...__peak }));
const held = (p, a) => p.evaluate((a) => __mv.game.input.held(a), a);
const st = (p) => p.evaluate(() => ({ ...__mv.getState(), notation: __mv.game.input.notation }));
/** 安全な部屋の床に立たせる（敵なし） */
const stand = async (p) => { await p.evaluate(() => { __mv.warp('A1_04'); __mv.game.enemies = []; __mv.game.player.inv = 1e9; }); await sleep(500); };
/** A02 の取得の帯を出し、帯が消えた直後の手ほどきの短冊（TEXT §3.4・§4）に描かれた案内文を集める */
async function tutDash(p) {
  await p.evaluate(() => { const g = __mv.game; g.lesson = null; g.lessonQ = []; g.st.items.delete('A02'); g.collectItem('A02', false); g.freezeT = 0; if (g.textQ.cur) g.textQ.cur.t = 99; });
  // 取得帯が薄れて消えてから短冊が出る。描かれるまで待つ（最大 3 秒）
  let drawn = [];
  for (let i = 0; i < 10 && !drawn.length; i++) { await clearTexts(p); await sleep(300); drawn = await texts(p, 'でダッシュ'); }
  const field = await p.evaluate(() => __mv.game.lesson && __mv.game.lesson.key === 'tut:A02' && __mv.game.lesson.text);
  return { drawn, field };
}
const endBanner = (p) => p.evaluate(() => { const g = __mv.game; g.textQ.clear(); g.banner = null; g.freezeT = 0; g.lesson = null; g.lessonQ = []; });

(async () => {
  const b = await chromium.launch();
  for (const hash of ['', '#classic']) {
    const label = hash || 'art';
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.addInitScript(HOOKS);
    await p.goto('file://' + DIST + '/index.html' + hash); await sleep(400);
    const box = await p.locator('#game').boundingBox();
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    // 既定の表記は B-マウス（タイトルの操作一行）
    const t0 = await texts(p, '移動');
    ok(`[${label}] title keys line default B-mouse`, t0.some((s) => s.startsWith('WASD移動 Space跳 クリック攻撃 右クリック疾走 E鉤糸')) && !t0.some((s) => s.includes('Z跳')), JSON.stringify(t0));
    // 最初のクリック: タイトルでは決定（はじめから）
    await p.mouse.click(cx, cy); await sleep(400);
    let s = await st(p);
    ok(`[${label}] left click on title starts game`, s.mode === 'play' && s.inputSource === 'keyboard' && s.notation === 'BM', JSON.stringify({ mode: s.mode, src: s.inputSource, n: s.notation }));
    await stand(p);
    // 左クリック = 攻撃
    await resetPeak(p);
    await p.mouse.down(); await sleep(60); const hA = await held(p, 'attack'); await p.mouse.up(); await sleep(150);
    let pk = await peak(p);
    ok(`[${label}] left click attacks`, hA && pk.atk > 0 && !(await held(p, 'attack')), `held ${hA} peak ${pk.atk}`);
    // 右クリック = ダッシュ、コンテキストメニュー抑止
    await p.evaluate(() => { __mv.give('A02'); __def.contextmenu = []; }); await sleep(100);
    await resetPeak(p);
    await p.mouse.click(cx, cy, { button: 'right' }); await sleep(250);
    pk = await peak(p);
    const cm = await p.evaluate(() => __def.contextmenu || []);
    ok(`[${label}] right click dashes`, pk.dash > 0 && !(await held(p, 'dash')), `peak dash ${pk.dash}`);
    ok(`[${label}] context menu suppressed`, cm.length > 0 && cm.every((e) => e.prevented), JSON.stringify(cm));
    // 押したままキャンバスの外で離しても押しっぱなしにならない（左・右・左右同時）
    await p.mouse.move(cx, cy); await p.mouse.down(); await sleep(50);
    await p.mouse.move(5, 5, { steps: 4 }); const hOut = await held(p, 'attack'); await p.mouse.up(); await sleep(80);
    const hAfter = await held(p, 'attack');
    await p.mouse.move(cx, cy); await p.mouse.down({ button: 'right' }); await sleep(50); await p.mouse.move(box.x + box.width + 100, 10, { steps: 4 }); await p.mouse.up({ button: 'right' }); await sleep(80);
    const hDash = await held(p, 'dash');
    ok(`[${label}] release outside canvas does not stick`, hOut && !hAfter && !hDash, `held while outside ${hOut} after ${hAfter} dash ${hDash}`);
    // 左を押したまま右（ポインタイベントでは pointermove で届く）→ 右だけ離す → 左を離す
    await p.mouse.move(cx, cy); await p.mouse.down(); await sleep(40); await p.mouse.down({ button: 'right' }); await sleep(40);
    const c1 = [await held(p, 'attack'), await held(p, 'dash')];
    await p.mouse.up({ button: 'right' }); await sleep(40); const c2 = [await held(p, 'attack'), await held(p, 'dash')];
    await p.mouse.up(); await sleep(40); const c3 = [await held(p, 'attack'), await held(p, 'dash')];
    ok(`[${label}] chorded buttons press/release independently`, c1.join() === 'true,true' && c2.join() === 'true,false' && c3.join() === 'false,false', JSON.stringify([c1, c2, c3]));
    // ホイール・中ボタン（pointerdown を止めると互換の mousedown＝自動スクロールも出ない）の既定動作を止める
    await p.mouse.move(cx, cy); await p.mouse.wheel(0, 200); await sleep(80);
    await p.mouse.down({ button: 'middle' }); await p.mouse.up({ button: 'middle' }); await sleep(80);
    const d = await p.evaluate(() => ({ wheel: __def.wheel || [], mid: (__def.pointerdown || []).filter((e) => e.b === 1) }));
    ok(`[${label}] wheel / middle button default prevented`, d.wheel.length > 0 && d.wheel.every((e) => e.prevented) && d.mid.length > 0 && d.mid.every((e) => e.prevented), JSON.stringify(d));
    // サイドボタン（Playwright の mouse に無いので PointerEvent を合成）= 鉤糸、戻る/進むの抑止
    const side = await p.evaluate(() => {
      const c = document.getElementById('game'), r = c.getBoundingClientRect(), o = { pointerType: 'mouse', pointerId: 1, isPrimary: true, clientX: r.x + 50, clientY: r.y + 50, bubbles: true, cancelable: true };
      const dn = new PointerEvent('pointerdown', { ...o, button: 3, buttons: 8 }); c.dispatchEvent(dn);
      const h1 = __mv.game.input.held('hook');
      const up = new PointerEvent('pointerup', { ...o, button: 3, buttons: 0 }); window.dispatchEvent(up);
      const h2 = __mv.game.input.held('hook');
      const ax = new MouseEvent('auxclick', { button: 4, bubbles: true, cancelable: true }); c.dispatchEvent(ax);
      return { h1, h2, dn: dn.defaultPrevented, up: up.defaultPrevented, aux: ax.defaultPrevented };
    });
    ok(`[${label}] side button = hook, back/forward prevented`, side.h1 && !side.h2 && side.dn && side.up && side.aux, JSON.stringify(side));
    // 離脱確認（プレイ中のみ）
    const bu = await p.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
    ok(`[${label}] beforeunload confirm while playing`, bu);
    // カーソル: 2 秒静止で隠す、動かすと出る
    await p.mouse.move(cx + 10, cy); await sleep(2400);
    const cur1 = await p.evaluate(() => document.getElementById('game').style.cursor);
    await p.mouse.move(cx + 30, cy + 5); await sleep(100);
    const cur2 = await p.evaluate(() => document.getElementById('game').style.cursor);
    ok(`[${label}] cursor hides after 2s idle in play`, cur1 === 'none' && cur2 === '', `${cur1} -> ${cur2}`);
    // 案内文: B-マウス（クリック後）
    let r = await tutDash(p); await endBanner(p);
    ok(`[${label}] hint B-mouse after click`, r.field === '右クリック でダッシュ（空中でも1回）' && r.drawn.some((x) => x.startsWith('右クリック でダッシュ')), JSON.stringify(r));
    // WASD + J → B-キー
    await p.keyboard.press('KeyD'); await p.keyboard.press('KeyJ'); await sleep(100);
    r = await tutDash(p);
    ok(`[${label}] WASD+J -> hint B-key`, (await st(p)).notation === 'BK' && r.field === 'K でダッシュ（空中でも1回）' && r.drawn.some((x) => x.startsWith('K でダッシュ')) && !r.drawn.some((x) => /^[CX] /.test(x)), JSON.stringify(r));
    // 表示中に表記が変わったら次のフレームから描き直す（矢印 + Z → A）
    await clearTexts(p); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('KeyZ'); await sleep(200); // 絵巻は文言ごとに 1 回だけ焼く（以後は fillText を呼ばない）ので、押す前に記録を消す
    const live = await texts(p, 'でダッシュ');
    await endBanner(p); await sleep(300);
    r = await tutDash(p); await endBanner(p);
    ok(`[${label}] arrows+Z -> hint A (also redraws a shown lesson card)`, (await st(p)).notation === 'A' && live.some((x) => x.startsWith('C でダッシュ')) && r.field === 'C でダッシュ（空中でも1回）', JSON.stringify({ live, r }));
    // WASD だけなら A → B-マウス。共有キー F は変えない
    await p.keyboard.press('KeyF'); const nF = (await st(p)).notation;
    await p.keyboard.press('KeyA'); await sleep(50); const nW = (await st(p)).notation;
    ok(`[${label}] shared F keeps, WASD from A -> B-mouse`, nF === 'A' && nW === 'BM', `${nF} ${nW}`);
    // Enter = 攻撃（ポーズしない）
    await stand(p); await resetPeak(p);
    await p.keyboard.press('Enter'); await sleep(150);
    s = await st(p); pk = await peak(p);
    ok(`[${label}] Enter attacks (no pause)`, s.mode === 'play' && pk.atk > 0 && s.notation === 'BK', JSON.stringify({ mode: s.mode, atk: pk.atk, n: s.notation }));
    // P でポーズ → Enter で決定（再開）
    await p.keyboard.press('KeyP'); await sleep(150); const mP = (await st(p)).mode;
    await p.keyboard.press('Enter'); await sleep(150); const mE = (await st(p)).mode;
    ok(`[${label}] P pauses, Enter decides in pause menu`, mP === 'pause' && mE === 'play', `${mP} ${mE}`);
    // 操作一覧: Esc → 「操作一覧」を選んで J → 3 列表（いまの表記 B-キー を強調）→ Esc で閉じる
    await p.keyboard.press('Escape'); await sleep(150);
    const opts = await texts(p, '操作一覧');
    // 直前の P → Enter で「再開」（0 番）を決定したので、選択は 0 番から。再開・音・絵・操作一覧（PC はタッチ端末でないので「操作の設定」なし）
    const want = 3;
    for (let i = 0; i < want; i++) { await p.keyboard.press('KeyS'); await sleep(60); }
    await clearTexts(p); await p.keyboard.press('KeyJ'); await sleep(250);
    const kt = await texts(p, '操作一覧|（いま）|左クリック|J / Enter|Space / クリック');
    ok(`[${label}] pause menu has 操作一覧 and it shows 3-column table (B-key highlighted)`, opts.length > 0 && kt.includes('― 操作一覧 ―') && kt.includes('B キー（いま）') && kt.includes('左クリック') && kt.includes('J / Enter'), JSON.stringify({ opts, kt }));
    await p.keyboard.press('Escape'); await sleep(150);
    await clearTexts(p); await sleep(150);
    const back = await texts(p, '操作一覧');
    s = await st(p);
    ok(`[${label}] Esc closes 操作一覧 back to pause menu`, s.mode === 'pause' && !back.includes('― 操作一覧 ―') && back.some((x) => x.includes('操作一覧')), JSON.stringify(back));
    await p.keyboard.press('Escape'); await sleep(150);
    ok(`[${label}] no errors`, errs.length === 0 && (await st(p)).mode === 'play', errs.join('|'));
    await p.close();
  }
  // タッチ端末: タップ後の互換マウスイベントで攻撃が暴発しない
  {
    const ctx = await b.newContext({ ...devices['Pixel 5 landscape'] }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.addInitScript(HOOKS);
    await p.goto('file://' + DIST + '/index.html'); await sleep(400);
    await p.touchscreen.tap(400, 200); await sleep(300);
    await p.evaluate(() => { __mv.newGame(); __mv.warp('A1_04'); __mv.game.enemies = []; __mv.game.player.inv = 1e9;
      const inp = __mv.game.input, v = inp.vPress.bind(inp); inp.vPress = (a, t) => { if (t.startsWith('mouse:')) __mouseTags.push(t); return v(a, t); }; });
    await sleep(500);
    // 画面中央上（ボタンのない所）と右下（ボタン付近）を何度かタップ
    for (const [x, y] of [[420, 120], [300, 100], [700, 300], [760, 330]]) { await p.touchscreen.tap(x, y); await sleep(150); }
    const tags = await p.evaluate(() => __mouseTags);
    const s = await p.evaluate(() => __mv.getState());
    ok('[touch] taps never produce mouse presses', tags.length === 0 && s.inputSource === 'touch', JSON.stringify({ tags, src: s.inputSource }));
    await p.evaluate(() => { __mv.game.mode = 'pause'; }); await sleep(200);
    const po = await texts(p, '操作');
    ok('[touch] pause menu keeps 操作の設定 and no 操作一覧', po.includes('操作の設定') && !po.includes('操作一覧'), JSON.stringify(po));
    ok('[touch] no errors', errs.length === 0, errs.join('|'));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
