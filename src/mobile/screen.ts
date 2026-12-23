// MOBILE §1.3〜1.4・§8.2 画面への載せ方: セーフエリアの計測、表示倍率（css）、内部解像度（rs）
import { VIEW_H, VIEW_W } from '../constants';
import { touchCfg, Quality } from './settings';

/** タッチが主の端末（スマホ・タブレット）。PC のタッチ付きノートは含めない */
export const touchDevice = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export const view = {
  W: 0, H: 0,               // 画面（CSS px）
  safeL: 0, safeR: 0, safeT: 0, safeB: 0,
  css: 2,                   // 論理px → CSS px の倍率
  rs: 2,                    // 論理px → キャンバス画素 の倍率（setTransform に使う）
  x: 0, y: 0,               // キャンバスの左上（CSS px）
  mobile: false,            // 非整数倍の載せ方か（タッチ端末 or 960×544 未満）
  portrait: false,
  dpr: 1,
};

let probe: HTMLDivElement | null = null;
/** env(safe-area-inset-*) を計測用の要素から読む。テストでは :root の --sim-safe-* で上書きできる */
function readSafe() {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-left:var(--sim-safe-l,env(safe-area-inset-left,0px));padding-right:var(--sim-safe-r,env(safe-area-inset-right,0px));' +
      'padding-top:var(--sim-safe-t,env(safe-area-inset-top,0px));padding-bottom:var(--sim-safe-b,env(safe-area-inset-bottom,0px));';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  view.safeL = parseFloat(cs.paddingLeft) || 0; view.safeR = parseFloat(cs.paddingRight) || 0;
  view.safeT = parseFloat(cs.paddingTop) || 0; view.safeB = parseFloat(cs.paddingBottom) || 0;
}

export const QUALITY_CAP: Record<Quality, number> = { hi: 3, std: 2, low: 0 };

/** 画面の大きさから倍率とキャンバスの大きさを決め直す */
export function layoutCanvas(canvas: HTMLCanvasElement) {
  readSafe();
  const W = window.innerWidth, H = window.innerHeight;
  view.W = W; view.H = H; view.dpr = window.devicePixelRatio || 1;
  view.portrait = touchDevice && H > W;
  view.mobile = touchDevice || W < VIEW_W * 2 || H < VIEW_H * 2;
  if (view.mobile) {
    const availW = Math.max(1, W - view.safeL - view.safeR), availH = Math.max(1, H);
    view.css = Math.min(availW / VIEW_W, availH / VIEW_H);
    const cap = QUALITY_CAP[touchCfg.quality];
    view.rs = cap > 0 ? Math.min(view.css * view.dpr, cap) : view.css;
    view.x = view.safeL + (availW - VIEW_W * view.css) / 2;
    view.y = (availH - VIEW_H * view.css) / 2;
  } else { // PC は従来どおりの整数倍（内部解像度＝表示の大きさ）
    const sc = Math.max(1, Math.min(4, Math.floor(Math.min(W / VIEW_W, H / VIEW_H))));
    view.css = sc; view.rs = sc;
    view.x = (W - VIEW_W * sc) / 2; view.y = (H - VIEW_H * sc) / 2;
  }
  const cw = Math.round(VIEW_W * view.rs), ch = Math.round(VIEW_H * view.rs);
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  const st = canvas.style;
  st.position = 'absolute';
  st.left = `${view.x}px`; st.top = `${view.y}px`;
  st.width = `${VIEW_W * view.css}px`; st.height = `${VIEW_H * view.css}px`;
}
/** CSS px → 論理px */
export function toLogical(cx: number, cy: number): [number, number] { return [(cx - view.x) / view.css, (cy - view.y) / view.css]; }
/** 論理px → CSS px */
export function toCss(lx: number, ly: number): [number, number] { return [view.x + lx * view.css, view.y + ly * view.css]; }
