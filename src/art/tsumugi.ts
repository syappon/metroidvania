// 主人公ツムギ（§5）: 糸巻き人形 × 平安の女童。パーツごとに平塗り＋墨の鉄線描。髪・袖・裾は遅れ追従
import type { Player } from '../player';
import type { Game } from '../game';
import { PHYS } from '../constants';
import { P, brush, harai, rgba } from './core';

export type Arm = 'rest' | 'thrust' | 'down' | 'up' | 'wall' | 'spread' | 'reach' | 'raise';
export interface Pose {
  lean: number; bob: number;
  hemF: number; hemB: number; hemW: number; hemOpen: number;
  slvF: number; slvB: number; slvOpen: number;
  hair: number; hairLen: number; head: number;
  arm: Arm; spool: number; spoolGlow: number; crouch: number; kazuki: number;
  white: boolean; sil: boolean; t: number;
  /** 演出の所作（§11.8）: nod＝うなずく 0.4 秒の進み 0..1、tug＝糸に引かれる 0.3 秒の進み（符号つき: + が前＝顔の向き）。既定 0 */
  nod: number; tug: number;
}
export const basePose = (t = 0): Pose => ({
  lean: 0, bob: 0, hemF: 0, hemB: 0, hemW: 6.3, hemOpen: 0, slvF: -0.12, slvB: 0.12, slvOpen: 0,
  hair: 0.12, hairLen: 1, head: 0, arm: 'rest', spool: 0, spoolGlow: 0, crouch: 0, kazuki: 0, white: false, sil: false, t, nod: 0, tug: 0,
});
/** うなずきの角度の割合: 0〜0.15 で前へ、0.1 秒止め、0.15 秒で戻す（0.4 秒を 0..1 に） */
function nodK(u: number): number { if (u <= 0 || u >= 1) return 0; const t = u * 0.4; return t < 0.15 ? t / 0.15 : t < 0.25 ? 1 : 1 - (t - 0.25) / 0.15; }
/** 糸に引かれる割合（符号つき） */
function tugK(v: number): number { if (!v) return 0; const u = Math.abs(v); return u >= 1 ? 0 : Math.sign(v) * Math.sin(Math.PI * Math.min(1, u * 1.6)) * (u > 0.62 ? (1 - u) / 0.38 : 1); }

const LW = 1;          // 外輪郭（鉄線描）
const LW_IN = 0.5;     // 内側の線

function col(p: Pose, c: string) { return p.white || p.sil ? P.gofun : c; }
function finish(ctx: CanvasRenderingContext2D, p: Pose, fill: string) {
  ctx.fillStyle = col(p, fill); ctx.fill();
  if (!p.sil) { ctx.strokeStyle = P.sumi; ctx.lineWidth = LW; ctx.stroke(); }
}

