// 導入演出の絵（ART_BIBLE §11.3・§11.5・§11.9）: 空の裂け目・紅の大糸・遠景の芯・ほどく者の影、要の柱と要の結び目、S0 の糸くず、
// 演出の状態の受け口（OpView）。描画関数は渡された値だけで絵を決める（状態を書かない・Math.random を使わない）
import { VIEW_H, VIEW_W } from '../constants';
import type { DecoDef } from '../rooms/types';
import { AREA_ART, Baked, P, atL, bake, brush, hashStr, hiso, inBand, mix, opBake, put, rgba, rng } from './core';
import type { FolkAct, FolkKind } from './npc';
import type { HamiPose } from './foes';
import type { CaptionView } from './caption';
import type { ObjectiveIcon } from './hud';

const BG = AREA_ART.A1.bg;
const TAU = Math.PI * 2;
const M = (c: string, k: number) => inBand(mix(BG, c, k), 'A1');
/** 裏の絹（紫を地へ寄せた L66 前後） */
// 裏の絹: 紫を混ぜた色を L*73 に（紅の経緯 α0.35 を重ねても背景の帯 L64〜92 に残る）
export const SILK = atL(mix(BG, P.murasaki, 0.55), 73);
const KURO = '#0c070c';

// ================================================================ 演出の状態（実装者が毎フレーム埋める。無ければ何も描かない）
export type RiftStage = 0 | 1 | 2 | 3 | 4 | 5;
export interface RiftView {
  stage: RiftStage;
  /** S2 の開き 0..1（常設は 1） */ open: number;
  /** A1_03 頂上の「近い芯」へのクロスフェード 0..1 */ near: number;
  /** ほどく者の影の出 0..1（0 で描かない。0→1 で破れが開く、1→0 で閉じる） */ shadow: number;
  /** 大糸が引かれる 0..1（S2 1.4〜3.0 秒の進み。前半に 2 回引く） */ pull: number;
  /** 追加（案）: S2 の里へ向かうもう 1 本の大糸の伸び 0..1（0 で描かない）。行き先は OpView.kaname の柱の頭から 40px 上 */
  village?: number;
}
export type KanameState = 'tied' | 'cut' | 'bare' | 'restored' | 'pulled'; // pulled: ST-1 §12.3（k4 以降の常設）
export type KnotState = 'whole' | 'gnawed' | 'unravel';
export type NpcWho = 'yori' | FolkKind | 'crowd';
export interface NpcView { who: NpcWho; x: number; yFeet: number; pose: string; u: number; facing: 1 | -1; n?: number; mark?: string; seed?: number;
  area?: string;                     // ST-1 §12.0-6: 住人のエリアの版（省略・'A1' は変更前と同じ）
  tieTo?: { x: number; y: number };  // ヨリの tie: 帰りの糸を結ぶ先（ツムギの糸巻き、ワールド座標）
}
export type ActorView =
  | { who: 'hami'; x: number; yFeet: number; pose: HamiPose; u: number; facing: 1 | -1; knot?: boolean; layer: 'fg' | 'bg' }
  | { who: 'knot'; x: number; y: number; size: 18 | 24; state: KnotState; u: number; to?: { x: number; y: number } };
/** 物語（ST-1 §12.11）の演出用アクター。既存の ActorView（classic の描画も読む）を広げないよう別の欄 OpView.tale に入れる。
 *  座標はワールド。tree は L1（視差 0.2）の背景の座標（= ワールド x − カメラ x × 0.8 の要領で実装者が換算）、hand は画面座標 */
export type TaleActor =
  | { who: 'unravel'; kind: FolkKind; area: string; x: number; yFeet: number; u: number; facing: 1 | -1 }           // ほどける住人（§12.4）
  | { who: 'redline'; x: number; yTop: number; yEnd: number; u: number }                                           // 空から降りる紅の細糸（ロック中だけ）
  | { who: 'tag'; x: number; y: number; u: number }                                                                 // 名札がほどけて飛ぶ（§12.8）
  | { who: 'tree'; x: number; yFloor: number; u: number }                                                           // ほどける大樹（背景の層）
  | { who: 'hand'; x: number; y: number; open: number; grip: number; tx: number; ty: number }                     // ほどく者の手（窓の外の層）
  | { who: 'bow'; x: number; yFeet: number; u: number; color: 'r' | 'b' }                                         // 色影の礼（E8 の差分）
  | { who: 'husk'; x: number; yFeet: number; shape: 'lie' | 'sit' | 'reach' | 'frozen'; area: string; facing: 1 | -1; drop?: number; seed?: number }; // 抜け殻（★の落ちる途中 drop 0..1）
