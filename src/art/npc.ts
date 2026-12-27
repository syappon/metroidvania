// 導入演出の人物（ART_BIBLE §11.1・§11.2）: ヨリ（長老の老人形）と端切れ衆（里の住人・群衆）
// 描画だけ。状態は引数で受け取り、書き換えない。Math.random は使わない（揺れは time と種から）
import { AREA_ART, P, atL, hashStr, mix, rgba, rng, styleOf, withEdge } from './core';

export type YoriPose = 'idle' | 'hurry' | 'point' | 'lookUp' | 'talk' | 'flinch' | 'frozenSit' | 'rise' | 'tie'; // frozenSit/rise/tie: ST-1 §12.9
// 干し手・見張り・糸車番・門番 ／ ST-1 §12.4: 水門番・渡し守・お針・苔庵の主
export type FolkKind = 'hoshite' | 'mihari' | 'itoguruma' | 'monban' | 'suimonban' | 'watashimori' | 'ohari' | 'kokean';
export type FolkAct = 'idle' | 'talk' | 'huddle' | 'cower' | 'wave' | 'flinch' | 'hang' | 'reach' | 'sew' | 'lookUp' | 'lean';
export const YORI_POSES: YoriPose[] = ['idle', 'hurry', 'point', 'lookUp', 'talk', 'flinch'];
export const FOLK_KINDS: FolkKind[] = ['hoshite', 'mihari', 'itoguruma', 'monban'];
export const FOLK_ACTS: FolkAct[] = ['idle', 'talk', 'huddle', 'cower', 'wave', 'flinch', 'hang'];
/** ST-1 §12.4 の住人と、それぞれの動作（AD 確認用の一覧の並び） */
export const STORY_FOLK: { kind: FolkKind; acts: FolkAct[]; home: string }[] = [
  { kind: 'suimonban', acts: ['idle', 'reach', 'talk'], home: 'A2' }, { kind: 'watashimori', acts: ['idle', 'talk', 'wave', 'lean'], home: 'A2' },
  { kind: 'ohari', acts: ['sew', 'lookUp', 'talk'], home: 'A3' }, { kind: 'kokean', acts: ['idle', 'talk'], home: 'A4' }];
export const STORY_YORI: YoriPose[] = ['frozenSit', 'rise', 'tie'];
/** エリアの継ぎ布の色（§12.0-6）: [明るい 2 色, 当て布, 縫い目] */
export function tailorOf(area: string): { a: string; b: string; dark: string; seam: string } {
  switch (area) {
    case 'A2': return { a: P.byakugun, b: mix(P.torinoko, P.gunjo, 0.3), dark: atL(P.ai, 30), seam: P.gindei };
    case 'A3': return { a: mix(P.kinu, P.odo, 0.3), b: atL(P.taisha, 62), dark: atL(P.taisha, 45), seam: P.kinu };
    case 'A4': return { a: mix(P.kinu, P.rokusho, 0.35), b: P.byakuroku, dark: atL(P.hiwada, 31), seam: P.byakuroku };
    case 'A7': case 'A8': return { a: atL(P.gindei, 70), b: atL(P.gindei, 61), dark: atL(P.nibi, 39), seam: P.usuzumi };
    default: return { a: P.kinu, b: P.torinoko, dark: P.taisha, seam: P.usuzumi };
  }
}


