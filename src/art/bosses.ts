// A2〜A6 のボス（§7.2）: B2 澱ナマズ / B3 杼の番人 / B4 繭母 / B5 二色の仕立て人 / B6 風切り凧。予兆は丹の隈か金泥の破線（§2.3）
import { TILE } from '../constants';
import type { Game } from '../game';
import { P, brush, harai, mix, rgba } from './core';
import { eye, withRim } from './foes';
import { giboshi } from './terrain';

type B = { b: { x: number; y: number; w: number; h: number }; st: string; stT: number; t: number; phase: number; facing: number; flash: number; introT: number };

/** 金泥の破線（予告線）。on=false の瞬間は描かない（点滅） */
function dashLine(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string = P.kindei, w = 1.2) {
  ctx.save(); ctx.setLineDash([5, 3.5]); ctx.lineCap = 'butt';
  ctx.strokeStyle = P.sumi; ctx.lineWidth = w + 1; ctx.globalAlpha *= 0.7; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.globalAlpha /= 0.7; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  ctx.restore();
}
function stun(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.7;
  for (let k = 0; k < 3; k++) { const a = t * 6 + k * 2.1, px = x + Math.cos(a) * 8, py = y + Math.sin(a) * 2.5; ctx.beginPath(); ctx.arc(px, py, 1.6, a, a + 4.5); ctx.stroke(); }
}

