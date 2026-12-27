// A1 の敵（§7）: E1 ほつれ虫 / E2 綿毛蝿 / E3 針鼠 / B1 ハミカジリ。白描（墨線主体）に淡彩。胴は中間明度、目は朱
import type { Enemy } from '../enemies';
import type { Game } from '../game';
import { P, brush, harai, mix, rgba, rimOf } from './core';
const TAU = Math.PI * 2;
import { drawB2, drawB3, drawB4, drawB5, drawB6, drawB7, drawB8 } from './bosses';

const NEZU = '#8c8378';   // 鼠色（L≈55）
const ODO_D = '#a88442';  // 黄土の陰

function eye(ctx: CanvasRenderingContext2D, x: number, y: number, r = 1) { // 朱の点目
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
  hamiBody(ctx, { x: e.b.x, y: e.b.y, w: e.b.w, h: e.b.h, f: e.facing, st: e.st, t: e.t, stT: e.stT, phase: e.phase, floorY: e.floorY });
}
/** B1 の体（drawB1 と演出用アクター drawHamiActor で共有。戦闘の見た目は変えない） */
interface HamiBody { x: number; y: number; w: number; h: number; f: number; st: string; t: number; stT: number; phase?: number; floorY?: number; jaw?: number; knot?: (c: CanvasRenderingContext2D) => void; tailFlat?: boolean }
function hamiBody(ctx: CanvasRenderingContext2D, e: HamiBody) {
  const { x, y, w, h } = e; const f = e.f; const st = e.st;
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
  const sway = e.tailFlat ? 0 : Math.sin(t * 2.2) * 1.5;
  const tail = e.tailFlat ? [[-17, -5], [-24, -2.6], [-31, -2.6], [-38, -2.6]] : [[-17, -8], [-24, -5 + sway * 0.3], [-31, -2.5 + sway * 0.6], [-38, -1.5 + sway]];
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
  if (e.jaw) { ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.0; ctx.beginPath(); ctx.moveTo(14, -8.6 + e.jaw); ctx.quadraticCurveTo(20, -6.8 + e.jaw, 25.6, -7.4 + e.jaw); ctx.stroke(); } // 顎（齧る: 演出用だけ）
  ctx.beginPath(); ctx.rect(23.6, -9.8, 1.6, 3.2); ctx.rect(25.3, -9.8, 1.6, 3.0); ctx.fillStyle = P.gofun; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke();
  if (e.knot) e.knot(ctx);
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

// E4 糸吐き蜘蛛: 墨の丸い胴に金泥の幾何の背紋（オリジナルの円紋）、細い鉄線の脚。降りる糸は銀泥
function drawE4(ctx: CanvasRenderingContext2D, e: Enemy & { threadTop?: number }) {
  const cx = e.cx, cy = e.cy, t = e.t, down = e.st !== 'ground';
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (down && e.threadTop) { ctx.strokeStyle = P.gindei; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(cx, e.threadTop); ctx.lineTo(cx, cy - 4); ctx.stroke(); }
  // 脚（4 対、関節で折れる鉄線）
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8;
  for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) {
    const ph = Math.sin(t * (down ? 3 : 9) + i * 1.3 + (sd > 0 ? 0 : 1)) * 0.8;
    const a0 = (-0.9 + i * 0.55), kx = cx + sd * (6 + i * 0.4), ky = cy - 5 + i * 2.6 + ph, fx = cx + sd * (9 + (down ? -1 : 1.5)), fy = cy + (down ? -6 + i * 3.4 : 1 + i * 1.6);
    void a0;
    ctx.beginPath(); ctx.moveTo(cx + sd * 2.5, cy - 1 + i * 0.8); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy + (down ? 0 : 6 - i)); ctx.stroke();
  }
  // 胴（墨に近い暗い鼠）＋頭
  const body = mix(P.sumi, P.usuzumi, 0.45);
  ctx.beginPath(); ctx.ellipse(cx, cy + 0.5, 5.4, 5, 0, 0, Math.PI * 2); ctx.fillStyle = body; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx, cy + 5.6, 3, 2.2, 0, 0, Math.PI * 2); ctx.fillStyle = body; ctx.fill(); ctx.stroke();
  // 背紋: 金泥の二重円と四つの点（オリジナルの円紋）
  ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = P.kindei; ctx.beginPath(); ctx.arc(cx, cy, 1.1, 0, Math.PI * 2); ctx.fill();
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; ctx.fillRect(cx + Math.cos(a) * 3 - 0.5, cy + Math.sin(a) * 3 - 0.5, 1, 1); }
  eye(ctx, cx - 1.2, cy + 5.8, 0.75); eye(ctx, cx + 1.2, cy + 5.8, 0.75);
  ctx.restore();
}