/** 足元から頭頂までの高さ（短冊・「↑」の置き場所の計算用）。ヨリは糸巻きの上端（背を丸めた立ち姿の実高） */
export function headTop(who: 'yori' | FolkKind | 'crowd'): number { return who === 'yori' ? 31 : who === 'ohari' ? 15 : who === 'kokean' ? 12 : 17; }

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
  arm: 'staff' | 'point' | 'cover' | 'lap' | 'tie';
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
    // ST-1 §12.9: 凍えて座る（白髪は動かない、呼吸 0.3px・2.5 秒）／立ち上がる（0.5 秒）／帰りの糸を結ぶ（0.8 秒）
    case 'frozenSit': p.st = 0.62; p.breath = Math.sin(time * TAU / 2.5) * 0.3; p.hairSw = 0; p.hair = 0.05; p.arm = 'lap'; p.headA = 0.16; break;
    case 'rise': { const k = Math.min(1, Math.max(0, u) / 0.5); p.st = 0.62 - 0.2 * k; p.breath = 0; p.hairSw = 0; p.hair = 0.05; p.arm = k < 0.6 ? 'lap' : 'staff'; break; }
    case 'tie': { const k = Math.min(1, Math.max(0, u) / 0.4); p.lean = 0.35 * k; p.st = 0.42; p.arm = 'tie'; p.headA = 0.12; break; }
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
export function drawYori(ctx: CanvasRenderingContext2D, x: number, yFeet: number, pose: YoriPose, u: number, facing: 1 | -1, time: number, tieTo?: { x: number; y: number }) {
  if (pose === 'frozenSit' || pose === 'rise') { drawYoriSit(ctx, x, yFeet, pose, u, facing, time); return; }
  drawYoriStand(ctx, x, yFeet, pose, u, facing, time, tieTo);
}
function drawYoriStand(ctx: CanvasRenderingContext2D, x: number, yFeet: number, pose: YoriPose, u: number, facing: 1 | -1, time: number, tieTo?: { x: number; y: number }) {
  const B0 = ctx.getTransform();
  const p = yoriPose(pose, u, time), B = bender(p);
  ctx.save();
  ctx.translate(x, yFeet); ctx.scale(facing, 1); ctx.rotate(p.lean);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  let hand: { x: number; y: number } | null = null;
  const robe = P.hiwada, kasane = P.torinoko;
  // ---- 杖（後ろの手に持つ point 以外は前で両手）: 檜皮 1.2px の曲がった杖、頭に小さな糸枠
  const behind = p.arm === 'point' || p.arm === 'tie';
  const staffBase: V = p.arm === 'lap' ? [-9, -2.5] : behind ? [-6, 0] : [8 + p.staff, 0];
  const staffTop: V = p.arm === 'lap' ? [10, -6.6] : behind ? B(-5.5, -17) : B(6.2, -16.5);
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
  if (behind) drawStaff();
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
  if (p.arm === 'point' || p.arm === 'tie') {
    // 前の袖を進行方向へ 25° 上向きに伸ばし、袖口（鳥の子）が垂れる（tie: ツムギの糸巻きの高さへ下向きに伸ばす）
    const sh = B(2.2, -18.4); const a = p.arm === 'tie' ? 0.55 + 0.25 * Math.min(1, Math.max(0, u) / 0.4) : -0.44;
    ctx.save(); ctx.translate(sh[0], sh[1]); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(-0.8, -1.6); ctx.lineTo(8.6, -1.4); ctx.quadraticCurveTo(10.2, 1.6, 9.0, 4.6); ctx.quadraticCurveTo(6.6, 6.8, 4.8, 3.4); ctx.quadraticCurveTo(2, 2.6, -0.6, 2.4); ctx.closePath();
    ctx.fillStyle = robe; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = LW; ctx.stroke();
    ctx.strokeStyle = kasane; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(8.6, -0.6); ctx.quadraticCurveTo(9.6, 1.8, 8.4, 4.2); ctx.stroke();
    ctx.fillStyle = P.torinoko; ctx.beginPath(); ctx.ellipse(11.0, -0.8, 1.4, 0.9, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12.2, -1.0); ctx.lineTo(13.4, -1.2); ctx.stroke();
    if (p.arm === 'tie') hand = new DOMPoint(11.6, -0.8).matrixTransform(B0.inverse().multiply(ctx.getTransform()));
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
  if (!behind) drawStaff();
  if (p.arm === 'staff') { // 手（鳥の子の小さな塊、杖の頭の下）
    const h = [staffTop[0] - 0.2, staffTop[1] + 2.2];
    ctx.fillStyle = P.torinoko; ctx.beginPath(); ctx.ellipse(h[0], h[1], 1.4, 1.1, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.stroke();
  }
  if (p.arm === 'lap') { // 膝の上の杖に手を重ねる
    ctx.fillStyle = P.torinoko; ctx.beginPath(); ctx.ellipse(4.6, -5.2, 1.4, 1.0, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.stroke();
  }
  ctx.restore();
  if (hand) { // 袖から墨と銀泥の二本撚りの糸を伸ばし、ツムギの糸巻きに 2px の結び玉（帰りの糸と同じ撚り）
    const T = tieTo ?? { x: x + facing * 18, y: yFeet - 25 }, k = Math.min(1, Math.max(0, (u - 0.3) / 0.6));
    if (k > 0) {
      const ex = hand.x + (T.x - hand.x) * k, ey = hand.y + (T.y - hand.y) * k;
      twisted(ctx, [[hand.x, hand.y], [(hand.x + ex) / 2, (hand.y + ey) / 2 + 1.5], [ex, ey]], false);
      if (k >= 1) { ctx.fillStyle = P.sumi; ctx.beginPath(); ctx.arc(T.x, T.y, 1, 0, TAU); ctx.fill(); }
    }
  }
}
/** 墨 0.6px＋銀泥 0.4px の二本撚り（帰りの糸と同じ描き方）: 墨の線の上に銀泥の破線（3px 線・3px 空き）を 0.4px 横にずらし、6px ごとに向きを入れ替える。inv は主従を逆に（A8） */
export function twisted(ctx: CanvasRenderingContext2D, q: number[][], inv: boolean, alpha = 1) {
  const pts: number[][] = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24, v = 1 - t; pts.push([v * v * q[0][0] + 2 * v * t * q[1][0] + t * t * q[2][0], v * v * q[0][1] + 2 * v * t * q[1][1] + t * t * q[2][1]]); }
  const A = inv ? P.gindei : P.sumi, Bc = inv ? P.sumi : P.gindei;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  ctx.strokeStyle = A; ctx.lineWidth = 0.6; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
  ctx.strokeStyle = Bc; ctx.lineWidth = 0.4;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L, ny = (bx - ax) / L;
    const ph = Math.floor(acc / 3) % 2, side = Math.floor(acc / 6) % 2 ? 0.4 : -0.4; acc += L;
    if (ph) continue;
    ctx.beginPath(); ctx.moveTo(ax + nx * side, ay + ny * side); ctx.lineTo(bx + nx * side, by + ny * side); ctx.stroke();
  }
  ctx.restore();
}
/** ヨリが凍えて座る／立ち上がる（ST-1 §12.9）: 実高 21px（糸巻きの頭まで）。立ち姿を 12px 沈めて床で切り、裾を床に広げる。
 *  霜＝上を向いた輪郭に白群 0.5px の縁＋胡粉 1px の静止した点 ≤ 6（胡粉の大きな面にしない）。rise は 0.5 秒で立ち、霜の点 3〜4 粒が 1 秒で落ちる */
function drawYoriSit(ctx: CanvasRenderingContext2D, x: number, yFeet: number, pose: YoriPose, u: number, facing: 1 | -1, time: number) {
  const sit = pose === 'frozenSit' ? 1 : 1 - Math.min(1, Math.max(0, u) / 0.5), dy = 12 * sit;
  const fig = (c: CanvasRenderingContext2D) => {
    c.save(); c.beginPath(); c.rect(x - 30, yFeet - 60, 60, 60 + (sit < 0.05 ? 2 : 0)); c.clip();
    drawYoriStand(c, x, yFeet + dy, pose, u, facing, time);
    c.restore();
    if (sit > 0.05) { // 裾を床に広げる（袿の檜皮、襲の鳥の子の縁）
      c.save(); c.translate(x, yFeet); c.scale(facing, 1);
      c.beginPath(); c.moveTo(-12 * sit, 0.2); c.quadraticCurveTo(-10, -4.6 * sit, -4, -5 * sit); c.lineTo(5, -5.4 * sit); c.quadraticCurveTo(10, -4 * sit, 11 * sit, 0.2); c.closePath();
      c.fillStyle = P.hiwada; c.fill(); c.strokeStyle = P.sumi; c.lineWidth = 1; c.stroke();
      c.strokeStyle = P.torinoko; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-11 * sit, -0.6); c.quadraticCurveTo(0, -1.6, 10 * sit, -0.6); c.stroke();
      c.restore();
    }
  };
  // 霜の縁（上を向いた輪郭だけ: 上へ 0.5px ずらして敷く）
  withEdge(ctx, x, yFeet - 16, fig, P.byakugun, 0.5, [[0, -0.5], [0.3, -0.4], [-0.3, -0.4]]);
  // 胡粉 1px の静止した点（糸巻きの上・肩・膝）≤ 6
  const R = rng(hashStr('yori-frost'));
  const spots: V[] = [[0.4, -18.6], [-2.6, -18.2], [3.2, -17.8], [-6.4, -11.6], [7.0, -6.6], [-9.4, -4.6]];
  ctx.save(); ctx.translate(x, yFeet); ctx.scale(facing, 1); ctx.fillStyle = P.gofun;
  for (let i = 0; i < spots.length; i++) {
    let [sx, sy] = spots[i]; sy += (1 - sit) * -12 * (sy < -10 ? 1 : 0.4);
    if (pose === 'rise' && i < 4) { const fall = Math.min(1, Math.max(0, u)); if (fall >= 1) continue; sy += fall * fall * 24; sx += (R() - 0.5) * 3 * fall; ctx.globalAlpha = 1 - fall; } else ctx.globalAlpha = 1;
    ctx.fillRect(sx - 0.5, sy - 0.5, 1, 1);
  }
  ctx.restore();
}

