import './compat';
import { DT, VIEW_H, VIEW_W } from './constants';
import { Input } from './input';
import { Game } from './game';
import { drawHud, drawWorld, text } from './render';
import { drawMap, mapStep, fmtTime, mapView } from './map';
import { hasSave, clearSave, saveClearInfo } from './save';
import { initAudio, setSound, sfx, soundOn, sfxCount } from './audio';
import { ITEMS, ITEM_BY_ID } from './items';
import { ROOM_LIST, ROOMS } from './rooms';
import { artCfg, setArt, recordFrame, opPrewarm, artOn } from './art';
import { setOpView } from './art/opening';
import { nameTagAt, drawMemory, drawScene, type MemK } from './art/tale';
import { hashStr } from './art/core';
import { setHuskSeed } from './story';
import { bannerLayout, captionLayouts, drawObjectiveArt, hudRects, touchRects } from './art/hud';
import { classicAvoid, classicBannerLayout, classicCaptionLayouts } from './render';
import { drawSkipHint, drawSkipTag, skipTagAt } from './art/caption';
import { drawTitleArt, drawPauseArt, drawEndingArt, drawEndingVillage, drawEndingSheet, endingLayout } from './art/ui';
import { coyoteFor } from './input';
import { initMobile, KEYS_HELP_TOUCH, MenuUi, view, touchDevice } from './mobile';
import { hudTouch } from './mobile/layout';
import { stickHome } from './mobile/controls';
import { toLogical } from './mobile/screen';
import { initMouse } from './mouse';
import { hintText, KEY_TABLE, KEY_TABLE_HEAD, NOTATION_COL, PAD_LAYOUT } from './hints';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const input = new Input();
input.attach(window);
input.onAny = () => initAudio();
const g = new Game(input);
// PC のマウス（DESIGN §3.1.3）
const mouse = initMouse(input, canvas, () => g.mode === 'play');
// 導入演出の開始時に、その場面の裂け目・帯を焼いておく（ART_BIBLE §11.13 性能。絵巻のときだけ）
g.story.prewarm = (v, stages) => { if (artCfg.enabled) opPrewarm(v, stages); };
// ST-1 の物語の絵（ART_BIBLE §12.4・§12.8）: 名札の小札の位置、A2_02 の抜け殻の種（ほどけ終わりの抜け殻と同じ）
g.story.tagAt = nameTagAt;
setHuskSeed(hashStr('unravel' + 'suimonban'));
// S2 のヨリの止まる位置（OPENING §14-5）: タッチの左スティックの輪（既定の位置・半径）を論理 px で渡す
g.story.stickRing = () => { const h = stickHome(), [x, y] = toLogical(h.x, h.y); return { x, y, R: h.R / view.css }; };

