// スマホ版（MOBILE.md）の取りまとめ: 画面適応・タッチ操作・メニューのタップ・自動ポーズ・ゲームパッド・PWA・性能の自動調整
import type { Input } from '../input';
import type { Game, Mode } from '../game';
import { resumeAudio } from '../audio';
import { view, layoutCanvas, touchDevice } from './screen';
import { touchCfg, saveTouchCfg, QUALITIES } from './settings';
import { Controls } from './controls';
import { Overlay } from './overlay';
import { Menus, MainApi } from './menus';
import { pollGamepads, releasePad } from './gamepad';
import { firstTap, registerSW, requestWakeLock } from './pwa';
import { CORNERS, cornerPos } from './controls';
import { toLogical } from './screen';
import { hudTouch } from './layout';
import { skipTagAt } from '../art/caption';
import { talkRect } from '../art/hud';

export type { MainApi, MenuUi } from './menus';
export const KEYS_HELP_TOUCH = '左で歩く・跳 跳ぶ・針 斬る・↑で調べる';

export function initMobile(g: Game, input: Input, canvas: HTMLCanvasElement, api: MainApi) {
  const controls = new Controls(g, input);
  const overlay = new Overlay(g, controls);
  const menus = new Menus(g, input, controls, api, touchDevice);
  if (touchDevice) input.source = 'touch';
  let pendingPause = false;

  controls.context = () => {
    if (view.portrait) return 'block';
    if (menus.gate || api.ui.settings || api.ui.edit) return 'menu';
    // iOS の札はプレイ中は札の矩形だけで受ける（外はスティック・ボタン: レビュー mobile-1 中-2）
    return g.mode === 'play' || g.mode === 'dying' ? 'play' : 'menu';
  };
  controls.playIntercept = (f) => menus.hintDown(f);
  controls.opTap = (x, y, stick, btn) => {
    if (g.mode !== 'play') return 'pass';
    for (const c of CORNERS) { const p = cornerPos(c, g); if (Math.hypot(x - p.x, y - p.y) <= p.hit) return 'pass'; }
    if (btn) return 'pass'; // ボタンはボタンとして（跳はそのまま送りになる）
    const [lx, ly] = toLogical(x, y); // 札の位置は drawHudArt と同じ（色紙形の下）
    if (!g.story.locked) { // 話しかけた吹き出しのタップで送る（TEXT §5.1）
      const v = g.story.talkCapView();
      return v ? g.story.touchTap(lx, ly, null, talkRect(g, v)) : 'pass';
    }
    const tag = skipTagAt(hudTouch.roomShift);
    if (stick && !(lx >= tag.x - 6 && lx <= tag.x + tag.w + 6 && ly >= tag.y - 6 && ly <= tag.y + tag.h + 6)) return 'pass'; // スティックの範囲は送りにしない
    return g.story.touchTap(lx, ly, tag);
  };
  controls.menu = menus;
  overlay.showControls = () => !view.portrait && !menus.gate && !api.ui.edit && (g.mode === 'play' || g.mode === 'dying');
  overlay.extras.push({ sig: () => menus.overlaySig(), draw: (x) => menus.overlayDraw(x) });
  menus.onFirstTap = () => {
    const r = firstTap();
    if (r.iosHint && !touchCfg.iosHint) { menus.iosHint = true; touchCfg.iosHint = true; saveTouchCfg(); }
  };
  input.onSource = (s) => { g.tele.emit('inputSource', { source: s }); controls.dirty = true; if (s !== 'touch') menus.openGate(); };

  // ---------------------------------------------------------------- 画面
  function relayout() {
    const wasPortrait = view.portrait;
    layoutCanvas(canvas);
    canvas.style.imageRendering = view.mobile ? 'auto' : '';
    overlay.resize();
    controls.dirty = true;
    if (view.portrait && !wasPortrait) autoPause();
  }
  window.addEventListener('resize', relayout);
  window.addEventListener('orientationchange', () => setTimeout(relayout, 50));
  relayout();

  // ---------------------------------------------------------------- 自動ポーズ（§6.4）
  function autoPause() {
    input.releaseAll(); controls.forgetAll(); api.resetClock();
    if (g.mode === 'play') { g.mode = 'pause'; api.ui.pauseSel = 0; }
    else if (g.mode === 'dying') pendingPause = true;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') autoPause();
    else { api.resetClock(); requestWakeLock(); perfHold(); }
  });
  window.addEventListener('pagehide', autoPause);
  // window の blur はタッチ端末だけ（PC のプレイテスト用ボットがウィンドウ外で止まらないように: IMPL_NOTES）
  window.addEventListener('blur', () => { if (touchDevice) autoPause(); else controls.forgetAll(); });

  // ---------------------------------------------------------------- タッチ（Pointer Events。指ごとに追跡）
  const isTouch = (e: PointerEvent) => e.pointerType === 'touch' || e.pointerType === 'pen';
  window.addEventListener('pointerdown', (e) => { if (!isTouch(e)) return; e.preventDefault(); controls.pointerDown(e.pointerId, e.clientX, e.clientY); }, { passive: false });
  window.addEventListener('pointermove', (e) => { if (!isTouch(e)) return; e.preventDefault(); controls.pointerMove(e.pointerId, e.clientX, e.clientY); }, { passive: false });
  window.addEventListener('pointerup', (e) => { if (!isTouch(e)) return; e.preventDefault(); controls.pointerUp(e.pointerId, false); resumeAudio(); }, { passive: false });
  window.addEventListener('pointercancel', (e) => { if (!isTouch(e)) return; controls.forgetAll(); menus.openGate(); });
  // iOS は touchend の中でしか音を始められないことがある。拡大・スクロール・長押しメニューも止める
  window.addEventListener('touchend', () => { resumeAudio(); menus.openGate(); }, { passive: true });
  // 「画面に触れて開く」の取りこぼし対策: pointercancel で指が捨てられた・マウスやペンで押した・キャンバスの外を押した場合も開く
  window.addEventListener('click', () => menus.openGate());
  window.addEventListener('pointerup', (e) => { if (!isTouch(e)) menus.openGate(); });
  document.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  window.addEventListener('contextmenu', (e) => { if (touchDevice || controls.shown) e.preventDefault(); }); // PC の右クリックは従来どおり

  // ゲームパッドの切断: 押していた入力をすべて離す（レビュー mobile-1 重-1。poll でも検出する）
  window.addEventListener('gamepaddisconnected', (e) => { const i = (e as GamepadEvent).gamepad?.index; if (typeof i === 'number') releasePad(input, i); });

  registerSW();

  // ---------------------------------------------------------------- 毎フレーム
  let prevMode: Mode = g.mode;
  let lastT = -1;
  const perfWin = { t0: performance.now(), sum: 0, n: 0 };
  // 画質下げの窓から外す時刻（プレイ開始・部屋の切替（焼き直し）・復帰・再配置の直後 0.5 秒。プレイテスト mobile-1 §5-3）
  const PERF_HOLD_MS = 500;
  let perfHoldUntil = 0, perfRoom: string | null = null, perfLastAt = 0;
  const perfHold = () => { perfHoldUntil = performance.now() + PERF_HOLD_MS; perfWin.t0 = performance.now(); perfWin.sum = 0; perfWin.n = 0; };
  return {
    controls, menus, overlay,
    beforeStep() { pollGamepads(input); },
    frame(time: number) {
      const dt = lastT < 0 ? 0 : Math.min(0.25, time - lastT); lastT = time;
      const now = performance.now();
      if (g.mode !== 'play') perfHold(); // タイトルでは recordRender が呼ばれないので、ここで窓を初期化する
      if (g.mode !== prevMode) {
        if (g.mode === 'lore') menus.loreAt = now;
        if (g.mode === 'play' && prevMode !== 'dying') controls.suppressUntil = now + 200; // 閉じたタップがジャンプに化けない（§2.7）
        if (prevMode === 'title') controls.resetKnown();
        prevMode = g.mode;
      }
      if (pendingPause && g.mode === 'play') { pendingPause = false; g.mode = 'pause'; api.ui.pauseSel = 0; }
      if (g.mode === 'title' || g.mode === 'ending') pendingPause = false;
      controls.frame(time, dt);
      menus.frame();
      overlay.draw(time);
    },
    /** 描画時間（§8.2 自動の画質下げ: 直近 2 秒の平均が 13ms を超えたら 1 段下げる。上げるのは自動ではしない） */
    recordRender(ms: number) {
      const now = performance.now();
      const room = g.room ? g.room.def.id : null;
      // 部屋が変わった（焼き直しの重いフレーム）・前の描画から 1 秒以上空いた（復帰・タブ切替）ときは窓を初期化して少し待つ
      if (room !== perfRoom || now - perfLastAt > 1000) { perfRoom = room; perfHold(); }
      perfLastAt = now;
      if (!view.mobile || !touchDevice || g.mode !== 'play' || now < perfHoldUntil) { perfWin.t0 = now; perfWin.sum = 0; perfWin.n = 0; return; }
      perfWin.sum += ms; perfWin.n++;
      if (now - perfWin.t0 >= 2000) {
        const avg = perfWin.sum / Math.max(1, perfWin.n);
        perfWin.t0 = now; perfWin.sum = 0; perfWin.n = 0;
        const qi = QUALITIES.indexOf(touchCfg.quality);
        if (avg > 13 && qi < QUALITIES.length - 1) {
          touchCfg.quality = QUALITIES[qi + 1]; saveTouchCfg(); relayout(); perfHold();
          g.tele.emit('qualityDown', { quality: touchCfg.quality, avgMs: Math.round(avg * 10) / 10 });
        }
      }
    },
    /** タッチ中か（操作説明の差し替え等） */
    touchActive() { return input.source === 'touch'; },
    relayout,
  };
}
export { view, touchDevice };