/** 袖（肩の支点からの局所座標。+y が垂れる向き） */
function sleeve(ctx: CanvasRenderingContext2D, p: Pose, front: boolean, ang: number) {
  const raise = front && p.arm === 'raise';
  const L = raise ? 5.2 : 7.2 + p.slvOpen * 1.6, W = 5 + p.slvOpen * 1.8;
  if (raise && !p.sil) { // 針を掲げる: 袖が肘まで滑り落ち、前腕（胡粉）が見える
    ctx.save(); ctx.translate(2.2, -14); ctx.rotate(ang);
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(1.2, L - 1); ctx.lineTo(2.2, L + RAISE_EXT); ctx.stroke();
    ctx.strokeStyle = col(p, P.gofun); ctx.lineWidth = 1.3; ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(front ? 2.2 : -2.4, -14);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(-1.3, -0.6);
  ctx.lineTo(1.9, -0.4);
  ctx.quadraticCurveTo(2.9, L * 0.5, 2.4, L);
  ctx.quadraticCurveTo(-W * 0.4, L + 1.4, -W + 2.0, L - 0.2);
  ctx.quadraticCurveTo(-W + 1.2, L * 0.55, -1.3, -0.6);
  ctx.closePath();
  finish(ctx, p, P.gofun);
  if (!p.sil) {
    // 袖口の重ね（萌黄）とひだ
    ctx.strokeStyle = col(p, P.moegi); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(2.0, L - 0.7); ctx.quadraticCurveTo(-W * 0.4, L + 0.6, -W + 2.5, L - 0.9); ctx.stroke();
    ctx.strokeStyle = P.usuzumi; ctx.lineWidth = LW_IN;
    ctx.beginPath(); ctx.moveTo(0.4, 1); ctx.quadraticCurveTo(0.8, L * 0.5, 0.2, L - 1.5); ctx.stroke();
    if (front) { ctx.fillStyle = col(p, P.gofun); ctx.beginPath(); ctx.arc(2.4, L - 0.2, 1.1, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.stroke(); }
  }
  ctx.restore();
}

/** 針（前の手） */
const RAISE_EXT = 4.6;
function needle(ctx: CanvasRenderingContext2D, p: Pose) {
  if (p.sil) return;
  const raise = p.arm === 'raise';
  const L = raise ? 5.2 + RAISE_EXT + 0.4 : 7.2 + p.slvOpen * 1.6;
  ctx.save();
  ctx.translate(2.2, -14); ctx.rotate(p.slvF); ctx.translate(raise ? 2.2 : 2.4, L - 0.2); // 手元
  let a: number; // 針の向き（手元の局所座標、0 = +y）
  switch (p.arm) {
    case 'thrust': case 'reach': a = -p.slvF - Math.PI / 2; break; // 水平に前へ
    case 'down': a = -p.slvF; break;
    case 'up': a = -p.slvF + Math.PI; break;
    case 'raise': a = -p.slvF + Math.PI; break; // 真上
    default: a = -p.slvF - Math.PI * 0.82; // 前上がり
  }
  ctx.rotate(a);
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -1.2); ctx.lineTo(0, 8.6); ctx.stroke();
  ctx.strokeStyle = P.gindei; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(0, -1.2); ctx.lineTo(0, 8.6); ctx.stroke();
  // 針穴から朱の糸（掲げた時は 2px 垂れる）
  ctx.strokeStyle = P.shu; ctx.lineWidth = 0.6; ctx.beginPath();
  if (raise) { ctx.moveTo(0, 8.4); ctx.quadraticCurveTo(-1.0, 8.0, -1.2, 6.2); } else { ctx.moveTo(0, -1.2); ctx.quadraticCurveTo(-1.2, -2.2, -0.8 + Math.sin(p.t * 5) * 0.4, -3.4); }
  ctx.stroke();
  ctx.restore();
}

function hakama(ctx: CanvasRenderingContext2D, p: Pose) {
  const top = -8.8, bot = -0.6;
  const fw = Math.min(6.6, p.hemW + p.hemOpen * 0.4), bw = p.hemW + p.hemOpen * 2.2;
  const fx = Math.min(6.8, p.hemF + fw), bx = p.hemB - bw;
  const bulge = 0.8 + p.hemOpen * 1.6;
  ctx.beginPath();
  ctx.moveTo(-3.6, top);
  ctx.lineTo(3.5, top);
  ctx.quadraticCurveTo(3.8 + bulge * 0.5, -4.5, fx, bot);
  // 裾（二股の前裾・後裾）
  const mid = (p.hemF + p.hemB) * 0.5;
  ctx.quadraticCurveTo((fx + mid) / 2, bot + 0.5, mid + 0.4, bot - 1.0);
  ctx.quadraticCurveTo((bx + mid) / 2, bot + 0.5, bx, bot);
  ctx.quadraticCurveTo(-3.8 - bulge, -4.5, -3.6, top);
  ctx.closePath();
  finish(ctx, p, P.koki);
  if (!p.sil) {
    ctx.strokeStyle = rgba(P.gofun, 0.35); ctx.lineWidth = LW_IN;
    ctx.beginPath(); ctx.moveTo(0.2, top + 1.5); ctx.quadraticCurveTo(mid * 0.5, -4, mid + 0.4, bot - 1.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2.2, top + 1.5); ctx.lineTo(fx - 1.8, bot - 0.6); ctx.stroke();
  }
}

function body(ctx: CanvasRenderingContext2D, p: Pose) {
  ctx.beginPath();
  ctx.moveTo(-2.0, -15.4); ctx.lineTo(2.2, -15.4);
  ctx.quadraticCurveTo(3.4, -15.0, 3.5, -14.0);
  ctx.lineTo(4.4, -7.4);
  ctx.quadraticCurveTo(0, -6.6, -4.6, -7.2);
  ctx.lineTo(-3.5, -14.0);
  ctx.quadraticCurveTo(-3.3, -15.0, -2.0, -15.4);
  ctx.closePath();
  finish(ctx, p, P.gofun);
  if (p.sil) return;
  // 襟（萌黄の重ね）と裾の重ね
  ctx.strokeStyle = col(p, P.moegi); ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(-1.5, -15.0); ctx.lineTo(1.0, -12.0); ctx.lineTo(2.3, -15.0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4.0, -7.9); ctx.quadraticCurveTo(0, -7.2, -4.2, -7.7); ctx.stroke();
  ctx.strokeStyle = P.usuzumi; ctx.lineWidth = LW_IN;
  ctx.beginPath(); ctx.moveTo(1.0, -12.0); ctx.lineTo(0.6, -7.6); ctx.moveTo(-2.4, -13); ctx.quadraticCurveTo(-2.8, -10, -3.2, -7.8); ctx.stroke();
}

function hairStrand(ctx: CanvasRenderingContext2D, p: Pose) {
  // 糸巻きから流れる墨の糸＝垂髪（3 節、後ろほど遅れる）
  const seg = 3.3 * p.hairLen;
  const sw = Math.sin(p.t * Math.PI * 2 / 2.4) * 0.08;
  const hr = p.nod || p.tug ? p.hair - nodK(p.nod) * 0.3 - tugK(p.tug) * 0.45 : p.hair;
  const a1 = hr * 0.75 + sw * 0.5, a2 = hr + sw, a3 = hr * 1.15 + sw * 1.6;
  const v = (a: number) => [Math.sin(a) * -seg, Math.cos(a) * seg];
  const p0 = [-3.0, -18.2];
  const d1 = v(a1), d2 = v(a2), d3 = v(a3);
  const p1 = [p0[0] + d1[0], p0[1] + d1[1]], p2 = [p1[0] + d2[0], p1[1] + d2[1]], p3 = [p2[0] + d3[0], p2[1] + d3[1]];
  const pts: number[][] = [];
  for (const [A, B] of [[p0, p1], [p1, p2], [p2, p3]]) for (let k = 0; k < 4; k++) pts.push([A[0] + (B[0] - A[0]) * k / 4, A[1] + (B[1] - A[1]) * k / 4]);
  pts.push(p3);
  ctx.fillStyle = col(p, P.sumi);
  if (p.sil) ctx.fillStyle = P.gofun;
  brush(ctx, pts, (t) => 3.4 * (1 - t) + 1.0);
  if (!p.sil) { // 元結（胡粉の紙）
    ctx.strokeStyle = P.gofun; ctx.lineWidth = 0.9;
    const n = [-(p1[1] - p0[1]), p1[0] - p0[0]]; const l = Math.hypot(n[0], n[1]) || 1;
    ctx.beginPath(); ctx.moveTo(p1[0] - n[0] / l * 1.4, p1[1] - n[1] / l * 1.4); ctx.lineTo(p1[0] + n[0] / l * 1.4, p1[1] + n[1] / l * 1.4); ctx.stroke();
  }
}

function head(ctx: CanvasRenderingContext2D, p: Pose) {
  ctx.save();
  ctx.translate(0.3, -15.4); ctx.rotate(p.nod ? p.head + nodK(p.nod) * 0.25 : p.head); ctx.translate(-0.3, 15.4);
  // 顔（胡粉、やや下ぶくれ）
  ctx.beginPath();
  ctx.moveTo(0.3, -22.1);
  ctx.bezierCurveTo(2.6, -22.1, 3.9, -20.4, 3.8, -18.2);
  ctx.bezierCurveTo(3.7, -15.9, 2.2, -15.0, 0.3, -15.0);
  ctx.bezierCurveTo(-1.8, -15.0, -3.3, -16.0, -3.3, -18.3);
  ctx.bezierCurveTo(-3.3, -20.5, -1.9, -22.1, 0.3, -22.1);
  ctx.closePath();
  finish(ctx, p, P.gofun);
  // 髪（頭頂から後ろへ。前は額の上で分ける）
  ctx.beginPath();
  ctx.moveTo(3.2, -20.0);
  ctx.bezierCurveTo(2.8, -22.6, -0.8, -23.4, -2.8, -21.8);
  ctx.bezierCurveTo(-4.3, -20.4, -4.2, -17.4, -3.4, -15.6);
  ctx.lineTo(-2.2, -15.9);
  ctx.bezierCurveTo(-2.3, -17.6, -1.8, -19.6, -0.2, -20.4);
  ctx.quadraticCurveTo(1.6, -20.8, 3.2, -20.0);
  ctx.closePath();
  ctx.fillStyle = p.sil ? P.gofun : col(p, P.sumi); ctx.fill();
  if (!p.sil && !p.white) {
    // 引目・鉤鼻・置眉・紅の口（§5.3）
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(0.9, -18.4); ctx.quadraticCurveTo(1.9, -18.0, 2.9, -18.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1.9, -18.3); ctx.quadraticCurveTo(-1.2, -18.0, -0.4, -18.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(1.6, -17.5); ctx.lineTo(2.0, -16.9); ctx.lineTo(1.6, -16.7); ctx.stroke();
    ctx.fillStyle = P.usuzumi; ctx.fillRect(1.6, -20.0, 0.8, 0.6); ctx.fillRect(-1.4, -20.0, 0.8, 0.6);
    ctx.fillStyle = P.shu; ctx.fillRect(0.7, -16.1, 0.9, 0.7);
  }
  // 糸巻き（髻の位置）: 檜皮の軸に墨の糸、両端に金泥の鍔。二段ジャンプで 1 回転（横に潰して見せる）
  ctx.save();
  ctx.translate(0, -23.6);
  if (p.tug) ctx.rotate(tugK(p.tug) * 0.15);
  const sq = Math.cos(p.spool * Math.PI * 2);
  ctx.scale(Math.abs(sq) < 0.15 ? 0.15 * Math.sign(sq || 1) : sq, 1);
  if (p.spoolGlow > 0 && !p.sil) { ctx.fillStyle = rgba(P.gofun, 0.8 * p.spoolGlow); ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = col(p, P.hiwada); ctx.fillRect(-0.6, -2.2, 1.2, 4.2);
  ctx.beginPath(); ctx.rect(-1.9, -1.4, 3.8, 2.8); finish(ctx, p, P.sumi);
  if (!p.sil) { ctx.strokeStyle = rgba(P.usuzumi, 0.9); ctx.lineWidth = 0.35; for (let k = -0.7; k < 1.2; k += 0.7) { ctx.beginPath(); ctx.moveTo(-1.7, k); ctx.lineTo(1.7, k - 0.3); ctx.stroke(); } }
  for (const yy of [-2.3, 1.4]) { ctx.beginPath(); ctx.rect(-3, yy, 6, 0.9); ctx.fillStyle = col(p, P.kindei); ctx.fill(); if (!p.sil) { ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.stroke(); } }
  ctx.restore();
  if (!p.sil) { // 糸の端が 1 本ふわりと揺れる
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(1.8, -24.2); ctx.quadraticCurveTo(3.4, -25.2 + Math.sin(p.t * 2.6) * 0.6, 4.2, -24 + Math.sin(p.t * 2.6 + 1) * 0.8); ctx.stroke();
  }
  ctx.restore();
}

function kazuki(ctx: CanvasRenderingContext2D, p: Pose) {
  // 被衣（滑空）: 胡粉の布、裏は萌黄、幅 24px、端が波打つ
  const k = p.kazuki, w = 12 * k, y = -27.5;
  const wv = (x: number, ph: number) => Math.sin(p.t * 9 + x * 0.5 + ph) * 0.9;
  ctx.beginPath();
  ctx.moveTo(-w, y + 3 + wv(-w, 0));
  for (let x = -w; x <= w; x += 3) ctx.lineTo(x, y - 1.6 * Math.cos(x / w * 1.3) + wv(x, 0) * 0.4);
  for (let x = w; x >= -w; x -= 3) ctx.lineTo(x, y + 3.2 + wv(x, 1.5));
  ctx.closePath();
  finish(ctx, p, P.gofun);
  if (!p.sil) {
    ctx.strokeStyle = P.moegi; ctx.lineWidth = 1.1;
    ctx.beginPath(); for (let x = -w + 1; x <= w - 1; x += 3) { const yy = y + 2.4 + wv(x, 1.5); if (x === -w + 1) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); } ctx.stroke();
  }
}

/** ツムギを描く。ctx は足元中央 (0,0) に原点、+x が前を向く向き（呼ぶ側で scale(facing,1)） */
export function drawFigure(ctx: CanvasRenderingContext2D, p: Pose) {
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.rotate(p.lean);
  if (!p.sil && !p.white) { ctx.fillStyle = P.gofun; ctx.fillRect(Math.min(5.2, p.hemF + 3.8), -1.0, 1.6, 1.0); ctx.fillStyle = P.sumi; ctx.fillRect(Math.min(5.2, p.hemF + 3.8), -0.2, 1.6, 0.2); }
  const up = p.nod ? p.bob + p.crouch * 3.2 + nodK(p.nod) * 0.5 : p.bob + p.crouch * 3.2;
  ctx.save(); ctx.translate(0, up); sleeve(ctx, p, false, p.slvB); hairStrand(ctx, p); ctx.restore();
  ctx.save();
  if (p.crouch > 0) { ctx.translate(0, -0.6); ctx.scale(1, 1 - p.crouch * 0.3); }
  hakama(ctx, p);
  ctx.restore();
  ctx.save(); ctx.translate(0, up);
  body(ctx, p);
  head(ctx, p);
  if (p.kazuki > 0) kazuki(ctx, p);
  sleeve(ctx, p, true, p.slvF);
  needle(ctx, p);
  ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------- 状態 → ポーズ（描画専用の追従状態だけを持つ。ゲームの状態は書き換えない）
interface Follow {
  hair: number; slvF: number; slvB: number; hemOpen: number; last: number;
  prevCanDouble: boolean; dblT: number; ring: { x: number; y: number } | null;
  prevPogo: boolean; pogoT: number; hurtT: number; prevHurt: number; prevGround: boolean;
}
const FOLLOW = new WeakMap<Player, Follow>();

export interface PoseOut { pose: Pose; f: Follow; mode: string }

export function poseFromPlayer(pl: Player, g: Game, time: number): PoseOut {
  let f = FOLLOW.get(pl);
  if (!f) { f = { hair: 0.1, slvF: -0.1, slvB: 0.1, hemOpen: 0, last: time, prevCanDouble: true, dblT: 9, ring: null, prevPogo: false, pogoT: 9, hurtT: 9, prevHurt: 0, prevGround: true }; FOLLOW.set(pl, f); }
  const dt = Math.max(0, Math.min(0.1, time - f.last)); f.last = time;
  const b = pl.b, ground = b.onGround, vx = b.vx, vy = b.vy;
  const p = basePose(time);
  let mode = 'idle';
  let hairT = 0.12, sFT = -0.12, sBT = 0.12, hemOT = 0;
  // 二段ジャンプ・下突きバウンド・被弾の開始を検出（描画用）
  if (f.prevCanDouble && !pl.canDouble && !ground && vy < 0 && !pl.hook) { f.dblT = 0; f.ring = { x: pl.cx, y: pl.feet }; }
  f.prevCanDouble = pl.canDouble;
  if (pl.pogoDone && !f.prevPogo && vy < 0) f.pogoT = 0;
  f.prevPogo = pl.pogoDone;
  if (pl.hurtLock > 0 && f.prevHurt <= 0) f.hurtT = 0;
  f.prevHurt = pl.hurtLock;
  f.dblT += dt; f.pogoT += dt; f.hurtT += dt;

  const speed = Math.abs(vx);
  if (pl.hurtLock > 0) {
    mode = 'hurt'; p.head = -0.35; p.lean = -0.12; sFT = -1.3; sBT = 1.5; hairT = 0.9; hemOT = 0.6; p.slvOpen = 0.5;
  } else if (pl.dashT > 0) {
    mode = 'dash'; p.lean = 0.35; sFT = 1.45; sBT = 1.55; hairT = 1.55; p.hemB = -2.6; p.hemF = -0.8; p.hemW = 5.6; p.hairLen = 1.15;
  } else if (pl.attackT > 0 && pl.attackUp) { // 上切り（CB-1 §3.5.4）: 針を頭上へ掲げる
    mode = 'upslash'; p.arm = 'raise'; sFT = -2.95; sBT = 0.6; p.lean = -0.04; hairT = 0.3; p.head = -0.12;
  } else if (f.pogoT < 0.22 && vy < 0 && !ground) { // 跳ね返り: 膝を抱えて上へ伸びる
    mode = 'pogo'; p.crouch = 0.6; p.arm = 'up'; sFT = -2.6; sBT = 2.4; hairT = 1.6; p.hemW = 4.6; hemOT = 0.2;
  } else if (pl.attackT > 0 && pl.attackDown || pl.slam) {
    mode = 'down'; p.crouch = 1; p.arm = 'down'; sFT = 0.0; sBT = 0.9; hairT = 2.0; p.hemW = 4.8;
  } else if (pl.attackT > 0) {
    mode = 'attack'; p.arm = 'thrust'; const u = 1 - pl.attackT / PHYS.attackTime; sFT = -1.55 - Math.sin(u * Math.PI) * 0.25; p.lean = 0.07; sBT = 0.5; hairT = 0.5;
  } else if (pl.glide) {
    mode = 'glide'; p.kazuki = 1; p.arm = 'up'; sFT = -2.75; sBT = 2.75; hairT = 0.7; hemOT = 0.35;
  } else if (pl.cling !== 0) {
    mode = 'cling'; p.arm = 'wall'; sFT = -1.15; sBT = 0.25; hairT = 0.35; p.hemW = 5.4;
  } else if (pl.wallLock > 0 && !ground) {
    mode = 'kick'; p.arm = 'spread'; sFT = -1.95; sBT = 1.95; hairT = 1.45; hemOT = 1; p.slvOpen = 1; p.hemW = 7.4;
  } else if (pl.hook) {
    mode = 'hook'; p.arm = 'reach'; sFT = -1.6; sBT = 1.0; hairT = 1.2;
  } else if (!ground) {
    if (vy < -60) { mode = 'rise'; p.hemW = 4.8; sFT = -0.45; sBT = 0.5; hairT = -0.05; p.hairLen = 1.1; }
    else if (vy <= 60) { mode = 'apex'; p.hemW = 7.2; hemOT = 0.55; sFT = -0.85; sBT = 0.95; p.slvOpen = 0.7; hairT = 0.6; }
    else { const k = Math.min(1, (vy - 60) / 400); mode = 'fall'; sFT = -(0.7 + 1.5 * k); sBT = 0.7 + 1.7 * k; hairT = 0.7 + 1.9 * k; hemOT = 0.45 + 0.55 * k; p.slvOpen = 0.4 + 0.5 * k; }
    if (f.dblT < 0.25) mode = 'double';
  } else if (speed > 20) {
    mode = 'run';
    const ph = pl.anim / 0.4 * Math.PI * 2, s = Math.sin(ph);
    p.lean = 0.14 * Math.min(1, speed / 150); p.bob = -Math.abs(Math.cos(ph)) * 0.6;
    p.hemF = s * 1.6; p.hemB = -s * 1.8;
    sFT = 0.44 + Math.cos(ph) * 0.12; sBT = 0.5 - Math.cos(ph) * 0.1; hairT = 0.5 + Math.min(0.25, speed / 600);
  } else {
    mode = 'idle';
    p.bob = Math.sin(time * Math.PI * 2 / 1.6) * 0.25;
    const sw = Math.sin(time * Math.PI * 2 / 2.4);
    sFT = -0.12 + sw * 0.07; sBT = 0.12 + sw * 0.07; hairT = 0.12 + sw * 0.06;
  }
  // 遅れ追従（前フレームの角度へ 0.25 の割合で近づく。60fps 換算）
  const k = 1 - Math.pow(0.75, dt * 60);
  const fast = mode === 'attack' || mode === 'upslash' || mode === 'pogo' || mode === 'dash' || mode === 'kick' || mode === 'hurt';
  f.hair += (hairT - f.hair) * k;
  f.slvF += (sFT - f.slvF) * (fast ? Math.max(k, 0.7) : k);
  f.slvB += (sBT - f.slvB) * (fast ? Math.max(k, 0.5) : k);
  f.hemOpen += (hemOT - f.hemOpen) * Math.min(1, k * 1.5);
  if (dt === 0 && !fast) { /* 時間が進まない（キャラシート等）ときは目標値をそのまま */ }
  p.hair = f.hair; p.slvF = f.slvF; p.slvB = f.slvB; p.hemOpen = f.hemOpen;
  p.spool = f.dblT < 0.25 ? f.dblT / 0.25 : 0;
  p.spoolGlow = f.pogoT < 0.25 ? 1 - f.pogoT / 0.25 : 0;
  p.white = pl.inv > 0 && Math.floor(pl.inv * 10) % 2 === 0;
  f.prevGround = ground;
  return { pose: p, f, mode };
}

/** 攻撃の払い（筆の払いの三日月。攻撃範囲 aw×16 に一致）。原点は足元中央、+x が前。
 *  dir: false/'side' = 横、true/'down' = 下突き、'up' = 上切り（幅 20 × aw、頭上。CB-1 §3.5.4） */
export function drawSlash(ctx: CanvasRenderingContext2D, aw: number, u: number, dir: boolean | 'side' | 'up' | 'down') {
  const down = dir === true || dir === 'down', up = dir === 'up';
  ctx.save();
  const reveal = Math.min(1, u / 0.55), fade = u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4;
  const N = 18;
  const arcPts = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number) => {
    const out: number[][] = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
    return out;
  };
  let outer: number[][], inner: number[][], stroke: number[][];
  if (up) { // 下端 = 足元 −20（体の上端 +4）、頭上へ aw の半楕円。払いは後ろ下から前へ 約 120°+ 振り上げる
    outer = arcPts(0, -20, 10, aw, Math.PI, Math.PI * 2, N);
    inner = arcPts(0, -20, 6.4, aw * 0.42, Math.PI * 2, Math.PI, N);
    stroke = arcPts(0, -20, 8.4, aw - 1.6, Math.PI * 1.04, Math.PI * 1.04 + Math.PI * 0.92 * reveal, N);
  } else if (!down) {
    outer = arcPts(6, -12, aw, 8, -Math.PI / 2, Math.PI / 2, N);
    inner = arcPts(6, -12, aw * 0.42, 5.4, Math.PI / 2, -Math.PI / 2, N);
    stroke = arcPts(6, -12, aw - 1.6, 6.6, -Math.PI * 0.46, -Math.PI * 0.46 + Math.PI * 0.92 * reveal, N);
  } else {
    outer = arcPts(0, -4, 8, aw, Math.PI, 0, N);
    inner = arcPts(0, -4, 5.4, aw * 0.42, 0, Math.PI, N);
    stroke = arcPts(0, -4, 6.6, aw - 1.6, Math.PI * 0.96, Math.PI * 0.96 - Math.PI * 0.92 * reveal, N);
  }
  // 範囲の淡い墨の隈
  ctx.globalAlpha = 0.14 * fade; ctx.fillStyle = P.sumi;
  ctx.beginPath(); outer.concat(inner).forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fill();
  // 払い（始点 3px → 先で抜く）
  ctx.globalAlpha = fade; ctx.fillStyle = P.sumi;
  if (stroke.length > 1 && reveal > 0.05) brush(ctx, stroke, harai(3));
  ctx.restore();
}

/** 下突きの跳ね返り（CB-1 §3.5.4）: 当たった点に糸の輪が弾ける小さな輪（6 粒、0.25 秒で広がって消える） */
export function drawPogoRing(ctx: CanvasRenderingContext2D, fx: { x: number; y: number; t: number } | null, color: string) {
  if (!fx) return;
  const k = Math.min(1, fx.t / 0.25), r = 3 + k * 9;
  ctx.save(); ctx.globalAlpha = 1 - k; ctx.fillStyle = color;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ctx.beginPath(); ctx.arc(fx.x + Math.cos(a) * r, fx.y + Math.sin(a) * r * 0.6, 1.3 - k * 0.6, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

// ---------------------------------------------------------------- 導きの糸（§11.8 A-7）
/** 糸巻き（sx,sy）から目標（tx,ty）の方向へ伸びる墨 0.7px の糸。はじめ 32px は α1.0、その先は α0.45（2 段）。
 *  水平から 12° 未満の向きは上向き 12° に起こす（下向きの部屋は呼ぶ側が下 60〜80° の目標を渡す）。
 *  view を渡すと、その矩形の端まで伸ばす（画面端まで）。tension 1 で弛み 0・揺れ 0、rewind 0..1 で先端から起点へ縮む */
export function drawGuideThread(ctx: CanvasRenderingContext2D, sx: number, sy: number, tx: number, ty: number, tension: number, rewind: number, time: number, view?: { x: number; y: number; w: number; h: number }) {
  let dx = tx - sx, dy = ty - sy; const d0 = Math.hypot(dx, dy) || 1; dx /= d0; dy /= d0;
  const MIN = 12 * Math.PI / 180;
  if (Math.abs(dy) < Math.sin(MIN)) { const sg = dx < 0 ? -1 : 1; dx = sg * Math.cos(MIN); dy = -Math.sin(MIN); }
  let len = d0;
  if (view) { // 画面の矩形の端までの長さ
    const tX = dx > 0 ? (view.x + view.w - sx) / dx : dx < 0 ? (view.x - sx) / dx : 1e9, tY = dy > 0 ? (view.y + view.h - sy) / dy : dy < 0 ? (view.y - sy) / dy : 1e9;
    len = Math.max(0, Math.min(tX, tY));
  }
  len *= 1 - Math.max(0, Math.min(1, rewind));
  if (len < 1) return;
  const ten = Math.max(0, Math.min(1, tension));
  const sag = (1 + 3 * Math.min(1, len / 240)) * (1 - ten), sway = Math.sin(time * Math.PI * 2 / 1.8) * 1.5 * (1 - ten);
  // 上向きの糸は、弛みを入れた後の糸巻きの側の傾き（はじめの 32px の弦）も 12° 以上に（弛みのぶん向きを起こす）
  if (dy < 0) {
    const sgx = dx < 0 ? -1 : 1;
    for (let k = 0; k < 40; k++) {
      const t = Math.min(len, 32) / len; // はじめの 32px あたりの点（弦の比で近似）
      const py = 2 * (1 - t) * t * (dy * len / 2 + sag * 2) + t * t * dy * len, px = 2 * (1 - t) * t * (dx * len / 2) + t * t * dx * len;
      if (-py / Math.abs(px) >= Math.tan(MIN) * 1.08) break;
      const a = Math.atan2(-dy, Math.abs(dx)) + Math.PI / 180; dx = sgx * Math.cos(a); dy = -Math.sin(a);
    }
  }
  const ex = sx + dx * len, ey = sy + dy * len;
  // 弛みは重力の向き（下）へ。揺れは糸に垂直
  const mx = (sx + ex) / 2 - dy * sway, my = (sy + ey) / 2 + sag * 2 + dx * sway;
  const N = 28, pts: number[][] = [];
  for (let i = 0; i <= N; i++) { const t = i / N, v = 1 - t; pts.push([v * v * sx + 2 * v * t * mx + t * t * ex, v * v * sy + 2 * v * t * my + t * t * ey]); }
  ctx.save(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  let acc = 0, i = 1;
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (; i <= N; i++) { const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc + seg > 32) { const k = (32 - acc) / seg, qx = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, qy = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k; ctx.lineTo(qx, qy); ctx.stroke(); ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.moveTo(qx, qy); break; } acc += seg; ctx.lineTo(pts[i][0], pts[i][1]); }
  for (; i <= N; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke(); ctx.restore();
}
