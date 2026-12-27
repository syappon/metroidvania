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

/** エリアの主調（§2.2）。深部は §4.2 の L* 表（Round 2 改訂）: 胴の明度だけ変えた色。deep2L が無いエリアは 2 本目の層線の内側に塗りを足さない
 *  （層線・皴の上塗りで窓の平均が色の L* より 1〜2 下がるので、表の値より少し明るめに置いて表の値に入れる） */
export const AREA_ART: Record<string, { bg: string; body: string; deep: string; deep2?: string | null; top: string; acc: string; deepL?: number; deep2L?: number | null }> = {
  A1: { bg: '#d6c296', body: '#8a5a36', deep: '#6b4a2e', top: '#3f8a6a', acc: '#d4ad4a', deepL: 34, deep2L: 28 },
  A2: { bg: '#182448', body: '#4a68a8', deep: '', top: '#8fb8d0', acc: '#a8adb3', deepL: 41.5, deep2L: null },
  A3: { bg: '#3a1a14', body: '#8e5c3e', deep: '', top: '#c19a4b', acc: '#e0703a', deepL: 41.5, deep2L: null },
  A4: { bg: '#1e2e1c', body: '#4f8a5a', deep: '', top: '#a8cfa8', acc: '#a8c050', deepL: 48.5, deep2L: 45 },
  A5: { bg: '#1b1a22', body: '#6a6474', deep: '', top: '#a8adb3', acc: '#e04a3a', deepL: 40, deep2L: 37.5 },
  A6: { bg: '#b89850', body: '#4a3020', deep: '', top: '#e8c766', acc: '#2f4fa0', deepL: 18, deep2L: 13 },
  A7: { bg: '#c9d6dc', body: '#737f8b', deep: '', top: '#f4efe2', acc: '#8fb8d0', deepL: 46.5, deep2L: 41.5 },
  A8: { bg: '#0c070c', body: '#6a4688', deep: '', top: '#d23a7a', acc: '#d4ad4a', deepL: 32, deep2L: 29 },
};
/** 地の L*（§2.2）。背景の帯 = 地 ±15（§2.4-1 Round 2 改訂） */
export const BG_L: Record<string, number> = { A1: 79, A2: 15, A3: 14, A4: 17, A5: 10, A6: 64, A7: 85, A8: 2,
  // 物語（ST-1 §12.2）: A1 屋外の空の時刻 1〜4 の実効の地。背景の帯は skyArea(sky) を area として inBand に渡す（A1 の帯・上縁色・線はそのまま）
  A1s1: 77, A1s2: 74, A1s3: 72, A1s4: 70 };