// ---------------------------------------------------------------- タイトル / ポーズ
// メニューの選択状態（タッチのタップからも同じ値を触る: MOBILE §7）
const ui: MenuUi = { titleSel: 0, confirm: false, confirmSel: 1, pauseSel: 0, settings: false, edit: false, log: false, logTop: 0 };
/** 自動ポーズ・非表示からの復帰の直後は、そのフレームの経過を 0 にする（MOBILE §6.4） */
let resetClock = false;
function titleOptions() { return hasSave() ? ['つづきから', 'はじめから'] : ['はじめから']; }
// スマホ版（画面適応・タッチ・PWA）。キャンバスの大きさもここで決める（PC は従来どおりの整数倍）
const mobile = initMobile(g, input, canvas, { ui, titleOptions, pauseOptions: () => pauseOptions(), resetClock: () => { resetClock = true; } });
function titleStep() {
  let { titleSel, confirm, confirmSel } = ui;
  titleStepInner();
  function titleStepInner() {
    const opts = titleOptions();
    if (confirm) {
      if (input.pressed('left') || input.pressed('right') || input.pressed('up') || input.pressed('down')) { confirmSel ^= 1; sfx('select'); }
      if (input.pressed('jump') || input.pressed('attack') || input.pressed('pause')) {
        if (confirmSel === 0) { clearSave(); g.newGame(); }
        confirm = false;
      }
      return;
    }
    if (input.pressed('up')) { titleSel = (titleSel + opts.length - 1) % opts.length; sfx('select'); }
    if (input.pressed('down')) { titleSel = (titleSel + 1) % opts.length; sfx('select'); }
    titleSel = Math.min(titleSel, opts.length - 1);
    if (input.pressed('jump') || input.pressed('attack') || input.pressed('pause')) {
      const o = opts[titleSel];
      sfx('select');
      if (o === 'つづきから') { if (!g.continueGame()) g.newGame(); }
      else if (hasSave()) { confirm = true; confirmSel = 1; }
      else g.newGame();
    }
  }
  Object.assign(ui, { titleSel, confirm, confirmSel });
}
/** 中断メニューの項目（タッチ端末では「操作の設定」、PC（入力源がキーボードかゲームパッド）では「操作一覧」を足す: MOBILE §7・DESIGN §3.1.4） */
function pauseOptions(): string[] {
  const o = ['再開', `音: ${soundOn ? 'ON' : 'OFF'}`, `絵: ${artCfg.enabled ? '絵巻' : '旧描画'}`];
  if (touchDevice) o.push('操作の設定');
  if (input.source !== 'touch') o.push('操作一覧');
  o.push('詞書の帳'); // TEXT §7: 読み返し（タッチ端末にも出す）
  o.push('タイトルへ戻る');
  return o;
}
/** 中断メニューの「操作一覧」を開いているか */
let keysOpen = false;
function pauseStep() {
  if (ui.settings || ui.edit) { mobile.menus.settings.step(); return; }
  if (ui.log) { // 詞書の帳: ↑↓ で 6 件ずつめくる。中断・決定で閉じる（TEXT §7）
    const n = g.st.log.length;
    if (input.pressed('pause') || input.pressed('jump') || input.pressed('attack') || input.pressed('ok')) { ui.log = false; input.clearAll(); return; }
    if (input.pressed('up') && ui.logTop > 0) { ui.logTop = Math.max(0, ui.logTop - LOG_PAGE); sfx('select'); }
    if (input.pressed('down') && ui.logTop + LOG_PAGE < n) { ui.logTop += LOG_PAGE; sfx('select'); }
    return;
  }
  if (keysOpen) { // 決定 or 中断キーで閉じる
    if (input.source === 'touch' || input.pressed('jump') || input.pressed('attack') || input.pressed('pause')) { keysOpen = false; input.clearAll(); }
    return;
  }
  const opts = pauseOptions(), n = opts.length;
  ui.pauseSel = Math.min(ui.pauseSel, n - 1);
  if (input.pressed('pause')) { g.mode = 'play'; input.clearAll(); return; }
  if (input.pressed('up')) { ui.pauseSel = (ui.pauseSel + n - 1) % n; sfx('select'); }
  if (input.pressed('down')) { ui.pauseSel = (ui.pauseSel + 1) % n; sfx('select'); }
  if (input.pressed('jump') || input.pressed('attack')) {
    const o = opts[ui.pauseSel];
    if (ui.pauseSel === 0) g.mode = 'play';
    else if (ui.pauseSel === 1) setSound(!soundOn);
    else if (ui.pauseSel === 2) setArt(!artCfg.enabled); // 描画の切替（絵巻 ⇔ 旧描画）。ゲームの状態は変えない
    else if (o === '操作の設定') { ui.settings = true; mobile.menus.settings.sel = 0; }
    else if (o === '操作一覧') keysOpen = true;
    else if (o === '詞書の帳') { ui.log = true; ui.logTop = 0; g.tele.emit('logOpen', { n: g.st.log.length }); }
    else { g.mode = 'title'; ui.titleSel = 0; }
    input.clearAll();
  }
}

/** タイトルの操作説明（タッチ中はタッチ用の文: MOBILE §4。キーボードは最後に使った表記: DESIGN §3.1.4） */
const keysHelp = () => mobile.touchActive() ? KEYS_HELP_TOUCH : hintText('titleKeys', input);
const artNote = () => mobile.touchActive() ? `絵: ${artCfg.enabled ? '絵巻（止 → 中断メニューで旧描画に切替）' : '旧描画（中断メニューで絵巻に戻す）'}`
  : `絵: ${artCfg.enabled ? '絵巻（Esc 中断メニュー / URL #classic で旧描画）' : '旧描画（中断メニューで絵巻に戻す）'}`;
