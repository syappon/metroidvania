// 導入演出の人物（ART_BIBLE §11.1・§11.2）: ヨリ（長老の老人形）と端切れ衆（里の住人・群衆）
// 描画だけ。状態は引数で受け取り、書き換えない。Math.random は使わない（揺れは time と種から）
import { AREA_ART, P, atL, hashStr, mix, rgba, rng } from './core';

export type YoriPose = 'idle' | 'hurry' | 'point' | 'lookUp' | 'talk' | 'flinch';
export type FolkKind = 'hoshite' | 'mihari' | 'itoguruma' | 'monban';   // 干し手・見張り・糸車番・門番
export type FolkAct = 'idle' | 'talk' | 'huddle' | 'cower' | 'wave' | 'flinch' | 'hang';
export const YORI_POSES: YoriPose[] = ['idle', 'hurry', 'point', 'lookUp', 'talk', 'flinch'];
export const FOLK_KINDS: FolkKind[] = ['hoshite', 'mihari', 'itoguruma', 'monban'];
export const FOLK_ACTS: FolkAct[] = ['idle', 'talk', 'huddle', 'cower', 'wave', 'flinch', 'hang'];

/** 足元から頭頂までの高さ（短冊・「↑」の置き場所の計算用）。ヨリは糸巻きの上端（背を丸めた立ち姿の実高） */
export function headTop(who: 'yori' | FolkKind | 'crowd'): number { return who === 'yori' ? 31 : 17; }

const BG = AREA_ART.A1.bg;
const TAU = Math.PI * 2;
const LW = 1, LW_IN = 0.5;
type V = [number, number];