// ================================================================ 端切れ衆（§11.2）
const FOLK_DARK: Record<FolkKind, string> = { hoshite: P.taisha, mihari: P.hiwada, itoguruma: atL(P.ai, 35), monban: P.odo, suimonban: atL(P.ai, 35), watashimori: P.hiwada, ohari: P.taisha, kokean: atL(P.rokusho, 38) };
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
    // ST-1 §12.4
    case 'reach': p.lean = 0.17; p.armF = -2.09; p.dy = 0; break;                                    // 片腕を 30° 上へ伸ばし、上体を 10° 前へ
    case 'sew': p.armF = -1.0 + Math.sin(time * TAU / 1.2) * 0.42; break;                               // 針の手が 1.2 秒周期で上下 3px
    case 'lookUp': p.nod = -1.0; break;                                                                  // 顔を上げる
    case 'lean': p.lean = 0.12; p.armF = -1.25; break;                                                   // 竿に寄りかかる
    default: break;
  }
  return p;
}
interface FolkOpt { mark: boolean; fade: number; bodyOnly?: boolean; area?: string; arm?: 'no' | 'only' }
function folkBody(ctx: CanvasRenderingContext2D, kind: FolkKind, act: FolkAct, time: number, seed: number, o: FolkOpt) {
  // 干し手（名のある住人。群衆＝mark なしは含まない）は人の立ち姿として読ませる（opening-2）:
  // 姉さん被りの手拭い（頭の包みの結び端＝耳に見える形を出さない）、衿、裾の下の足、胴を 1.1px 長く（高さ 17.5〜18px: §11.2 の 17±1）
  const hos = kind === 'hoshite' && o.mark;
  const p = folkPose(act, time, seed, hos), R = rng(seed * 7 + 3);
  // ST-1 §12.0-6: その地色に馴染む版（布の色だけ替える。A1・省略は変更前と同じ）
  const pal = o.area && o.area !== 'A1' ? tailorOf(o.area) : null;
  const KINU = pal ? pal.a : P.kinu, TORI = pal ? pal.b : P.torinoko, SEAM = pal ? pal.seam : P.usuzumi;
  const f = (c: string) => (o.fade > 0 ? mix(c, BG, o.fade) : c);
  const dark = f(pal ? pal.dark : FOLK_DARK[kind]);
  const ink = o.fade > 0 ? mix(P.sumi, BG, o.fade * 0.6) : P.sumi;
  const oh = kind === 'ohari', ko = kind === 'kokean';
  if (oh) { p.lean += 0.08; p.shrink += 2; }  // お針: 背が丸い（高さ 15、1 本の大きな弧）
  if (ko) { p.shrink += 5; p.armF = Math.min(p.armF, -1.2); p.armB = Math.max(p.armB, 1.1); } // 苔庵の主: 座り（高さ 12）。手は膝と杖へ（床の下へ垂らさない）
  ctx.save(); ctx.rotate(p.lean);
  const top = (hos ? -10.3 : -9.2) + p.shrink, hemY = hos ? -1.6 : 0;
  const bodyPts: V[] = oh ? [[-2.0, top - 0.2], [3.0, top], [4.6, hemY - 0.2], [-5.0, hemY - 0.2], [-5.4, top + 3.2]]
    : ko ? [[-3.4, top], [2.6, top], [6.6, hemY - 0.2], [-5.4, hemY - 0.2]]
    : [[-3.2, top], [3.0, top], [4.6, hemY - 0.2], [-5.0, hemY - 0.2]];
  // 後ろの腕
  const arm = (front: boolean, a: number) => {
    ctx.save(); ctx.translate(front ? 2.2 : -2.4, top + 1.6 + p.dy * 0.5); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(-1.2, -0.6); ctx.lineTo(1.4, -0.6); ctx.lineTo(1.6, 5.2); ctx.lineTo(-1.0, 5.4); ctx.closePath();
    ctx.fillStyle = f(front ? TORI : KINU); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = f(P.torinoko); ctx.beginPath(); ctx.arc(0.3, 5.8, 0.9, 0, TAU); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.4; ctx.stroke();
    if (front && oh && o.mark) { // お針: 手に針（銀泥 0.5×3）と生成りの糸（朱にしない＝ツムギの針と分ける）が弧を描く
      ctx.strokeStyle = P.gindei; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(0.4, 5.6); ctx.lineTo(1.2, 8.5); ctx.stroke();
      ctx.strokeStyle = P.kinu; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(1.2, 8.5); ctx.quadraticCurveTo(4.5, 9 + Math.sin(time * TAU / 1.2) * 1.5, 2.5, 12); ctx.stroke();
    }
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
  if (o.arm === 'only') { arm(true, p.armF); ctx.restore(); return; }
  if (!handsHead && !clutch) arm(false, p.hands === 'up' ? p.armB : p.armB);
  // 胴: 継ぎはぎ 3〜4 枚（生成り絹と鳥の子の多角形を交互）＋暗い当て布 1 枚（胴の 20〜30%）
  ctx.save();
  ctx.beginPath(); bodyPts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1] + (i < 2 ? p.dy * 0.5 : 0)) : ctx.moveTo(q[0], q[1] + p.dy * 0.5))); ctx.closePath();
  const bodyPath = new Path2D(); bodyPts.forEach((q, i) => (i ? bodyPath.lineTo(q[0], q[1] + (i < 2 ? p.dy * 0.5 : 0)) : bodyPath.moveTo(q[0], q[1] + p.dy * 0.5))); bodyPath.closePath();
  ctx.clip(bodyPath);
  const ty = top + p.dy * 0.5, H = hemY - ty;
  const sx = -0.6 + R() * 1.2, sy = ty + H * (0.42 + R() * 0.12);
  const PE = oh || ko ? 7 : 6; // 新しい形の人だけ幅を広げる（既存の人は変更前と同じ）
  const patches: { pts: V[]; c: string }[] = [
    { pts: [[-PE, ty - 1], [sx, ty - 1], [sx - 0.6, sy], [-PE, sy + 0.8]], c: KINU },
    { pts: [[sx, ty - 1], [PE, ty - 1], [PE, sy - 0.8], [sx - 0.6, sy]], c: TORI },
    { pts: [[-PE, sy + 0.8], [sx - 0.6, sy], [sx + 0.4, hemY + 1], [-PE, hemY + 1]], c: TORI },
    { pts: [[sx - 0.6, sy], [PE, sy - 0.8], [PE, hemY + 1], [sx + 0.4, hemY + 1]], c: KINU },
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
  ctx.strokeStyle = rgba(SEAM, 0.9); ctx.lineWidth = 0.5; ctx.setLineDash([1, 1]); ctx.stroke();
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
  const HEAD = pal ? TORI : P.torinoko;
  ctx.fillStyle = f(HEAD); ctx.strokeStyle = ink; ctx.lineWidth = 0.8;
  if (kind === 'suimonban' && o.mark) { // 水門番: 包みの結び目の端を長めに（4px）＝濡れて垂れる
    for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sgn * 2.4, hy - 2.4); ctx.quadraticCurveTo(sgn * 4.4, hy - 2.4, sgn * 4.6, hy + 1.6); ctx.lineTo(sgn * 3.6, hy + 1.8); ctx.quadraticCurveTo(sgn * 3.4, hy - 0.8, sgn * 2.6, hy - 1.4); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  } else if (!hos && !(ko && o.mark)) for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sgn * 2.6, hy - 2.6); ctx.quadraticCurveTo(sgn * 4.6, hy - 4.8, sgn * 4.4, hy - 3.0); ctx.quadraticCurveTo(sgn * 4.0, hy - 1.8, sgn * 2.8, hy - 1.6); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.beginPath(); if (hos) ctx.ellipse(0.4, hy, 3.2, 3.2, 0, 0, TAU); else if (ko && o.mark) ctx.ellipse(0.4, hy + 0.6, 3.0, 2.8, 0, 0, TAU); else ctx.ellipse(0.2, hy, 3.6, 3.3, 0, 0, TAU);
  ctx.fillStyle = f(ko && o.mark ? P.torinoko : HEAD); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = LW; ctx.stroke();
  if (ko && o.mark) { // 苔庵の主: 頭の包みの代わりに古い糸巻き（幅 8）、苔（白緑・緑青の 1〜1.5px の点の房を頭と肩に 10 粒）
    const sy0 = hy - 4.6;
    ctx.fillStyle = f(mix(P.hiwada, P.kinu, 0.25)); ctx.fillRect(-0.6, sy0 - 2.6, 1.2, 5);
    ctx.beginPath(); ctx.moveTo(-3.2, sy0 - 1.4); ctx.lineTo(3.4, sy0 - 1.4); ctx.lineTo(3.4, sy0 + 1.4); ctx.lineTo(-3.2, sy0 + 1.4); ctx.closePath(); ctx.fillStyle = f(mix(P.usuzumi, P.kinu, 0.45)); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.6; ctx.stroke();
    for (const yy of [sy0 - 2.4, sy0 + 1.4]) { ctx.beginPath(); ctx.rect(-4, yy, 8, 1); ctx.fillStyle = f(mix(P.hiwada, P.kinu, 0.2)); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.45; ctx.stroke(); }
    const M = rng(hashStr('koke') ^ seed);
    for (let i = 0; i < 10; i++) { const onHead = i < 6, px = onHead ? -3.6 + M() * 7.4 : (M() < 0.5 ? -3.6 : 2.4) + M() * 1.6, py = onHead ? sy0 - 2.8 + M() * 1.6 : top + 0.4 + M() * 1.6; ctx.fillStyle = M() < 0.5 ? P.byakuroku : P.rokusho; ctx.beginPath(); ctx.arc(px, py, 0.5 + M() * 0.25, 0, TAU); ctx.fill(); }
  }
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
  if (kind === 'suimonban' && o.mark) { // 水門番: 腰の鍵束（銀泥 0.5px の輪 1 つに鍵 3 本、垂れ 5px）
    const kx = -3.6, ky = top + (hemY - top) * 0.5;
    ctx.strokeStyle = P.gindei; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.arc(kx, ky, 1.2, 0, TAU); ctx.stroke();
    ctx.beginPath(); for (const [dx, L] of [[-0.8, 5], [0, 4.4], [0.8, 5]]) { ctx.moveTo(kx + dx, ky + 1.1); ctx.lineTo(kx + dx * 1.6, ky + 1.1 + L); ctx.moveTo(kx + dx * 1.6, ky + L); ctx.lineTo(kx + dx * 1.6 + 0.8, ky + L); } ctx.stroke();
  }
  if (kind === 'watashimori' && o.mark) { // 渡し守: 笠（幅 16 の浅い弧、上面は線のみ）
    ctx.beginPath(); ctx.moveTo(-8, hy - 1.2); ctx.quadraticCurveTo(0, hy - 6.8, 8, hy - 1.2); ctx.quadraticCurveTo(0, hy - 3.2, -8, hy - 1.2); ctx.closePath();
    ctx.fillStyle = f(pal ? mix(pal.dark, pal.a, 0.35) : mix(P.odo, P.hiwada, 0.5)); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.strokeStyle = rgba(SEAM, 0.7); ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = -5; k <= 5; k += 2.5) { ctx.moveTo(k * 0.35, hy - 5.2); ctx.lineTo(k, hy - 2.3); } ctx.stroke();
  }
  // 前の腕
  if (o.arm === 'no' && !handsHead && !clutch) { /* ほどける動き: 伸ばした腕は別に描く */ }
  else if (handsHead) { // 両手を頭へ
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
  if (kind === 'watashimori' && o.mark) { // 渡し守: 竿（檜皮 1px、長さ 40px、鉛直から 20° 傾けて持つ。lean は地に突いて寄りかかる）
    // 持つ: 根もとは前の足もと、前の手を通って後ろ上へ（20°）。lean: さらに前に突いて 15° で寄りかかる
    const a = (act === 'lean' ? 15 : 20) * Math.PI / 180, bx = act === 'lean' ? 9.5 : 7.5, by = -0.4, L = 40;
    const ex = bx - Math.sin(a) * L, ey = by - Math.cos(a) * L;
    ctx.strokeStyle = ink; ctx.lineWidth = 1.8; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = f(P.hiwada); ctx.lineWidth = 1.0; ctx.stroke(); ctx.lineCap = 'round';
  }
  if (ko && o.mark) { // 苔庵の主: 短い杖（頭は二股の枝。糸枠にしない＝ヨリと分ける）
    const bx = 6.2; ctx.strokeStyle = ink; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(bx, 0.4); ctx.lineTo(bx + 1.6, -15); ctx.moveTo(bx + 1.6, -15); ctx.lineTo(bx + 0.2, -18); ctx.moveTo(bx + 1.6, -15); ctx.lineTo(bx + 3.6, -17.6); ctx.stroke();
    ctx.strokeStyle = f(P.hiwada); ctx.lineWidth = 0.9; ctx.stroke();
  }
  // 門番: 棒（檜皮 1.2px、身長より 6px 長い縦の棒。先は切りっぱなし）
  if (kind === 'monban' && o.mark) {
    const bx = 5.2; ctx.strokeStyle = ink; ctx.lineWidth = 2.0; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(bx, 0.4); ctx.lineTo(bx + 0.6, -23); ctx.stroke();
    ctx.strokeStyle = f(P.hiwada); ctx.lineWidth = 1.2; ctx.stroke(); ctx.lineCap = 'round';
  }
  ctx.restore();
}
/** 端切れ衆を描く（ワールド座標。足元中央。seed で継ぎはぎの配置が変わる） */
/** area（ST-1 §12.0-6）: そのエリアの配色の版。暗い地では墨 1px の外に銀泥 0.5px の縁（敵の金泥と分ける）。省略・'A1' は変更前と同じ。
 *  arm: 'no' は前の腕を描かない／'only' は前の腕だけ（ほどける動きで伸ばした腕を最後まで残す） */
export function drawFolk(ctx: CanvasRenderingContext2D, x: number, yFeet: number, kind: FolkKind, act: FolkAct, facing: 1 | -1, time: number, seed: number, area?: string, arm?: 'no' | 'only') {
  const body = (c: CanvasRenderingContext2D) => { c.save(); c.translate(x, yFeet); c.scale(facing, 1); c.lineJoin = 'round'; c.lineCap = 'round'; folkBody(c, kind, act, time, seed, { mark: true, fade: 0, area, arm }); c.restore(); };
  if (area && area !== 'A1' && styleOf(area).dark) withEdge(ctx, x, yFeet - 12, body, P.gindei, 0.5);
  else body(ctx);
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