// E5 水泡魚: 鮒形の白描＋白群の淡彩、ひれに流水の線
function drawE5(ctx: CanvasRenderingContext2D, e: Enemy) {
  const { x, y, w, h } = e.b; const f = e.facing, t = e.t;
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(f, 1); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const wag = Math.sin(t * 8) * 1.5, body = mix(P.byakugun, P.usuzumi, 0.35);
  // 尾びれ
  ctx.beginPath(); ctx.moveTo(-5, 0); ctx.quadraticCurveTo(-9, -4 + wag, -11, -5 + wag); ctx.quadraticCurveTo(-9.5, wag * 0.5, -11, 5 + wag); ctx.quadraticCurveTo(-9, 4 + wag, -5, 0);
  ctx.fillStyle = mix(body, P.byakugun, 0.4); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.stroke();
  ctx.strokeStyle = rgba(P.sumi, 0.6); ctx.lineWidth = 0.35; ctx.beginPath(); for (let k = -3; k <= 3; k += 2) { ctx.moveTo(-6, k * 0.3); ctx.quadraticCurveTo(-8.5, k * 0.9 + wag * 0.6, -10.5, k * 1.4 + wag); } ctx.stroke();
  // 胴
  ctx.beginPath(); ctx.moveTo(7.5, 0.5); ctx.bezierCurveTo(6, -5, -2, -5.5, -6, -0.5); ctx.bezierCurveTo(-2, 4.8, 5, 4.6, 7.5, 0.5); ctx.closePath();
  ctx.fillStyle = body; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  // 鱗（白描の弧）と背びれ
  ctx.strokeStyle = rgba(P.sumi, 0.45); ctx.lineWidth = 0.35;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { ctx.beginPath(); ctx.arc(-2 + i * 2.4, -1.4 + j * 2.4, 1.3, -1.2, 1.2); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(-2, -4.2); ctx.quadraticCurveTo(0, -7 + wag * 0.3, 2.5, -4.6); ctx.fillStyle = mix(body, P.byakugun, 0.4); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke();
  ctx.strokeStyle = rgba(P.gofun, 0.7); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(-1, -2.2); ctx.quadraticCurveTo(2, -3, 5, -1.5); ctx.stroke(); // 流水の光
  eye(ctx, 4.6, -1, 0.9);
  ctx.restore();
}

// E6 機織り兵: 胴は機の木枠、冠に緌の武官風。前の盾は筬（檜皮の格子＋金具）、背中は糸が露出して無防備
function drawE6(ctx: CanvasRenderingContext2D, e: Enemy) {
  const { x, y, w, h } = e.b; const f = e.facing, t = e.t, tele = e.st === 'tele', thrust = e.st === 'thrust';
  ctx.save(); ctx.translate(x + w / 2, y + h); ctx.scale(f, 1); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const step = e.st === 'idle' ? Math.sin(t * 8) * 1.2 : 0;
  // 袴（脚の代わり）
  ctx.beginPath(); ctx.moveTo(-5.5, -9); ctx.lineTo(5, -9); ctx.lineTo(6 + step * 0.5, 0); ctx.lineTo(0.8, 0); ctx.lineTo(0, -4); ctx.lineTo(-0.8, 0); ctx.lineTo(-6 - step * 0.5, 0); ctx.closePath();
  ctx.fillStyle = P.usuzumi; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  // 胴: 機の木枠（黄土の枠＋露出した経糸）
  ctx.beginPath(); ctx.rect(-5.5, -19, 10, 10.5); ctx.fillStyle = mix(P.odo, P.hiwada, 0.35); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  ctx.beginPath(); ctx.rect(-3.8, -17.3, 6.6, 7); ctx.fillStyle = P.usuzumi; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.stroke();
  ctx.strokeStyle = rgba(P.kinu, 0.75); ctx.lineWidth = 0.35; ctx.beginPath(); for (let k = -3; k < 3; k += 1.2) { ctx.moveTo(k, -17.2); ctx.lineTo(k, -10.4); } ctx.stroke();
  // 頭（無貌の薄墨）と冠・緌
  ctx.beginPath(); ctx.ellipse(-0.5, -21.6, 3.2, 3, 0, 0, Math.PI * 2); ctx.fillStyle = mix(P.usuzumi, P.odo, 0.25); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.9; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-3.6, -23.4); ctx.lineTo(-3, -26.6); ctx.lineTo(2.2, -26.6); ctx.lineTo(2.8, -23.4); ctx.closePath(); ctx.fillStyle = P.sumi; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-0.6, -26.6); ctx.quadraticCurveTo(-4.5, -29.5, -6.5, -27.5); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.stroke(); // 纓
  for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(-0.4 + sd * 3.6, -22.4, 1.8, sd > 0 ? -1.4 : Math.PI - 1.7, sd > 0 ? 1.7 : Math.PI + 1.4); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.stroke(); } // 緌（扇形の房）
  eye(ctx, 1.4, -21.8, 0.8);
  // 槍（筬の後ろ。予兆で引き、突きで前へ）
  const reach = thrust ? 20 : tele ? -3 : 2;
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-6 + reach * 0.3, -13); ctx.lineTo(10 + reach, -13); ctx.stroke();
  ctx.strokeStyle = P.gindei; ctx.lineWidth = 0.7; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(10 + reach, -14.4); ctx.lineTo(13.5 + reach, -13); ctx.lineTo(10 + reach, -11.6); ctx.closePath(); ctx.fillStyle = P.shu; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.stroke();
  if (tele) { ctx.fillStyle = rgba(P.ni, Math.floor(e.stT * 14) % 2 ? 0.9 : 0.55); ctx.beginPath(); ctx.ellipse(3, -15.5, 3.2, 2.4, 0, 0, Math.PI * 2); ctx.fill(); } // 予兆: 肩に丹の隈
  // 盾 = 筬（前面）: 檜皮の格子、金泥の金具
  ctx.beginPath(); ctx.rect(5.2, -20, 4.2, 15); ctx.fillStyle = P.hiwada; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = rgba(P.odo, 0.85); ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = -19; k < -5; k += 1.4) { ctx.moveTo(5.6, k); ctx.lineTo(9, k); } ctx.stroke();
  ctx.fillStyle = P.kindei; for (const yy of [-20.5, -6.4]) { ctx.fillRect(4.8, yy, 5, 1.6); }
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.4; for (const yy of [-20.5, -6.4]) ctx.strokeRect(4.8, yy, 5, 1.6);
  ctx.restore();
}