// ================================================================ B2 澱ナマズ: 白描の大鯰、群青の流水文の上に浮く。髭は鉄線、浮上前に胡粉の泡の輪
const NAMAZU = '#7e8a96'; // 白描の淡彩（鼠に白群を差す、L≈57）
function namazuBody(ctx: CanvasRenderingContext2D, e: B, cx: number, cy: number, f: number, swim: number) {
  const t = e.t, ph2 = e.phase === 2;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(f, 1); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const wag = Math.sin(t * (swim ? 14 : 3)) * (swim ? 3 : 1.2);
  // 尾びれ
  ctx.beginPath(); ctx.moveTo(-20, -2); ctx.quadraticCurveTo(-30, -10 + wag, -34, -8 + wag); ctx.quadraticCurveTo(-31, 0 + wag, -34, 9 + wag); ctx.quadraticCurveTo(-28, 6 + wag, -20, 4); ctx.closePath();
  ctx.fillStyle = mix(NAMAZU, P.usuzumi, 0.3); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.2; ctx.stroke();
  // 胴（平たい頭・太い胴）
  ctx.beginPath();
  ctx.moveTo(26, 2);
  ctx.bezierCurveTo(27, -9, 14, -16, 0, -15);
  ctx.bezierCurveTo(-12, -14, -20, -8, -22, -1);
  ctx.bezierCurveTo(-20, 7, -10, 13, 2, 13);
  ctx.bezierCurveTo(14, 13, 25, 10, 26, 2);
  ctx.closePath();
  ctx.fillStyle = ph2 ? mix(NAMAZU, P.suou, 0.18) : NAMAZU; ctx.fill();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.5; ctx.stroke();
  // 腹（生成りの淡彩）
  ctx.beginPath(); ctx.moveTo(22, 5); ctx.bezierCurveTo(14, 12, -6, 13, -16, 5); ctx.bezierCurveTo(-6, 8, 12, 8, 22, 5); ctx.closePath();
  ctx.fillStyle = mix(P.kinu, NAMAZU, 0.35); ctx.fill();
  // 背の流水文（群青の波線）
  ctx.strokeStyle = mix(P.gunjo, NAMAZU, 0.2); ctx.lineWidth = 0.7;
  for (let k = 0; k < 3; k++) { ctx.beginPath(); for (let xx = -16; xx <= 14; xx += 2) { const yy = -9 + k * 3.2 + Math.sin(xx * 0.45 + t * 2 + k) * 0.9; if (xx === -16) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); } ctx.stroke(); }
  // 第2段階: 蘇芳のほつれの斑（綻び）
  if (ph2) { ctx.fillStyle = rgba(P.suou, 0.8); for (const [px, py, r] of [[-6, -5, 2.2], [4, -10, 1.6], [-14, 2, 1.8], [10, 6, 1.4]]) { ctx.beginPath(); ctx.ellipse(px, py, r * 1.3, r, 0.4, 0, Math.PI * 2); ctx.fill(); } }
  // 口（大きく横に裂けた口）と目
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(26, 2); ctx.quadraticCurveTo(20, 5, 13, 3.5); ctx.stroke();
  eye(ctx, 17, -6, ph2 ? 1.6 : 1.2);
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.arc(17, -6, 2.4, 0, Math.PI * 2); ctx.stroke();
  // 髭（鉄線: 均一で張りのある線）
  ctx.lineWidth = 0.8;
  const wl = ph2 ? 1.35 : 1;
  for (const [sx, sy, a] of [[24, 1, -0.25], [23, 3, 0.35]] as const) {
    ctx.beginPath(); ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(sx + 8 * wl, sy + a * 10 - 3 + Math.sin(t * 2) * 1.5, sx + 18 * wl, sy + 6 + Math.sin(t * 2 + 1) * 2, sx + 26 * wl, sy + (a > 0 ? 12 : -4) + Math.sin(t * 2.4) * 3);
    ctx.stroke();
  }
  // 胸びれ
  ctx.beginPath(); ctx.moveTo(6, 8); ctx.quadraticCurveTo(2, 16 + wag * 0.4, -4, 15); ctx.quadraticCurveTo(0, 11, 6, 8); ctx.fillStyle = mix(NAMAZU, P.usuzumi, 0.3); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.9; ctx.stroke();
  ctx.restore();
}
export function drawB2(ctx: CanvasRenderingContext2D, e: B & { sweepX: number; sweepDir: number }, g: Game) {
  const { x, y, w, h } = e.b, r = g.room, st = e.st, t = e.t;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (st === 'bubbles') { // 浮上前: 胡粉の泡の輪が淵の底から上る（0.8 秒）
    const cx = x + w / 2;
    for (let i = 0; i < 9; i++) {
      const u = ((t * 1.3 + i / 9) % 1), bx = cx + Math.sin(i * 2.1 + t * 4) * 16, by = 15 * TILE + 4 - u * 70, rr = 1.6 + (i % 3) * 0.9 + u * 1.2;
      ctx.globalAlpha = Math.min(1, (1 - u) * 1.6); ctx.strokeStyle = P.gofun; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(bx, by, rr, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = P.gofun; ctx.beginPath(); ctx.arc(bx - rr * 0.35, by - rr * 0.35, 0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 水面に広がる輪（予兆）
    const k = e.stT / 0.8;
    ctx.strokeStyle = rgba(P.gofun, 0.8 - k * 0.4); ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, 15 * TILE + 1, 8 + k * 18, 2 + k * 2, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (st === 'sweepWarn') { // 薙ぎの予兆: 帯の上下に金泥の破線＋来る側に丹の隈（点滅）
    const on = Math.floor(e.stT * 12) % 2 === 0, y0 = 13 * TILE, y1 = 16 * TILE;
    ctx.globalAlpha = on ? 1 : 0.45; dashLine(ctx, 0, y0 + 1, r.pw, y0 + 1); dashLine(ctx, 0, y1 - 1, r.pw, y1 - 1); ctx.globalAlpha = 1;
    const sx = e.sweepDir > 0 ? 0 : r.pw;
    ctx.fillStyle = rgba(P.ni, on ? 0.75 : 0.4); ctx.beginPath(); ctx.ellipse(sx, (y0 + y1) / 2, 26, 20, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (st === 'sweep') { // 尾で水面を薙ぐ: 鯰が横向きに走り、後ろに流水の航跡
    const sy = 14 * TILE + 2, dir = e.sweepDir;
    ctx.strokeStyle = rgba(P.gofun, 0.7); ctx.lineWidth = 0.9;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); for (let d = 0; d < 70; d += 4) { const xx = e.sweepX - dir * (24 + d), yy = sy - 6 + k * 6 + Math.sin(d * 0.25 + t * 12 + k) * 1.4; if (d === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); } ctx.globalAlpha = 0.8 - k * 0.2; ctx.stroke(); }
    ctx.globalAlpha = 1;
    withRim(ctx, e.sweepX, sy, (c) => namazuBody(c, e, e.sweepX, sy, dir, 1));
  }
  if (st === 'surface' || st === 'rise' || st === 'dive') {
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, r.pw, 15 * TILE + 8); ctx.clip(); // 淵の底より下は描かない
    if (e.flash > 0) ctx.globalAlpha = 0.6;
    withRim(ctx, x + w / 2, y + h / 2, (c) => namazuBody(c, e, x + w / 2, y + h / 2 + 2, e.facing, 0));
    ctx.restore();
    // 水を割る飛沫（胡粉）
    if (st !== 'surface' || e.stT < 0.3) { ctx.strokeStyle = rgba(P.gofun, 0.8); ctx.lineWidth = 0.8; for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x + w / 2 + k * 8, y + h); ctx.quadraticCurveTo(x + w / 2 + k * 11, y + h - 8, x + w / 2 + k * 13, y + h - 2); ctx.stroke(); } }
  }
  ctx.restore();
}

// ================================================================ B3 杼の番人: 黒漆に金蒔絵の巨大な杼（舟形）。経糸レーザーは金泥の縦線、予告は金泥の破線
function shuttleBody(ctx: CanvasRenderingContext2D, e: B & { dir: number }, x: number, y: number, w: number, h: number, open: boolean) {
  const t = e.t, ph2 = e.phase === 2, cx = x + w / 2, cy = y + h / 2;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const hull = () => { ctx.beginPath(); ctx.moveTo(x - 4, cy); ctx.bezierCurveTo(x + w * 0.2, y - 3, x + w * 0.8, y - 3, x + w + 4, cy); ctx.bezierCurveTo(x + w * 0.8, y + h + 3, x + w * 0.2, y + h + 3, x - 4, cy); ctx.closePath(); };
  hull(); ctx.fillStyle = P.sumi; ctx.fill();
  // 漆の艶（銀泥の細い弧）
  ctx.strokeStyle = rgba(P.gindei, 0.5); ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x + 6, cy - 7); ctx.bezierCurveTo(x + w * 0.3, y + 1.5, x + w * 0.7, y + 1.5, x + w - 6, cy - 7); ctx.stroke();
  // 金蒔絵（オリジナルの唐草風の渦と流水）
  ctx.strokeStyle = ph2 ? P.kinpaku : P.kindei; ctx.lineWidth = ph2 ? 0.9 : 0.7;
  for (const sd of [-1, 1]) {
    const bx = cx + sd * w * 0.3;
    ctx.beginPath(); ctx.arc(bx, cy + 3, 3.2, 0, Math.PI * 1.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx + sd * 3, cy + 3); ctx.quadraticCurveTo(bx + sd * 8, cy - 4, bx + sd * 13, cy + 1); ctx.stroke();
    ctx.beginPath(); ctx.arc(bx + sd * 13, cy + 3, 1.6, -Math.PI / 2, Math.PI); ctx.stroke();
  }
  ctx.fillStyle = ph2 ? P.kinpaku : P.kindei; for (let k = 0; k < 14; k++) { const u = (k + 0.5) / 14; ctx.fillRect(x + w * u, cy + Math.sin(u * 9) * 5 - 0.4, 0.8, 0.8); }
  // 中央の窓と糸巻き（管）
  ctx.beginPath(); ctx.rect(cx - 9, cy - 5, 18, 10); ctx.fillStyle = mix(P.sumi, P.hiwada, 0.4); ctx.fill(); ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.beginPath(); ctx.rect(cx - 6, cy - 2.6, 12, 5.2); ctx.fillStyle = P.odo; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke();
  ctx.strokeStyle = rgba(P.hiwada, 0.8); ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = -5; k < 6; k += 1.3) { ctx.moveTo(cx + k, cy - 2.4); ctx.lineTo(cx + k + 0.6, cy + 2.4); } ctx.stroke();
  if (ph2) { ctx.fillStyle = rgba(P.ni, 0.55 + Math.sin(t * 10) * 0.25); ctx.beginPath(); ctx.ellipse(cx, cy, 4, 1.8, 0, 0, Math.PI * 2); ctx.fill(); }
  hull(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.5; ctx.stroke();
  // 被ダメ可能（端で停止中）: 截金の縁が光る
  if (open) { hull(); ctx.strokeStyle = rgba(P.kinpaku, 0.65 + Math.sin(t * 12) * 0.3); ctx.lineWidth = 1; ctx.stroke(); }
  // 目（朱の点）
  for (const sd of [-1, 1]) eye(ctx, cx + sd * (w * 0.5 - 2), cy - 1, 1.1);
  ctx.restore();
}
export function drawB3(ctx: CanvasRenderingContext2D, e: B & { dir: number; nextLane: number; beams: { x: number; t: number }[]; laneY: (i: number) => number; init: (g: Game) => void; vulnerable: () => boolean }, g: Game) {

  const { x, y, w, h } = e.b, r = g.room, t = e.t;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (e.st === 'warn') { // 次のレーン: 金泥の破線で上下を予告（点滅は消さずに濃淡で）
    const ly = e.laneY(e.nextLane);
    ctx.globalAlpha = Math.floor(e.stT * 12) % 2 ? 1 : 0.45;
    dashLine(ctx, TILE, ly + 1, r.pw - TILE, ly + 1); dashLine(ctx, TILE, ly + h - 1, r.pw - TILE, ly + h - 1);
    ctx.globalAlpha = 1;
  }
  for (const bm of e.beams) { // 経糸レーザー
    if (bm.t < 0.6) { ctx.globalAlpha = Math.floor(bm.t * 14) % 2 ? 1 : 0.45; dashLine(ctx, bm.x, 0, bm.x, r.ph, P.kindei, 1.4); ctx.globalAlpha = 1; }
    else {
      const k = Math.min(1, (bm.t - 0.6) / 0.08);
      ctx.fillStyle = rgba(P.kindei, 0.75 * k); ctx.fillRect(bm.x - 5, 0, 10, r.ph);
      ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.globalAlpha = k; ctx.beginPath(); ctx.moveTo(bm.x - 5, 0); ctx.lineTo(bm.x - 5, r.ph); ctx.moveTo(bm.x + 5, 0); ctx.lineTo(bm.x + 5, r.ph); ctx.stroke();
      ctx.strokeStyle = P.kinpaku; ctx.lineWidth = 0.8; ctx.beginPath(); for (let k2 = -3; k2 <= 3; k2 += 1.5) { ctx.moveTo(bm.x + k2, 0); ctx.lineTo(bm.x + k2 + Math.sin(t * 30 + k2) * 0.3, r.ph); } ctx.stroke();
      ctx.strokeStyle = P.gofun; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(bm.x, 0); ctx.lineTo(bm.x, r.ph); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  // 杼が引く緯糸（金箔の糸）
  ctx.strokeStyle = P.kinpaku; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x + w / 2, y + h / 2); ctx.quadraticCurveTo(x + w / 2 - e.dir * 24, y + h / 2 + Math.sin(t * 6) * 4, x + w / 2 - e.dir * (e.phase === 2 ? 70 : 46), y + h / 2 + Math.sin(t * 6 + 1) * 3); ctx.stroke();
  if (e.flash > 0) ctx.globalAlpha = 0.6;
  const open = e.vulnerable();
  withRim(ctx, x + w / 2, y + h / 2, (c) => { const sv = ctx; void sv; shuttleBody(c, e, x, y, w, h, open); });
  ctx.globalAlpha = 1;
  if (e.st === 'stop' && e.stT < 0.25) stun(ctx, x + w / 2, y - 4, t);
  ctx.restore();
}

// ================================================================ B4 繭母: 天井の胡粉の巨繭、絹糸の渦線。弱点（上部）は截金の縁。第2段階で引目鉤鼻の大きな顔
export function drawB4(ctx: CanvasRenderingContext2D, e: B & { threads: { tx: number; ty: number; w: number; t: number; set: boolean }[]; sweep: { high: boolean; t: number } | null; sweepY: (g: Game) => number; init: () => void }, g: Game) {

  const { x, y, w, h } = e.b, r = g.room, t = e.t, ph2 = e.phase === 2;
  const cx = x + w / 2, cy = y + h / 2;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 吊り糸
  if (!ph2 || e.st === 'descend') { ctx.strokeStyle = P.gofun; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(cx, 2 * TILE); ctx.lineTo(cx + Math.sin(t) * 1, y + 2); ctx.stroke(); ctx.strokeStyle = rgba(P.sumi, 0.5); ctx.lineWidth = 0.3; ctx.stroke(); }
  // 糸の足場: 予兆（0.6 秒）は金泥の破線、張られたら絹の帯（立てる面に上縁色＋墨）、消える前は丹の点滅
  for (const th of e.threads) {
    const X = th.tx * TILE, Y = th.ty * TILE, W = th.w * TILE;
    ctx.strokeStyle = rgba(P.gofun, th.set ? 0.85 : 0.45); ctx.lineWidth = 0.6;
    const drop = th.set ? 1 : Math.min(1, th.t / 0.6);
    ctx.beginPath(); for (const ax of [X + 1, X + W - 1]) { ctx.moveTo(ax, 2 * TILE); ctx.lineTo(ax, 2 * TILE + (Y - 2 * TILE) * drop); } ctx.stroke();
    if (!th.set) { ctx.globalAlpha = Math.floor(th.t * 12) % 2 ? 1 : 0.45; dashLine(ctx, X, Y + 1, X + W, Y + 1, P.kindei, 1.2); ctx.globalAlpha = 1; continue; }
    const warn = th.t > 3.0 && Math.floor(th.t * 12) % 2;
    ctx.fillStyle = warn ? P.ni : P.kinu; ctx.fillRect(X, Y, W, 5);
    ctx.strokeStyle = rgba(P.usuzumi, 0.6); ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = 2; k < W; k += 3) { ctx.moveTo(X + k, Y + 1); ctx.lineTo(X + k + 2, Y + 4.5); ctx.moveTo(X + k + 2, Y + 1); ctx.lineTo(X + k, Y + 4.5); } ctx.stroke();
    ctx.fillStyle = '#a8cfa8'; ctx.fillRect(X, Y, W, 1.6);
    ctx.fillStyle = P.sumi; ctx.fillRect(X, Y, W, 0.8); ctx.fillRect(X, Y + 4.2, W, 0.8);
  }
  // 薙ぎ払い: 予兆は高さの位置に破線（低＝丹: 跳んで避ける / 高＝白群: 地面にいれば当たらない）、本体は朱の芯の張った糸
  if (e.st === 'sweepWarn' || e.st === 'sweep') {
    const sy = e.sweepY(g), hi = !!e.sweep?.high;
    if (e.st === 'sweepWarn') { ctx.globalAlpha = Math.floor(e.stT * 12) % 2 === 0 ? 1 : 0.45; dashLine(ctx, TILE, sy + 2, r.pw - TILE, sy + 2, hi ? P.byakugun : P.ni, 1.6); dashLine(ctx, TILE, sy + 14, r.pw - TILE, sy + 14, hi ? P.byakugun : P.ni, 1.6); ctx.globalAlpha = 1; }
    else {
      ctx.fillStyle = rgba(P.gofun, 0.5); ctx.fillRect(0, sy, r.pw, 16);
      ctx.strokeStyle = P.sumi; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, sy + 8); ctx.lineTo(r.pw, sy + 8); ctx.stroke();
      ctx.strokeStyle = P.shu; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.strokeStyle = P.gofun; ctx.lineWidth = 0.6; ctx.beginPath(); for (let xx = 0; xx < r.pw; xx += 9) { ctx.moveTo(xx, sy + 5); ctx.lineTo(xx + 6, sy + 11); } ctx.stroke();
    }
  }
  if (e.flash > 0) ctx.globalAlpha = 0.6;
  withRim(ctx, cx, cy, (c) => cocoon(c, e, x, y, w, h, ph2));
  ctx.globalAlpha = 1;
  ctx.restore();
}
function cocoon(ctx: CanvasRenderingContext2D, e: B, x: number, y: number, w: number, h: number, ph2: boolean) {
  const t = e.t, cx = x + w / 2, cy = y + h / 2;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 第2段階: 床を這う絹の脚（ほどけた糸束）
  if (ph2 && e.st !== 'descend') {
    ctx.strokeStyle = P.kinu; ctx.lineWidth = 1.4;
    for (let k = -3; k <= 3; k++) { const ph = Math.sin(t * 8 + k) * 2; ctx.beginPath(); ctx.moveTo(cx + k * 7, cy + h * 0.35); ctx.quadraticCurveTo(cx + k * 9 + ph, cy + h * 0.45, cx + k * 10 + ph, y + h); ctx.stroke(); }
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.4; for (let k = -3; k <= 3; k++) { const ph = Math.sin(t * 8 + k) * 2; ctx.beginPath(); ctx.moveTo(cx + k * 7, cy + h * 0.35); ctx.quadraticCurveTo(cx + k * 9 + ph, cy + h * 0.45, cx + k * 10 + ph, y + h); ctx.stroke(); }
  }
  const breathe = Math.sin(t * 1.6) * 0.8;
  const shape = () => { ctx.beginPath(); ctx.ellipse(cx, cy, w / 2 + breathe * 0.5, h / 2 - breathe * 0.3, 0, 0, Math.PI * 2); };
  shape(); ctx.fillStyle = ph2 ? mix(P.gofun, P.kinu, 0.45) : P.gofun; ctx.fill();
  // 絹糸の渦線
  ctx.save(); shape(); ctx.clip();
  ctx.strokeStyle = rgba(P.usuzumi, 0.55); ctx.lineWidth = 0.5;
  for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.ellipse(cx + Math.sin(k) * 2, cy + 2 + k * 0.4, w / 2 - 3 - k * 3.4, (h / 2 - 2 - k * 2.6), 0.15 * Math.sin(k + t * 0.3), Math.PI * (0.1 + k * 0.13), Math.PI * (1.7 + k * 0.1)); ctx.stroke(); }
  ctx.strokeStyle = rgba(P.kinu, 0.9); ctx.lineWidth = 0.8;
  for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2 + t * 0.2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * w * 0.12, cy + Math.sin(a) * h * 0.12); ctx.quadraticCurveTo(cx + Math.cos(a + 0.6) * w * 0.35, cy + Math.sin(a + 0.6) * h * 0.35, cx + Math.cos(a + 0.9) * w * 0.5, cy + Math.sin(a + 0.9) * h * 0.5); ctx.stroke(); }
  ctx.restore();
  shape(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.5; ctx.stroke();
  // 弱点（上部）: 截金の縁。第1段階は上だけ、第2段階は全周（どこからでも効く）
  if (!ph2) {
    ctx.beginPath(); ctx.ellipse(cx, y + 6, 11, 4.4, 0, 0, Math.PI * 2); ctx.fillStyle = mix(P.gofun, P.kinu, 0.5); ctx.fill();
    ctx.strokeStyle = P.kindei; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = P.kinpaku; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.ellipse(cx, y + 6, 8, 2.6, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = P.kindei; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, cy, w / 2 + breathe * 0.5, h / 2 - breathe * 0.3, 0, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  } else {
    shape(); ctx.strokeStyle = rgba(P.kinpaku, 0.75 + Math.sin(t * 6) * 0.2); ctx.lineWidth = 0.9; ctx.stroke();
    // 引目鉤鼻の大きな顔（繭に浮かぶ）
    const f = e.facing, fx = cx + f * 6, fy = cy + 1;
    ctx.fillStyle = rgba(P.gofun, 0.9); ctx.beginPath(); ctx.ellipse(fx, fy, 14, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = rgba(P.usuzumi, 0.6); ctx.lineWidth = 0.5; ctx.stroke();
    ctx.fillStyle = P.sumi;
    brush(ctx, [[fx - 9, fy - 3], [fx - 6.5, fy - 3.6], [fx - 3.5, fy - 3.2]], () => 0.9); // 引目
    brush(ctx, [[fx + 3.5, fy - 3.2], [fx + 6.5, fy - 3.6], [fx + 9, fy - 3]], () => 0.9);
    ctx.fillStyle = P.usuzumi; ctx.beginPath(); ctx.ellipse(fx - 6.5, fy - 7, 1.4, 0.8, 0, 0, Math.PI * 2); ctx.ellipse(fx + 6.5, fy - 7, 1.4, 0.8, 0, 0, Math.PI * 2); ctx.fill(); // 置眉
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(fx + f * 0.5, fy - 1.5); ctx.lineTo(fx + f * 1.8, fy + 2); ctx.lineTo(fx - f * 0.6, fy + 2.4); ctx.stroke(); // 鉤鼻
    ctx.fillStyle = P.shu; ctx.beginPath(); ctx.ellipse(fx, fy + 5.6, 1.4, 0.9, 0, 0, Math.PI * 2); ctx.fill(); // 口（紅）
    if (e.st === 'sweepWarn') { ctx.fillStyle = rgba(P.ni, Math.floor(e.stT * 12) % 2 ? 0.85 : 0.5); ctx.beginPath(); ctx.ellipse(fx, fy + 9, 9, 3.2, 0, 0, Math.PI * 2); ctx.fill(); } // 予兆: 口元に丹の隈
  }
  ctx.restore();
  void harai;
}

// ================================================================ B5 二色の仕立て人: 重ね衣の色が朱/藍で反転する仕立て人、手に金の大鋏
//   被ダメージ可能（体色 ≠ 部屋の色）の時だけ截金の縁が光る。十字斬りの予告は金泥の X 破線、反物の予告は金泥の破線
type B5T = B & { color: 'r' | 'b'; colorT: number; switchPeriod: number; xc: { x: number; y: number }; clothY: number };
function tailorBody(ctx: CanvasRenderingContext2D, e: B5T, x: number, y: number, w: number, h: number, outer: string, inner: string, kin: string, snip: number) {
  const cx = x + w / 2, base = y + h, f = e.facing || 1, t = e.t;
  ctx.save(); ctx.translate(cx, base); ctx.scale(f, 1); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const sway = Math.sin(t * 2) * 0.6;
  // 重ね衣（外: 体色、内: 反対の色が裾と袖口に 2 枚覗く）
  const robe = (k: number) => { // k: 0 外 / 1,2 内（少し大きく裾が覗く）
    const g = k * 1.6;
    ctx.beginPath();
    ctx.moveTo(-4.5, -h + 13);
    ctx.quadraticCurveTo(-9.5 - g * 0.3, -h + 18, -10.5 - g + sway, -4);
    ctx.quadraticCurveTo(-12.5 - g + sway, 0, -11 - g, 0);
    ctx.lineTo(11 + g, 0);
    ctx.quadraticCurveTo(12.5 + g + sway, -1, 10.5 + g + sway, -4);
    ctx.quadraticCurveTo(9.5 + g * 0.3, -h + 18, 4.5, -h + 13);
    ctx.closePath();
  };
  ctx.fillStyle = mix(inner, P.sumi, 0.18); robe(2); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = inner; robe(1); ctx.fill(); ctx.stroke();
  ctx.fillStyle = outer; robe(0); ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke();
  // 外衣の文様: 截金の細い縫い目（裾と襟の線、矩形の格子にしない）
  ctx.strokeStyle = kin; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(-9.6, -3.2); ctx.quadraticCurveTo(0, -5.6, 9.6, -3.2); ctx.moveTo(-3.8, -h + 14); ctx.quadraticCurveTo(0, -h + 21, 3.8, -h + 14); ctx.moveTo(0, -h + 20); ctx.lineTo(0.6, -5); ctx.stroke();
  // 帯（金茶）
  ctx.fillStyle = P.odo; ctx.fillRect(-7.2, -h + 22, 14.4, 3); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.strokeRect(-7.2, -h + 22, 14.4, 3);
  // 後ろの袖（反対の色の裏地が見える）
  ctx.beginPath(); ctx.moveTo(-6, -h + 15); ctx.quadraticCurveTo(-14, -h + 18, -13.5, -h + 27); ctx.lineTo(-8, -h + 27); ctx.quadraticCurveTo(-8, -h + 20, -5, -h + 18); ctx.closePath();
  ctx.fillStyle = outer; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = inner; ctx.fillRect(-13.5, -h + 25.4, 5.5, 1.6);
  // 頭（烏帽子の仕立て人。顔は胡粉ではなく鼠の面＝敵の約束、目は朱）
  ctx.beginPath(); ctx.ellipse(0.5, -h + 8.5, 5, 5.6, 0, 0, Math.PI * 2); ctx.fillStyle = mix(P.kinu, P.usuzumi, 0.45); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4.4, -h + 5.4); ctx.quadraticCurveTo(-3, -h - 3, 3.4, -h - 2.2); ctx.quadraticCurveTo(5.2, -h + 1, 4.8, -h + 5); ctx.closePath(); ctx.fillStyle = P.sumi; ctx.fill();
  eye(ctx, 3, -h + 8.6, 1.05);
  // 前の腕と金の大鋏（開閉: snip 0 閉 → 1 開）
  const hx = 7, hy = -h + 20;
  ctx.beginPath(); ctx.moveTo(4, -h + 15); ctx.quadraticCurveTo(9, -h + 15, hx + 1, hy); ctx.lineTo(hx - 2.4, hy + 1.6); ctx.quadraticCurveTo(5, -h + 19, 2.5, -h + 18); ctx.closePath();
  ctx.fillStyle = outer; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  const op = 0.1 + snip * 0.5;
  for (const sg of [-1, 1]) {
    ctx.save(); ctx.translate(hx + 2, hy); ctx.rotate(sg * op - 0.15);
    ctx.beginPath(); ctx.moveTo(-3, 0); ctx.ellipse(-4.6, 0, 2.2, 1.6, 0, 0, Math.PI * 2); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.6; ctx.stroke(); ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.8; ctx.stroke(); // 指輪
    ctx.beginPath(); ctx.moveTo(-1.5, -1.3 * sg); ctx.quadraticCurveTo(9, -1.8 * sg, 19, -0.3 * sg); ctx.quadraticCurveTo(19.6, 0.2 * sg, 19, 0.5 * sg); ctx.lineTo(-1.5, 1.4 * sg); ctx.closePath();
    ctx.fillStyle = P.kinpaku; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.strokeStyle = rgba(P.gofun, 0.8); ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(2, -0.2 * sg); ctx.lineTo(16, 0); ctx.stroke(); // 刃の光
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(hx + 2, hy, 0.9, 0, Math.PI * 2); ctx.fillStyle = P.sumi; ctx.fill();
  ctx.restore();
}
export function drawB5(ctx: CanvasRenderingContext2D, e: B5T, g: Game) {
  const { x, y, w, h } = e.b, r = g.room, t = e.t;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 反物の予兆（床の上に金泥の破線 2 本・点滅）→ 反物（朱の長い布が床を走る: 波打つ縁と胡粉の鮫小紋。踏むと痛い＝朱）
  if (e.st === 'clothWarn') { ctx.globalAlpha = Math.floor(e.stT * 12) % 2 ? 1 : 0.45; dashLine(ctx, TILE, e.clothY - 1.5, r.pw - TILE, e.clothY - 1.5, P.kindei, 1.4); dashLine(ctx, TILE, e.clothY - 7, r.pw - TILE, e.clothY - 7, P.kindei, 1.0); ctx.globalAlpha = 1; }
  if (e.st === 'cloth') {
    const k = Math.min(1, e.stT / 0.15), x0 = 16, x1 = 16 + (r.pw - 32) * k, top = e.clothY - 5;
    ctx.beginPath(); ctx.moveTo(x0, e.clothY);
    for (let xx = x0; xx <= x1; xx += 3) ctx.lineTo(xx, top + Math.sin(xx * 0.35 + t * 9) * 0.9);
    ctx.lineTo(x1, e.clothY); ctx.closePath();
    ctx.fillStyle = P.shuBlock; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = rgba(P.gofun, 0.8); for (let xx = x0 + 3; xx < x1 - 2; xx += 5) ctx.fillRect(xx + ((xx / 5) % 2) * 2, top + 2.4, 0.9, 0.9);
    ctx.strokeStyle = P.gofun; ctx.lineWidth = 0.5; ctx.beginPath(); for (let xx = x0; xx <= x1; xx += 3) { const yy = top + 1.2 + Math.sin(xx * 0.35 + t * 9) * 0.9; if (xx === x0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); } ctx.stroke();
  }
  // 体色（切替の 0.6 秒前から次の色と点滅）。被ダメージ可能＝体色 ≠ 部屋の色 → 截金の縁が光る
  const warn = e.colorT > e.switchPeriod - 0.6 && Math.floor(t * 12) % 2 === 0;
  const c = warn ? (e.color === 'r' ? 'b' : 'r') : e.color;
  const outer = c === 'r' ? P.shuBlock : P.aiBlock, inner = c === 'r' ? P.aiBlock : P.shuBlock, kin = c === 'r' ? P.kindei : P.gindei;
  const vuln = r.color !== e.color;
  const snip = e.st === 'xWarn' ? Math.min(1, e.stT / 0.3) : e.st === 'xSlash' ? 0 : 0.15 + Math.sin(t * 3) * 0.1;
  if (e.flash > 0) ctx.globalAlpha = 0.6;
  if (vuln) withRim(ctx, x + w / 2, y + h / 2, (cc) => tailorBody(cc, e, x, y, w, h, outer, inner, kin, snip), Math.floor(t * 4) % 2 ? P.kinpaku : P.kindei);
  else tailorBody(ctx, e, x, y, w, h, outer, inner, kin, snip);
  ctx.globalAlpha = 1;
  // 色の切替の予兆: 頭上に次の色の小さな色紙（丹ではなく色そのもの）
  if (e.colorT > e.switchPeriod - 0.6) {
    const nc = e.color === 'r' ? P.aiBlock : P.shuBlock, bx = x + w / 2 - 4, by = y - 12;
    ctx.fillStyle = nc; ctx.fillRect(bx, by, 8, 8); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, 7, 7);
    ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.6; ctx.strokeRect(bx - 1, by - 1, 10, 10);
  }
  // 十字斬り: 予告は金泥の X 破線（点滅）、斬撃は墨の太い払い＋胡粉の刃＋朱の芯
  if (e.st === 'xWarn' || (e.st === 'xSlash' && e.stT < 0.18)) {
    const R = 96, { x: cx, y: cy } = e.xc;
    if (e.st === 'xWarn') {
      ctx.globalAlpha = Math.floor(e.stT * 12) % 2 ? 1 : 0.45;
      dashLine(ctx, cx - R, cy - R, cx + R, cy + R, P.kindei, 1.4); dashLine(ctx, cx + R, cy - R, cx - R, cy + R, P.kindei, 1.4);
      ctx.globalAlpha = 1;
    } else {
      const k = e.stT / 0.18;
      ctx.globalAlpha = 1 - k * 0.6;
      for (const [x0, y0, x1, y1] of [[cx - R, cy - R, cx + R, cy + R], [cx + R, cy - R, cx - R, cy + R]]) {
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
        ctx.strokeStyle = P.sumi; ctx.lineWidth = 5; ctx.stroke();
        ctx.strokeStyle = P.gofun; ctx.lineWidth = 3; ctx.stroke();
        ctx.strokeStyle = P.shu; ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

// ================================================================ B6 風切り凧: 群青と朱の羽をもつ鳥形の大凧。尾の付け根の杭は杭タイルと同じ金の擬宝珠
type B6T = B & { winds: { x0: number; x1: number; cells: [number, number][] }[]; windIdx: number; windT: number; windOff: number; pegPos: () => { x: number; y: number } | null };
function kiteBody(ctx: CanvasRenderingContext2D, e: B6T, cx: number, cy: number, w: number, h: number, warn: boolean, pulled: boolean) {
  const t = e.t, f = e.facing || 1, ph2 = e.phase === 2;
  ctx.save(); ctx.translate(cx, cy); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.rotate((pulled ? 0.25 : Math.sin(t * 1.8) * 0.06) * f);
  const flap = pulled ? -0.3 : Math.sin(t * 3.2) * 0.12;
  // 羽（左右。群青の雨覆と朱の風切羽を交互に。先は丸め、尖らせない）
  for (const sd of [-1, 1]) {
    ctx.save(); ctx.scale(sd, 1); ctx.rotate(flap * sd * -1);
    ctx.beginPath(); ctx.moveTo(4, -6); ctx.quadraticCurveTo(w * 0.5, -h * 0.55, w * 0.62 + 4, -h * 0.2); ctx.quadraticCurveTo(w * 0.68 + 4, -h * 0.02, w * 0.6 + 2, h * 0.1);
    ctx.quadraticCurveTo(w * 0.35, h * 0.2, 4, 6); ctx.closePath();
    ctx.fillStyle = P.gunjo; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.5; ctx.stroke();
    // 風切羽（朱、丸い先）
    for (let k = 0; k < 4; k++) {
      const u = 0.38 + k * 0.08, px = w * u + 2, py = h * (0.05 + k * 0.02);
      ctx.beginPath(); ctx.ellipse(px, py, 4.2, 2.1, 0.5 + k * 0.1, 0, Math.PI * 2);
      ctx.fillStyle = k % 2 ? P.shu : mix(P.shu, P.suou, 0.35); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.stroke();
    }
    // 骨（墨）と雨覆の白緑の縁
    ctx.strokeStyle = P.byakuroku; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(6, -4); ctx.quadraticCurveTo(w * 0.45, -h * 0.4, w * 0.6, -h * 0.16); ctx.stroke();
    ctx.strokeStyle = rgba(P.sumi, 0.8); ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(w * 0.6, -h * 0.05); ctx.stroke();
    ctx.restore();
  }
  // 胴（菱形の紙鳶。胡粉ではなく生成りの紙、群青の縁取り）
  ctx.beginPath(); ctx.moveTo(0, -h * 0.62); ctx.quadraticCurveTo(7, -h * 0.25, 8, 0); ctx.quadraticCurveTo(6, h * 0.35, 0, h * 0.55); ctx.quadraticCurveTo(-6, h * 0.35, -8, 0); ctx.quadraticCurveTo(-7, -h * 0.25, 0, -h * 0.62); ctx.closePath();
  ctx.fillStyle = warn ? P.ni : ph2 ? mix(P.kinu, P.ni, 0.3) : P.kinu; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = P.gunjo; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(0, -h * 0.45); ctx.lineTo(5.6, 0); ctx.lineTo(0, h * 0.4); ctx.lineTo(-5.6, 0); ctx.closePath(); ctx.stroke();
  // 鳥の頭（凧の上端から前へ。墨の嘴、朱の目）
  ctx.save(); ctx.scale(f, 1);
  ctx.beginPath(); ctx.ellipse(2.5, -h * 0.62 - 2, 4, 3.2, -0.3, 0, Math.PI * 2); ctx.fillStyle = P.gunjo; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5.8, -h * 0.62 - 3); ctx.lineTo(11, -h * 0.62 - 1.6); ctx.lineTo(5.6, -h * 0.62 - 0.6); ctx.closePath(); ctx.fillStyle = P.sumi; ctx.fill();
  ctx.beginPath(); ctx.arc(3.4, -h * 0.62 - 2.6, 1.5, 0, Math.PI * 2); ctx.fillStyle = P.kinu; ctx.fill();
  eye(ctx, 3.6, -h * 0.62 - 2.6, 0.95);
  ctx.restore();
  ctx.restore();
}
export function drawB6(ctx: CanvasRenderingContext2D, e: B6T, g: Game) {
  const { x, y, w, h } = e.b, r = g.room, t = e.t, f = e.facing || 1;
  const cx = x + w / 2, cy = y + h / 2;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 第 2 段階: 次に止まる気流の予告（0.6 秒前から列の両縁に丹の破線が点滅）／止まった列の跡は墨の淡い破線
  if (e.phase === 2 && e.winds.length) {
    if (e.windT > 2.4) {
      const nw = e.winds[(e.windIdx + 1) % e.winds.length];
      const ys = Math.min(...nw.cells.map((c) => c[1])) * TILE, ye = (Math.max(...nw.cells.map((c) => c[1])) + 1) * TILE;
      ctx.globalAlpha = Math.floor(t * 12) % 2 ? 1 : 0.45;
      for (const xx of [nw.x0 * TILE + 1.5, (nw.x1 + 1) * TILE - 1.5]) dashLine(ctx, xx, ys, xx, ye, P.ni, 1.6);
      ctx.globalAlpha = 1;
    }
    if (e.windOff >= 0) {
      const ow = e.winds[e.windOff];
      const ys = Math.min(...ow.cells.map((c) => c[1])) * TILE, ye = (Math.max(...ow.cells.map((c) => c[1])) + 1) * TILE;
      ctx.save(); ctx.setLineDash([2, 6]); ctx.strokeStyle = rgba(P.hiwada, 0.45); ctx.lineWidth = 0.7;
      ctx.beginPath(); for (let xx = ow.x0 * TILE + 4; xx < (ow.x1 + 1) * TILE; xx += 8) { ctx.moveTo(xx, ys); ctx.lineTo(xx, ye); } ctx.stroke(); ctx.restore();
    }
  }
  // 尾（吹流し: 群青と白緑の 2 本）と尾の付け根の杭（杭タイルと同じ擬宝珠）
  for (const [k, col] of [[0, P.gunjo], [1, P.byakuroku]] as const) {
    const pts: number[][] = [];
    for (let i = 0; i <= 8; i++) { const u = i / 8; pts.push([cx - f * (k ? 3 : -1) - f * u * 12 + Math.sin(t * 4 + u * 5 + k) * u * 6, y + h + 6 + u * 34]); }
    ctx.fillStyle = P.sumi; brush(ctx, pts, (u) => 2.2 * (1 - u) + 0.9);
    ctx.fillStyle = col; brush(ctx, pts, (u) => 1.6 * (1 - u) + 0.4);
  }
  const pg = e.pegPos();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(cx, y + h - 2); ctx.lineTo(pg ? pg.x : cx, pg ? pg.y - 4 : y + h + 4); ctx.stroke();
  // 凧
  const warn = e.st === 'dartWarn' && Math.floor(e.stT * 12) % 2 === 0, pulled = e.st === 'pulled';
  if (e.flash > 0) ctx.globalAlpha = 0.6;
  withRim(ctx, cx, cy, (c) => kiteBody(c, e, cx, cy, w, h, warn, pulled), P.gofun);
  ctx.globalAlpha = 1;
  if (pg) giboshi(ctx, pg.x, pg.y);
  if (pulled) stun(ctx, cx, y - 6, t);
  void r;
  ctx.restore();
}