const endPrompt = () => hintText('endPrompt', input);
function drawTitle(time: number) {
  if (artCfg.enabled) { // 絵巻のタイトル（§8）。項目・順序・選択は同じ値を渡すだけ
    const ci = saveClearInfo();
    drawTitleArt(ctx, time, { options: titleOptions(), sel: ui.titleSel, confirm: ui.confirm, confirmSel: ui.confirmSel, artNote: artNote(), keys: keysHelp(),
      clear: ci ? { time: fmtTime(ci.time), collected: ci.collected, deaths: ci.deaths, now: ci.now, total: ITEMS.length } : null });
    return;
  }
  ctx.fillStyle = '#1a1410'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.strokeStyle = 'rgba(216,200,160,0.15)';
  for (let i = 0; i < 30; i++) { ctx.beginPath(); ctx.moveTo(i * 17, 0); ctx.lineTo(i * 17 + Math.sin(time + i) * 6, VIEW_H); ctx.stroke(); }
  for (let i = 0; i < 16; i++) { ctx.beginPath(); ctx.moveTo(0, i * 17); ctx.lineTo(VIEW_W, i * 17 + Math.cos(time * 0.7 + i) * 4); ctx.stroke(); }
  text(ctx, '綻び織りのツムギ', VIEW_W / 2, 92, '#f0e0c0', 'center', 26);
  text(ctx, '― ほどけていく布の世界を、糸の力で縫い直す ―', VIEW_W / 2, 114, '#b0a080', 'center', 9);
  const ci = saveClearInfo();
  if (ci) text(ctx, `✦ 縫い留め済み — 初回 ${fmtTime(ci.time)} / 収集 ${ci.collected}/${ITEMS.length} / 死亡 ${ci.deaths}（いま ${ci.now}/${ITEMS.length}）`, VIEW_W / 2, 132, '#ff9ae8', 'center', 9);
  const opts = titleOptions();
  opts.forEach((o, i) => text(ctx, (i === ui.titleSel ? '▶ ' : '　') + o, VIEW_W / 2 - 34, 158 + i * 18, i === ui.titleSel ? '#ffe8a0' : '#c0b090', 'left', 12));
  if (ui.confirm) {
    ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillRect(VIEW_W / 2 - 110, 140, 220, 60);
    text(ctx, 'セーブを上書きしますか？', VIEW_W / 2, 162, '#ffe0c0', 'center', 11);
    text(ctx, (ui.confirmSel === 0 ? '▶はい' : '　はい') + '　　' + (ui.confirmSel === 1 ? '▶いいえ' : '　いいえ'), VIEW_W / 2, 186, '#ffffff', 'center', 11);
  }
  text(ctx, keysHelp(), VIEW_W / 2, VIEW_H - 14, '#807060', 'center', 8);
  text(ctx, artNote(), VIEW_W / 2, VIEW_H - 28, '#807060', 'center', 8);
}
/** エンディングの旧描画の配置（テスト用: TEXT §TX-2.3）。印は中央、札は印の左 */
function endingLayoutClassic(el: NonNullable<ReturnType<typeof g.story.endingLines>>) {
  const pre = g.story.endingPre!, village = pre.sheet >= 2, y = village ? 36 : el.voice ? 172 : 140;
  const x = ctx; x.font = '8px "Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",sans-serif'; const cw = Math.ceil(x.measureText(el.next ?? '').width) + 2;
  const lines = village ? [el.lines.join('')] : el.voice ? el.voice : el.lines, size = village || !el.voice ? 12 : 10, y0 = village ? 24 : el.voice ? 160 : 100;
  x.font = `${size}px "Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",sans-serif`;
  const tw = Math.max(...lines.map((l) => x.measureText(l).width)), tr = { x: VIEW_W / 2 - tw / 2 - 0.5, y: y0 - size * 0.9, w: tw + 1.5, h: (lines.length - 1) * 20 + size * 1.1 };
  return { rect: tr, textRect: tr, box: tr, markRect: el.wait >= 0 ? { x: VIEW_W / 2 - 3.5, y: y - 9, w: 7, h: 9 } : null, nextRect: el.wait >= 0 && el.next ? { x: Math.round(VIEW_W / 2 - 8 + 1 - cw), y: y - 8, w: cw, h: 10 } : null };
}
/** エンディングの旧描画の送り待ちの印 ▼ と「次へ」の札（TEXT §2.4） */
function endMarkClassic(el: { wait: number; next: string | null }, y: number) {
  if (el.wait < 0) return;
  const yy = y - Math.sin(el.wait * Math.PI * 2);
  ctx.fillStyle = '#d4ad4a'; ctx.beginPath(); ctx.moveTo(VIEW_W / 2 - 3.5, yy - 7); ctx.lineTo(VIEW_W / 2 + 3.5, yy - 7); ctx.lineTo(VIEW_W / 2, yy); ctx.closePath(); ctx.fill();
  if (el.next) { ctx.globalAlpha = 0.7; text(ctx, el.next, VIEW_W / 2 - 8, y, '#d4ad4a', 'right', 8); ctx.globalAlpha = 1; }
}
/** エンディングの 3 枚（STORY §8）の本体 */
function drawEndingPre(pre: NonNullable<typeof g.story.endingPre>) {
  const W = VIEW_W, H = VIEW_H;
  { // エンディングの 3 枚（STORY §8）: 一 縫い留め・二 糸が還る（墨の地に結び目: 代用）・三 里の朝（OPENING §5.5 の一段の絵）
    const el = g.story.endingLines()!, sd = pre.sheets[pre.sheet];
    if (pre.sheet < 2) {
      if (artCfg.enabled) { drawEndingSheet(ctx, pre.sheet, pre.st, sd, el.lines, el.voice, time, el); return; }
      ctx.fillStyle = '#1e1a17'; ctx.fillRect(0, 0, W, H);
      let left = el.chars;
      el.lines.forEach((ln, i) => { const n = Math.max(0, Math.min(ln.length, left)); left -= ln.length; text(ctx, ln.slice(0, n), W / 2, 100 + i * 20, '#f0e0c0', 'center', 12); });
      if (el.voice) text(ctx, el.voice[0].slice(0, Math.max(0, Math.min(el.voice[0].length, el.vchars))), W / 2, 160, '#d4ad4a', 'center', 10);
      endMarkClassic(el, el.voice ? 172 : 140);
      return;
    }
    if (artCfg.enabled) { drawEndingVillage(ctx, pre.st, sd, time, el, el.lines); return; }
    ctx.fillStyle = '#e8e0c8'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#9a8a60'; ctx.fillRect(0, 200, W, 72);
    ctx.strokeStyle = '#c8a040'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(120, 60); ctx.lineTo(300, 40); ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = '#7a5434'; ctx.fillRect(262, 128, 8, 72); ctx.fillStyle = '#d4ad4a'; ctx.beginPath(); ctx.arc(266, 130, 10, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i === 2 ? '#6b3f2a' : '#d9c89e'; ctx.fillRect(170 + i * 18, 200 - (i === 2 ? 30 : 17), 10, i === 2 ? 30 : 17); }
    text(ctx, el.lines.join('').slice(0, Math.max(0, Math.min(99, el.chars))), W / 2, 24, '#2a2018', 'center', 12);
    endMarkClassic(el, 36);
    return;
  }
}
/** エンディングの飛ばし方（TEXT §TX-2.6: ロック中と同じ）: キー・パッドは右下に「{pause} 2回で飛ばす」、1 回目の後は「もう一度 {pause} で飛ばす」。タッチは「飛ばす ▸▸」の札 */
function drawEndingSkip(el: NonNullable<ReturnType<typeof g.story.endingLines>>) {
  if (el.skipTag) {
    const r = skipTagAt(hudTouch.roomShift);
    if (artCfg.enabled) drawSkipTag(ctx, r.x, r.y);
    else { ctx.fillStyle = 'rgba(10,8,6,0.7)'; ctx.fillRect(r.x, r.y, r.w, r.h); text(ctx, '飛ばす ▸▸', r.x + r.w / 2, r.y + 12, '#f0e8d0', 'center', 9); }
    return;
  }
  const k = el.skip ?? 0.4, label = el.skip !== null ? el.skipText : hintText('skipCard', input);
  if (artCfg.enabled) drawSkipHint(ctx, k, label);
  else { ctx.globalAlpha = 1 - k; text(ctx, label, VIEW_W - 10, VIEW_H - 10, '#f0e8d0', 'right', 8); ctx.globalAlpha = 1; }
}
/** エンディング: 白い閃光 → 左右から布が閉じ、縫い目に結び目 8 つが灯る → 記録（プレイ時間・収集率・死亡回数） */
function drawEnding() {
  const t = g.endingT, W = VIEW_W, H = VIEW_H;
  const pre = g.story.endingPre;
  if (pre) { drawEndingPre(pre); drawEndingSkip(g.story.endingLines()!); return; }
  if (artCfg.enabled) { // 絵巻のエンディング（§8）: 布が閉じ、絵巻が巻き取られ、奥書と朱の方印
    const st = g.endingStats;
    drawEndingArt(ctx, { t, prompt: endPrompt(),
      stats: [`プレイ時間\t${fmtTime(st.time)}`, `収集率\t${st.collected} / ${ITEMS.length}（${Math.round(st.collected / ITEMS.length * 100)}%）`, `死亡回数\t${st.deaths}`] });
    return;
  }
  if (t < 1.5) { ctx.fillStyle = `rgba(255,255,255,${Math.min(1, t / 1.2)})`; ctx.fillRect(0, 0, W, H); return; }
  ctx.fillStyle = '#0a020a'; ctx.fillRect(0, 0, W, H);
  const k = Math.min(1, (t - 1.5) / 3); const e = 1 - (1 - k) * (1 - k);
  const half = W / 2 * e;
  // 布（織り目の縦横の糸）
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? 0 : W - half;
    ctx.fillStyle = '#3a2030'; ctx.fillRect(x0, 0, half, H);
    ctx.strokeStyle = 'rgba(240,200,220,0.12)';
    for (let x = 0; x < half; x += 6) { ctx.beginPath(); ctx.moveTo(x0 + x, 0); ctx.lineTo(x0 + x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 6) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + half, y); ctx.stroke(); }
  }
  // 縫い目と結び目（布が閉じてから上から順に）
  if (k >= 1) {
    const s = Math.min(1, (t - 4.5) / 1.5);
    ctx.strokeStyle = '#ff3ad0'; ctx.lineWidth = 2; ctx.beginPath();
    for (let y = 0; y < H * s; y += 8) { ctx.moveTo(W / 2 - 5, y); ctx.lineTo(W / 2 + 5, y + 8); }
    ctx.stroke(); ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const y = 20 + i * (H - 40) / 7; if (y > H * s) break;
      ctx.fillStyle = i === 7 ? '#ffffff' : '#ff9ae8'; ctx.beginPath(); ctx.arc(W / 2, y, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (t > 6) {
    const a = Math.min(1, (t - 6) / 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,2,10,0.75)'; ctx.fillRect(W / 2 - 150, 52, 300, 166);
    const st = g.endingStats;
    text(ctx, '綻びは縫い留められ、布は閉じた', W / 2, 80, '#f0e0c0', 'center', 14);
    text(ctx, '― 綻び織りのツムギ　おしまい ―', W / 2, 100, '#ff9ae8', 'center', 10);
    text(ctx, `プレイ時間　${fmtTime(st.time)}`, W / 2, 132, '#f0e0c0', 'center', 11);
    text(ctx, `収集率　${st.collected} / ${ITEMS.length}（${Math.round(st.collected / ITEMS.length * 100)}%）`, W / 2, 152, '#f0e0c0', 'center', 11);
    text(ctx, `死亡回数　${st.deaths}`, W / 2, 172, '#f0e0c0', 'center', 11);
    if (t > 7) text(ctx, endPrompt(), W / 2, 202, '#b0a080', 'center', 8);
    ctx.globalAlpha = 1;
  }
}
/** 「操作一覧」: 3.1.1 の表を A・B-マウス・B-キーの 3 列で 1 画面に出し、今の表記の列を強調する。ゲームパッド中は標準配置 */
function drawKeys() {
  ctx.fillStyle = 'rgba(12,10,8,0.94)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '― 操作一覧 ―', VIEW_W / 2, 20, '#f0e0c0', 'center', 12);
  if (input.source === 'gamepad') {
    PAD_LAYOUT.forEach(([k, v], i) => {
      text(ctx, k, VIEW_W / 2 - 12, 52 + i * 17, '#c0b090', 'right', 10);
      text(ctx, v, VIEW_W / 2 + 12, 52 + i * 17, '#ffe8a0', 'left', 10);
    });
  } else {
    const cur = NOTATION_COL[input.notation], xs = [14, 118, 218, 340], top = 38, lh = Math.min(15, Math.floor((VIEW_H - 22 - top) / (KEY_TABLE.length + 1)));
    ctx.fillStyle = 'rgba(255,232,160,0.12)';
    ctx.fillRect(xs[cur] - 5, top - 11, (cur < 3 ? xs[cur + 1] : VIEW_W - 8) - xs[cur], lh * (KEY_TABLE.length + 1) + 4);
    KEY_TABLE_HEAD.forEach((h, c) => text(ctx, h + (c === cur ? '（いま）' : ''), xs[c], top, c === cur ? '#ffe8a0' : '#a09080', 'left', 9));
    KEY_TABLE.forEach((row, i) => row.forEach((cell, c) =>
      text(ctx, cell, xs[c], top + (i + 1) * lh, c === 0 ? '#c0b090' : c === cur ? '#fff4d0' : '#8a7c6c', 'left', 9)));
  }
  text(ctx, hintText('keysClose', input), VIEW_W / 2, VIEW_H - 8, '#a09080', 'center', 8);
}
const LOG_PAGE = 6;
const LOG_KIND: Record<string, string> = { narr: '語り', voice: 'ほどく者の声', guard: '守り手', memory: '結び目の記憶', say: '台詞', item: '取得', lesson: '手ほどき', kill: '縫い留め' };
/** 詞書の帳（TEXT §7）: 新しい順、1 ページ 6 件。記憶・里の小窓は絵を小さく添える */
function drawLog() {
  const W = VIEW_W, H = VIEW_H, log = g.st.log, art = artCfg.enabled;
  ctx.fillStyle = art ? 'rgba(30,24,18,0.94)' : 'rgba(0,0,0,0.85)'; ctx.fillRect(0, 0, W, H);
  if (art) { ctx.fillStyle = 'rgba(244,236,214,0.96)'; ctx.fillRect(16, 8, W - 32, H - 16); }
  const ink = art ? '#2a2018' : '#f0e8d0', sub = art ? '#7a6a58' : '#a09080';
  text(ctx, '― 詞書の帳 ―', W / 2, 24, ink, 'center', 12);
  text(ctx, '×', W - 22, 24, ink, 'center', 14);
  if (!log.length) text(ctx, 'まだ何も記されていない', W / 2, H / 2, sub, 'center', 10);
  const top = Math.min(ui.logTop, Math.max(0, log.length - 1));
  log.slice(top, top + LOG_PAGE).forEach((e, i) => {
    const y = 40 + i * 36, lines = g.story.logText(e).slice(0, 2);
    let x = 28;
    if (art && e.pic !== undefined) { // 小窓の絵（0.5 倍）
      ctx.save(); ctx.translate(x, y - 2); ctx.scale(0.5, 0.5);
      if (e.pic === 'sato4') drawScene(ctx, 'sato4', 0, 0, 1); else drawMemory(ctx, e.pic as MemK, 0, 0, 1);
      ctx.restore(); x += 66;
    }
    const mark = e.mark === 'skip' ? '（飛ばした）' : e.mark === 'seen' ? '（前に見た）' : e.mark === 'left' ? '（読まずに出た）' : '';
    text(ctx, `${e.who ?? LOG_KIND[e.kind] ?? ''}　結び目 ${e.k}${mark}`, x, y + 6, sub, 'left', 8);
    lines.forEach((ln, j) => text(ctx, ln, x, y + 18 + j * 11, ink, 'left', 9.5));
  });
  const pages = Math.max(1, Math.ceil(log.length / LOG_PAGE)), pg = Math.floor(top / LOG_PAGE) + 1;
  const help = input.source === 'touch' ? '上下のタップでめくる・× で閉じる' : `${input.source === 'gamepad' ? '十字上下' : '↑↓'} でめくる・${hintText('keysClose', input)}`;
  text(ctx, `${pg} / ${pages}　${help}`, W / 2, H - 12, sub, 'center', 8);
}
function drawPause() {
  if (ui.settings) { if (!ui.edit) mobile.menus.settings.draw(ctx); return; }
  if (keysOpen) { drawKeys(); return; }
  if (ui.log) { drawLog(); return; }
  const opts = pauseOptions(), sp = opts.length > 5 ? 13 : opts.length > 4 ? 15 : 18, pauseSel = ui.pauseSel;
  const obj = g.story.objective(); // 目的の短冊は中断メニューにも出す（OPENING W7）
  if (artCfg.enabled) { drawPauseArt(ctx, { options: opts, sel: pauseSel, stats: `収集率 ${g.st.collected}/${ITEMS.length}　プレイ時間 ${fmtTime(g.st.playTimeSec)}　死亡 ${g.st.deaths}` }); if (obj) drawObjectiveArt(ctx, obj.text, obj.icon, 0, false); return; }
  if (obj) text(ctx, `目的: ${obj.text}`, VIEW_W / 2, 70, '#ffe8a0', 'center', 10);
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '― 中断 ―', VIEW_W / 2, 90, '#f0e0c0', 'center', 14);
  opts.forEach((o, i) => text(ctx, (i === pauseSel ? '▶ ' : '　') + o, VIEW_W / 2 - 40, 124 + i * sp, i === pauseSel ? '#ffe8a0' : '#c0b090', 'left', 11));
  text(ctx, `収集率 ${g.st.collected}/${ITEMS.length}   プレイ時間 ${fmtTime(g.st.playTimeSec)}   死亡 ${g.st.deaths}`, VIEW_W / 2, 210, '#a09080', 'center', 9);
}