// E7 胞子嚢: 宝珠形の袋。膨張で黄土→丹へ。口がほどけて弾を吐く
function drawE7(ctx: CanvasRenderingContext2D, e: Enemy) {
  const cx = e.cx, by = e.b.y + e.b.h, t = e.t;
  const swell = Math.max(0, e.stT - 2.0) / 0.5, burst = e.stT < 0.25;
  const k = 1 + swell * 0.35, col = mix(P.odo, P.ni, Math.min(1, swell));
  ctx.save(); ctx.translate(cx, by); ctx.scale(k, k); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const breathe = Math.sin(t * 2) * 0.3;
  // 根元の糸
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.beginPath(); for (const sd of [-1, 1]) { ctx.moveTo(sd * 3, -1); ctx.quadraticCurveTo(sd * 5, -0.3, sd * 6.5, 0); } ctx.stroke();
  // 宝珠の袋（先は丸める）
  ctx.beginPath(); ctx.moveTo(0, -14.5 - breathe); ctx.bezierCurveTo(1.6, -12, 6.6 + breathe, -10, 6.4 + breathe, -5); ctx.bezierCurveTo(6.2, -1, 3, 0, 0, 0); ctx.bezierCurveTo(-3, 0, -6.2, -1, -6.4 - breathe, -5); ctx.bezierCurveTo(-6.6 - breathe, -10, -1.6, -12, 0, -14.5 - breathe); ctx.closePath();
  ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = rgba(P.sumi, 0.45); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(-3.5, -3); ctx.quadraticCurveTo(0, -9, 3.5, -3); ctx.moveTo(-4.5, -6); ctx.quadraticCurveTo(0, -12, 4.5, -6); ctx.stroke(); // 縫い目
  // 口の結び（弾を吐いた直後はほどける）
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.beginPath();
  if (burst) { for (let i = -1; i <= 1; i++) { ctx.moveTo(0, -14.5); ctx.quadraticCurveTo(i * 2, -16.5, i * 3.4, -17.5 + Math.abs(i)); } }
  else { ctx.moveTo(-1.3, -13.6); ctx.lineTo(1.3, -13.6); }
  ctx.stroke();
  eye(ctx, -1.8, -6.2, 0.8); eye(ctx, 1.8, -6.2, 0.8);
  ctx.restore();
}