/** 空の時刻（ST-1 §12.2）: 0 朝・1 昼過ぎ・2 夕・3 夜・4 深い夜 */
export type SkyStage = 0 | 1 | 2 | 3 | 4;
export interface OpView {
  rift?: RiftView;
  omen?: number;                                              // S0 の予兆 0..1（1.5 秒の進み。window/lantern/糸くず）
  omenRoom?: { x0: number; x1: number; yCeil: number; yFloor: number }; // 糸くずを落とす範囲（無ければ部屋の内側）
  kaname?: { x: number; yFloor: number; state: KanameState; u: number };
  npcs?: NpcView[];
  actors?: ActorView[];
  guide?: { tx: number; ty: number; tension: number; rewind: number };
  tsumugi?: { nod?: number; raise?: boolean; tug?: number };  // ロック中の所作（nod/tug は所作の進み 0..1）
  folkPull?: 'still' | 'pulled' | 'limp';                     // 干し布・案山子・糸の状態（部屋の deco 全体へ）
  fallen?: boolean;                                           // S4 の木箱・樽
  // ---- 画面座標（drawHudArt の中で描く）
  objective?: { text: string; icon: ObjectiveIcon; hi: number };
  captions?: CaptionView[];
  skipTag?: boolean;                                          // タッチの「飛ばす ▸▸」
  skipHint?: number;                                          // 「もう一度で飛ばす」の進み 0..1（0 で描かない）
  skipText?: string;                                          // その文言（入力源の表記で: hints.ts の skipAgain）
  // ---- 物語（ST-1 §12.1・§12.11）。どれも無ければ変更前と画素差分 0
  sky?: SkyStage;                                             // A1 屋外だけが読む（§12.2）
  core?: { scale: 1 | 1.3 | 1.6; quiver: number };           // 芯の倍率・大糸の震え 0..1（§12.2）
  kanamePull?: number;                                        // 要の pulled の細糸の段 k（4..7。§12.3）
  ret?: { tension: number };                                  // 帰りの糸（起点はツムギの糸巻き、向きは西。§12.9）
  coreTug?: { u: number; dir: number };                       // 芯へ引かれる糸 0..1・角度（rad、0=東、-π/2=上。§12.9）
  tale?: TaleActor[];                                         // 物語の演出用アクター（§12.11 の描く順で描く）
  deco?: DecoDef[];                                           // 物語の段で出る deco（§12.3・§12.8: 杖・灯・名札の布・抜け殻・献花。座標はタイル単位、部屋の deco と同じ層）
}
let VIEW: OpView | null = null;
/** drawWorldArt / drawHudArt が読む。演出が無ければ null（そのとき画面は変更前と画素差分 0） */
export function setOpView(v: OpView | null): void { VIEW = v; }
export function getOpView(): OpView | null { return VIEW; }
/** AD 確認用: 部屋データに足さずに deco を仮置きする（描画専用。演出の実装では使わない） */
export const opDev = { deco: [] as DecoDef[] };