// ---------------------------------------------------------------- ループ
function stepOnce() {
  mobile.beforeStep(); // ゲームパッド（MOBILE §4）
  input.beginStep();
  if (g.mode !== 'pause') { keysOpen = false; ui.log = false; }
  switch (g.mode) {
    case 'title': titleStep(); break;
    case 'pause': pauseStep(); break;
    case 'map': mapStep(g); break;
    default: g.step(DT);
  }
}
let last = performance.now(); let acc = 0; let time = 0;
function frame(now: number) {
  let el = Math.min(0.25, (now - last) / 1000); last = now;
  if (resetClock) { resetClock = false; el = 0; acc = 0; }
  acc += el * g.speed; time += el;
  let n = 0;
  while (acc >= DT && n < 2000) { stepOnce(); acc -= DT; n++; }
  render();
  mobile.frame(time);
  mouse.frame();
  requestAnimationFrame(frame);
}
function render() {
  const t0 = performance.now();
  renderInner();
  const ms = performance.now() - t0;
  if (g.mode !== 'title') { recordFrame(ms); mobile.recordRender(ms); }
}
function renderInner() {
  ctx.setTransform(view.rs, 0, 0, view.rs, 0, 0);
  ctx.imageSmoothingEnabled = false;
  if (mobile.menus.gate) { mobile.menus.drawGate(ctx, time); return; } // 画面に触れて開く（MOBILE §6.3）
  if (g.mode === 'title') { setOpView(null); drawTitle(time); return; }
  setOpView(g.story.view()); // 導入演出の見た目（無ければ null: 画面は変更前と同じ）
  drawWorld(ctx, g, time);
  if (g.mode === 'ending') { drawEnding(); return; }
  // 地図は HUD の代わりに描く（「地図」の文字と体力のハートが重なる: PT R2 バグ3）
  if (g.mode === 'map') drawMap(ctx, g, time);
  else drawHud(ctx, g, time);
  if (g.mode === 'pause') drawPause();
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- テレメトリ / デバッグAPI（DESIGN §11）
/** デバッグ API から始めるときは導入演出を即座に終わりの状態へ進める（ボットが導入で止まらない: OPENING §12-4） */
function ensureStarted() { if (g.mode === 'title') g.newGame({ opening: false }); else g.story.auto = true; } // warp・give を使った時点でボット扱い（演出で止めない。__mv.op.auto(false) で戻せる）
const mv = {
  getState() {
    const p = g.player, st = g.st;
    return {
      room: g.room ? g.room.def.id : null, x: Math.round(p.cx), y: Math.round(p.feet),
      hp: st.hp, maxHp: st.maxHp, energy: st.energy, items: [...st.items], bosses: [...st.bosses],
      playTimeSec: Math.round(st.playTimeSec * 100) / 100, deaths: st.deaths,
      // 追加情報
      mode: g.mode, maxEnergy: st.maxEnergy, atk: st.atk, color: st.color,
      tx: Math.floor(p.cx / 16), ty: Math.floor((p.feet - 1) / 16), vx: p.b.vx, vy: p.b.vy, onGround: p.b.onGround,
      area: g.room ? g.room.def.area : null, saveRoom: st.saveRoom, checkRoom: st.checkRoom, visited: st.visited.size, collected: st.collected,
      shortcuts: [...st.shortcuts], boss: g.boss && g.bossActive ? { id: g.boss.bossId, hp: g.boss.hp, phase: g.boss.phase } : null,
      // MOBILE §5・§9: 最後に使った入力源と、コヨーテの実効値
      inputSource: input.source, coyote: coyoteFor(input.source),
    };
  },
  events: g.tele.events,
  sfxCount,
  warp(roomId: string, x?: number, y?: number) { ensureStarted(); return g.debugWarp(roomId, x, y); },
  give(itemId: string | string[]) {
    ensureStarted();
    let ids = Array.isArray(itemId) ? itemId : [itemId];
    if (itemId === 'abilities') ids = ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09'];
    if (itemId === 'all') ids = ITEMS.map((i) => i.id);
    const ok = ids.filter((id) => ITEM_BY_ID[id]);
    for (const id of ok) g.collectItem(id, true);
    g.st.hp = g.st.maxHp; g.st.energy = g.st.maxEnergy;
    return ok;
  },
  setSpeed(m: number) { g.speed = Math.max(0.1, Math.min(30, m)); return g.speed; },
  /** はじめから。既定は導入演出を飛ばす（ボット用）。{ opening: true } で人間と同じ（タイトルの「はじめから」と同じ） */
  newGame(opts: { opening?: boolean } = {}) { g.newGame({ opening: opts.opening ?? false }); },
  continueGame(opts: { opening?: boolean } = {}) { return g.continueGame({ opening: opts.opening ?? false }); },
  /** 導入演出（OPENING W9）: 物語のフラグ一覧・一度見た記録 */
  flags() { return [...g.st.flags]; },
  seen() { return [...g.story.seenSet]; },
  resetSeen() { g.story.resetSeen(); return true; },
  /** 導入演出の状態・飛ばす・フラグ操作（テスト・プレイテスター用） */
  op: {
    state: () => { // TEXT §TX-2.3: 取得帯（三段・S10 の 1 枚目）とエンディングの帯・字・印・札の矩形も
      const s = g.story.state() as ReturnType<typeof g.story.state> & Record<string, unknown>, art = !!g.room && artOn(g.room.def.area);
      if (g.banner) s.banner = { id: g.banner.id, title: g.banner.title, wait: !!g.banner.wait, next: g.banner.wait?.next ?? null, ...(art ? bannerLayout(g) : classicBannerLayout(g)) };
      const el = g.story.endingLines(), pre = g.story.endingPre;
      if (el && pre) s.ending = { id: el.id + (el.voice ? 'v' : ''), wait: el.wait >= 0, next: el.next, skip: el.skip, ...(artCfg.enabled ? endingLayout(pre.sheet, el.lines, el.voice, el) : endingLayoutClassic(el)) };
      return s;
    },
    skip: () => { g.story.skip(); return g.story.state(); },
    setFlag: (f: string, on = true) => { g.story.setFlag(f, on); return [...g.st.flags]; },
    /** true で演出を即座に終わりの状態へ進める（ボット）。false で人間と同じ */
    auto: (on?: boolean) => { if (on !== undefined) g.story.auto = on; return g.story.auto; },
    seen: () => [...g.story.seenSet],
    resetSeen: () => { g.story.resetSeen(); return true; },
    view: () => { // 帯ごとに rect・textRect・markRect・nextRect（描画と同じ配置: TEXT §TX-2.3）
      const v = g.story.view(); if (!v?.captions?.length || !g.room) return v;
      const L = artOn(g.room.def.area) ? captionLayouts(g, v) : classicCaptionLayouts(g, v);
      return { ...v, captions: v.captions.map((c, i) => ({ ...c, rect: L[i]?.rect, textRect: L[i]?.textRect, markRect: L[i]?.markRect, nextRect: L[i]?.nextRect })) };
    },
    /** 詞書の帳（TEXT §7）: 新しい順の記録 */
    log: () => g.st.log.map((e) => ({ ...e, text: g.story.logText(e) })),
    /** テスト用: 送り待ちの文を、送れるようになってから s 秒後に自動で送る（エンディングも）。false で人間と同じ */
    autoAdvance: (s?: number | false) => { if (s !== undefined) g.story.autoAdv = s === false ? null : s; return g.story.autoAdv; },
    /** 帯・札が避ける矩形（HUD・タッチの操作部。描画と同じ: TEXT §TX-2.3 のテスト用） */
    avoid: () => (g.room && artOn(g.room.def.area) ? [...hudRects(g), ...touchRects(g)] : g.room ? classicAvoid(g, g.story.view()) : []),
    /** 「飛ばす ▸▸」札の位置（ロジカル座標） */
    tagRect: () => skipTagAt(hudTouch.roomShift),
    // ---- STORY ST-1（テスト用）: k（縫い留めた結び目の数）と物語の拍を操作する
    /** 表示上の k と緊張の段 */
    k: () => ({ k: g.story.state().k, stage: g.story.state().stage }),
    /** k を n にする（B1＋order の先頭 n−1 体を撃破済みに。B8 は外す）。撃破後の三段は出さない */
    setK: (n: number, order: string[] = ['B2', 'B3', 'B4', 'B5', 'B6', 'B7']) => {
      const st = g.st; st.bosses = new Set(n > 0 ? ['B1', ...order.slice(0, n - 1)] : []);
      if (n > 0) for (const f of ['op.tear', 'op.nest', 'op.knot1']) st.flags.add(f);
      g.story.hold = null; return g.story.state().k;
    },
    /** ボスを倒した扱いにして撃破後の三段を流す（k は撃破後の数） */
    kill: (boss: string) => { g.st.bosses.add(boss); g.story.onBossKilled(boss); return g.story.state(); },
    /** ★を今の部屋で始める（id: a2 a3 a5 a6 y7 b8pre。first 省略時は一度見たかで決める） */
    play: (id: string, first?: boolean) => { const f = first ?? !g.story.seen(id); g.story.start(id, g.story.eventScript(id, f), f); return g.story.state(); },
    /** 物語のフラグ（st.*）を消す（★をもう一度起こすため） */
    clearStory: () => { for (const f of [...g.st.flags]) if (f.startsWith('st.')) g.st.flags.delete(f); return [...g.st.flags]; },
  },
  rooms() { return ROOM_LIST.map((r) => r.id); },
  room(id?: string) { const r = ROOMS[id ?? (g.room ? g.room.def.id : '')]; return r ? { id: r.id, name: r.name, area: r.area, gx: r.gx, gy: r.gy, w: r.w, h: r.h, exits: r.exits, entities: r.entities } : null; },
  items: ITEMS.map((i) => ({ id: i.id, name: i.name, kind: i.kind, area: i.area, req: i.req })),
  game: g,
  /** MOBILE §9 タッチのテレメトリ（misses / slides / downFlicker / stickDownMs / buttons.*.presses） */
  touch: mobile.controls.stats,
  /** スマホ版の画面の状態（テスト用: 倍率・セーフエリア・内部解像度、タッチ時の HUD のずらし量） */
  view, hud: hudTouch, mapView,
  /** テスト用: メニューのタッチ状態（iOS の札 iosHint・画面に触れて開く gate） */
  menus: mobile.menus,
};
(window as any).__mv = mv;