// E8 色影: 朱/藍の切り絵の影法師（裾の広がった重ね衣の人型、顔なし。目は朱）。§2.5 の 3 状態
//   実体＝ベタ＋截金の縁（墨 1px の外に金泥/銀泥 0.6）／非実体＝α0.25＋截金の破線の輪郭だけ／
//   実体化中 0.4 秒＝塗りが胡粉⇔色の 8Hz 点滅。輪郭（墨＋截金＋内側の色の帯）と朱の目は変えない（ツムギの白点滅と区別: review-2 §5）
let shadeP: Path2D | null = null;
function shadePath(): Path2D {
  if (shadeP) return shadeP;
  const p = new Path2D(); // 足元中心が原点、前 = +x
  p.moveTo(-1.5, -24.2);
  p.bezierCurveTo(2.6, -24.6, 5.2, -21.8, 4.6, -18.4);   // 被り物の頭
  p.quadraticCurveTo(4.2, -16.6, 3.0, -15.6);
  p.quadraticCurveTo(6.8, -14.4, 7.6, -10.2);            // 前の肩と袖
  p.quadraticCurveTo(8.4, -7.6, 6.6, -6.4);
  p.quadraticCurveTo(5.4, -5.8, 5.0, -7.0);
  p.quadraticCurveTo(5.6, -3.2, 7.4, 0);                 // 裾の広がり
  p.lineTo(-7.6, 0);
  p.quadraticCurveTo(-6.4, -3.0, -5.6, -6.6);
  p.quadraticCurveTo(-8.6, -7.4, -8.4, -10.6);           // 後ろの袖
  p.quadraticCurveTo(-7.6, -14.6, -3.6, -15.8);
  p.quadraticCurveTo(-5.4, -18.0, -4.8, -20.6);
  p.quadraticCurveTo(-4.2, -23.6, -1.5, -24.2);
  p.closePath();
  return (shadeP = p);
}
function drawE8(ctx: CanvasRenderingContext2D, e: Enemy & { color: 'r' | 'b'; matT: number }, g: Game) {
  const { x, y, w, h } = e.b, f = e.facing || 1;
  const solid = e.tangible(g), col = e.color === 'r' ? P.shuBlock : P.aiBlock, kin = e.color === 'r' ? P.kindei : P.gindei;
  const blink = solid && e.matT > 0 && Math.floor(e.matT * 16) % 2 === 0;
  const path = shadePath();
  ctx.save(); ctx.translate(x + w / 2, y + h); ctx.scale(f, 1); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (!solid) { // 非実体: 塗り α0.25＋截金の破線だけ
    ctx.globalAlpha *= 0.25; ctx.fillStyle = col; ctx.fill(path); ctx.globalAlpha /= 0.25;
    ctx.setLineDash([2, 2]); ctx.strokeStyle = kin; ctx.lineWidth = 0.75; ctx.stroke(path); ctx.setLineDash([]);
    ctx.globalAlpha *= 0.5; eye(ctx, 2.2, -19.6, 0.8); ctx.restore(); return;
  }
  e8Solid(ctx, path, col, kin, blink);
  ctx.restore();
}
/** E8 の実体の絵（足元中心が原点に translate 済み） */
function e8Solid(ctx: CanvasRenderingContext2D, path: Path2D, col: string, kin: string, blink: boolean) {
  ctx.strokeStyle = kin; ctx.lineWidth = 2.3; ctx.stroke(path);           // 截金の縁（墨の外に 0.65）
  ctx.fillStyle = blink ? P.gofun : col; ctx.fill(path);
  ctx.save(); ctx.clip(path);
  ctx.strokeStyle = col; ctx.lineWidth = 3.4; ctx.stroke(path);           // 内側の色の帯（点滅中も朱/藍の輪郭が残る）
  // 重ね衣: 裾の下の衣（明度だけ変えた色）と襟の截金
  ctx.fillStyle = blink ? mix(P.gofun, col, 0.25) : mix(col, P.sumi, 0.25);
  ctx.beginPath(); ctx.moveTo(-8, 0); ctx.quadraticCurveTo(0, -3.4, 8, 0); ctx.lineTo(8, 1); ctx.lineTo(-8, 1); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = kin; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(-3.2, -15.4); ctx.quadraticCurveTo(0, -12.4, 3.0, -15.2); ctx.moveTo(-6.4, -1.2); ctx.quadraticCurveTo(0, -4.4, 6.4, -1.2); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke(path);
  // 目（墨の輪に朱。朱の影法師の上でも沈まない）
  ctx.fillStyle = P.sumi; ctx.beginPath(); ctx.ellipse(2.3, -19.6, 1.5, 1.05, 0, 0, Math.PI * 2); ctx.fill();
  eye(ctx, 2.3, -19.6, 0.85);
}
/** 色影の礼（ST-1 §12.8 A5_19、E8 の差分 bow）: 2 コマ（各 0.5 秒。u 0..1 で 0〜0.5 が 1 コマ目＝上体 30° 前、0.5〜1 が 2 コマ目＝45°＋頭を下げる）。
 *  実体の絵のまま（ロック中は止まった敵の扱い＝実体化の点滅なし）。x,yFeet は足元中心、facing は前の向き */
export function drawE8Bow(ctx: CanvasRenderingContext2D, x: number, yFeet: number, u: number, color: 'r' | 'b', facing: 1 | -1 = 1) {
  const col = color === 'r' ? P.shuBlock : P.aiBlock, kin = color === 'r' ? P.kindei : P.gindei, path = shadePath();
  const a = (u < 0.5 ? 30 : 45) * Math.PI / 180, hip = -8;
  ctx.save(); ctx.translate(x, yFeet); ctx.scale(facing, 1); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.save(); ctx.beginPath(); ctx.rect(-14, hip, 28, 12); ctx.clip(); e8Solid(ctx, path, col, kin, false); ctx.restore();   // 腰から下はそのまま
  ctx.save(); ctx.translate(0, hip); ctx.rotate(a); ctx.translate(0, -hip);                                                  // 腰から上を前へ倒す
  ctx.beginPath(); ctx.rect(-14, -30, 28, 30 + hip + 0.6); ctx.clip();
  if (u >= 0.5) { ctx.translate(2.3, -19.6); ctx.rotate(0.2); ctx.translate(-2.3, 19.6); } // 頭を下げる（目の辺りで 0.2rad）
  e8Solid(ctx, path, col, kin, false); ctx.restore();
  ctx.restore();
}