// ================================================================ 空の裂け目（§11.3）
const W_OF: Record<number, number> = { 1: 22, 2: 16, 3: 10, 4: 4, 5: 0 };
const SEAM_OF: Record<number, number> = { 1: 0, 2: 0.25, 3: 0.5, 4: 0.75, 5: 1 };
/** L1（視差 0.2）の座標での配置。縦 2 画面の部屋は入口と中央のカメラの中ほどを基準に置く（どちらでも上 90px 以内） */
export interface RiftGeom { lw: number; x0: number; y0: number; x1: number; y1: number; coreX: number; coreY: number; ang: number }
export function riftGeom(pw: number, ph: number): RiftGeom {
  const lw = Math.ceil(VIEW_W + Math.max(0, pw - VIEW_W) * 0.2) + 2;
  // 縦に長い部屋でも、いちばん上のカメラ（cy=0）で y 34〜88 に置く。下のカメラでは視差 0.2 で上へ逃げる（足場から離れる向き）
  const ref = 0, rng0 = 0; void ph;
  // 屋外の A1 の部屋の多くは上 2 段（y 0〜32）が地形なので、空の見える y 34〜88 に収める（西南西→東北東へ 8°）
  const x1 = lw - 112, x0 = x1 - 180, y1 = 45 + ref - rng0 * 0.5, y0 = y1 + 180 * Math.tan(8 * Math.PI / 180);
  return { lw, x0, y0, x1, y1, coreX: lw - 52, coreY: 80 - rng0 + ref, ang: Math.atan2(y1 - y0, x1 - x0) };
}
interface RiftArt { key: string; b: Baked; ox: number; oy: number; g: RiftGeom; spindle: (k: number) => Path2D; mid: (t: number) => [number, number]; hw: number }
const riftCache = new Map<string, RiftArt>();
/** 裂け目＋芯を焼く（部屋ID・段階・scale ごとに 1 回）。返り値の b は L1 の座標 (ox,oy) に置く */
export function bakeRift(roomId: string, pw: number, ph: number, stage: RiftStage, s: number, coreScale = 1): RiftArt {
  const key = roomId + ':' + stage + ':' + s + ':' + pw + 'x' + ph + (coreScale !== 1 ? ':c' + coreScale : '');
  const hit = riftCache.get(key); if (hit) return hit;
  opBake.hit = true;
  const g = riftGeom(pw, ph), R = rng(hashStr(roomId + 'rift'));
  const ox = g.x0 - 16, oy = Math.min(g.y1, g.coreY) - 24, w = g.coreX + 18 - ox, h = Math.max(g.y0, g.coreY) + 26 - oy;
  const b = bake(w, h, s), x = b.x;
  x.translate(-ox, -oy);
  const W = W_OF[stage] ?? 0, hw = W / 2, L = Math.hypot(g.x1 - g.x0, g.y1 - g.y0);
  const ux = (g.x1 - g.x0) / L, uy = (g.y1 - g.y0) / L, nx = -uy, ny = ux;
  const mid = (t: number): [number, number] => [g.x0 + (g.x1 - g.x0) * t, g.y0 + (g.y1 - g.y0) * t - Math.sin(Math.PI * t) * 3];
  // 縁のぎざぎざ（2〜4px、不規則な間隔と振れ幅: 鋸歯の規則的な三角にしない）
  const edge = (side: 1 | -1) => { const o: { t: number; d: number }[] = []; let t = 0; while (t < 1) { o.push({ t, d: (R() - 0.35) * (1.4 + R() * 2.2) }); t += (2.2 + R() * 4.6) / L; } o.push({ t: 1, d: 0 }); return o.map((q) => ({ ...q, side })); };
  const up = edge(-1), dn = edge(1);
  const prof = (t: number) => Math.pow(Math.sin(Math.PI * t), 0.75);
  const spindle = (k: number) => {
    const p = new Path2D();
    up.forEach((q, i) => { const [mx, my] = mid(q.t), d = (hw * prof(q.t) + (hw > 0 ? q.d * Math.min(1, prof(q.t) * 3) : 0)) * k; i ? p.lineTo(mx - nx * d, my - ny * d) : p.moveTo(mx - nx * d, my - ny * d); });
    for (let i = dn.length - 1; i >= 0; i--) { const q = dn[i], [mx, my] = mid(q.t), d = (hw * prof(q.t) + (hw > 0 ? q.d * Math.min(1, prof(q.t) * 3) : 0)) * k; p.lineTo(mx + nx * d, my + ny * d); }
    p.closePath(); return p;
  };
  if (stage >= 1 && stage <= 4) {
    const sp = spindle(1);
    // 縁の外側に料紙の繊維が 2〜3px ほつれ出る（薄墨）
    x.strokeStyle = rgba(P.usuzumi, 0.45); x.lineWidth = 0.4;
    for (const q of [...up, ...dn]) { if (R() < 0.45) continue; const [mx, my] = mid(q.t), d = hw * prof(q.t) + q.d, sg = q.side; const px = mx + nx * d * sg, py = my + ny * d * sg, l = 1.8 + R() * 1.4; x.beginPath(); x.moveTo(px, py); x.lineTo(px + nx * sg * l + (R() - 0.5) * 1.2, py + ny * sg * l + (R() - 0.5)); x.stroke(); }
    // 内側＝裏の絹（平塗り）＋経緯の糸目（紅 0.5 α0.35、3px 間隔の縦横、裂け目の向きに沿って）
    x.save(); x.clip(sp);
    x.fillStyle = SILK; x.fillRect(g.x0 - 10, Math.min(g.y0, g.y1) - 20, L + 20, 60);
    x.translate(g.x0, g.y0); x.rotate(g.ang);
    x.strokeStyle = rgba(P.beni, 0.35); x.lineWidth = 0.5; x.beginPath();
    for (let k = -4; k < L + 8; k += 3) { x.moveTo(k, -20); x.lineTo(k, 20); }
    for (let k = -18; k < 20; k += 3) { x.moveTo(-6, k); x.lineTo(L + 6, k); }
    x.stroke(); x.restore();
    // 縁: 墨 0.5 の通しの線＋紅 0.8 の肥痩の線（途切れ途切れ）
    x.strokeStyle = rgba(P.sumi, 0.85); x.lineWidth = 0.5; x.stroke(sp);
    x.fillStyle = P.beni;
    for (const side of [up, dn]) {
      let i = 0;
      while (i < side.length - 2) {
        const n = 2 + Math.floor(R() * 4), seg = side.slice(i, Math.min(side.length, i + n + 1));
        if (seg.length > 1 && R() < 0.72) brush(x, seg.map((q) => { const [mx, my] = mid(q.t), d = hw * prof(q.t) + q.d * Math.min(1, prof(q.t) * 3), sg = q.side; return [mx + nx * d * sg, my + ny * d * sg]; }), hiso(0.8));
        i += n;
      }
    }
    // 縁に静止した金砂子（またたかない）
    for (let i = 0; i < 16; i++) { const q = (R() < 0.5 ? up : dn)[Math.floor(R() * up.length)] ?? up[0]; const [mx, my] = mid(q.t), d = hw * prof(q.t) + 1.5 + R() * 2.5; x.fillStyle = R() < 0.7 ? P.kinpaku : P.kindei; x.globalAlpha = 0.85; x.fillRect(mx + nx * d * q.side, my + ny * d * q.side, 0.7, 0.7); }
    x.globalAlpha = 1;
  }
  // 縫い目（金泥の千鳥がけ: X を 8px 間隔、0.8px）。段階 2〜4 は西端から一部、段階 5 は縫い留めた傷跡（長さ 180px）
  const seam = SEAM_OF[stage] ?? 0;
  if (seam > 0) {
    const t1 = stage === 5 ? 1 : seam, ext = stage === 5 ? 180 / L : 1;
    const tt = (t: number) => (stage === 5 ? 0.5 + (t - 0.5) * ext : t);
    const half = Math.max(2.6, hw * 0.9 + 1.6);
    x.strokeStyle = rgba(P.sumi, 0.6); x.lineWidth = 0.5;
    const line = () => { x.beginPath(); for (let t = 0.03; t < t1 - 0.01; t += 8 / L) { const [mx, my] = mid(tt(t)), hh = Math.max(2.4, half * prof(tt(t))); const a: [number, number] = [mx - ux * 2.6 - nx * hh, my - uy * 2.6 - ny * hh], b2: [number, number] = [mx + ux * 2.6 + nx * hh, my + uy * 2.6 + ny * hh]; x.moveTo(a[0], a[1]); x.lineTo(b2[0], b2[1]); x.moveTo(mx + ux * 2.6 - nx * hh, my + uy * 2.6 - ny * hh); x.lineTo(mx - ux * 2.6 + nx * hh, my - uy * 2.6 + ny * hh); } };
    line(); x.lineWidth = 1.3; x.stroke(); line(); x.strokeStyle = P.kindei; x.lineWidth = 0.8; x.stroke();
    if (stage === 5) { const [ax, ay] = mid(tt(0.02)), [bx, by] = mid(tt(0.98)); x.strokeStyle = rgba(P.kindei, 0.8); x.lineWidth = 0.6; x.beginPath(); x.moveTo(ax, ay); x.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 - 3, bx, by); x.stroke(); }
  }
  // 芯（地平の渦、直径 12px）: 地は裏の絹、紅 0.6 の渦線 3 巻き、中心に紅の結び玉 3px、周りに金砂子（静止）
  // ST-1 §12.2: k5〜6 で 1.3 倍（直径 16）、k7 で 1.6 倍（直径 20、渦 4 巻き）
  if (stage >= 1 && stage <= 4) drawCore(x, g.coreX, g.coreY, 6 * coreScale, coreScale >= 1.6 ? 4 : 3, 1.5 * coreScale, R, 0);
  riftCache.set(key, { key, b, ox, oy, g, spindle, mid, hw });
  if (riftCache.size > 24) riftCache.delete(riftCache.keys().next().value as string);
  return riftCache.get(key)!;
}
function drawCore(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, turns: number, ball: number, R: () => number, rays: number) {
  x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fillStyle = SILK; x.fill();
  x.strokeStyle = rgba(P.sumi, 0.6); x.lineWidth = 0.4; x.stroke();
  x.strokeStyle = P.beni; x.lineWidth = r > 10 ? 0.7 : 0.6; x.beginPath();
  const n = turns * 28;
  for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * TAU, rr = ball + (r - ball - 0.6) * t; i ? x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.92) : x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.92); }
  x.stroke();
  for (let i = 0; i < rays; i++) { // 近い芯: 四方へ放射する紅の細糸
    const a = i / rays * TAU + R() * 0.4, l0 = r + 1, l1 = r + 10 + R() * 14;
    x.strokeStyle = P.beni; x.lineWidth = 0.5; x.beginPath(); x.moveTo(cx + Math.cos(a) * l0, cy + Math.sin(a) * l0); x.quadraticCurveTo(cx + Math.cos(a + 0.1) * (l0 + l1) / 2, cy + Math.sin(a + 0.1) * (l0 + l1) / 2, cx + Math.cos(a) * l1, cy + Math.sin(a) * l1); x.stroke();
  }
  x.beginPath(); x.arc(cx, cy, ball, 0, TAU); x.fillStyle = P.beni; x.fill(); x.strokeStyle = P.sumi; x.lineWidth = 0.3; x.stroke();
  const nd = rays ? 12 : 7;
  for (let i = 0; i < nd; i++) { const a = R() * TAU, d = r + 1.5 + R() * (rays ? 8 : 3); x.fillStyle = R() < 0.6 ? P.kinpaku : P.kindei; x.globalAlpha = 0.85; x.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.8, 0.8); }
  x.globalAlpha = 1;
}
/** 近い芯（A1_03 頂上の L1 を差し替える 1 枚）: 1 段近い山並み＋直径 40px の芯 */
const nearCache = new Map<string, { b: Baked; core: [number, number] }>();
export function bakeNear(roomId: string, pw: number, ph: number, s: number, coreScale = 1) {
  const key = roomId + ':' + s + (coreScale !== 1 ? ':c' + coreScale : ''); const hit = nearCache.get(key); if (hit) return hit;
  opBake.hit = true;
  const f = 0.2, w = Math.ceil(VIEW_W + Math.max(0, pw - VIEW_W) * f) + 2, h = Math.ceil(VIEW_H + Math.max(0, ph - VIEW_H) * f) + 2;
  const b = bake(w, h, s), x = b.x, R = rng(hashStr(roomId + 'near'));
  const horizon = h * 0.62 - 10, g = riftGeom(pw, ph);
  const mtn = M(P.byakuroku, 0.55), mtn2 = M(P.byakuroku, 0.35);
  const core: [number, number] = [g.coreX - 6, g.coreY + 4];
  // 芯（山の後ろ。遠景の芯と同じ場所に、直径 40px で）
  drawCore(x, core[0], core[1], 20 * coreScale, coreScale >= 1.6 ? 6 : 5, 3 * coreScale, R, 7);
  for (const [col, base, amp, alpha] of [[mtn2, horizon - 30, 40, 0.8], [mtn, horizon - 6, 30, 0.85]] as const) {
    x.globalAlpha = alpha; x.fillStyle = col; x.beginPath(); x.moveTo(-4, h);
    let px = -4; const pts: number[][] = [];
    while (px < w + 80) { const ww = 90 + R() * 120, hg = amp * (0.55 + R() * 0.5); pts.push([px, base], [px + ww * 0.5, base - hg], [px + ww, base]); px += ww * (0.75 + R() * 0.15); }
    x.lineTo(pts[0][0], pts[0][1]);
    for (let i = 0; i + 2 < pts.length; i += 3) x.bezierCurveTo(pts[i][0] + 14, pts[i + 1][1], pts[i + 2][0] - 14, pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]);
    x.lineTo(w + 4, h); x.closePath(); x.fill(); x.globalAlpha = 1;
    x.strokeStyle = rgba(P.usuzumi, 0.4); x.lineWidth = 0.6; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i + 2 < pts.length; i += 3) x.bezierCurveTo(pts[i][0] + 14, pts[i + 1][1], pts[i + 2][0] - 14, pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]);
    x.stroke();
    x.strokeStyle = rgba(P.usuzumi, 0.18); x.lineWidth = 0.5;
    for (let i = 0; i + 2 < pts.length; i += 3) for (let k = 0; k < 4; k++) { const mx = pts[i + 1][0] + (R() - 0.5) * 30, my = base - (base - pts[i + 1][1]) * (0.3 + R() * 0.4); x.beginPath(); x.moveTo(mx, my); x.quadraticCurveTo(mx + 3, my + 3, mx + 2, my + 8); x.stroke(); }
  }
  const out = { b, core };
  nearCache.set(key, out); if (nearCache.size > 6) nearCache.delete(nearCache.keys().next().value as string);
  return out;
}

