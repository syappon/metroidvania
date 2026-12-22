// A2〜A4 のボス（§7.2）: B2 澱ナマズ / B3 杼の番人 / B4 繭母。予兆は丹の隈か金泥の破線（§2.3）
import { TILE } from '../constants';
import type { Game } from '../game';
import { P, brush, harai, mix, rgba } from './core';
import { eye, withRim } from './foes';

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