// E9 凧鳥: 菱形の紙鳶に鷺の頭、尾は細い吹流し（白緑と群青）。降下前に丹の隈
function drawE9(ctx: CanvasRenderingContext2D, e: Enemy, g: Game) {
  const cx = e.cx, cy = e.cy, t = e.t, f = e.facing || 1, dive = e.st === 'dive';
  const p = g.player;
  const soon = !dive && e.stT > 0.7 && Math.abs(p.cx - cx) < 56 && p.cy > cy + 16; // 降下の条件に近い（予兆。状態は読むだけ）
  ctx.save(); ctx.translate(cx, cy); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const tilt = dive ? Math.atan2(e.b.vy, Math.abs(e.b.vx) + 60) * 0.6 : Math.sin(t * 2.2) * 0.12;
  // 尾の吹流し（2 本、白緑と群青）
  for (const [k, c] of [[0, P.byakuroku], [1, P.gunjo]] as const) {
    const pts: number[][] = [];
    for (let i = 0; i <= 6; i++) { const u = i / 6; pts.push([-f * (2 + u * 4) + (k ? 1.5 : -1.5) + Math.sin(t * 7 + u * 4 + k) * u * 2.2, 5 + u * 13]); }
    ctx.fillStyle = c; brush(ctx, pts, (u) => 1.8 * (1 - u) + 0.4);
    ctx.fillStyle = rgba(P.sumi, 0.6); brush(ctx, pts, (u) => 0.35);
  }
  ctx.rotate(tilt * f); ctx.scale(f, 1);
  const sq = dive ? 0.7 : 1; // 降下中は帆を畳む
  // 帆（菱形の紙鳶。辺は少し膨らませる）
  ctx.beginPath(); ctx.moveTo(0, -7.5); ctx.quadraticCurveTo(5.6 * sq, -4.2, 9.5 * sq, 0); ctx.quadraticCurveTo(5.4 * sq, 4.2, 0, 7); ctx.quadraticCurveTo(-5.4 * sq, 4.2, -9.5 * sq, 0); ctx.quadraticCurveTo(-5.6 * sq, -4.2, 0, -7.5); ctx.closePath();
  ctx.fillStyle = mix(P.odo, P.usuzumi, 0.3); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  // 群青の縁取り文様と骨（墨）
  ctx.strokeStyle = P.gunjo; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(0, -5.2); ctx.lineTo(6.6 * sq, 0); ctx.lineTo(0, 4.8); ctx.lineTo(-6.6 * sq, 0); ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = rgba(P.sumi, 0.7); ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(0, -7.5); ctx.lineTo(0, 7); ctx.moveTo(-9.5 * sq, 0); ctx.quadraticCurveTo(0, -2.2, 9.5 * sq, 0); ctx.stroke();
  if (soon && Math.floor(e.t * 10) % 2 === 0) { ctx.fillStyle = rgba(P.ni, 0.85); ctx.beginPath(); ctx.ellipse(0, 1, 3.6, 2.8, 0, 0, Math.PI * 2); ctx.fill(); }
  // 鷺の頭（薄墨の小さな頭と墨の嘴、朱の目）
  ctx.beginPath(); ctx.ellipse(8.6 * sq + 1.2, -3.6, 2.4, 1.9, -0.3, 0, Math.PI * 2); ctx.fillStyle = mix(P.usuzumi, P.kinu, 0.35); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(10.6 * sq + 1.2, -4.2); ctx.lineTo(15 * sq + 1, -3.2); ctx.lineTo(10.6 * sq + 1.2, -2.8); ctx.closePath(); ctx.fillStyle = P.sumi; ctx.fill();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(6.4 * sq, -2.2); ctx.quadraticCurveTo(7.6 * sq, -4.4, 8.6 * sq, -3.6); ctx.stroke(); // 首
  eye(ctx, 9.4 * sq + 1.2, -4, 0.75);
  ctx.restore();
}

// E10 霜の薄絹: 宙に垂れた薄絹（白群を差した胡粉）。墨 1px の輪郭と朱の目で地から離す。撃つ 0.4 秒前は絹の裾に丹の隈（§2.3）
function drawE10(ctx: CanvasRenderingContext2D, e: Enemy) {
  const cx = e.cx, y = e.b.y, t = e.t, tele = e.st === 'tele';
  const wob = Math.sin(t * 6) * 1.6, wob2 = Math.cos(t * 5) * 1.4;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (tele && Math.floor(e.stT * 12) % 2 === 0) { ctx.fillStyle = rgba(P.ni, 0.85); ctx.beginPath(); ctx.ellipse(cx, y + 11, 8, 7, 0, 0, Math.PI * 2); ctx.fill(); }
  // 吊り糸（銀泥）
  ctx.strokeStyle = rgba(P.usuzumi, 0.8); ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(cx, y - 6); ctx.lineTo(cx, y + 1); ctx.stroke();
  // 薄絹（上は細く、裾は広がって波打つ。3 枚の重ね）
  const sil = mix(P.gofun, P.byakugun, 0.35);
  for (const [k, col, a] of [[1, mix(sil, P.usuzumi, 0.25), 0.9], [0, sil, 1]] as const) {
    ctx.beginPath(); ctx.moveTo(cx - 1.5, y);
    ctx.quadraticCurveTo(cx - 5 - k * 2, y + 7, cx - 7 - wob - k * 2, y + 18);
    ctx.quadraticCurveTo(cx - 3.5, y + 16 + wob2, cx, y + 18.5); ctx.quadraticCurveTo(cx + 3.5, y + 16 - wob2, cx + 7 + wob + k * 2, y + 18);
    ctx.quadraticCurveTo(cx + 5 + k * 2, y + 7, cx + 1.5, y); ctx.closePath();
    ctx.globalAlpha = a; ctx.fillStyle = col; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = P.sumi; ctx.lineWidth = k ? 0.6 : 1; ctx.stroke();
  }
  // 絹の襞（薄墨）と霜の点
  ctx.strokeStyle = rgba(P.usuzumi, 0.7); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(cx - 1, y + 4); ctx.quadraticCurveTo(cx - 3, y + 11, cx - 3.5 - wob * 0.5, y + 16); ctx.moveTo(cx + 1, y + 4); ctx.quadraticCurveTo(cx + 2.5, y + 11, cx + 3 + wob * 0.5, y + 16); ctx.stroke();
  // 目（墨の隈に朱の点を 2 つ）
  ctx.fillStyle = P.sumi; ctx.beginPath(); ctx.ellipse(cx - 1.8, y + 7.5, 1.3, 1, 0, 0, Math.PI * 2); ctx.ellipse(cx + 1.8, y + 7.5, 1.3, 1, 0, 0, Math.PI * 2); ctx.fill();
  eye(ctx, cx - 1.8, y + 7.5, 0.75); eye(ctx, cx + 1.8, y + 7.5, 0.75);
  ctx.restore();
}