/** ST-1 §12.2: 空の時刻 0〜4 の「エリア」の名（0 は 'A1' のまま＝変更前と同じ） */
export function skyArea(sky: number | undefined): string { return sky && sky > 0 ? 'A1s' + Math.min(4, Math.round(sky)) : 'A1'; }
/** ST-1 §12.2: 空の時刻の料紙の地（0 は既存の地）。地の下限は L70 */
export function skyBg(sky: number): string {
  const bg = '#d6c296';
  switch (Math.round(sky)) {
    case 1: return atL(mix(bg, P.odo, 0.10), 77);
    case 2: return atL(mix(bg, P.ni, 0.14), 74);
    case 3: return atL(mix(bg, P.ai, 0.18), 72);
    case 4: return atL(mix(bg, P.ai, 0.22), 70);
    default: return bg;
  }
}
/** エリアの画材の読み替え: 暗い地（紺紙金泥の要領）・背景の線色・霞の色・粒の寄せ色 */
export const AREA_STYLE: Record<string, { dark: boolean; line: string; kasumi: string; front: string; lt: string; dk: string; silk: boolean }> = {
  A1: { dark: false, line: '#5b544c', kasumi: '#f4efe2', front: '#f4efe2', lt: '#c19a4b', dk: '#6b3f2a', silk: false },
  // 暗い地の霞は地 +11〜13 の明度（重ねても背景の帯 地+15 を越えない）
  A2: { dark: true, line: '#a8adb3', kasumi: '#34446a', front: '#2c3a60', lt: '#2f4fa0', dk: '#23365e', silk: false },
  A3: { dark: true, line: '#d4ad4a', kasumi: '#4e3a33', front: '#45302a', lt: '#c19a4b', dk: '#3a1a14', silk: false },
  A4: { dark: true, line: '#d4ad4a', kasumi: '#3c5238', front: '#34492f', lt: '#a8c050', dk: '#1e2e1c', silk: true },
  A5: { dark: true, line: '#a8adb3', kasumi: '#3a3844', front: '#302e3a', lt: '#a8adb3', dk: '#1b1a22', silk: false },
  // A6 金地（明るい地・暗い地形）: 霞は金雲＝地の帯の上限 L*79 以下。上縁色の金箔（ΔE ≤ 12）にならないよう彩度を落とす（§2.4-2 Round 3 改訂）
  A6: { dark: false, line: '#6b3f2a', kasumi: '#d0b478', front: '#cdb070', lt: '#6b3f2a', dk: '#1e1a17', silk: false },
  // A7 白霜（明るい地・中間の地形）: 線は銀泥より一段暗い鼠、霞は胡粉でなく白群寄り（上縁の胡粉の雪と ΔE > 12）
  A7: { dark: false, line: '#7d8a96', kasumi: '#d3e1ea', front: '#d6e2ea', lt: '#a8adb3', dk: '#525c68', silk: true },
  // A8 綻びの芯（黒紙 L*2）: 線は金泥、霞は裂け目の暗い紫（地 +10 まで）
  A8: { dark: true, line: '#d4ad4a', kasumi: '#24152a', front: '#1e1122', lt: '#8a66a8', dk: '#0c070c', silk: true },
};
export const styleOf = (area: string) => AREA_STYLE[area] ?? AREA_STYLE.A1;
/** 信号の帯の縁（§2.4-1/§2.4-6）: 暗い地は金泥、A6 の金地は胡粉（金の上の金は沈む）。明るい和紙の A1 は縁なし */
export function rimOf(area: string): string | null { return styleOf(area).dark ? '#d4ad4a' : area === 'A6' ? '#f4efe2' : null; }

