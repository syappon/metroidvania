// DESIGN §10.1 描画（アセットなし）
import { drawPogoRing } from './art/tsumugi';
import { TILE, VIEW_H, VIEW_W } from './constants';
import { AREAS } from './rooms';
import { ITEM_BY_ID } from './items';
import type { Game } from './game';
import { roundRect } from './player';
import { drawDecos } from './deco';
import { artOn, drawWorldArt, drawHudArt } from './art';
import { hudTouch } from './mobile/layout';
import { getOpView, type OpView } from './art/opening';
import { touchRects } from './art/hud';

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

export function drawWorld(ctx: CanvasRenderingContext2D, g: Game, time: number) {
  if (artOn(g.room.def.area)) { drawWorldArt(ctx, g, time); return; } // 絵巻描画（ART_BIBLE）。#classic で旧描画
  const r = g.room, area = AREAS[r.def.area];
  const sx = g.shakeT > 0 ? (Math.random() - 0.5) * 4 : 0, sy = g.shakeT > 0 ? (Math.random() - 0.5) * 4 : 0;
  const cx = Math.round(g.cam.x + sx), cy = Math.round(g.cam.y + sy);
  // 背景 + 2層視差
  ctx.fillStyle = area.bg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.strokeStyle = shade(area.bg, 0.12); ctx.lineWidth = 2;
  for (let i = -1; i < 6; i++) {
    const ox = -((cx * 0.2) % 160) + i * 160;
    ctx.beginPath(); ctx.moveTo(ox, 60 - cy * 0.1 % 40); ctx.bezierCurveTo(ox + 50, 10, ox + 110, 130, ox + 160, 60 - cy * 0.1 % 40); ctx.stroke();
    for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(ox + k * 26, 180); ctx.lineTo(ox + k * 26 + 6, 186); ctx.stroke(); }
  }
  ctx.lineWidth = 1; ctx.strokeStyle = shade(area.bg, 0.2);
  for (let i = 0; i < 20; i++) {
    const x = ((i * 53 - cx * 0.5) % (VIEW_W + 40) + VIEW_W + 40) % (VIEW_W + 40) - 20;
    const len = 20 + (i * 37) % 60;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + Math.sin(time + i) * 2, len); ctx.stroke();
  }
  const op = getOpView();
  if (op?.rift && r.def.area === 'A1' && !['A1_01', 'A1_06', 'A1_09', 'A1_13'].includes(r.def.id)) drawRiftClassic(ctx, op, cx);
  ctx.save();
  ctx.translate(-cx, -cy);
  drawDecos(ctx, r.def.deco, false, area, time); // 背景の装飾（梁・樹・溶鉱炉・旗など）
  if (op) drawOpWorldClassic(ctx, op, g, time, false);
  // タイル
  const x0 = Math.max(0, Math.floor(cx / TILE)), x1 = Math.min(r.tw - 1, Math.floor((cx + VIEW_W) / TILE));
  const y0 = Math.max(0, Math.floor(cy / TILE)), y1 = Math.min(r.th - 1, Math.floor((cy + VIEW_H) / TILE));
  const fg = area.fg, top = area.acc, dark = shade(fg, -0.35), weave = shade(fg, -0.15);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const c = r.tiles[ty][tx]; const X = tx * TILE, Y = ty * TILE;
    if (r.override.has(ty * r.tw + tx)) { ctx.fillStyle = '#504030'; ctx.fillRect(X, Y, TILE, TILE); }
    switch (c) {
      case '#': case 'h': case 'x': {
        ctx.fillStyle = fg; ctx.fillRect(X, Y, TILE, TILE);
        const above = ty > 0 ? r.tiles[ty - 1][tx] : '#';
        if (!'#hxI'.includes(above)) { ctx.fillStyle = top; ctx.fillRect(X, Y, TILE, 1); }
        const below = ty < r.th - 1 ? r.tiles[ty + 1][tx] : '#';
        if (!'#hxI'.includes(below)) { ctx.fillStyle = dark; ctx.fillRect(X, Y + TILE - 2, TILE, 2); }
        if ((tx + ty) % 2 === 0) { ctx.strokeStyle = weave; ctx.beginPath(); ctx.moveTo(X, Y + TILE); ctx.lineTo(X + TILE, Y); ctx.stroke(); }
        if (c === 'h') { ctx.strokeStyle = shade(fg, -0.25); ctx.beginPath(); ctx.moveTo(X + 4, Y + 3); ctx.lineTo(X + 7, Y + 8); ctx.lineTo(X + 5, Y + 13); ctx.stroke(); }
        if (c === 'x') {
          ctx.strokeStyle = '#2a2018'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(X + 2, Y + 3); ctx.lineTo(X + 8, Y + 8); ctx.lineTo(X + 6, Y + 14); ctx.moveTo(X + 8, Y + 8); ctx.lineTo(X + 14, Y + 6); ctx.stroke(); ctx.lineWidth = 1;
        }
        break;
      }
      case 'I':
        ctx.fillStyle = '#e8f0f4'; ctx.fillRect(X, Y, TILE, TILE);
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(X + 3, Y, 2, TILE); ctx.fillRect(X + 10, Y, 1, TILE); break;
      case '=':
        ctx.fillStyle = shade(fg, 0.1); ctx.fillRect(X, Y, TILE, 5);
        ctx.fillStyle = top; ctx.fillRect(X, Y, TILE, 1);
        ctx.strokeStyle = dark; ctx.beginPath(); ctx.moveTo(X + 3, Y + 5); ctx.lineTo(X + 3, Y + 8); ctx.moveTo(X + 12, Y + 5); ctx.lineTo(X + 12, Y + 8); ctx.stroke(); break;
      case '^':
        ctx.fillStyle = '#d0d0d8';
        for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(X + k * 5 + 1, Y + TILE); ctx.lineTo(X + k * 5 + 3.5, Y + 6); ctx.lineTo(X + k * 5 + 6, Y + TILE); ctx.fill(); }
        break;
      case '|':
        ctx.fillStyle = 'rgba(230,200,220,0.45)'; ctx.fillRect(X + 2, Y, TILE - 4, TILE);
        ctx.fillStyle = 'rgba(255,240,250,0.6)'; for (let k = 0; k < 3; k++) ctx.fillRect(X + 3 + k * 4, Y, 1, TILE); break;
      case '~': {
        ctx.fillStyle = 'rgba(110,80,200,0.5)'; ctx.fillRect(X, Y, TILE, TILE);
        const surf = ty > 0 && r.tiles[ty - 1][tx] !== '~';
        if (surf) { ctx.strokeStyle = 'rgba(200,180,255,0.9)'; ctx.beginPath(); for (let k = 0; k <= 16; k += 4) ctx.lineTo(X + k, Y + 1 + Math.sin(time * 4 + (tx * 16 + k) * 0.3)); ctx.stroke(); }
        break;
      }
      case 'o':
        ctx.fillStyle = '#b0b8c8'; ctx.beginPath(); ctx.arc(X + 8, Y + 8, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(X + 6, Y + 6, 2, 2); break;
      case 'r': case 'b': {
        const solid = r.color === c; const col = c === 'r' ? '#e04a3a' : '#3a5ae0';
        if (solid) { ctx.fillStyle = col; ctx.fillRect(X, Y, TILE, TILE); ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(X, Y, TILE, 1); }
        else {
          // 非実体: 明るい色の破線の輪郭＋斜線の模様（暗い背景〈A8 など〉に藍が溶けないように: PT R4 §8-4）
          const lt = c === 'r' ? '#ffa090' : '#a0b8ff';
          ctx.globalAlpha = 0.55; ctx.strokeStyle = lt; ctx.setLineDash([3, 2]);
          ctx.strokeRect(X + 0.5, Y + 0.5, TILE - 1, TILE - 1); ctx.setLineDash([]);
          ctx.globalAlpha = 0.3; ctx.beginPath();
          for (let k = 4; k < TILE * 2; k += 6) { const a = Math.min(k, TILE), b = Math.max(0, k - TILE); ctx.moveTo(X + a, Y + b); ctx.lineTo(X + b, Y + a); }
          ctx.stroke(); ctx.globalAlpha = 1;
        }
        break;
      }
      case 'w':
        ctx.fillStyle = 'rgba(255,255,230,0.5)';
        for (let k = 0; k < 3; k++) { const yy = (Y + 16 - ((time * 60 + k * 6 + tx * 5) % 16)); ctx.fillRect(X + 3 + k * 5, yy, 1, 2); }
        break;
    }
  }
  // 凍結床（B7）
  for (const ic of g.ice) { ctx.fillStyle = `rgba(210,245,255,${ic.t < 0.5 && Math.floor(ic.t * 12) % 2 ? 0.35 : 0.75})`; ctx.fillRect(ic.x0 * TILE, ic.y * TILE - 2, (ic.x1 - ic.x0 + 1) * TILE, 5); }
  // エンティティ
  for (const e of g.ents) {
    if (e.kind === 'item' && !e.taken) drawItem(ctx, e.id, e.x + 8, e.y + 8 + Math.sin(time * 3) * 2, time);
    else if (e.kind === 'save') drawWheel(ctx, e.x + 8, e.y + 2, time, g.saveSpinT > 0, g.st.checkRoom === r.def.id ? g.checkFlashT : 0);
    else if (e.kind === 'warp') drawWarp(ctx, e.x + 8, e.y + 4, time, g.st.warps.has(r.def.area));
    else if (e.kind === 'crusher') {
      const hh = Math.max(4, e.h * (e.ext ?? 1));
      ctx.fillStyle = '#6a3a2a'; ctx.fillRect(e.x + 6, e.y - 4, e.w - 12, 4);
      ctx.fillStyle = (e.ext ?? 1) < 1 && (e.ext ?? 1) > 0 ? '#c8704a' : '#8a4a32';
      ctx.fillRect(e.x + 1, e.y, e.w - 2, hh);
      ctx.fillStyle = '#d8b080'; ctx.fillRect(e.x + 1, e.y + hh - 3, e.w - 2, 3);
      ctx.strokeStyle = '#3a1a10'; for (let k = 6; k < hh - 3; k += 8) { ctx.beginPath(); ctx.moveTo(e.x + 3, e.y + k); ctx.lineTo(e.x + e.w - 3, e.y + k); ctx.stroke(); }
    }
    else if (e.kind === 'lore') { ctx.fillStyle = '#8a7a60'; ctx.fillRect(e.x + 3, e.y + 2, 10, 14); ctx.strokeStyle = area.acc; ctx.strokeRect(e.x + 5.5, e.y + 4.5, 5, 8); }
    else if (e.kind === 'door' && !e.open && e.def.props?.knots) {
      // 芯の門: 結び目 7 つ（縫い留めた数だけ光る）
      ctx.fillStyle = '#3a103a'; ctx.fillRect(e.x + 1, e.y, 14, e.h);
      const n = g.knotCount();
      for (let i = 0; i < e.def.props.knots; i++) { ctx.fillStyle = i < n ? '#ff3ad0' : '#5a3050'; ctx.beginPath(); ctx.arc(e.x + 8, e.y + 6 + i * (e.h - 12) / Math.max(1, e.def.props.knots - 1), 2.5, 0, Math.PI * 2); ctx.fill(); }
    }
    else if (e.kind === 'door' && !e.open) {
      const key = e.def.props?.key;
      ctx.fillStyle = key ? '#806040' : '#5a4a3a'; ctx.fillRect(e.x + 2, e.y, 12, e.h);
      ctx.strokeStyle = '#2a2018'; for (let i = 0; i < e.h / 8; i++) { ctx.beginPath(); ctx.moveTo(e.x + 2, e.y + i * 8); ctx.lineTo(e.x + 14, e.y + i * 8); ctx.stroke(); }
      if (key) { ctx.fillStyle = '#ffd060'; ctx.beginPath(); ctx.arc(e.x + 8, e.y + e.h / 2, 3, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.fillStyle = '#c0b0a0'; const dir = e.def.props?.oneWay === 'R' ? 1 : -1; ctx.beginPath(); ctx.moveTo(e.x + 8 + dir * 4, e.y + e.h / 2); ctx.lineTo(e.x + 8 - dir * 3, e.y + e.h / 2 - 4); ctx.lineTo(e.x + 8 - dir * 3, e.y + e.h / 2 + 4); ctx.fill(); }
    }
  }
  for (const gr of g.grains) { ctx.fillStyle = '#f0e0b0'; ctx.beginPath(); ctx.arc(gr.x, gr.y, 2, 0, Math.PI * 2); ctx.fill(); }
  for (const e of g.enemies) e.draw(ctx, g);
  for (const p of g.projs) p.draw(ctx);
  if (op) drawOpWorldClassic(ctx, op, g, time, true);
  if (g.mode === 'dying') drawUnravel(ctx, g, 0.6 - g.dyingT);
  else g.player.draw(ctx, true);
  drawPogoRing(ctx, g.pogoFx, '#ffffff');
  for (const p of g.particles) { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, 2, 2); }
  ctx.globalAlpha = 1;
  drawDecos(ctx, r.def.deco, true, area, time); // 前景の装飾
  ctx.restore();
  if (g.fadeT > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, g.fadeT / 0.2)})`; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
}

// ---------------------------------------------------------------- 導入演出の旧描画（OPENING: #classic でも演出は進む。絵は簡易版）
function drawRiftClassic(ctx: CanvasRenderingContext2D, op: OpView, cx: number) {
  const rv = op.rift!; if (rv.stage <= 0) return;
  const ox = VIEW_W - 300 - cx * 0.2 % 1, w = rv.stage >= 5 ? 0 : [0, 10, 7, 5, 2][rv.stage] * rv.open;
  ctx.save();
  if (w > 0) { ctx.fillStyle = '#5a3a78'; ctx.beginPath(); ctx.moveTo(ox, 70); ctx.quadraticCurveTo(ox + 90, 52 - w, ox + 180, 34); ctx.quadraticCurveTo(ox + 90, 52 + w, ox, 70); ctx.fill(); }
  ctx.strokeStyle = rv.stage >= 5 ? '#d4ad4a' : '#d23a7a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ox, 70); ctx.quadraticCurveTo(ox + 90, 52, ox + 180, 34); ctx.stroke();
  if (rv.stage < 5) { ctx.beginPath(); ctx.moveTo(ox + 180, 34); ctx.quadraticCurveTo(ox + 220, 60, ox + 250, 82); ctx.stroke(); ctx.beginPath(); ctx.arc(ox + 252, 82, 5, 0, Math.PI * 2); ctx.stroke(); }
  if (rv.shadow > 0) { ctx.globalAlpha = rv.shadow; ctx.fillStyle = '#0c070c'; ctx.fillRect(ox + 238, 60, 8, 20); }
  ctx.restore();
}
function drawOpWorldClassic(ctx: CanvasRenderingContext2D, op: OpView, g: Game, time: number, front: boolean) {
  if (!front) {
    if (op.kaname) { const k = op.kaname; ctx.fillStyle = '#7a5434'; ctx.fillRect(k.x - 4, k.yFloor - 72, 9, 72); if (k.state === 'tied' || k.state === 'restored') { ctx.fillStyle = '#d4ad4a'; ctx.beginPath(); ctx.arc(k.x, k.yFloor - 78, 10, 0, Math.PI * 2); ctx.fill(); } }
    for (const a of op.actors ?? []) if (a.who === 'hami' && a.layer === 'bg') { ctx.fillStyle = 'rgba(80,70,60,0.3)'; ctx.fillRect(a.x - 14 + g.cam.x * 0.7, a.yFeet - 14 + g.cam.y * 0.7, 28, 14); }
    return;
  }
  for (const n of op.npcs ?? []) {
    const h = n.who === 'yori' ? 31 : 17, w = n.who === 'crowd' ? 40 : n.who === 'yori' ? 14 : 10;
    ctx.fillStyle = n.who === 'yori' ? '#6b3f2a' : '#d9c89e'; ctx.fillRect(n.who === 'crowd' ? n.x : n.x - w / 2, n.yFeet - h, w, h);
    ctx.fillStyle = n.who === 'yori' ? '#a8adb3' : '#e6d6b0'; ctx.fillRect(n.who === 'crowd' ? n.x + 2 : n.x - 4, n.yFeet - h - 5, 8, 6);
    if (n.mark) text(ctx, n.mark, n.x, n.yFeet - h - 9 + Math.sin(time * 5), '#ffffff', 'center', 9);
  }
  for (const a of op.actors ?? []) {
    if (a.who === 'knot') { ctx.fillStyle = a.state === 'unravel' ? `rgba(212,173,74,${1 - a.u})` : '#d4ad4a'; ctx.beginPath(); ctx.arc(a.x, a.y, a.size / 2 - 2, 0, Math.PI * 2); ctx.fill(); continue; }
    if (a.layer !== 'fg') continue;
    ctx.fillStyle = '#7a6a5a'; ctx.beginPath(); ctx.ellipse(a.x, a.yFeet - 12, 20, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff6040'; ctx.fillRect(a.x + a.facing * 12, a.yFeet - 18, 2, 2);
    if (a.knot) { ctx.fillStyle = '#d4ad4a'; ctx.beginPath(); ctx.arc(a.x + a.facing * 22, a.yFeet - 10, 6, 0, Math.PI * 2); ctx.fill(); }
  }
  if (op.guide) {
    const p = g.player, sx = p.cx, sy = p.feet - 25, d = Math.hypot(op.guide.tx - sx, op.guide.ty - sy) || 1, L = 160 * (1 - op.guide.rewind);
    ctx.strokeStyle = 'rgba(30,26,23,0.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + (op.guide.tx - sx) / d * L, sy + (op.guide.ty - sy) / d * L); ctx.stroke();
  }
}
type R4 = { x: number; y: number; w: number; h: number };
let cprobe: CanvasRenderingContext2D | null = null;
const GOTHIC = (size: number) => `${size}px "Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",sans-serif`;
/** 旧描画の字の外接矩形（中央揃え。text() と同じ字体） */
function textBoxC(lines: string[], cx: number, y0: number, lh: number, size: number): R4 | null {
  if (!lines.length) return null;
  const x = cprobe ??= document.createElement('canvas').getContext('2d')!; x.font = GOTHIC(size);
  let l = 1e9, r = -1e9, t = 1e9, b = -1e9;
  lines.forEach((ln, j) => { const m = x.measureText(ln), y = y0 + j * lh; l = Math.min(l, cx - m.width / 2); r = Math.max(r, cx + m.width / 2 + 0.5); t = Math.min(t, y - (m.actualBoundingBoxAscent || size * 0.88)); b = Math.max(b, y + 0.5 + (m.actualBoundingBoxDescent || size * 0.12)); });
  return { x: l - 0.5, y: t - 0.5, w: r - l + 1, h: b - t + 1 };
}
const hitR = (a: R4, b: R4) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** 旧描画の「次へ」の札（TEXT §TX-2.3 と同じ規則: 帯の外、下 3px・右寄せ。吹き出しは糸と反対の側。入らなければ上） */
function placeCardC(label: string, band: R4, avoid: R4[], side: 'L' | 'R' = 'R', above = 13): R4 {
  const x = cprobe ??= document.createElement('canvas').getContext('2d')!; x.font = GOTHIC(8);
  const w = Math.ceil(x.measureText(label).width) + 4, h = 12, cx = (v: number) => Math.max(2, Math.min(VIEW_W - 2 - w, Math.round(v)));
  const x0 = side === 'L' ? band.x + 2 : band.x + band.w - 2 - w;
  const bad = (c: R4) => c.y + c.h > VIEW_H - 4 || c.y < 2 || avoid.some((a) => hitR(c, a));
  const cands = [{ x: cx(x0), y: band.y + band.h + 3, w, h }, { x: cx(x0), y: band.y - above - (h - 10), w, h }, { x: cx(band.x + 2), y: band.y + band.h + 3, w, h }];
  return cands.find((c) => !bad(c)) ?? cands[0];
}
/** 旧描画で避ける矩形（左上の体力・糸量、目的、右上の部屋名、タッチの操作部） */
export function classicAvoid(g: Game, op: OpView | null): R4[] {
  const st = g.st, out: R4[] = [{ x: 4, y: 4, w: Math.max(st.maxHp * 13 + 6, st.maxEnergy * 1.6 + 4), h: 24 }, { x: VIEW_W - 130 - hudTouch.roomShift, y: 4, w: 126, h: 16 }];
  if (op?.objective) out.push({ x: 4, y: 31, w: op.objective.text.length * 9 + 16, h: 12 });
  return [...out, ...touchRects(g)];
}
export type CLayout = { kind: string; rect: R4; textRect: R4 | null; markRect: R4 | null; nextRect: R4 | null; box: R4 };
/** 旧描画（#classic）の帯の配置（drawOpHudClassic と同じ。テスト用にも） */
export function classicCaptionLayouts(g: Game, op: OpView | null = getOpView()): CLayout[] {
  const out: CLayout[] = []; if (!op) return out;
  const avoid = classicAvoid(g, op);
  let topY = 6;
  for (const c of op.captions ?? []) {
    const w = 220, h = 8 + c.lines.length * 13;
    let x = VIEW_W / 2 - w / 2, y = topY;
    if (c.kind === 'say' && c.anchor) { x = Math.max(6, Math.min(VIEW_W - w - 6, c.anchor.x - w / 2)); y = Math.max(46, Math.min(VIEW_H - h - 6, c.anchor.y - h - 8)); } else topY += h + 4;
    const rect = { x, y, w, h }, side = c.kind === 'say' && c.anchor && Math.max(x + 6, Math.min(x + w - 6, c.anchor.x)) > x + w / 2 ? 'L' : 'R';
    out.push({ kind: c.kind, rect, box: rect, textRect: textBoxC(c.lines, x + w / 2, y + 15, 13, 10), markRect: c.wait ? { x: x + w - 12, y: y + h - 12, w: 7, h: 10 } : null,
      nextRect: c.wait && c.next ? placeCardC(c.next, rect, avoid, side, c.kind === 'say' ? 7 + 13 : 13) : null });
  }
  return out;
}
/** 旧描画の取得帯の配置 */
export function classicBannerLayout(g: Game): CLayout | null {
  const b = g.banner; if (!b) return null;
  const bY = b.low ? 150 : g.lesson ? 100 : 70, rect = { x: VIEW_W / 2 - 130, y: bY, w: 260, h: 52 };
  const t1 = textBoxC([b.title], VIEW_W / 2, bY + 21, 20, 14)!, t2 = textBoxC([b.desc], VIEW_W / 2, bY + 41, 12, 9)!;
  const tr = { x: Math.min(t1.x, t2.x), y: t1.y, w: Math.max(t1.x + t1.w, t2.x + t2.w) - Math.min(t1.x, t2.x), h: t2.y + t2.h - t1.y };
  return { kind: 'banner', rect, box: rect, textRect: tr, markRect: b.wait ? { x: rect.x + rect.w - 12, y: rect.y + rect.h - 12, w: 7, h: 10 } : null, nextRect: b.wait?.next ? placeCardC(b.wait.next, rect, classicAvoid(g, getOpView())) : null };
}
function drawMarkC(ctx: CanvasRenderingContext2D, m: R4, t: number) {
  const yy = m.y + m.h - 1 - Math.sin(t * Math.PI * 2);
  ctx.fillStyle = '#f0d090'; ctx.beginPath(); ctx.moveTo(m.x, yy - 7); ctx.lineTo(m.x + 7, yy - 7); ctx.lineTo(m.x + 3.5, yy); ctx.closePath(); ctx.fill();
}
/** 「次へ」の札: 鳥の子の下地（α0.85・角丸 2px・文字の外に 2px）に墨の字（text-3 §3-3） */
function drawCardC(ctx: CanvasRenderingContext2D, r: R4, label: string, a: number) {
  ctx.globalAlpha = a * 0.85; ctx.fillStyle = '#e6d6b0'; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 2); ctx.fill();
  ctx.globalAlpha = a * 0.9; text(ctx, label, r.x + r.w - 2, r.y + 9, '#1e1a17', 'right', 8); ctx.globalAlpha = a;
}
function drawOpHudClassic(ctx: CanvasRenderingContext2D, op: OpView, time: number, g: Game) {
  if (op.objective) { const a = op.objective.hi > 0 ? 1 : 0.7; ctx.globalAlpha = a; text(ctx, `▸ ${op.objective.text}`, 6, 40, op.objective.hi > 0 ? '#ffe8a0' : '#e0d8c0', 'left', 9); ctx.globalAlpha = 1; }
  const L = classicCaptionLayouts(g, op);
  (op.captions ?? []).forEach((c, ci) => {
    const lines = c.lines; let left = c.chars;
    const shown = lines.map((l) => { const n = Math.max(0, Math.min(l.length, left)); left -= l.length; return l.slice(0, n); });
    const a = Math.min(1, c.inT / 0.2) * (1 - Math.min(1, c.outK)); if (a <= 0) return;
    const { x, y, w, h } = L[ci].rect;
    ctx.globalAlpha = a;
    ctx.fillStyle = c.kind === 'voice' ? 'rgba(12,7,12,0.9)' : 'rgba(10,8,6,0.75)'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = c.kind === 'voice' ? '#d23a7a' : '#f0d090'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (c.speaker) text(ctx, c.speaker, x + 4, y - 2, '#f0d090', 'left', 8);
    shown.forEach((l, i) => text(ctx, l, x + w / 2, y + 15 + i * 13, c.kind === 'voice' ? '#ff7ab0' : '#f0e8d0', 'center', 10));
    if (c.wait) { // 送り待ちの印 ▼（TEXT §2.4）と、帯の外の「次へ」の札（§TX-2.3）
      drawMarkC(ctx, L[ci].markRect!, c.waitT ?? time);
      if (c.next && L[ci].nextRect) drawCardC(ctx, L[ci].nextRect!, c.next, a);
    }
    ctx.globalAlpha = 1;
  });
  if (op.skipTag) { const x = VIEW_W - 64 - hudTouch.roomShift, y = 26; ctx.fillStyle = 'rgba(10,8,6,0.7)'; ctx.fillRect(x, y, 58, 16); text(ctx, '飛ばす ▸▸', x + 29, y + 12, '#f0e8d0', 'center', 9); }
  if (op.skipHint && op.skipHint < 1) { ctx.globalAlpha = 1 - op.skipHint; text(ctx, op.skipText ?? 'もう一度で飛ばす', VIEW_W - 10, VIEW_H - 10, '#f0e8d0', 'right', 8); ctx.globalAlpha = 1; }
}

function drawUnravel(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const p = g.player; ctx.strokeStyle = '#efe6d0';
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2; const d = t * 80;
    ctx.globalAlpha = Math.max(0, 1 - t / 0.6);
    ctx.beginPath(); ctx.moveTo(p.cx, p.cy); ctx.quadraticCurveTo(p.cx + Math.cos(a) * d * 0.5, p.cy - d * 0.3, p.cx + Math.cos(a) * d, p.cy + Math.sin(a) * d); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawItem(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, time: number) {
  const it = ITEM_BY_ID[id]; if (!it) return;
  ctx.save();
  ctx.globalAlpha = 0.35 + Math.sin(time * 4) * 0.15; ctx.fillStyle = '#fff4c0';
  ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  switch (it.kind) {
    case 'major': ctx.fillStyle = '#ffd040'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? 3 : 7; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.fill(); break;
    case 'hp': ctx.fillStyle = '#ff6080'; ctx.beginPath(); ctx.arc(x - 2.5, y - 1, 3, 0, Math.PI * 2); ctx.arc(x + 2.5, y - 1, 3, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - 5.5, y); ctx.lineTo(x, y + 6); ctx.lineTo(x + 5.5, y); ctx.fill(); break;
    case 'energy': ctx.fillStyle = '#80d0ff'; ctx.fillRect(x - 3, y - 6, 6, 12); ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 5, y - 6, 10, 2); ctx.fillRect(x - 5, y + 4, 10, 2); break;
    case 'atk': ctx.strokeStyle = '#e0e8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 5, y + 5); ctx.lineTo(x + 5, y - 5); ctx.stroke(); ctx.lineWidth = 1; break;
    case 'passive': ctx.strokeStyle = '#d0a0ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1; break;
    case 'map': ctx.fillStyle = '#c0e0a0'; ctx.fillRect(x - 6, y - 4, 12, 9); ctx.strokeStyle = '#506040'; ctx.strokeRect(x - 5.5, y - 3.5, 11, 8); break;
    case 'key': ctx.fillStyle = '#ffd060'; ctx.beginPath(); ctx.arc(x - 2, y, 3, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(x, y - 1, 7, 2); ctx.fillRect(x + 5, y, 2, 3); break;
  }
  ctx.restore();
}
function drawWheel(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, spin: boolean, flash = 0) {
  const a = spin ? time * 20 : time * 0.5;
  if (flash > 0) { // 復活地点の登録: 一瞬光る
    ctx.save(); ctx.globalAlpha = Math.min(1, flash / 0.35) * 0.8; ctx.fillStyle = '#fff4c0';
    ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  ctx.strokeStyle = '#d8b080'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 6; i++) { const b = a + i / 6 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(b) * 8, y + Math.sin(b) * 8); ctx.stroke(); }
  ctx.fillStyle = '#806040'; ctx.fillRect(x - 6, y + 8, 12, 6); ctx.lineWidth = 1;
}
function drawWarp(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, active: boolean) {
  ctx.fillStyle = '#504030'; ctx.fillRect(x - 8, y + 6, 16, 6);
  ctx.strokeStyle = active ? '#a0f0ff' : '#808080';
  ctx.beginPath(); ctx.moveTo(x, y - 8 + Math.sin(time * 3) * 2); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 6, y); ctx.closePath(); ctx.stroke();
}

export function drawHud(ctx: CanvasRenderingContext2D, g: Game, time: number) {
  if (artOn(g.room.def.area)) { drawHudArt(ctx, g, time); return; }
  const st = g.st;
  const op = getOpView();
  if (op) drawOpHudClassic(ctx, op, time, g);
  for (let i = 0; i < st.maxHp; i++) {
    const x = 10 + i * 13, y = 10; const full = i < st.hp;
    ctx.fillStyle = full ? '#ff7090' : '#503040';
    ctx.beginPath(); ctx.arc(x - 2.5, y, 3, 0, Math.PI * 2); ctx.arc(x + 2.5, y, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 5.5, y + 1); ctx.lineTo(x, y + 7); ctx.lineTo(x + 5.5, y + 1); ctx.fill();
  }
  const w = st.maxEnergy * 1.6;
  ctx.fillStyle = '#202830'; ctx.fillRect(6, 21, w + 2, 6);
  ctx.fillStyle = st.energy >= 30 ? '#a0e0ff' : '#5080a0'; ctx.fillRect(7, 22, st.energy * 1.6, 4);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(7 + 30 * 1.6, 21, 1, 6);
  const rs = hudTouch.roomShift; // タッチ時は 止・図 を避けて左へ（MOBILE §2.3）
  if (g.canDye()) { ctx.fillStyle = st.color === 'r' ? '#e04a3a' : '#3a5ae0'; ctx.fillRect(VIEW_W - 18 - rs, 8, 10, 10); ctx.strokeStyle = '#fff'; ctx.strokeRect(VIEW_W - 18.5 - rs, 7.5, 11, 11); }
  text(ctx, `${AREAS[g.room.def.area].name} ${g.room.def.name ?? ''}`, VIEW_W - 26 - rs, 16, '#e0d8c0', 'right', 9);
  if (g.boss && g.bossActive && !g.boss.dead) {
    const b = g.boss; const bw = hudTouch.on ? 160 : 200, by = hudTouch.on ? 34 : VIEW_H - 16; // タッチ時は上端へ（§3.2）
    ctx.fillStyle = '#201010'; ctx.fillRect(VIEW_W / 2 - bw / 2 - 1, by, bw + 2, 7);
    ctx.fillStyle = '#e05040'; ctx.fillRect(VIEW_W / 2 - bw / 2, by + 1, bw * Math.max(0, b.hp) / b.maxHp, 5);
    text(ctx, b.name, VIEW_W / 2, hudTouch.on ? by + 17 : by - 4, '#ffd0c0', 'center', 9);
  }
  if (g.bossBannerT > 0 && g.boss) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 100, VIEW_W, 40);
    text(ctx, `結び目 ― ${g.boss.name}`, VIEW_W / 2, 126, '#ffe0c0', 'center', 16);
  }
  if (g.banner) {
    const b = g.banner;
    // ツムギが画面の上半分なら帯は下寄り（150〜）、下半分なら上寄り（70〜）。字幕帯は帯と反対の端（PT R3 バグ5）
    const bY = b.low ? 150 : g.lesson ? 100 : 70;
    if (b.t <= b.hold + 0.3) {
      ctx.fillStyle = 'rgba(10,8,6,0.75)'; ctx.fillRect(VIEW_W / 2 - 130, bY, 260, 52);
      ctx.strokeStyle = '#f0d090'; ctx.strokeRect(VIEW_W / 2 - 129.5, bY + 0.5, 259, 51);
      text(ctx, b.title, VIEW_W / 2, bY + 21, '#ffe8a0', 'center', 14);
      text(ctx, b.desc, VIEW_W / 2, bY + 41, '#e8e0d0', 'center', 9);
      if (b.wait) { const L = classicBannerLayout(g)!; drawMarkC(ctx, L.markRect!, b.wait.waitT); if (b.wait.next && L.nextRect) drawCardC(ctx, L.nextRect, b.wait.next, 1); }
    }
  }
  if (g.lesson) { // 手ほどきの短冊（TEXT §4）: 目的の短冊の下、左揃え
    const y = (op?.objective ? 56 : 39), t = g.lesson.text, lw = Math.min(200, t.length * 9 + 12);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(4, y, lw, 30);
    if (g.lesson.done > 0) { ctx.strokeStyle = '#f0d090'; ctx.strokeRect(4.5, y + 0.5, lw - 1, 29); }
    wrap(ctx, t, 10, y + 12, lw - 12, 12, '#f0e8d0', 9);
  }
  if (g.toast) {
    const tw = Math.min(VIEW_W - 8, Math.max(160, g.toast.text.length * 9 + 12)); // 長い文（CB-1 の手ほどき）も枠に収める
    const tx = g.lesson ? Math.min(VIEW_W - 4 - tw / 2, Math.max(VIEW_W / 2, 210 + tw / 2)) : VIEW_W / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(tx - tw / 2, 40, tw, 18);
    text(ctx, g.toast.text, tx, 53, '#f0e8d0', 'center', 9);
  }
  if (g.mode === 'lore' && g.loreText) {
    ctx.fillStyle = 'rgba(20,14,10,0.88)'; ctx.fillRect(40, 180, VIEW_W - 80, 60);
    ctx.strokeStyle = '#c0a070'; ctx.strokeRect(40.5, 180.5, VIEW_W - 81, 59);
    text(ctx, '― 刺繍文 ―', VIEW_W / 2, 196, '#c0a070', 'center', 8);
    wrap(ctx, g.loreText, 56, 214, VIEW_W - 112, 13, '#f0e8d8', 10);
  }
  // 近くの調べられるもの
  if (g.mode === 'play') {
    const p = g.player;
    for (const e of g.ents) {
      if (e.kind !== 'save' && e.kind !== 'warp' && e.kind !== 'lore') continue;
      if (Math.abs(p.cx - (e.x + 8)) < 20 && Math.abs(p.feet - (e.y + 16)) < 20) {
        const sx = e.x + 8 - g.cam.x, sy = e.y - 14 - g.cam.y + Math.sin(time * 5);
        text(ctx, '↑', sx, sy, '#ffffff', 'center', 10);
      }
    }
  }
}

export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left', size = 10) {
  ctx.font = `${size}px "Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(s, x + 0.5, y + 0.5);
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
export function wrap(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, lh: number, color: string, size: number) {
  ctx.font = `${size}px sans-serif`;
  let line = ''; let yy = y;
  for (const ch of s) {
    if (ctx.measureText(line + ch).width > maxW) { text(ctx, line, x, yy, color, 'left', size); line = ''; yy += lh; }
    line += ch;
  }
  if (line) text(ctx, line, x, yy, color, 'left', size);
}
export { roundRect };