// ---------------------------------------------------------------- 暗い地の金泥の縁（§2.4-6: 墨の輪郭の外側に金泥 0.5px）
let rimC: HTMLCanvasElement | null = null, rimX: CanvasRenderingContext2D | null = null, rimS = 0;
const RIM_W = 160, RIM_H = 120;
/** fn で描いた絵のシルエットを金泥で 0.5px 外へずらして下に敷く（スクラッチは 1 枚を使い回す） */
export function withRim(ctx: CanvasRenderingContext2D, bx: number, by: number, fn: (c: CanvasRenderingContext2D) => void, color: string = P.kindei) {
  const s = Math.max(1, Math.round(ctx.getTransform().a));
  if (!rimC || rimS !== s) { rimC = document.createElement('canvas'); rimC.width = RIM_W * s; rimC.height = RIM_H * s; rimX = rimC.getContext('2d')!; rimS = s; }
  const x = rimX!;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, rimC.width, rimC.height);
  x.setTransform(s, 0, 0, s, (-bx + RIM_W / 2) * s, (-by + RIM_H / 2) * s);
  fn(x);
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, rimC.width, rimC.height); x.globalCompositeOperation = 'source-over';
  const d = 0.6;
  for (const [ox, oy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) ctx.drawImage(rimC, 0, 0, rimC.width, rimC.height, bx - RIM_W / 2 + ox, by - RIM_H / 2 + oy, RIM_W, RIM_H);
  fn(ctx);
}

/** ボスの予兆の「体ごとの明滅」（最終修正: playtest art-1 §8-3。体の一部の色だけでは細密な胴に埋もれる）:
 *  fn のシルエットを color で d px 外へずらして 8 方向に敷き（輪郭の発光）、描いた後に同じシルエットを tint の濃さで体全体に重ねる */
export function withGlow(ctx: CanvasRenderingContext2D, bx: number, by: number, fn: (c: CanvasRenderingContext2D) => void, color: string, d: number, tint: number) {
  const s = Math.max(1, Math.round(ctx.getTransform().a));
  if (!rimC || rimS !== s) { rimC = document.createElement('canvas'); rimC.width = RIM_W * s; rimC.height = RIM_H * s; rimX = rimC.getContext('2d')!; rimS = s; }
  const x = rimX!;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, rimC.width, rimC.height);
  x.setTransform(s, 0, 0, s, (-bx + RIM_W / 2) * s, (-by + RIM_H / 2) * s);
  fn(x);
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, rimC.width, rimC.height); x.globalCompositeOperation = 'source-over';
  const a0 = ctx.globalAlpha;
  for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4; ctx.drawImage(rimC, 0, 0, rimC.width, rimC.height, bx - RIM_W / 2 + Math.cos(an) * d, by - RIM_H / 2 + Math.sin(an) * d, RIM_W, RIM_H); }
  fn(ctx);
  if (tint > 0) { ctx.globalAlpha = a0 * tint; ctx.drawImage(rimC, 0, 0, rimC.width, rimC.height, bx - RIM_W / 2, by - RIM_H / 2, RIM_W, RIM_H); ctx.globalAlpha = a0; }
}

