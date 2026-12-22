// 絵巻描画（ART_BIBLE）の共通部品: パレット・乱数・キャンバス・肥痩のある線・切替
import type { AreaId } from '../rooms/types';

// ---------------------------------------------------------------- パレット（ART_BIBLE §2.1）
export const P = {
  sumi: '#1e1a17', usuzumi: '#5b544c', gofun: '#f4efe2', torinoko: '#e6d6b0', kinu: '#d9c89e',
  odo: '#c19a4b', taisha: '#9a5a32', hiwada: '#6b3f2a', shu: '#d9402b', ni: '#e0703a', suou: '#8e2f45',
  beni: '#d23a7a', gunjo: '#2f4fa0', ai: '#23365e', byakugun: '#8fb8d0', rokusho: '#3f8a6a', byakuroku: '#a8cfa8',
  moegi: '#a8c050', koki: '#4a2a5a', kindei: '#d4ad4a', kinpaku: '#e8c766', gindei: '#a8adb3', nibi: '#5f5a62',
  murasaki: '#5a3a78', shuBlock: '#e04a3a', aiBlock: '#3a5ae0',
} as const;

/** エリアの主調（§2.2） */
export const AREA_ART: Record<string, { bg: string; body: string; deep: string; top: string; acc: string }> = {
  A1: { bg: '#d6c296', body: '#8a5a36', deep: '#6b4a2e', top: '#3f8a6a', acc: '#d4ad4a' },
};

// ---------------------------------------------------------------- 切替（既定は新描画。URL #classic か中断メニューで旧描画）
const ART_AREAS = new Set<AreaId>(['A1']);
export const artCfg = { enabled: true, hitbox: false }; // hitbox: AD 確認用の当たり判定の重ね描き（描画専用）
function readHash() { artCfg.enabled = !/classic/i.test(location.hash); }
if (typeof location !== 'undefined') { readHash(); window.addEventListener('hashchange', readHash); }
export function artOn(area: AreaId | undefined | null): boolean { return artCfg.enabled && !!area && ART_AREAS.has(area); }
export function setArt(on: boolean) {
  artCfg.enabled = on;
  try { history.replaceState(null, '', on ? location.pathname + location.search : '#classic'); } catch { /* noop */ }
}

// ---------------------------------------------------------------- 乱数・ノイズ（部屋IDから決まる＝毎回同じ形）
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed: number): () => number {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function h1(i: number, seed: number) { let x = Math.imul(i ^ seed, 0x27d4eb2d); x ^= x >>> 15; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; return (x >>> 0) / 4294967296; }
/** 1次元の滑らかな値ノイズ 0..1 */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return h1(i, seed) * (1 - u) + h1(i + 1, seed) * u;
}

// ---------------------------------------------------------------- キャンバス（実ピクセル解像度で焼く: §4.5）
export interface Baked { c: HTMLCanvasElement; x: CanvasRenderingContext2D; w: number; h: number; s: number }
/** 論理 w×h のキャンバスを scale 倍の実解像度で作り、ctx に scale を掛けて返す */
export function bake(w: number, h: number, s: number): Baked {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * s)); c.height = Math.max(1, Math.ceil(h * s));
  const x = c.getContext('2d')!;
  x.setTransform(s, 0, 0, s, 0, 0);
  x.lineCap = 'round'; x.lineJoin = 'round';
  return { c, x, w, h, s };
}
/** 焼いたキャンバスを論理座標 (dx,dy) に等倍で置く（ctx は scale 済み） */
export function put(ctx: CanvasRenderingContext2D, b: Baked, dx: number, dy: number) {
  ctx.drawImage(b.c, 0, 0, b.c.width, b.c.height, dx, dy, b.w, b.h);
}
/** 焼いたキャンバスの一部（論理座標の矩形）を切り出して置く */
export function putPart(ctx: CanvasRenderingContext2D, b: Baked, sx: number, sy: number, w: number, h: number, dx: number, dy: number) {
  const s = b.s;
  let x0 = sx, y0 = sy, ww = w, hh = h, ox = dx, oy = dy;
  if (x0 < 0) { ox -= x0; ww += x0; x0 = 0; }
  if (y0 < 0) { oy -= y0; hh += y0; y0 = 0; }
  ww = Math.min(ww, b.w - x0); hh = Math.min(hh, b.h - y0);
  if (ww <= 0 || hh <= 0) return;
  ctx.drawImage(b.c, Math.round(x0 * s), Math.round(y0 * s), Math.round(ww * s), Math.round(hh * s), ox, oy, ww, hh);
}

export function scaleOf(ctx: CanvasRenderingContext2D): number { return Math.max(1, Math.round(ctx.getTransform().a)); }

// ---------------------------------------------------------------- 色
export function mix(a: string, b: string, k: number): string {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const f = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - k) + ((pb >> sh) & 255) * k);
  return '#' + ((1 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)).toString(16).slice(1);
}
export function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ---------------------------------------------------------------- 肥痩のある線（塗りで作る: §3）
/** 折れ線 pts に沿って幅 wf(t, i) の帯を塗る。t は 0..1 の位置 */
export function brush(ctx: CanvasRenderingContext2D, pts: number[][], wf: (t: number, i: number) => number) {
  const n = pts.length; if (n < 2) return;
  const L: number[][] = [], R: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const w = wf(i / (n - 1), i) / 2;
    L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]); R.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(L[i][0], L[i][1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
  ctx.closePath(); ctx.fill();
}
/** 打ち込み→抜きの払い（始点太く、先で抜く） */
export const harai = (w: number) => (t: number) => w * Math.pow(1 - t, 0.7) * Math.min(1, t * 6 + 0.35);
/** 両端を抜いた肥痩線 */
export const hiso = (w: number) => (t: number) => w * Math.sin(Math.PI * Math.min(1, Math.max(0, t)) * 0.9 + 0.15);

/** 2次ベジェを折れ線に */
export function quadPts(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, n = 10): number[][] {
  const out: number[][] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]); }
  return out;
}

/** 金砂子（静止）。rect 内に密度 1点/area px² */
export function sunago(ctx: CanvasRenderingContext2D, R: () => number, x: number, y: number, w: number, h: number, per: number, alpha = 1) {
  const n = Math.round(w * h / per);
  for (let i = 0; i < n; i++) {
    const px = x + R() * w, py = y + R() * h, k = R();
    ctx.globalAlpha = alpha * (0.6 + R() * 0.3);
    ctx.fillStyle = k < 0.7 ? P.kinpaku : P.kindei;
    if (k < 0.8) ctx.fillRect(px, py, 0.6, 0.6);
    else if (k < 0.93) { ctx.save(); ctx.translate(px, py); ctx.rotate(R() * 1.5); ctx.fillRect(-1, -1, 2, 2); ctx.restore(); }
    else { ctx.strokeStyle = P.kinpaku; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 2 + R() * 3, py + (R() - 0.5) * 2); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- 文字（明朝系。外部フォントは読み込まない: §8）
export const MINCHO = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP","Noto Serif CJK JP","IPAMincho","IPAexMincho",serif';
export function textM(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left', size = 10, bold = false) {
  ctx.font = `${bold ? '600 ' : ''}${size}px ${MINCHO}`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