/** 空の裂け目の層を描く（画面座標。drawBgLayers の L1 の直後に呼ぶ）。cx,cy はカメラ、village は里への大糸の行き先（画面座標） */
/** core（ST-1 §12.2）: 芯の倍率（焼き込みの鍵に入る）と大糸の震え 0..1（中ほどが 0.5px・6Hz で上下。形はカテナリーのまま）。省略で変更前と同じ */
export function drawRift(ctx: CanvasRenderingContext2D, rv: RiftView, roomId: string, pw: number, ph: number, cx: number, cy: number, time: number, s: number, village?: { x: number; y: number }, core?: { scale: number; quiver: number }) {
  const cs = core?.scale ?? 1, qv = core?.quiver ?? 0;
  if (rv.stage <= 0 && rv.near <= 0) return;
  const lx = Math.round(cx * 0.2 * 2) / 2, ly = Math.round(cy * 0.2 * 2) / 2;
  ctx.save(); ctx.translate(-lx, -ly); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (rv.stage > 0) {
    const A = bakeRift(roomId, pw, ph, rv.stage, s, cs), g = A.g;
    const pull = pullAmt(rv.pull);
    const op = Math.max(0, Math.min(1, rv.open));
    if (rv.stage >= 5 || op >= 1) put(ctx, A.b, A.ox + pull, A.oy);
    else {
      // 開く動き: 0.0〜0.4 で紅の縫い目が西→東へ走る、0.4〜0.8 で縫い目から口が開く（焼いた最終形をクリップで見せる）
      const run = Math.min(1, op / 0.4), mouth = Math.max(0, Math.min(1, (op - 0.4) / 0.4));
      if (mouth > 0) {
        ctx.save(); ctx.clip(A.spindle(Math.max(0.05, mouth) * 1.25)); put(ctx, A.b, A.ox + pull, A.oy); ctx.restore();
        // 芯は口と一緒に現れる
        ctx.save(); ctx.globalAlpha = mouth; ctx.beginPath(); ctx.arc(g.coreX, g.coreY, 11 * cs, 0, TAU); ctx.clip(); put(ctx, A.b, A.ox, A.oy); ctx.restore();
      }
      if (mouth < 1) {
        ctx.strokeStyle = P.beni; ctx.lineWidth = 0.8; ctx.setLineDash([2.4, 1.6]);
        ctx.beginPath(); for (let t = 0; t <= run; t += 0.02) { const [mx, my] = A.mid(t); t ? ctx.lineTo(mx, my) : ctx.moveTo(mx, my); } ctx.stroke(); ctx.setLineDash([]);
      }
    }
    // 紅の大糸（裂け目の東端→芯、ゆるいカテナリー＝弛み 3px、波打たせない）。段階 4 は 1px に細る
    if (rv.stage <= 4 && op > 0.6) {
      const k = Math.min(1, (op - 0.6) / 0.2);
      const [ex, ey] = A.mid(0.985), tx = g.coreX - 4.2 * cs, ty = g.coreY - 4.6 * cs;
      const sag = 3 + pull * 1 + (qv > 0 ? Math.sin(time * TAU * 6) * 0.5 * qv : 0); // 制御点が ±1 → 中ほどが ±0.5px
      const ex2 = ex + pull, mx = (ex2 + tx) / 2, my = (ey + ty) / 2 + sag * 2;
      const qx = ex2 + (tx - ex2) * k, qy = ey + (ty - ey) * k;
      ctx.beginPath(); ctx.moveTo(ex2, ey); ctx.quadraticCurveTo(ex2 + (mx - ex2) * k, ey + (my - ey) * k, qx, qy);
      ctx.strokeStyle = P.beni; ctx.lineWidth = rv.stage === 4 ? 1.0 : 1.2; ctx.stroke();
      ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.3; ctx.stroke();
    }
    // ほどく者の影（芯の前に立つ人の形の破れ穴、高さ 20・幅 8）: 片腕を上げて大糸をつかみ、後ろへ引く
    if (rv.shadow > 0 && rv.stage <= 4) drawUnmaker(ctx, g.coreX - 15, g.coreY + 11, Math.min(1, rv.shadow), pull);
    // 里へ向かうもう 1 本（S2 の間だけ。柱の頭から 40px 上で霞に消える。地面へ降ろさない）
    if (village && (rv.village ?? 0) > 0 && rv.stage <= 4) {
      const [sx, sy] = A.mid(0.55), vx = village.x + lx, vy = village.y + ly, k = Math.min(1, rv.village!);
      const ex = sx + (vx - sx) * k, ey = sy + (vy - sy) * k, mx = (sx + ex) / 2, my = (sy + ey) / 2 + 4 * k;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.strokeStyle = P.beni; ctx.lineWidth = 1.2; ctx.stroke(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.3; ctx.stroke();
    }
  }
  if (rv.near > 0) { // 近い芯（L1 を差し替える別の絵へクロスフェード。遠景の芯を覆う）
    const n = bakeNear(roomId, pw, ph, s, cs); ctx.globalAlpha = Math.min(1, rv.near); put(ctx, n.b, 0, 0); ctx.globalAlpha = 1;
  }
  ctx.restore();
  void time;
}
/** 大糸を引く量 0..1（pull の前半 0.1〜0.6 に 2 回の引き） */
function pullAmt(pull: number): number {
  if (pull <= 0.1 || pull >= 0.6) return 0;
  const t = (pull - 0.1) / 0.5; return Math.max(0, Math.sin(t * 2 * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5);
}
/** ほどく者の影（S2 の 1.4〜2.6 秒だけ。ロック中だけの絵なので帯の外でよい） */
export function drawUnmaker(ctx: CanvasRenderingContext2D, x: number, yFeet: number, open: number, pull: number) {
  const shape = () => {
    const p = new Path2D();
    p.moveTo(-1.2, -16.4); p.bezierCurveTo(-2.8, -16.6, -3.0, -20.2, -0.2, -20.2); p.bezierCurveTo(2.4, -20.2, 2.4, -16.6, 0.8, -16.4); // 頭
    p.lineTo(2.4, -15.6); p.lineTo(3.6 + pull * 1.2, -18.6 - pull * 0.6); p.lineTo(5.2 + pull * 3, -22.4); p.lineTo(6.6 + pull * 3, -22.0); p.lineTo(4.6 + pull * 1.4, -16.8); // 上げた腕
    p.lineTo(3.4, -12.6); p.quadraticCurveTo(3.6, -6, 4.6, 0); p.quadraticCurveTo(0, 1.4, -4.6, 0); p.quadraticCurveTo(-3.4, -6, -3.0, -12.6);
    p.lineTo(-2.6, -15.4); p.closePath(); return p;
  };
  ctx.save(); ctx.translate(x, yFeet);
  const sc = 0.15 + 0.85 * open; // 破れが縁から広がる（輪郭の内側が広がる）
  ctx.save(); ctx.translate(0, -10); ctx.scale(sc, 0.6 + 0.4 * open); ctx.translate(0, 10);
  const sh = shape();
  ctx.fillStyle = KURO; ctx.fill(sh);
  ctx.save(); ctx.clip(sh); ctx.strokeStyle = rgba(P.murasaki, 0.5); ctx.lineWidth = 0.5; ctx.beginPath();
  for (let k = -6; k <= 8; k += 2) { ctx.moveTo(k, -24); ctx.lineTo(k, 2); } for (let k = -24; k <= 2; k += 2) { ctx.moveTo(-6, k); ctx.lineTo(8, k); } ctx.stroke(); ctx.restore();
  ctx.strokeStyle = P.beni; ctx.lineWidth = 1; ctx.stroke(sh);
  ctx.restore(); ctx.restore();
}

// ================================================================ 要の柱と要の結び目（§11.5）
const PILLAR = M(P.hiwada, 0.5);
/** 要の柱（ワールド座標。x は柱の中心、yFloor は床）。状態で結び目と撚り糸の端が変わる */
/** thread: pulled の紅の細糸を描くか（ST-2 の里の小窓は縮めた柱に、縮めない細糸を別に引く）。省略時は変更前と同じ */
export function drawKaname(ctx: CanvasRenderingContext2D, x: number, yFloor: number, state: KanameState, u: number, time: number, pullK = 4, thread = true) {
  const top = yFloor - 72, r = 4.5;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 丸柱（背景の帯 L64 前後）。頂は丸めず斜めに切った木口。根元は地面に埋まる（台座の板なし）
  const body = new Path2D();
  body.moveTo(x - r, yFloor + 2); body.lineTo(x - r, top + 1.6); body.lineTo(x + r, top - 1.6); body.lineTo(x + r, yFloor + 2); body.closePath();
  ctx.fillStyle = PILLAR; ctx.fill(body);
  ctx.fillStyle = mix(PILLAR, P.torinoko, 0.3); ctx.beginPath(); ctx.moveTo(x - r, top + 1.6); ctx.lineTo(x + r, top - 1.6); ctx.lineTo(x + r - 1.2, top + 0.4); ctx.lineTo(x - r + 1.2, top + 2.8); ctx.closePath(); ctx.fill(); // 木口
  ctx.fillStyle = P.sumi;
  brush(ctx, [[x - r, yFloor], [x - r, (yFloor + top) / 2], [x - r, top + 1.6]], hiso(0.9));
  brush(ctx, [[x + r, yFloor], [x + r, (yFloor + top) / 2], [x + r, top - 1.6]], hiso(0.8));
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(x - r, top + 1.6); ctx.lineTo(x + r, top - 1.6); ctx.stroke();
  ctx.strokeStyle = rgba(P.usuzumi, 0.8); ctx.lineWidth = 0.4; ctx.beginPath();
  for (const k of [-2.2, 0.4, 2.4]) { ctx.moveTo(x + k, yFloor - 2); ctx.quadraticCurveTo(x + k + 0.6, (yFloor + top) / 2, x + k - 0.2, top + 3 - k * 0.3); }
  ctx.stroke();
  // 柱の上 1/3 に撚り糸の巻き（生成り絹、5 巻き、0.8px の斜線）
  const wy = top + 7;
  ctx.strokeStyle = P.kinu; ctx.lineWidth = 0.8; ctx.beginPath(); for (let i = 0; i < 5; i++) { const yy = wy + i * 2.2; ctx.moveTo(x - r, yy + 1); ctx.lineTo(x + r, yy - 0.6); } ctx.stroke();
  ctx.strokeStyle = rgba(P.sumi, 0.6); ctx.lineWidth = 0.3; ctx.stroke();
  const ky = yFloor - 78;
  if (state === 'tied' || state === 'restored') drawKanameKnot(ctx, x, ky, 24, 'whole', 0, time);
  else if (state === 'pulled') { // ST-1 §12.3: 結び目を東へ 10° 傾け、垂れを東へ 30° 流す（揺れ ±1px）。中心の玉から東の空へ紅の細糸（45° 上向き・まっすぐ）
    ctx.save(); ctx.translate(x, ky); ctx.rotate(10 * Math.PI / 180); drawKanameKnot(ctx, 0, 0, 24, 'whole', 0, time, undefined, 40 * Math.PI / 180) /* 結び目の回転 10° と合わせて垂れは東へ 30° */; ctx.restore();
    if (thread) drawKanamePull(ctx, x, ky, pullK, time);
  } else { // 撚り糸の端 5 本（金泥 0.5）: cut は東へ引かれて斜めに流れる、bare は垂れて 2.4 秒周期で東へなびく
    ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.5;
    for (let i = 0; i < 5; i++) {
      const sx = x + r - 0.5, sy = wy + i * 2.2 - 0.6;
      let ex: number, ey: number, mx: number, my: number;
      if (state === 'cut') { const k = Math.min(1, u * 2 + 0.2), L = (12 + i * 1.5) * k; ex = sx + L * 0.85; ey = sy - L * 0.45 + i * 0.6; mx = (sx + ex) / 2; my = (sy + ey) / 2 + 1.2; }
      else { const sw = 0.5 + 0.5 * Math.sin(time * TAU / 2.4 + i * 0.5), L = 6 + i * 1.2; ex = sx + 2 + sw * 3; ey = sy + L - sw * 1.2; mx = sx + 1.4 + sw; my = sy + L * 0.5; }
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
    }
    ctx.strokeStyle = rgba(P.sumi, 0.5); ctx.lineWidth = 0.25; ctx.stroke();
  }
  ctx.restore();
}
/** ST-1 §12.3: 要の pulled の紅の細糸（結び目の中心→東の空、45° 上向きのまっすぐな線。k4 0.6 / k5〜6 0.9 / k7 1.2px＋震え 0.5px・8Hz）。
 *  長さ 150px（床 240 の柱で y≈12 まで）で、先の 36px を α 3 段で消す（L2 の遠霞に入って消える。グラデーションにしない） */
/*  shape（ST-2 の里の小窓）: 角度（度）と長さを替える。省略時は変更前と同じ 45°・150px */
export function drawKanamePull(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, time: number, shape?: { deg: number; len: number }) {
  const w = k >= 7 ? 1.2 : k >= 5 ? 0.9 : 0.6, a = (shape?.deg ?? 45) * Math.PI / 180, L = shape?.len ?? 150, q = k >= 7 ? Math.sin(time * TAU * 8) * 0.5 : 0;
  const ux = Math.cos(a), uy = -Math.sin(a);
  ctx.save(); ctx.strokeStyle = P.beni; ctx.lineWidth = w; ctx.lineCap = 'butt';
  const seg = (t0: number, t1: number, al: number) => { ctx.globalAlpha = al; ctx.beginPath(); ctx.moveTo(x + ux * L * t0, y + uy * L * t0 + q * t0); ctx.lineTo(x + ux * L * t1, y + uy * L * t1 + q * t1); ctx.stroke(); };
  seg(0.02, 0.76, 1); seg(0.76, 0.84, 0.6); seg(0.84, 0.92, 0.35); seg(0.92, 1, 0.15);
  ctx.restore();
}
/** 要の結び目（直径 24 / 18px の大きな花結び）: 輪 8 つ＋中心の玉＋垂れ 2 本。円光・金砂子のまたたきなし。
 *  flow（ST-1 §12.3 の pulled）: 垂れを東へ流す角度（rad）。揺れは ±1px に減らす（張られている）。省略時は変更前と同じ */
export function drawKanameKnot(ctx: CanvasRenderingContext2D, x: number, y: number, size: 18 | 24, state: KnotState, u: number, time: number, to?: { x: number; y: number }, flow?: number) {
  const k = size / 24;
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const sw = Math.sin(time * TAU / 2.4) * (flow !== undefined ? 1 : 2);
  const loops = state === 'unravel' ? Math.max(0, 8 - Math.floor(Math.min(1, u / 0.7) * 8.99)) : 8;
  // 垂れ 2 本（長さ 14px、風に 2.4 秒周期で ±2px）
  if (state !== 'unravel' || u < 0.5) {
    for (const sg of [-1, 1]) {
      const fl = flow ?? 0, p0x = sg * 1.4 * k, p0y = 3 * k, ex = (sg * 2.6 + sw + Math.sin(fl) * 14) * k, ey = (3 + 14 * Math.cos(fl)) * k;
      ctx.strokeStyle = P.sumi; ctx.lineWidth = 2.2 * k; ctx.beginPath(); ctx.moveTo(p0x, p0y); ctx.quadraticCurveTo(sg * 2.4 * k + sw * 0.4 * k + Math.sin(flow ?? 0) * 4 * k, 10 * k, ex, ey); ctx.stroke();
      ctx.strokeStyle = P.kindei; ctx.lineWidth = 1.2 * k; ctx.stroke();
      ctx.fillStyle = P.kindei; ctx.beginPath(); ctx.ellipse(ex, ey + 0.6 * k, 1.1 * k, 1.6 * k, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke(); // 房
    }
  }
  // 輪 8 つ（外へ向いた涙形。輪の内側の影は代赭寄りの金泥）
  const shade = mix(P.kindei, P.taisha, 0.3);
  const order = [0, 4, 2, 6, 1, 5, 3, 7];
  for (let j = 0; j < 8; j++) {
    const i = order[j];
    if (j >= loops) continue;
    const gnawCut = state === 'gnawed' && (i === 1 || i === 2);
    const a = i / 8 * TAU - Math.PI / 2 + (i % 2 ? 0 : 0.0), L = (i % 2 ? 9.8 : 11.3) * k, W = (i % 2 ? 3.4 : 3.9) * k;
    ctx.save(); ctx.rotate(a);
    const loop = new Path2D(); loop.moveTo(1.6 * k, -1.4 * k); loop.bezierCurveTo(L * 0.55, -W * 1.3, L * 1.05, -W, L, 0); loop.bezierCurveTo(L * 1.05, W, L * 0.55, W * 1.3, 1.6 * k, 1.4 * k); loop.closePath();
    if (gnawCut) { // 切れた輪: 糸が垂れる（巣の奥）
      ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.6 * k; ctx.beginPath(); ctx.moveTo(1.6 * k, -1.2 * k); ctx.bezierCurveTo(L * 0.5, -W * 1.2, L * 0.8, -W * 0.8, L * 0.7, -W * 0.2); ctx.stroke(); ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.8 * k; ctx.stroke();
      ctx.restore();
      const ax = Math.cos(a) * L * 0.6, ay = Math.sin(a) * L * 0.6;
      ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(ax + 1, ay + 4 * k, ax + 0.4, ay + 8 * k + i); ctx.stroke();
      continue;
    }
    ctx.fillStyle = P.kindei; ctx.fill(loop);
    const inner = new Path2D(); inner.moveTo(3 * k, -0.6 * k); inner.bezierCurveTo(L * 0.55, -W * 0.6, L * 0.85, -W * 0.45, L * 0.8, 0); inner.bezierCurveTo(L * 0.85, W * 0.45, L * 0.55, W * 0.6, 3 * k, 0.6 * k); inner.closePath();
    ctx.fillStyle = shade; ctx.fill(inner);
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.0; ctx.stroke(loop);
    ctx.strokeStyle = rgba(P.sumi, 0.6); ctx.lineWidth = 0.4; ctx.stroke(inner);
    // 輪の上側に金箔の 1px の光（静止）
    if (Math.sin(a) < 0.2) { ctx.strokeStyle = P.kinpaku; ctx.lineWidth = 0.9 * Math.max(0.8, k); ctx.beginPath(); ctx.moveTo(L * 0.35, -W * 0.95); ctx.quadraticCurveTo(L * 0.7, -W * 1.05, L * 0.9, -W * 0.55); ctx.stroke(); }
    ctx.restore();
  }
  // 中心の玉結び 5px
  if (state !== 'unravel' || u < 0.85) {
    ctx.beginPath(); ctx.arc(0, 0, 2.5 * k, 0, TAU); ctx.fillStyle = P.kindei; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.0; ctx.stroke();
    ctx.strokeStyle = rgba(P.sumi, 0.7); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.arc(0, 0, 1.3 * k, 0.4, 3.6); ctx.stroke();
  }
  ctx.restore();
  // ほどける（S10）: 金泥 0.8px の糸 5 本が A01 の出現位置へ流れる（破線の進みで描き進める。金砂子を撒かない）
  if (state === 'unravel') {
    const T = to ?? { x: x - 60, y: y + 20 };
    ctx.save(); ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.8; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU, sx = x + Math.cos(a) * 8 * k, sy = y + Math.sin(a) * 8 * k;
      const mx = (sx + T.x) / 2 + Math.cos(a + 1) * 14, my = Math.min(sy, T.y) - 12 - i * 3;
      const len = Math.hypot(T.x - sx, T.y - sy) * 1.25, prog = Math.min(1, u / 0.9);
      ctx.setLineDash([len * prog, len + 4]); ctx.lineDashOffset = 0;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(mx, my, T.x, T.y); ctx.stroke();
    }
    ctx.setLineDash([]); ctx.restore();
  }
}

// ================================================================ S0 の予兆（§11.9）
/** 糸くず: 天井から墨の短い払い（3〜5px）5 本が 1.5 秒かけて落ちる（左右に 2px ゆれる）。床で消える。u は 0..1 */
export function drawOmenThreads(ctx: CanvasRenderingContext2D, x0: number, x1: number, yCeil: number, yFloor: number, u: number) {
  if (u <= 0 || u >= 1) return;
  const R = rng(hashStr('omen-threads'));
  ctx.save(); ctx.fillStyle = P.sumi;
  for (let i = 0; i < 5; i++) {
    const px = x0 + (x1 - x0) * (0.12 + 0.76 * R()), delay = R() * 0.25, L = 3 + R() * 2, ph = R() * TAU;
    const t = Math.max(0, Math.min(1, (u - delay) / (1 - delay))); if (t <= 0 || t >= 1) continue;
    const yy = yCeil + (yFloor - yCeil) * t * t * 0.6 + (yFloor - yCeil) * t * 0.4, xx = px + Math.sin(t * TAU * 1.5 + ph) * 2;
    const a = Math.sin(t * TAU * 1.5 + ph) * 0.7;
    ctx.globalAlpha = t > 0.92 ? (1 - t) / 0.08 : 1;
    brush(ctx, [[xx, yy], [xx + Math.sin(a) * L * 0.5, yy + Math.cos(a) * L * 0.5], [xx + Math.sin(a + 0.4) * L, yy + Math.cos(a + 0.4) * L]], (q) => 0.9 * (1 - q) + 0.15);
  }
  ctx.restore();
}
/** 予兆の窓の紅と灯籠の振れ。omen は 1.5 秒の進み 0..1
 *  opening-2（opening-1 §3 S0「窓が光る絵として分かりにくい」）: 0.3 秒の三角だけでは見落とされるので、
 *  0.3 秒の閃き（α0.55）→ 0.45〜0.65 秒にもう一度（α0.4）→ 1.5 秒まで α0.2 から消えていく残り火、の 3 段に。
 *  灯籠は ±0.12 → ±0.2rad（2 往復は同じ） */
export function omenWindowAlpha(omen: number): number {
  const t = omen * 1.5;
  if (t <= 0 || t >= 1.5) return 0;
  if (t < 0.3) return 0.55 * (1 - Math.abs(t / 0.15 - 1));
  if (t >= 0.45 && t < 0.65) return Math.max(0.2, 0.4 * (1 - Math.abs((t - 0.45) / 0.1 - 1)));
  return t < 0.45 ? 0.2 * Math.min(1, (t - 0.3) / 0.1) : 0.2 * (1.5 - t) / 0.85;
}
export function omenLanternAngle(omen: number): number { const t = omen * 1.5; return t <= 0 || t >= 1.2 ? 0 : 0.2 * Math.exp(-t * 1.6) * Math.sin(t / 1.2 * 2 * TAU); }

// ================================================================ AD 確認・エンディングの一段で使う A1_02 の構図（S2 の②と同じ）
/** 推奨の置き場所（§11.5・§11.6。部屋データには足さない）: 要の柱 x≈46.5 タイル、干し布 x48〜58、カメラは右画面（cx=480） */
export const OP_DEMO = { room: 'A1_02', camX: 480, camY: 0, floor: 240, kanameX: 46.5 * 16, laundry: { x: 48.5, y: 14, w: 9, h: 3.5 }, laundry2: { x: 28, y: 14, w: 5, h: 3.5 } };