// ---------------------------------------------------------------- ハミカジリの演出用の絵（ART_BIBLE §11.4）
export type HamiPose = 'run' | 'bite' | 'gnaw' | 'turn' | 'windup' | 'throw' | 'shadow' | 'tail';
export const HAMI_POSES: HamiPose[] = ['run', 'bite', 'gnaw', 'turn', 'windup', 'throw', 'shadow', 'tail'];
/** fn の絵のシルエットを color 一色で、α で置く（輪郭なしの影法師。スクラッチは withRim と共有） */
function silhouette(ctx: CanvasRenderingContext2D, bx: number, by: number, fn: (c: CanvasRenderingContext2D) => void, color: string, alpha: number) {
  const s = Math.max(1, Math.round(ctx.getTransform().a));
  if (!rimC || rimS !== s) { rimC = document.createElement('canvas'); rimC.width = RIM_W * s; rimC.height = RIM_H * s; rimX = rimC.getContext('2d')!; rimS = s; }
  const x = rimX!;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, rimC.width, rimC.height);
  x.setTransform(s, 0, 0, s, (-bx + RIM_W / 2) * s, (-by + RIM_H / 2) * s);
  fn(x);
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, rimC.width, rimC.height); x.globalCompositeOperation = 'source-over';
  const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * alpha;
  ctx.drawImage(rimC, 0, 0, rimC.width, rimC.height, bx - RIM_W / 2, by - RIM_H / 2, RIM_W, RIM_H);
  ctx.globalAlpha = a0;
}
type KnotFn = (ctx: CanvasRenderingContext2D, x: number, y: number, size: 18 | 24, state: 'whole' | 'gnawed' | 'unravel', u: number, time: number) => void;
let knotFn: KnotFn | null = null;
/** 要の結び目の描画を受け取る（opening.ts から。循環 import を避ける） */
export function setHamiKnot(fn: KnotFn) { knotFn = fn; }
/** ハミカジリの演出用アクター（ワールド座標。足元中央）。shadow/tail は視差 0.3 の座標で呼ぶ */
export function drawHamiActor(ctx: CanvasRenderingContext2D, x: number, yFeet: number, pose: HamiPose, u: number, facing: 1 | -1, time: number, opt?: { knot?: boolean }) {
  const U = Math.max(0, Math.min(1, u));
  const base: HamiBody = { x: x - 20, y: yFeet - 28, w: 40, h: 28, f: facing, st: 'idle', t: time, stT: 0 };
  const mouthKnot = (state: 'whole' | 'gnawed', dx = 26.5, dy = -6.5) => (c: CanvasRenderingContext2D) => { if (!knotFn) return; c.save(); c.translate(dx, dy); c.scale(1 / 0.8, 1); knotFn(c, 0, 0, 18, state, 0, time); c.restore(); };
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  switch (pose) {
    case 'run': hamiBody(ctx, { ...base, st: 'charge', knot: opt?.knot ? mouthKnot('whole', 27.5, -3.5) : undefined }); break;
    case 'bite': { // 前足を柱に掛け体を 30° 起こし、首を 2 回振る。噛み切った瞬間に墨の糸くず 4 本と金泥の糸くず 3 本が散る
      const px = x - facing * 8, py = yFeet, shake = Math.sin(U * 2 * TAU) * 0.13 * (U < 0.7 ? 1 : 0);
      ctx.translate(px, py); ctx.rotate(-facing * (0.52 + shake)); ctx.translate(-px, -py);
      hamiBody(ctx, { ...base, st: 'idle', jaw: U < 0.7 ? Math.abs(Math.sin(U * 2 * TAU)) : 0, knot: U >= 0.7 && opt?.knot !== false ? mouthKnot('whole', 27.5, -3.5) : undefined });
      if (U > 0.55) {
        const k = (U - 0.55) / 0.45, mx = x + facing * 22, my = yFeet - 8;
        ctx.globalAlpha = 1 - k;
        for (let i = 0; i < 7; i++) {
          const a = -Math.PI / 2 + (i - 3) * 0.55 + (i % 2) * 0.2, d = 3 + k * 12, sx0 = mx + Math.cos(a) * d * facing, sy0 = my + Math.sin(a) * d + k * k * 6;
          ctx.fillStyle = i < 4 ? P.sumi : P.kindei; brush(ctx, [[sx0, sy0], [sx0 + 1.6 * facing, sy0 + 1], [sx0 + 2.8 * facing, sy0 + 0.3]], harai(i < 4 ? 0.8 : 0.9));
        }
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 'gnaw': { // 巣の奥で座り、前足で結び目（18px）を抱えて齧る。顎が 4Hz で上下 1px、金泥の糸くずが 1 秒に 2 本落ちる
      const jaw = 0.5 + 0.5 * Math.sin(time * TAU * 4);
      ctx.translate(x, yFeet); ctx.rotate(-facing * 0.18); ctx.translate(-x, -yFeet);
      hamiBody(ctx, { ...base, st: 'idle', jaw, tailFlat: true, knot: mouthKnot('gnawed', 22.5, -2 + jaw * 0.6) });
      for (let i = 0; i < 2; i++) { const ph = (time * 2 + i * 0.5) % 1, fx = x + facing * (20 + i * 3), fy = yFeet - 6 + ph * 7; ctx.globalAlpha = 1 - ph; ctx.fillStyle = P.kindei; brush(ctx, [[fx, fy], [fx + 1, fy + 1.2], [fx + 0.6, fy + 2.4]], harai(0.7)); }
      ctx.globalAlpha = 1;
      break;
    }
    case 'turn': { // 振り返り: 横の縮尺を +0.8→0→−0.8 へ（中間は体を 2px 沈めて厚みを見せる）
      let sx = Math.cos(U * Math.PI); if (Math.abs(sx) < 0.16) sx = 0.16 * (sx < 0 ? -1 : 1);
      const sink = 2 * (1 - Math.min(1, Math.abs(Math.cos(U * Math.PI)) / 0.5));
      hamiBody(ctx, { ...base, y: base.y + Math.max(0, sink), f: facing * sx });
      break;
    }
    case 'windup': { // 戦闘の予兆と同じ絵（丹の隈・擦れ線＋体ごとの明滅）
      const stT = (time % 0.6), on = Math.floor(stT * 12) % 2 === 0;
      withGlow(ctx, x, yFeet - 18, (c) => hamiBody(c, { ...base, st: 'windup', stT }), on ? P.ni : P.gofun, on ? 2 : 1.4, on ? 0.6 : 0.2);
      break;
    }
    case 'throw': { // 頭を上へ振って結び目を放る（0.3 秒）。結び目の弧は呼ぶ側で drawKanameKnot を動かす
      const px = x - facing * 8, a = Math.sin(U * Math.PI) * 0.4;
      ctx.translate(px, yFeet); ctx.rotate(-facing * a); ctx.translate(-px, -yFeet);
      hamiBody(ctx, { ...base, st: 'idle', knot: U < 0.45 ? mouthKnot('gnawed', 27.5, -3.5) : undefined });
      break;
    }
    case 'shadow': { // 背景の影法師: 薄墨 0.6 倍、輪郭なし、α0.28。走りの形で反物の尾がたなびく
      silhouette(ctx, x, yFeet - 10, (c) => { c.translate(x, yFeet); c.scale(0.6, 0.6); c.translate(-x, -yFeet); hamiBody(c, { ...base, st: 'charge' }); }, P.usuzumi, 0.28);
      break;
    }
    case 'tail': { // 大鼠の後ろ半分（尻・蹴り出す後ろ足）と反物の尾が右へ滑って消える（1 秒）。shadow と同じ薄墨・輪郭なし
      // opening-2: 尾だけ 0.6 倍・α0.28 では見落とされた（opening-1 §3 S5）。0.95 倍に、尻と後ろ足を足し、α0.36（地 L79 の上で L64＝背景の帯の下端）
      const off = U * 46, fade = U < 0.8 ? 1 : (1 - U) / 0.2, px = x + off * facing; // 演出は u を進めず x を動かす（u は AD 一覧用）
      silhouette(ctx, px, yFeet - 10, (c) => {
        c.translate(px, yFeet); c.scale(facing * 0.95, 0.95); c.fillStyle = '#000';
        const run = Math.sin(time * TAU * 4);
        c.beginPath(); c.ellipse(-6, -9, 10, 7, -0.12, 0, TAU); c.fill(); // 尻（前は画面外＝上段の向こうへ抜けた所）
        c.beginPath(); c.moveTo(-12, -6); c.lineTo(-6, -5); c.lineTo(-14 - run * 2, -0.6); c.lineTo(-19 - run * 2, 0); c.lineTo(-18 - run * 2, -1.6); c.closePath(); c.fill(); // 蹴り出す後ろ足
        const sw = Math.sin(time * 2.2) * 1.5, T = [[-15, -9], [-24, -6 + sw * 0.3], [-33, -3 + sw * 0.6], [-42, -2 + sw]];
        c.beginPath(); c.moveTo(T[0][0], T[0][1] - 3); for (let i = 1; i < 4; i++) c.lineTo(T[i][0], T[i][1] - 3);
        c.lineTo(T[3][0] - 1.5, T[3][1] + 1); c.lineTo(T[3][0], T[3][1] + 2.6); for (let i = 3; i >= 0; i--) c.lineTo(T[i][0], T[i][1] + 3); c.closePath(); c.fill();
      }, P.usuzumi, 0.36 * Math.max(0, fade));
      break;
    }
  }
  ctx.restore();
}

/** 敵を描く。対象外は false を返す（旧描画へ） */
/** ST-1 §12.2: 夜の A1（空の時刻 3・4）の敵の縁の色（鳥の子）。null で縁なし（既定＝変更前と同じ） */
let nightRim: string | null = null;
export function setNightRim(c: string | null) { nightRim = c; }
export function drawFoe(ctx: CanvasRenderingContext2D, e: Enemy, g: Game): boolean {
  const boss = e as Enemy & { bossId?: string };
  let fn: ((c: CanvasRenderingContext2D, e: any, g: Game) => void) | null = null;
  if (boss.bossId === 'B1') fn = drawB1;
  else if (boss.bossId === 'B2') { drawB2(ctx, e as any, g); return true; }
  else if (boss.bossId === 'B3') { drawB3(ctx, e as any, g); return true; }
  else if (boss.bossId === 'B4') { drawB4(ctx, e as any, g); return true; }
  else if (boss.bossId === 'B5') { drawB5(ctx, e as any, g); return true; }
  else if (boss.bossId === 'B6') { drawB6(ctx, e as any, g); return true; }
  else if (boss.bossId === 'B7') { drawB7(ctx, e as any, g); return true; }
  else if (boss.bossId === 'B8') { drawB8(ctx, e as any, g); return true; }
  else if (e.kind === 'E1') fn = drawE1;
  else if (e.kind === 'E2') fn = drawE2;
  else if (e.kind === 'E3') fn = drawE3;
  else if (e.kind === 'E4') fn = drawE4;
  else if (e.kind === 'E5') fn = drawE5;
  else if (e.kind === 'E6') fn = drawE6;
  else if (e.kind === 'E7') fn = drawE7;
  else if (e.kind === 'E8') fn = drawE8;
  else if (e.kind === 'E9') fn = drawE9;
  else if (e.kind === 'E10') fn = drawE10;
  if (!fn) return false;
  ctx.save();
  if (e.flash > 0) ctx.globalAlpha = 0.55;
  const rim = rimOf(g.room.def.area) ?? nightRim;
  if (boss.bossId === 'B1' && e.st === 'windup') { // B1 突進の溜め（0.6 秒）: 体全体が丹に明滅＋輪郭が光る（旧描画の「体全体が朱に点滅」と同等以上）
    const on = Math.floor(e.stT * 12) % 2 === 0;
    withGlow(ctx, e.cx, e.cy - 4, (c) => fn!(c, e, g), on ? P.ni : P.gofun, on ? 2 : 1.4, on ? 0.6 : 0.2);
  } else if (rim && !boss.bossId && e.kind !== 'E8') withRim(ctx, e.cx, e.cy, (c) => fn!(c, e, g), rim); // 色影は自前の截金の縁（非実体は縁なし）
  else fn(ctx, e, g);
  ctx.restore();
  return true;
}

export { eye };