// ================================================================ ヨリ（§11.1）
interface YP {
  st: number;      // 背の丸み（上体の曲げ。頭頂で st rad）
  lean: number;    // 体全体の前傾（足元を支点）
  breath: number;  // 上体の上下（px、上ほど効く）
  headA: number;   // 頭（顔＋糸巻き）の傾き（+ で前へ）
  headDy: number;  // 頭の上下（+ で下がる）
  hem: number;     // 裾の後ろへの跳ね（px）
  hair: number;    // 白髪の垂れの流れ（0 = 真下、1 = 水平に後ろへ）
  hairSw: number;  // 白髪の揺れ（px）
  arm: 'staff' | 'point' | 'cover';
  staff: number;   // 杖の先の前後（px）
  mouth: number;   // 口の線の開き（0.5〜1.2）
}
function yoriPose(pose: YoriPose, u: number, time: number): YP {
  const idleB = Math.sin(time * TAU / 2.0);
  const p: YP = { st: 0.42, lean: 0, breath: idleB * 0.5, headA: 0.08, headDy: 0, hem: 0, hair: 0.08, hairSw: Math.sin(time * TAU / 2.0 + 0.8) * 1, arm: 'staff', staff: 0, mouth: 0.5 };
  switch (pose) {
    case 'hurry': {
      const ph = (time / 0.5) % 1, s = Math.sin(ph * TAU);
      p.lean = 0.26; p.st = 0.26; p.breath = -Math.abs(s) * 0.6; p.hem = 4 * (0.6 + 0.4 * Math.abs(s)); p.hair = 0.92; p.hairSw = s * 0.6; p.staff = 3 + s * 2; p.headA = -0.05;
      break;
    }
    case 'point': p.arm = 'point'; p.headA = 0.02; break;
    case 'lookUp': p.st = 0.3; p.headA = -0.3; p.hair = 0.02; break;
    case 'talk': p.mouth = 0.5 + 0.7 * (0.5 + 0.5 * Math.sin(time * TAU * 5)); p.headDy = 0.5 * (0.5 + 0.5 * Math.sin(time * TAU * 1.6)); break;
    case 'flinch': { const k = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI); p.headDy = 1.5 * k + 0.6; p.arm = 'cover'; p.st = 0.5; p.breath = 0; break; }
    default: break;
  }
  return p;
}
const Y0 = -12, YH = 19; // 曲げの支点（腰）と上体の長さ
/** 上体を前へ曲げる写像（腰から上ほど大きく回す＝背の丸みが 1 本の弧になる） */
function bender(p: YP) {
  return (x: number, y: number): V => {
    if (y >= Y0) return [x, y];
    const t = Math.min(1.25, (Y0 - y) / YH), a = p.st * t, dy = -p.breath * t;
    const rx = x + 1, ry = y - Y0 + dy, c = Math.cos(a), s = Math.sin(a);
    return [rx * c - ry * s - 1, rx * s + ry * c + Y0];
  };
}
function pathOf(ctx: CanvasRenderingContext2D, B: (x: number, y: number) => V, pts: number[][], close = true) {
  ctx.beginPath();
  pts.forEach((q, i) => { const [x, y] = B(q[0], q[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  if (close) ctx.closePath();
}
/** なめらかな折れ線（点を細かく取って曲げてから結ぶ） */
function curve(a: V, c: V, b: V, n = 6): number[][] {
  const o: number[][] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, v = 1 - t; o.push([v * v * a[0] + 2 * v * t * c[0] + t * t * b[0], v * v * a[1] + 2 * v * t * c[1] + t * t * b[1]]); }
  return o;
}

/** ヨリを描く（ワールド座標。足元中央 (x, yFeet)、facing で向き） */
export function drawYori(ctx: CanvasRenderingContext2D, x: number, yFeet: number, pose: YoriPose, u: number, facing: 1 | -1, time: number) {
  const p = yoriPose(pose, u, time), B = bender(p);
  ctx.save();
  ctx.translate(x, yFeet); ctx.scale(facing, 1); ctx.rotate(p.lean);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const robe = P.hiwada, kasane = P.torinoko;
  // ---- 杖（後ろの手に持つ point 以外は前で両手）: 檜皮 1.2px の曲がった杖、頭に小さな糸枠
  const staffBase: V = p.arm === 'point' ? [-6, 0] : [8 + p.staff, 0];
  const staffTop: V = p.arm === 'point' ? B(-5.5, -17) : B(6.2, -16.5);
  const drawStaff = () => {
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 2.0;
    const mid: V = [(staffBase[0] + staffTop[0]) / 2 + 1.2, (staffBase[1] + staffTop[1]) / 2];
    ctx.beginPath(); ctx.moveTo(staffBase[0], staffBase[1]); ctx.quadraticCurveTo(mid[0], mid[1], staffTop[0], staffTop[1]); ctx.stroke();
    ctx.strokeStyle = P.hiwada; ctx.lineWidth = 1.0; ctx.stroke();
    // 糸枠（4×4、四角い枠に薄墨の糸）
    ctx.save(); ctx.translate(staffTop[0], staffTop[1] - 2.6); ctx.rotate(0.1);
    ctx.fillStyle = P.kinu; ctx.fillRect(-1.6, -1.6, 3.2, 3.2);
    ctx.strokeStyle = P.usuzumi; ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = -1; k <= 1; k += 0.8) { ctx.moveTo(-1.6, k); ctx.lineTo(1.6, k); } ctx.stroke();
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.strokeRect(-2, -2, 4, 4);
    ctx.restore();
  };
  if (p.arm === 'point') drawStaff();
  // ---- 白髪の垂れ（糸巻きの端から背中へ 4〜5 本、銀泥 0.6px）
  const head: V = B(1.6, -22.0);
  const hA = p.st * 0.6 + p.headA;
  const toW = (lx: number, ly: number): V => { const c = Math.cos(hA), s = Math.sin(hA); return [head[0] + lx * c - ly * s, head[1] + p.headDy + lx * s + ly * c]; };
  {
    const root = toW(-4.4, -5.6);
    ctx.strokeStyle = P.gindei; ctx.lineWidth = 0.6;
    for (let k = 0; k < 5; k++) {
      const L = 11 + k * 1.4, fl = p.hair, sw = p.hairSw * (0.4 + k * 0.15);
      const ex = root[0] - 1 - L * (0.25 + 0.75 * fl) - k * 0.4, ey = root[1] + L * (1 - fl * 0.85) + k * 0.3;
      ctx.beginPath(); ctx.moveTo(root[0] + k * 0.25, root[1] + k * 0.5);
      ctx.quadraticCurveTo(root[0] - 3 - k * 0.5 + sw * 0.5, root[1] + L * 0.45 * (1 - fl * 0.6), ex + sw, ey);
      ctx.stroke();
    }
  }
  // ---- 後ろの袖
  pathOf(ctx, B, [[-3.6, -18.6], ...curve([-6.2, -17], [-8.6, -12], [-7.6, -8]), [-4.6, -8.4], [-3.0, -13]]);
  ctx.fillStyle = robe; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = LW; ctx.stroke();
  // ---- 袿（表着）: 背の丸みは 1 本の大きな弧、裾は後ろへ引きずる
  const hem = p.hem, back = -8.2 - hem;
  const robePts = [
    [-2.6, -20.2], [2.4, -20.0],
    ...curve([3.6, -18.4], [4.4, -9], [5.6, -0.4]),
    [2, 0.2], [-3, 0.2], [back + 1.2, 0.4], [back - 1.6, 0.6 - hem * 0.25],
    ...curve([back + 0.4, -1.2], [-7.2, -6], [-6.6, -12]),
    ...curve([-6.4, -14], [-5.6, -18.4], [-2.6, -20.2]),
  ];
  pathOf(ctx, B, robePts);
  ctx.fillStyle = robe; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = LW; ctx.stroke();
  // 衣のひだ（薄墨 0.5）
  ctx.strokeStyle = rgba(P.gofun, 0.35); ctx.lineWidth = LW_IN;
  pathOf(ctx, B, curve([0.6, -16], [0.2, -8], [-0.6, -0.8]), false); ctx.stroke();
  pathOf(ctx, B, curve([-3.6, -12], [-4.6, -6], [-5.4, -0.6]), false); ctx.stroke();
  // 襲の色目（鳥の子 1.5px）: 衿・裾
  ctx.strokeStyle = kasane; ctx.lineWidth = 1.5;
  pathOf(ctx, B, [[-1.8, -19.6], [0.8, -16.6], [2.6, -19.6]], false); ctx.stroke();
  pathOf(ctx, B, [[5.0, -1.2], [2, -0.8], [-3, -0.8], [back + 0.8, -0.4]], false); ctx.stroke();
  // 帯（生成り絹の細い帯）
  ctx.strokeStyle = P.kinu; ctx.lineWidth = 1.2;
  pathOf(ctx, B, [[-6.4, -11.2], [-1, -11.6], [4.2, -11.4]], false); ctx.stroke();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.4; pathOf(ctx, B, [[-6.4, -10.5], [-1, -10.9], [4.2, -10.7]], false); ctx.stroke();
  // ---- 頭: 顔（鳥の子 7×6）と糸巻き（幅 10・高さ 7）
  ctx.save(); ctx.translate(head[0], head[1] + p.headDy); ctx.rotate(hA);
  // 顔
  ctx.beginPath();
  ctx.moveTo(0.4, -2.6); ctx.bezierCurveTo(2.8, -2.6, 3.8, -0.8, 3.6, 1.2); ctx.bezierCurveTo(3.4, 3.0, 1.8, 3.6, 0.2, 3.5);
  ctx.bezierCurveTo(-1.8, 3.4, -3.2, 2.4, -3.2, 0.4); ctx.bezierCurveTo(-3.2, -1.6, -1.8, -2.6, 0.4, -2.6); ctx.closePath();
  ctx.fillStyle = P.torinoko; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = LW; ctx.stroke();
  if (p.arm !== 'cover') {
    // 引目鉤鼻（墨）＋額と目尻の皺（薄墨 0.4）＋口（薄墨の短い線）
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(1.0, 0.4); ctx.quadraticCurveTo(1.9, 0.75, 2.8, 0.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1.6, 0.5); ctx.quadraticCurveTo(-0.9, 0.8, -0.2, 0.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2.3, 1.1); ctx.lineTo(2.8, 1.8); ctx.lineTo(2.3, 2.0); ctx.stroke();
    ctx.strokeStyle = P.usuzumi; ctx.lineWidth = 0.4;
    ctx.beginPath(); ctx.moveTo(-0.6, -1.4); ctx.quadraticCurveTo(0.6, -1.7, 1.8, -1.4); ctx.moveTo(3.0, 0.1); ctx.lineTo(3.5, -0.4); ctx.stroke();
    ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(1.0, 2.7 - p.mouth * 0.3); ctx.lineTo(2.0, 2.6 - p.mouth * 0.3);
    if (p.mouth > 0.6) { ctx.moveTo(1.1, 2.7 + (p.mouth - 0.5) * 0.6); ctx.lineTo(1.9, 2.6 + (p.mouth - 0.5) * 0.6); }
    ctx.stroke();
  }
  // 糸巻き: 軸と鍔は檜皮（金泥にしない）、巻かれた糸は銀泥＝白髪、巻き目に薄墨 0.5 の横線
  ctx.save(); ctx.translate(-0.4, -5.7);
  ctx.fillStyle = P.hiwada; ctx.fillRect(-0.8, -3.8, 1.6, 7.4);
  ctx.beginPath(); ctx.moveTo(-4.0, -2.0); ctx.quadraticCurveTo(0, -2.6, 4.0, -2.0); ctx.lineTo(4.0, 2.0); ctx.quadraticCurveTo(0, 2.6, -4.0, 2.0); ctx.closePath();
  ctx.fillStyle = P.gindei; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.strokeStyle = P.usuzumi; ctx.lineWidth = 0.5;
  for (let k = -1.0; k <= 1.1; k += 1.0) { ctx.beginPath(); ctx.moveTo(-3.6, k); ctx.quadraticCurveTo(0, k + 0.5, 3.6, k - 0.2); ctx.stroke(); }
  for (const yy of [-3.2, 2.0]) { ctx.beginPath(); ctx.rect(-5, yy, 10, 1.2); ctx.fillStyle = P.hiwada; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.stroke(); }
  ctx.restore();
  ctx.restore();
  // ---- 前の袖と手
  if (p.arm === 'point') {
    // 前の袖を進行方向へ 25° 上向きに伸ばし、袖口（鳥の子）が垂れる
    const sh = B(2.2, -18.4); const a = -0.44;
    ctx.save(); ctx.translate(sh[0], sh[1]); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(-0.8, -1.6); ctx.lineTo(8.6, -1.4); ctx.quadraticCurveTo(10.2, 1.6, 9.0, 4.6); ctx.quadraticCurveTo(6.6, 6.8, 4.8, 3.4); ctx.quadraticCurveTo(2, 2.6, -0.6, 2.4); ctx.closePath();
    ctx.fillStyle = robe; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = LW; ctx.stroke();
    ctx.strokeStyle = kasane; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(8.6, -0.6); ctx.quadraticCurveTo(9.6, 1.8, 8.4, 4.2); ctx.stroke();
    ctx.fillStyle = P.torinoko; ctx.beginPath(); ctx.ellipse(11.0, -0.8, 1.4, 0.9, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12.2, -1.0); ctx.lineTo(13.4, -1.2); ctx.stroke();
    ctx.restore();
  } else if (p.arm === 'cover') {
    // 袖で顔を覆う
    const sh = B(2.2, -18.4);
    ctx.save(); ctx.translate(sh[0], sh[1]); ctx.rotate(-1.15);
    ctx.beginPath(); ctx.moveTo(-0.8, -1.6); ctx.lineTo(7.4, -2.6); ctx.quadraticCurveTo(9.6, 1.2, 8.2, 5.0); ctx.quadraticCurveTo(4.6, 5.8, 3.2, 2.6); ctx.lineTo(-0.6, 2.4); ctx.closePath();
    ctx.fillStyle = robe; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = LW; ctx.stroke();
    ctx.strokeStyle = kasane; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(7.6, -1.6); ctx.quadraticCurveTo(8.8, 1.4, 7.6, 4.2); ctx.stroke();
    ctx.restore();
  } else {
    // 杖に両手を重ねる
    pathOf(ctx, B, [[1.2, -19], ...curve([4.2, -18.4], [7.2, -16], [7.2, -12.8]), [4.2, -11.6], [1.6, -14]]);
    ctx.fillStyle = robe; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = LW; ctx.stroke();
    ctx.strokeStyle = kasane; ctx.lineWidth = 1.5; pathOf(ctx, B, [[7.0, -13.2], [5.6, -12.4], [4.4, -12.0]], false); ctx.stroke();
  }
  if (p.arm !== 'point') drawStaff();
  if (p.arm === 'staff') { // 手（鳥の子の小さな塊、杖の頭の下）
    const h = [staffTop[0] - 0.2, staffTop[1] + 2.2];
    ctx.fillStyle = P.torinoko; ctx.beginPath(); ctx.ellipse(h[0], h[1], 1.4, 1.1, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.stroke();
  }
  ctx.restore();
}

// ================================================================ 端切れ衆（§11.2）
const FOLK_DARK: Record<FolkKind, string> = { hoshite: P.taisha, mihari: P.hiwada, itoguruma: atL(P.ai, 35), monban: P.odo };
interface FP { lean: number; dy: number; nod: number; shrink: number; armF: number; armB: number; hands: 'down' | 'head' | 'up' | 'wave' | 'clutch' }
function folkPose(act: FolkAct, time: number, seed: number, hos = false): FP {
  const ph = (seed % 97) / 97 * TAU;
  const p: FP = { lean: 0, dy: Math.sin(time * TAU / 2.2 + ph) * 0.5, nod: 0, shrink: 0, armF: 0.25, armB: -0.2, hands: 'down' };
  switch (act) {
    case 'talk': p.nod = 0.5 * (0.5 + 0.5 * Math.sin(time * TAU * 1.8 + ph)); break;
    case 'huddle': p.lean = 0.17 + Math.sin(time * TAU / 1.8) * 0.05; p.dy = Math.sin(time * TAU / 1.8) * 0.4; p.armF = 0.6; break;
    // 干し手（名のある住人）のおびえ: 縮まずに立ったまま、布を胸に抱いて身を引く（opening-2: 小さな獣に見えないように。両手を頭へ上げるのは群衆だけ）
    case 'cower': if (hos) { p.lean = -0.1; p.dy = Math.sin(time * TAU * 10 + ph) * 0.3; p.hands = 'clutch'; break; }
      p.shrink = 2; p.dy = Math.sin(time * TAU * 10 + ph) * 0.3; p.hands = 'head'; break;
    case 'wave': p.hands = 'wave'; p.armF = -2.2 + Math.sin(time * TAU * 1.5) * 0.35; break;
    case 'flinch': p.shrink = 1.2; p.lean = -0.18; p.hands = 'head'; break;
    case 'hang': p.hands = 'up'; p.armF = -2.6; p.armB = -2.4; break;
    default: break;
  }
  return p;
}
interface FolkOpt { mark: boolean; fade: number; bodyOnly?: boolean }
function folkBody(ctx: CanvasRenderingContext2D, kind: FolkKind, act: FolkAct, time: number, seed: number, o: FolkOpt) {
  // 干し手（名のある住人。群衆＝mark なしは含まない）は人の立ち姿として読ませる（opening-2）:
  // 姉さん被りの手拭い（頭の包みの結び端＝耳に見える形を出さない）、衿、裾の下の足、胴を 1.1px 長く（高さ 17.5〜18px: §11.2 の 17±1）
  const hos = kind === 'hoshite' && o.mark;
  const p = folkPose(act, time, seed, hos), R = rng(seed * 7 + 3);
  const f = (c: string) => (o.fade > 0 ? mix(c, BG, o.fade) : c);
  const dark = f(FOLK_DARK[kind]);
  const ink = o.fade > 0 ? mix(P.sumi, BG, o.fade * 0.6) : P.sumi;
  ctx.save(); ctx.rotate(p.lean);
  const top = (hos ? -10.3 : -9.2) + p.shrink, hemY = hos ? -1.6 : 0;
  const bodyPts: V[] = [[-3.2, top], [3.0, top], [4.6, hemY - 0.2], [-5.0, hemY - 0.2]];
  // 後ろの腕
  const arm = (front: boolean, a: number) => {
    ctx.save(); ctx.translate(front ? 2.2 : -2.4, top + 1.6 + p.dy * 0.5); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(-1.2, -0.6); ctx.lineTo(1.4, -0.6); ctx.lineTo(1.6, 5.2); ctx.lineTo(-1.0, 5.4); ctx.closePath();
    ctx.fillStyle = f(front ? P.torinoko : P.kinu); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = f(P.torinoko); ctx.beginPath(); ctx.arc(0.3, 5.8, 0.9, 0, TAU); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.4; ctx.stroke();
    if (front && kind === 'hoshite' && o.mark && p.hands === 'down') { // 干し手: 腕に掛けた布（白緑を地へ寄せた色、垂れ 6px）
      ctx.beginPath(); ctx.moveTo(-1.6, 2.4); ctx.lineTo(2.4, 2.0); ctx.lineTo(3.0, 8.2); ctx.lineTo(1.0, 7.0); ctx.lineTo(-0.8, 8.4); ctx.closePath();
      ctx.fillStyle = f(mix(P.byakuroku, BG, 0.25)); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.6; ctx.stroke();
    }
    ctx.restore();
  };
  const handsHead = p.hands === 'head', clutch = p.hands === 'clutch';
  if (hos) { // 足（裾の下に墨の脚 2 本と草履）: 立っている人の形
    ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(-1.9, hemY - 0.4); ctx.lineTo(-2.0, -0.5); ctx.moveTo(1.5, hemY - 0.4); ctx.lineTo(1.7, -0.5); ctx.stroke();
    ctx.lineCap = 'round'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(-3.0, -0.4); ctx.lineTo(-0.9, -0.4); ctx.moveTo(1.0, -0.4); ctx.lineTo(3.1, -0.4); ctx.stroke();
  }
  if (!handsHead && !clutch) arm(false, p.hands === 'up' ? p.armB : p.armB);
  // 胴: 継ぎはぎ 3〜4 枚（生成り絹と鳥の子の多角形を交互）＋暗い当て布 1 枚（胴の 20〜30%）
  ctx.save();
  ctx.beginPath(); bodyPts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1] + (i < 2 ? p.dy * 0.5 : 0)) : ctx.moveTo(q[0], q[1] + p.dy * 0.5))); ctx.closePath();
  const bodyPath = new Path2D(); bodyPts.forEach((q, i) => (i ? bodyPath.lineTo(q[0], q[1] + (i < 2 ? p.dy * 0.5 : 0)) : bodyPath.moveTo(q[0], q[1] + p.dy * 0.5))); bodyPath.closePath();
  ctx.clip(bodyPath);
  const ty = top + p.dy * 0.5, H = hemY - ty;
  const sx = -0.6 + R() * 1.2, sy = ty + H * (0.42 + R() * 0.12);
  const patches: { pts: V[]; c: string }[] = [
    { pts: [[-6, ty - 1], [sx, ty - 1], [sx - 0.6, sy], [-6, sy + 0.8]], c: P.kinu },
    { pts: [[sx, ty - 1], [6, ty - 1], [6, sy - 0.8], [sx - 0.6, sy]], c: P.torinoko },
    { pts: [[-6, sy + 0.8], [sx - 0.6, sy], [sx + 0.4, hemY + 1], [-6, hemY + 1]], c: P.torinoko },
    { pts: [[sx - 0.6, sy], [6, sy - 0.8], [6, hemY + 1], [sx + 0.4, hemY + 1]], c: P.kinu },
  ];
  for (const pa of patches) { ctx.beginPath(); pa.pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fillStyle = f(pa.c); ctx.fill(); }
  // 当て布（暗い色）: 糸車番は前掛け（藍を L35 へ）、ほかは当て布
  if (kind === 'itoguruma' && o.mark) {
    ctx.beginPath(); ctx.moveTo(0.6, ty + H * 0.36); ctx.lineTo(4.8, ty + H * 0.36); ctx.lineTo(5.2, hemY + 1); ctx.lineTo(0.2, hemY + 1); ctx.closePath();
  } else {
    const px = (R() < 0.5 ? -3.0 : -1.2), py = ty + H * (0.18 + R() * 0.3);
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 4.6, py + 0.4); ctx.lineTo(px + 4.2, py + 4.6); ctx.lineTo(px - 0.2, py + 4.2); ctx.closePath();
  }
  ctx.fillStyle = dark; ctx.fill();
  ctx.strokeStyle = rgba(P.usuzumi, 0.9); ctx.lineWidth = 0.5; ctx.setLineDash([1, 1]); ctx.stroke();
  // 継ぎ目の縫い目（薄墨 0.5 の破線）
  ctx.beginPath(); ctx.moveTo(sx, ty); ctx.lineTo(sx - 0.6, sy); ctx.lineTo(sx + 0.4, hemY); ctx.moveTo(-6, sy + 0.8); ctx.lineTo(sx - 0.6, sy); ctx.lineTo(6, sy - 0.8); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  ctx.strokeStyle = ink; ctx.lineWidth = LW; ctx.stroke(bodyPath);
  if (hos) { // 衿（着物の重ね: 着物を着た人と読ませる）
    const ny = top + p.dy * 0.5;
    ctx.strokeStyle = dark; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-2.2, ny + 0.5); ctx.lineTo(0.9, ny + 3.6); ctx.moveTo(2.3, ny + 0.5); ctx.lineTo(0.3, ny + 2.6); ctx.stroke();
  }
  // 頭: 端切れを丸めて結んだ包み（結び目の端が 2 本、耳のように左右へ）
  const hy = top - (hos ? 3.3 : 3.6) + p.dy * 0.5 + p.nod;
  ctx.fillStyle = f(P.torinoko); ctx.strokeStyle = ink; ctx.lineWidth = 0.8;
  if (!hos) for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sgn * 2.6, hy - 2.6); ctx.quadraticCurveTo(sgn * 4.6, hy - 4.8, sgn * 4.4, hy - 3.0); ctx.quadraticCurveTo(sgn * 4.0, hy - 1.8, sgn * 2.8, hy - 1.6); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.beginPath(); if (hos) ctx.ellipse(0.4, hy, 3.2, 3.2, 0, 0, TAU); else ctx.ellipse(0.2, hy, 3.6, 3.3, 0, 0, TAU);
  ctx.fillStyle = f(P.torinoko); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = LW; ctx.stroke();
  if (hos) { // 姉さん被りの手拭い（代赭）: 額から頭頂を覆い、端を後ろへ 1 枚垂らす（左右対称の耳にしない）
    ctx.beginPath(); ctx.moveTo(3.7, hy - 1.4);
    ctx.quadraticCurveTo(3.2, hy - 4.3, 0.2, hy - 3.9); ctx.quadraticCurveTo(-3.4, hy - 3.6, -3.5, hy - 0.2);
    ctx.lineTo(-5.4, hy + 3.4); ctx.lineTo(-3.4, hy + 2.8); ctx.lineTo(-2.2, hy + 0.4);
    ctx.quadraticCurveTo(0.6, hy - 2.6, 3.7, hy - 1.4); ctx.closePath();
    ctx.fillStyle = dark; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.strokeStyle = rgba(P.torinoko, 0.7); ctx.lineWidth = 0.5; // 手拭いの縁の線（布と読ませる）
    ctx.beginPath(); ctx.moveTo(3.1, hy - 1.9); ctx.quadraticCurveTo(0.4, hy - 3.0, -2.0, hy - 0.2); ctx.stroke();
  } else {
    ctx.strokeStyle = rgba(P.usuzumi, o.fade > 0 ? 0.5 : 0.8); ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(-1.8, hy - 2.6); ctx.quadraticCurveTo(0.2, hy - 1.6, 2.4, hy - 2.7); ctx.stroke(); // 結び目のしわ
  }
  if (clutch) { // おびえ（干し手）: 目を見開いて東を見る（墨の点 2 つ、少し上へ）
    ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(1.3, hy + 0.3, 0.55, 0, TAU); ctx.arc(3.0, hy + 0.2, 0.55, 0, TAU); ctx.fill();
  } else if (!handsHead) { // 目: 墨の短い横線 2 つ（略した引目）。鼻・口なし
    ctx.strokeStyle = ink; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(0.6, hy + 0.5); ctx.lineTo(1.4, hy + 0.5); ctx.moveTo(2.4, hy + 0.4); ctx.lineTo(3.2, hy + 0.4); ctx.stroke();
  } else { ctx.strokeStyle = ink; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(0.8, hy + 0.8); ctx.lineTo(1.6, hy + 0.6); ctx.moveTo(2.4, hy + 0.6); ctx.lineTo(3.2, hy + 0.8); ctx.stroke(); }
  // 見張り: 笠（幅 14 の浅い弧。上面は薄墨の線、明るい天面にしない）
  if (kind === 'mihari' && o.mark) {
    ctx.beginPath(); ctx.moveTo(-7, hy - 1.4); ctx.quadraticCurveTo(0, hy - 6.6, 7, hy - 1.4); ctx.quadraticCurveTo(0, hy - 3.4, -7, hy - 1.4); ctx.closePath();
    ctx.fillStyle = f(mix(P.odo, P.hiwada, 0.35)); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.strokeStyle = rgba(P.usuzumi, 0.7); ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = -4; k <= 4; k += 2.6) { ctx.moveTo(k * 0.4, hy - 5.0); ctx.lineTo(k, hy - 2.4); } ctx.stroke();
  }
  // 前の腕
  if (handsHead) { // 両手を頭へ
    for (const sgn of [-1, 1]) { ctx.save(); ctx.translate(sgn * 2.6, top + 1.4); ctx.rotate(sgn * -2.5); ctx.beginPath(); ctx.moveTo(-1.1, -0.4); ctx.lineTo(1.2, -0.4); ctx.lineTo(1.3, 4.6); ctx.lineTo(-0.9, 4.8); ctx.closePath(); ctx.fillStyle = f(P.torinoko); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke(); ctx.restore(); }
  } else if (clutch) { // 布を胸に抱く: 白緑の布が胸から膝へ垂れ、両手が布の上端をつかむ
    const cy = top + 2.2 + p.dy * 0.5;
    ctx.beginPath(); ctx.moveTo(-0.6, cy); ctx.lineTo(4.4, cy - 0.4); ctx.lineTo(5.0, hemY - 2.0); ctx.lineTo(3.2, hemY - 3.0); ctx.lineTo(1.2, hemY - 1.6); ctx.lineTo(-0.2, hemY - 2.6); ctx.closePath();
    ctx.fillStyle = f(mix(P.byakuroku, BG, 0.25)); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.6; ctx.stroke();
    ctx.strokeStyle = rgba(P.usuzumi, 0.7); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(1.6, cy + 1.0); ctx.lineTo(2.0, hemY - 2.6); ctx.stroke(); // 布のひだ
    // 前の袖（肩から胸の手へ折る）
    ctx.beginPath(); ctx.moveTo(1.4, top + 0.6 + p.dy * 0.5); ctx.lineTo(3.8, top + 1.2 + p.dy * 0.5); ctx.lineTo(4.2, cy + 1.4); ctx.lineTo(2.2, cy + 1.6); ctx.closePath();
    ctx.fillStyle = f(P.torinoko); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = f(P.torinoko); ctx.strokeStyle = ink; ctx.lineWidth = 0.4;
    for (const hx of [0.4, 3.4]) { ctx.beginPath(); ctx.arc(hx, cy + 0.2, 0.9, 0, TAU); ctx.fill(); ctx.stroke(); }
  } else arm(true, p.armF);
  // 門番: 棒（檜皮 1.2px、身長より 6px 長い縦の棒。先は切りっぱなし）
  if (kind === 'monban' && o.mark) {
    const bx = 5.2; ctx.strokeStyle = ink; ctx.lineWidth = 2.0; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(bx, 0.4); ctx.lineTo(bx + 0.6, -23); ctx.stroke();
    ctx.strokeStyle = f(P.hiwada); ctx.lineWidth = 1.2; ctx.stroke(); ctx.lineCap = 'round';
  }
  ctx.restore();
}
/** 端切れ衆を描く（ワールド座標。足元中央。seed で継ぎはぎの配置が変わる） */
export function drawFolk(ctx: CanvasRenderingContext2D, x: number, yFeet: number, kind: FolkKind, act: FolkAct, facing: 1 | -1, time: number, seed: number) {
  ctx.save(); ctx.translate(x, yFeet); ctx.scale(facing, 1); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  folkBody(ctx, kind, act, time, seed, { mark: true, fade: 0 });
  ctx.restore();
}
/** 群衆（3〜5 体を重ねる）: 手前の 1〜2 体だけ全身、後ろは頭と肩だけ見せて 4〜6px ずつずらす。後ろほど地へ寄せる。職の印なし */
export function drawCrowd(ctx: CanvasRenderingContext2D, x0: number, yFeet: number, w: number, n: number, act: FolkAct, time: number, seed: number) {
  const N = Math.max(3, Math.min(5, Math.round(n))), R = rng(hashStr('crowd') ^ seed);
  const kinds: FolkKind[] = ['hoshite', 'mihari', 'itoguruma', 'monban'];
  const front = N >= 4 ? 2 : 1;
  const items: { x: number; y: number; k: FolkKind; fade: number; face: 1 | -1; s: number }[] = [];
  const step = Math.max(5, Math.min(7, w / N));
  for (let i = 0; i < N; i++) {
    const row = i < front ? 0 : 1 + ((i - front) % 2);
    const x = x0 + step * i + (R() - 0.5) * 2, y = yFeet - row * (2 + R());
    items.push({ x, y, k: kinds[Math.floor(R() * 4)], fade: row === 0 ? 0 : 0.25 * row, face: R() < 0.7 ? 1 : -1, s: seed * 13 + i * 31 });
  }
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const it of items.slice().sort((a, b) => a.y - b.y)) {
    ctx.save(); ctx.translate(it.x, it.y); ctx.scale(it.face, 1);
    folkBody(ctx, it.k, act, time, it.s, { mark: false, fade: it.fade });
    ctx.restore();
  }
  ctx.restore();
}