// ---------------------------------------------------------------- 切替（既定は新描画。URL #classic か中断メニューで旧描画）
const ART_AREAS = new Set<AreaId>(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8']);
// AD 確認用（描画専用。ゲームの状態は変えない）: hitbox＝当たり判定の重ね描き / overlay＝足場オーバーレイ（立てる面の上辺をシアン、危険物の範囲をマゼンタ）/
// bgOnly＝背景だけ（L0〜L4・足元霞・deco。地形・アクター・HUD・前霞を描かない）/ noVeil＝足元霞を切る（比較用）
// veilOnly＝地＋足元霞だけ（§9.3 足元霞の形の判定用）
export const artCfg = { enabled: true, hitbox: false, overlay: false, bgOnly: false, noVeil: false, veilOnly: false, veilMatte: '' };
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
// CIELAB（D65）: L* を基準に明度だけずらした色を作る（§4.2 の粒 L*±10 など）
function lin(c: number) { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
function unlin(c: number) { const v = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055; return Math.max(0, Math.min(255, Math.round(v * 255))); }
const fL = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const fLi = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
export function toLab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16), r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), b = lin(n & 255);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  return [116 * fL(Y) - 16, 500 * (fL(X) - fL(Y)), 200 * (fL(Y) - fL(Z))];
}
export function fromLab(L: number, a: number, bb: number): string {
  const fy = (L + 16) / 116, X = fLi(fy + a / 500) * 0.95047, Y = fLi(fy), Z = fLi(fy - bb / 200) * 1.08883;
  const r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z, g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z, b = 0.0557 * X - 0.204 * Y + 1.057 * Z;
  return '#' + ((1 << 24) | (unlin(r) << 16) | (unlin(g) << 8) | unlin(b)).toString(16).slice(1);
}
/** base の L* を dL だけずらす。towards を k だけ混ぜて色相を寄せる（明＝黄土寄り、暗＝檜皮寄り） */
export function shiftL(base: string, dL: number, towards?: string, k = 0): string {
  const L0 = toLab(base)[0];
  const [, a, b] = toLab(towards ? mix(base, towards, k) : base);
  return fromLab(Math.max(0, Math.min(100, L0 + dL)), a, b);
}
/** 明度を絶対値 L* に置いた色（色相は保つ） */
export function atL(base: string, L: number): string { const [, a, b] = toLab(base); return fromLab(Math.max(0, Math.min(100, L)), a, b); }
/** 背景の帯（§2.4-1）: 地 ±m に L* を収めた色。背景・霞・当たり判定のない装飾の面の色はすべてこれを通す */
const bandCache = new Map<string, string>();
/** 黒紙（A5 L*10）は帯の上限 25 に対して銀泥の線・砂子の上乗せが大きいので、面の色は地 +9 まで */
const BAND_M: Record<string, number> = { A5: 9 };
export function inBand(c: string, area: string, m0?: number): string {
  const m = Math.min(m0 ?? 13, BAND_M[area] ?? 99);
  const k = c + area + m; const hit = bandCache.get(k); if (hit) return hit;
  const B = BG_L[area] ?? 79, [L, a, b] = toLab(c), L2 = Math.max(B - m, Math.min(B + m, L));
  let out = L2 === L ? c : fromLab(L2, a, b);
  // §2.4-2（Round 3 改訂）素材: 背景・装飾の面に上縁色と `=` の檜皮（ΔE ≤ 12）を使わない。近い色は彩度を落とす（足りなければ明度もずらす）
  const tops = [TOP_OF[area] ?? P.rokusho, P.hiwada].map(toLab);
  for (let i = 0; i < 8; i++) {
    const q = toLab(out), near = tops.find((t) => Math.hypot(q[0] - t[0], q[1] - t[1], q[2] - t[2]) <= 14);
    if (!near) break;
    const dl = q[0] >= near[0] ? 3 : -3, nl = Math.max(B - m, Math.min(B + m, q[0] + (i >= 3 ? dl : 0)));
    out = fromLab(nl, q[1] * 0.7, q[2] * 0.7);
  }
  bandCache.set(k, out); return out;
}
/** エリアの上縁色（§2.2）。背景・装飾の面に使わない色 */
const TOP_OF: Record<string, string> = { A1: '#3f8a6a', A2: '#8fb8d0', A3: '#c19a4b', A4: '#a8cfa8', A5: '#a8adb3', A6: '#e8c766', A7: '#f4efe2', A8: '#d23a7a' };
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
/** 明朝のスタック（ローカルのみ。Google Fonts 等は読み込まない）。macOS → Windows → Linux/Android の順。
 *  どれも無い環境では generic の serif に落ちる（日本語は端末の既定の書体＝ゴシックのことがある）。その時は hasMincho() が false */
const MINCHO_NAMES = ['Hiragino Mincho ProN', 'Hiragino Mincho Pro', 'ヒラギノ明朝 ProN', 'Yu Mincho', 'YuMincho', '游明朝', '游明朝体',
  'BIZ UDPMincho', 'BIZ UDMincho', 'Noto Serif JP', 'Noto Serif CJK JP', 'Source Han Serif JP', 'Source Han Serif', 'IPAexMincho', 'IPAPMincho', 'IPAMincho',
  'Sawarabi Mincho', 'MS PMincho', 'MS Mincho', 'Kozuka Mincho Pr6N', 'Kozuka Mincho Pro'];
