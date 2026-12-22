// A1 の敵（§7）: E1 ほつれ虫 / E2 綿毛蝿 / E3 針鼠 / B1 ハミカジリ。白描（墨線主体）に淡彩。胴は中間明度、目は朱
import type { Enemy } from '../enemies';
import type { Game } from '../game';
import { P, brush, harai, mix, rgba } from './core';

const NEZU = '#8c8378';   // 鼠色（L≈55）
const ODO_D = '#a88442';  // 黄土の陰

function eye(ctx: CanvasRenderingContext2D, x: number, y: number, r = 1) {
  ctx.fillStyle = P.shu; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
function stunSwirl(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6;
  for (let k = 0; k < 3; k++) {
    const a = t * 6 + k * 2.1, px = x + Math.cos(a) * 6, py = y + Math.sin(a) * 2;
    ctx.beginPath(); ctx.arc(px, py, 1.4, a, a + 4.5); ctx.stroke();
  }
}

// E1 ほつれ虫: 糸巻きの輪を連ねた芋虫。体節は黄土と薄墨の交互、脚はほつれた墨の糸
function drawE1(ctx: CanvasRenderingContext2D, e: Enemy) {
  const { x, y, w, h } = e.b; const f = e.facing;
  ctx.save(); ctx.translate(x + w / 2, y + h); ctx.scale(f, 1);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 脚（ほつれた糸）
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5;
  for (let i = 0; i < 4; i++) {
    const lx = -6 + i * 4, ph = Math.sin(e.t * 12 + i * 1.3) * 1.5;
    ctx.beginPath(); ctx.moveTo(lx, -2.5); ctx.quadraticCurveTo(lx + ph, -0.8, lx + ph * 1.4 - 0.6, 0); ctx.stroke();
  }
  // 体節（後ろから前へ）
  const segs = 4;
  for (let i = 0; i < segs; i++) {
    const sx = -5.5 + i * 3.8, bob = Math.sin(e.t * 12 - i * 0.9) * 0.6, r = i === segs - 1 ? 4 : 3.4;
    const cy = -5 + bob - (i === segs - 1 ? 0.4 : 0);
    ctx.beginPath(); ctx.ellipse(sx, cy, r * 0.8, r, 0, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? P.usuzumi : P.odo; ctx.fill();
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
    // 糸巻きの輪（巻き糸の線）
    ctx.strokeStyle = i % 2 ? rgba(P.gofun, 0.35) : rgba(P.sumi, 0.45); ctx.lineWidth = 0.4;
    for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(sx - r * 0.55, cy + k * 1.2); ctx.lineTo(sx + r * 0.55, cy + k * 1.2 - 0.3); ctx.stroke(); }
  }
  // 頭: 朱の点目と触角の糸
  const hx = -5.5 + (segs - 1) * 3.8;
  eye(ctx, hx + 1.8, -6.2, 1);
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(hx + 1, -8.6); ctx.quadraticCurveTo(hx + 3, -11, hx + 4.5 + Math.sin(e.t * 5) * 0.6, -10.4); ctx.stroke();
  // ほどけた尾の糸
  ctx.beginPath(); ctx.moveTo(-8.2, -5); ctx.quadraticCurveTo(-10, -4 + Math.sin(e.t * 7), -11, -2.5); ctx.stroke();
  ctx.restore();
}

// E2 綿毛蝿: 生成り絹の綿玉（L80 以下）＋薄墨の細い翅 2 対。上面に金泥の踏める印
function drawE2(ctx: CanvasRenderingContext2D, e: Enemy) {
  const cx = e.cx, cy = e.cy;
  ctx.save(); ctx.translate(cx, cy);
  const fl = Math.sin(e.t * 30);
  // 翅（2 対）
  ctx.strokeStyle = rgba(P.usuzumi, 0.9); ctx.lineWidth = 0.5; ctx.fillStyle = rgba(P.gofun, 0.25);
  for (const s of [-1, 1]) for (const k of [0, 1]) {
    ctx.save(); ctx.translate(s * 3, -2.5); ctx.rotate(s * (-0.5 - k * 0.45 + fl * 0.35 * s));
    ctx.beginPath(); ctx.ellipse(s * 4.5, 0, 4.6 - k, 1.7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // 綿玉（毛羽立つ輪郭）
  const cotton = '#cbb98f';
  ctx.beginPath();
  for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 2, r = 5.6 + (i % 2 ? 0.7 : -0.2) + Math.sin(e.t * 3 + i) * 0.15; const px = Math.cos(a) * r, py = Math.sin(a) * r; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
  ctx.closePath(); ctx.fillStyle = cotton; ctx.fill();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = rgba(P.usuzumi, 0.6); ctx.lineWidth = 0.4;
  ctx.beginPath(); ctx.arc(-1.2, -1.2, 2.6, 3.4, 5.4); ctx.stroke(); ctx.beginPath(); ctx.arc(1.8, -2.4, 1.4, 4.2, 6.0); ctx.stroke(); // 綿の渦
  // 踏める印（上面の金泥の菱）
  ctx.fillStyle = P.kindei; ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(0, -8.3); ctx.lineTo(1.8, -6.7); ctx.lineTo(0, -5.3); ctx.lineTo(-1.8, -6.7); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 目（朱 2 点）
  eye(ctx, -1.8, 0.4, 0.8); eye(ctx, 1.8, 0.4, 0.8);
  ctx.restore();
}

// E3 針鼠: 針山（針刺し）を背負った鼠。溜め 0.5 秒の間、針が逆立ち根元が丹に点滅
function drawE3(ctx: CanvasRenderingContext2D, e: Enemy) {
  const { x, y, w, h } = e.b; const f = e.facing;
  const wind = e.st === 'windup', charge = e.st === 'charge', stun = e.st === 'stun';
  const shake = wind ? Math.sin(e.t * 60) * 0.8 : 0;
  ctx.save(); ctx.translate(x + w / 2 + shake, y + h); ctx.scale(f, 1);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (charge) { // 突進の筆の擦れ
    ctx.fillStyle = rgba(P.sumi, 0.5);
    for (let k = 0; k < 3; k++) brush(ctx, [[-8, -2 - k * 3], [-14, -2.4 - k * 3], [-20, -2 - k * 3]], harai(1.2));
  }
  // 尾
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(-7, -2.5); ctx.quadraticCurveTo(-11, -1, -10.5, -5 + Math.sin(e.t * 4)); ctx.stroke();
  // 胴（鼠色）
  ctx.beginPath(); ctx.moveTo(-7.5, 0); ctx.quadraticCurveTo(-8.5, -6.5, -2, -7.2); ctx.quadraticCurveTo(5, -7.5, 7.6, -2.8); ctx.quadraticCurveTo(8.6, -0.8, 6.8, 0); ctx.closePath();
  ctx.fillStyle = NEZU; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  // 毛描き
  ctx.strokeStyle = rgba(P.sumi, 0.5); ctx.lineWidth = 0.4;
  for (let k = 0; k < 6; k++) { const px = -5 + k * 2.2; ctx.beginPath(); ctx.moveTo(px, -1.5); ctx.lineTo(px - 0.8, -3); ctx.stroke(); }
  // 耳・目・鼻
  ctx.beginPath(); ctx.ellipse(3.6, -7.4, 1.6, 2, -0.3, 0, Math.PI * 2); ctx.fillStyle = mix(NEZU, P.beni, 0.25); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.stroke();
  eye(ctx, 5.2, -4.4, 1);
  ctx.fillStyle = P.sumi; ctx.beginPath(); ctx.arc(7.9, -2.4, 0.7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.moveTo(7.6, -2.4); ctx.lineTo(10, -3.2); ctx.moveTo(7.6, -2.1); ctx.lineTo(10, -1.6); ctx.stroke();
  // 足
  ctx.fillStyle = P.sumi; const st = Math.sin(e.t * (charge ? 30 : 10));
  ctx.fillRect(-4 + st, -1, 2, 1); ctx.fillRect(3 - st, -1, 2, 1);
  // 針山（背中の針刺し: 丸い布の座＋墨の針）
  const blink = wind && Math.floor(e.stT * 14) % 2 === 0;
  const pin = wind ? 1.6 : 1; // 逆立ち
  ctx.beginPath(); ctx.ellipse(-1.8, -7.2, 5.2, 3.2, 0, Math.PI, 0); ctx.closePath();
  ctx.fillStyle = blink ? P.ni : P.odo; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7;
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + (i + 0.5) / 7 * Math.PI, bx = -1.8 + Math.cos(a) * 4.2, by = -7.2 + Math.sin(a) * 2.6;
    const L = (3 + (i % 2) * 1.2) * pin, aa = a + (wind ? 0 : -0.35);
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(aa) * L, by + Math.sin(aa) * L); ctx.stroke();
    ctx.fillStyle = P.gindei; ctx.beginPath(); ctx.arc(bx + Math.cos(aa) * L, by + Math.sin(aa) * L, 0.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (stun) stunSwirl(ctx, x + w / 2, y - 3, e.t);
}

// B1 ハミカジリ: 墨の毛描きの大鼠、胡粉の前歯、齧った反物を尾のように引きずる。予兆は後ろ足の丹の隈＋地面の擦れ線
function drawB1(ctx: CanvasRenderingContext2D, e: Enemy & { floorY?: number; phase?: number; introT?: number }) {
  const { x, y, w, h } = e.b; const f = e.facing; const st = e.st;
  const ph2 = (e.phase ?? 1) === 2;
  const onCeil = st === 'ceiling' || st === 'hang';
  if (onCeil) { // 落下点の影（墨の楕円）。最終予告は丹の点滅
    const fy = (e.floorY ?? y) + h;
    const warn = st === 'hang' && Math.floor(e.stT * 16) % 2;
    ctx.fillStyle = warn ? rgba(P.ni, 0.7) : rgba(P.sumi, 0.35);
    ctx.beginPath(); ctx.ellipse(x + w / 2, fy - 2, w / 2 + 4, 4, 0, 0, Math.PI * 2); ctx.fill();
    if (warn) { ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.stroke(); }
  }
  const tele = st === 'windup';
  const blink = tele && Math.floor(e.stT * 12) % 2 === 0;
  ctx.save();
  ctx.translate(x + w / 2, y + h);
  if (onCeil || st === 'jump') { ctx.translate(0, -h / 2); ctx.scale(1, -1); ctx.translate(0, h / 2); }
  ctx.scale(f * 0.8, 1); // 頭が判定の前へ大きくはみ出さないように横を詰める
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const t = e.t, run = st === 'charge';
  const breath = Math.sin(t * 3) * 0.5;
  // 予兆: 地面の墨の擦れ線
  if (tele) {
    ctx.fillStyle = rgba(P.sumi, 0.55);
    for (let k = 0; k < 3; k++) brush(ctx, [[-14 - k * 2, -0.6 - k * 0.8], [-22 - k * 3, -0.8 - k * 0.8], [-30 - k * 3, -0.5 - k * 0.8]], harai(1.4));
  }
  if (run) { ctx.fillStyle = rgba(P.sumi, 0.35); for (let k = 0; k < 4; k++) brush(ctx, [[-20, -6 - k * 5], [-30, -6.5 - k * 5], [-42, -6 - k * 5]], harai(1.6)); }
  // 齧った反物（尾のように引きずる）
  const sway = Math.sin(t * 2.2) * 1.5;
  const tail = [[-17, -8], [-24, -5 + sway * 0.3], [-31, -2.5 + sway * 0.6], [-38, -1.5 + sway]];
  ctx.beginPath();
  ctx.moveTo(tail[0][0], tail[0][1] - 2.5);
  for (let i = 1; i < tail.length; i++) ctx.lineTo(tail[i][0], tail[i][1] - 2.5 + (i === tail.length - 1 ? 1 : 0));
  // 齧り口（ぎざぎざ）
  const ex = tail[tail.length - 1][0], ey = tail[tail.length - 1][1];
  ctx.lineTo(ex - 1.5, ey - 1); ctx.lineTo(ex, ey); ctx.lineTo(ex - 1.8, ey + 1); ctx.lineTo(ex, ey + 2.2);
  for (let i = tail.length - 1; i >= 0; i--) ctx.lineTo(tail[i][0], tail[i][1] + 2.5);
  ctx.closePath();
  ctx.fillStyle = mix(P.moegi, P.kinu, 0.35); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  // 反物の文様（朱の小点・横筋）
  ctx.strokeStyle = rgba(P.rokusho, 0.9); ctx.lineWidth = 0.6;
  ctx.beginPath(); for (let i = 0; i + 1 < tail.length; i++) { ctx.moveTo(tail[i][0], tail[i][1]); ctx.lineTo(tail[i + 1][0], tail[i + 1][1]); } ctx.stroke();
  ctx.fillStyle = P.shu; for (let i = 0; i + 1 < tail.length; i++) ctx.fillRect((tail[i][0] + tail[i + 1][0]) / 2, (tail[i][1] + tail[i + 1][1]) / 2 - 1.6, 1, 1);
  // ほつれ糸
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.45;
  for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(ex - 0.5, ey - 1 + k * 1.4); ctx.quadraticCurveTo(ex - 3, ey + k * 1.6 + sway * 0.3, ex - 4.5 - k, ey + 1.5 + k * 1.3); ctx.stroke(); }

  // 後ろ足（予兆で引く・丹の隈）
  const back = tele ? -4 : 0, gait = run ? Math.sin(t * 24) * 3 : 0;
  const leg = (lx: number, hot: boolean) => {
    ctx.beginPath(); ctx.moveTo(lx - 3.5, -9); ctx.quadraticCurveTo(lx - 5, -3, lx - 4.5, 0); ctx.lineTo(lx + 2.5, 0); ctx.quadraticCurveTo(lx + 3.5, -4, lx + 3, -9); ctx.closePath();
    ctx.fillStyle = hot ? P.ni : mix(NEZU, P.sumi, 0.25); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(lx - 3 + k * 2, 0); ctx.lineTo(lx - 3.6 + k * 2, 1); ctx.stroke(); }
  };
  if (tele) { // 予兆: 後ろ腿に丹の隈（予兆の間ずっと）＋後ろ足が丹に点滅
    ctx.fillStyle = rgba(P.ni, 0.85); ctx.beginPath(); ctx.ellipse(-11 + back, -10, 7, 6, 0, 0, Math.PI * 2); ctx.fill();
  }
  leg(-10 + back - gait, blink);
  // 胴（量感のある塊）
  ctx.beginPath();
  ctx.moveTo(-18, -6);
  ctx.bezierCurveTo(-21, -20 - breath, -6, -29 - breath, 6, -25 - breath);
  ctx.bezierCurveTo(14, -23, 19, -16, 20, -9);
  ctx.bezierCurveTo(20.5, -4, 16, -1.5, 10, -2);
  ctx.lineTo(-12, -2);
  ctx.bezierCurveTo(-16, -2, -18, -3.5, -18, -6);
  ctx.closePath();
  const bodyC = ph2 ? mix(NEZU, P.sumi, 0.15) : NEZU;
  ctx.fillStyle = bodyC; ctx.fill();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.5; ctx.stroke();
  if (tele) { ctx.fillStyle = rgba(P.ni, blink ? 0.9 : 0.55); ctx.beginPath(); ctx.ellipse(-11 + back * 0.5, -10, 6.5, 6, -0.3, 0, Math.PI * 2); ctx.fill(); }
  // 毛描き（0.5 の短線の反復。背の稜線に沿って。第2段階は逆立つ）
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5;
  const ridge = (u: number) => { // 背の稜線上の点と法線
    const a = Math.PI * (1.05 - u * 0.95);
    return [Math.cos(a) * 18 + 0.5, -12 + Math.sin(a) * -14 - breath, Math.cos(a), -Math.sin(a)];
  };
  for (let i = 0; i < 26; i++) {
    const u = i / 25, [px, py, nx, ny] = ridge(u), L = ph2 ? 3.2 : 2.2;
    ctx.beginPath(); ctx.moveTo(px - nx * 1.6, py - ny * 1.6); ctx.lineTo(px + nx * (L - 1.6) - 1.0, py + ny * (L - 1.6) + 0.4); ctx.stroke();
  }
  for (let i = 0; i < 14; i++) { // 胴の内側の毛
    const px = -12 + i * 2.2, py = -12 + Math.sin(i * 1.7) * 3;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 1.2, py + 2.2); ctx.stroke();
  }
  // 腹の淡い隈
  ctx.fillStyle = rgba(P.kinu, 0.45); ctx.beginPath(); ctx.ellipse(2, -5, 11, 3, 0, 0, Math.PI * 2); ctx.fill();
  // 前足
  leg(10 + gait, false);
  // 頭
  ctx.beginPath();
  ctx.moveTo(10, -22);
  ctx.bezierCurveTo(16, -26, 24, -20, 27, -13);
  ctx.quadraticCurveTo(28.5, -10.5, 26, -9.5);
  ctx.bezierCurveTo(22, -8, 16, -8, 12, -10);
  ctx.closePath();
  ctx.fillStyle = bodyC; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.5; ctx.stroke();
  // 耳
  ctx.beginPath(); ctx.ellipse(13, -24, 3.6, 4.4, -0.4, 0, Math.PI * 2); ctx.fillStyle = mix(NEZU, P.beni, 0.3); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.arc(13, -23.5, 2, 2.2, 4.4); ctx.stroke();
  // 前歯（胡粉）
  ctx.beginPath(); ctx.rect(23.6, -9.8, 1.6, 3.2); ctx.rect(25.3, -9.8, 1.6, 3.0); ctx.fillStyle = P.gofun; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke();
  // 目（朱の隈）と鼻・髭
  const er = ph2 ? 1.8 : 1.4;
  ctx.fillStyle = rgba(P.shu, 0.35); ctx.beginPath(); ctx.ellipse(19.5, -16.5, er + 1.4, er + 0.6, -0.2, 0, Math.PI * 2); ctx.fill();
  eye(ctx, 19.6, -16.4, er);
  ctx.fillStyle = P.sumi; ctx.beginPath(); ctx.arc(27.4, -12, 1.1, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.4;
  for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(25, -11.5 + k); ctx.quadraticCurveTo(29, -13 + k * 1.6, 32, -14 + k * 2.6 + Math.sin(t * 3 + k) * 0.4); ctx.stroke(); }
  ctx.restore();
  if (st === 'stun') stunSwirl(ctx, x + w / 2, y - 6, t);
}

/** A1 の敵を描く。対象外は false を返す（旧描画へ） */
export function drawFoe(ctx: CanvasRenderingContext2D, e: Enemy, g: Game): boolean {
  const boss = e as Enemy & { bossId?: string };
  let fn: ((c: CanvasRenderingContext2D, e: any) => void) | null = null;
  if (boss.bossId === 'B1') fn = drawB1;
  else if (e.kind === 'E1') fn = drawE1;
  else if (e.kind === 'E2') fn = drawE2;
  else if (e.kind === 'E3') fn = drawE3;
  if (!fn) return false;
  ctx.save();
  if (e.flash > 0) ctx.globalAlpha = 0.55;
  fn(ctx, e);
  ctx.restore();
  void g;
  return true;
}