export const MINCHO = MINCHO_NAMES.map((n) => `"${n}"`).join(',') + ',serif';
let minchoHit: boolean | null = null;
/** 明朝が 1 つでも入っているか（最初の 1 回だけ測る: 名前付きの書体と monospace の字幅の差） */
export function hasMincho(): boolean {
  if (minchoHit !== null) return minchoHit;
  try {
    const x = document.createElement('canvas').getContext('2d')!;
    const probe = '綻び織りのツムギ永あ1';
    x.font = '32px monospace'; const base = x.measureText(probe).width;
    minchoHit = MINCHO_NAMES.some((n) => { x.font = `32px "${n}",monospace`; return Math.abs(x.measureText(probe).width - base) > 0.5; });
  } catch { minchoHit = true; }
  return minchoHit;
}
/** 明朝が無い時: ゴシックの太字は様式を崩すので太字をやめ、字をわずかに細く見せる（大きい字は 1 段小さく） */
export function fontM(size: number, bold = false): string {
  const m = hasMincho();
  return `${bold && m ? '600 ' : ''}${m || size < 13 ? size : Math.round(size * 0.94)}px ${MINCHO}`;
}
export function textM(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left', size = 10, bold = false) {
  ctx.font = fontM(size, bold);
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
/** 縦書き（1 字ずつ下へ。句読点は右上へ寄せる）。y は 1 字目の上端 */
export function textV(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, size = 10, gap = 1.08, bold = false) {
  ctx.font = fontM(size, bold); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  let yy = y + size / 2;
  for (const ch of s) {
    if ('、。'.includes(ch)) ctx.fillText(ch, x + size * 0.55, yy - size * 0.45);
    else if ('ー―－'.includes(ch)) { ctx.save(); ctx.translate(x, yy); ctx.rotate(Math.PI / 2); ctx.fillText(ch, 0, 0); ctx.restore(); }
    else ctx.fillText(ch, x, yy);
    yy += size * gap;
  }
  ctx.textBaseline = 'alphabetic';
}
/** 幅 maxW で折り返した行（1 字単位。行頭の句読点は前の行へ送る） */
export function wrapM(ctx: CanvasRenderingContext2D, s: string, maxW: number, size: number): string[] {
  ctx.font = fontM(size);
  const out: string[] = []; let line = '';
  for (const ch of s) {
    if (line && ctx.measureText(line + ch).width > maxW && !'、。）」'.includes(ch)) { out.push(line); line = ''; }
    line += ch;
  }
  if (line) out.push(line);
  return out;
}
// ---------------------------------------------------------------- ST-1: 人物の外縁（暗い地の住人の銀泥 0.5px・ヨリの霜の白群の縁）
/** シルエットの外に色の縁を付けて描く（暗い地の人物の銀泥 0.5px など）。fn は ctx の今の変換のまま描く関数 */
let rimC: HTMLCanvasElement | null = null, rimX: CanvasRenderingContext2D | null = null, rimS = 0;
const RW = 96, RH = 96;
/** offs: 縁をずらす向き（既定は上下左右。上向きの輪郭だけ＝霜の縁なら [[0,-d]]） */
export function withEdge(ctx: CanvasRenderingContext2D, bx: number, by: number, fn: (c: CanvasRenderingContext2D) => void, color: string, d = 0.5, offs?: number[][]) {
  const s = Math.max(1, Math.round(ctx.getTransform().a));
  if (!rimC || rimS !== s) { rimC = document.createElement('canvas'); rimC.width = RW * s; rimC.height = RH * s; rimX = rimC.getContext('2d')!; rimS = s; }
  const x = rimX!;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, rimC.width, rimC.height);
  x.setTransform(s, 0, 0, s, (-bx + RW / 2) * s, (-by + RH / 2) * s); x.lineJoin = 'round'; x.lineCap = 'round';
  fn(x);
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, rimC.width, rimC.height); x.globalCompositeOperation = 'source-over';
  for (const [ox, oy] of offs ?? [[d, 0], [-d, 0], [0, d], [0, -d]]) ctx.drawImage(rimC, 0, 0, rimC.width, rimC.height, bx - RW / 2 + ox, by - RH / 2 + oy, RW, RH);
  fn(ctx);
}

/** 導入演出の焼き込みがあったフレーム（perf の「焼き込みを除く最大」から外す）。演出が無ければ立たない */
export const opBake = { hit: false };
