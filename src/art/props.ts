// A1 の装飾（deco）と設置物（糸車・渡し機・アイテム・刺繍文の短冊・扉・糸粒）
import { TILE } from '../constants';
import type { DecoDef } from '../rooms/types';
import type { Game, RtEnt } from '../game';
import { ITEM_BY_ID } from '../items';
import { P, brush, harai, mix, rgba } from './core';

const BG = '#d6c296';
const PAL = [P.shu, P.ni, P.suou, P.odo, P.kindei, P.moegi, P.rokusho, P.gunjo, P.hiwada, P.taisha, P.beni];
/** 部屋データの色（旧描画用の HEX）をパレットの最寄り色へ */
function nearest(c: string | undefined, fb: string): string {
  if (!c || c[0] !== '#' || c.length !== 7) return fb;
  const n = parseInt(c.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  let best = fb, bd = 1e9;
  for (const p of PAL) { const m = parseInt(p.slice(1), 16), d = (((m >> 16) & 255) - r) ** 2 + (((m >> 8) & 255) - g) ** 2 + ((m & 255) - b) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}
// 装飾は「中景の設置物」: 淡彩（地へ寄せた色）＋墨 0.75 の線
const soft = (c: string, k = 0.35) => mix(c, BG, k);
const WOOD = soft(P.hiwada, 0.25), WOOD_L = soft(P.taisha, 0.3);
const LN = 0.75;

function inkStroke(ctx: CanvasRenderingContext2D, w = LN) { ctx.strokeStyle = P.sumi; ctx.lineWidth = w; ctx.stroke(); }

export function drawDecoArt(ctx: CanvasRenderingContext2D, d: DecoDef, time: number, interior: boolean): boolean {
  const T = TILE, x = d.x * T, y = d.y * T, w = (d.w ?? 1) * T, h = (d.h ?? 1) * T;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (!d.fg) ctx.globalAlpha = d.a ?? 0.92;
  let ok = true;
  switch (d.k) {
    case 'beam': { // 横木と方杖
      ctx.beginPath(); ctx.rect(x, y + 4, w, 7); ctx.fillStyle = WOOD; ctx.fill(); inkStroke(ctx);
      ctx.strokeStyle = rgba(P.sumi, 0.4); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(x + 2, y + 7.5); ctx.lineTo(x + w - 2, y + 7.2); ctx.stroke();
      for (const sx of [x + 3, x + w - 6]) { ctx.beginPath(); ctx.rect(sx, y + 11, 3, T); ctx.fillStyle = WOOD; ctx.fill(); inkStroke(ctx); }
      ctx.beginPath(); ctx.moveTo(x + 6, y + 11 + T * 0.7); ctx.lineTo(x + 14, y + 11); ctx.moveTo(x + w - 6, y + 11 + T * 0.7); ctx.lineTo(x + w - 14, y + 11); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.6; ctx.stroke(); ctx.strokeStyle = WOOD; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = P.kindei; for (const sx of [x + 3, x + w - 6]) ctx.fillRect(sx + 0.5, y + 5.5, 2, 2);
      break;
    }
    case 'post': { // 柱（檜皮、継ぎに金具）
      ctx.beginPath(); ctx.rect(x + 4.5, y, 7, h); ctx.fillStyle = WOOD; ctx.fill(); inkStroke(ctx);
      ctx.strokeStyle = rgba(P.sumi, 0.35); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(x + 7, y); ctx.lineTo(x + 7.4, y + h); ctx.stroke();
      ctx.fillStyle = P.kindei; for (let k = 10; k < h - 4; k += 40) { ctx.fillRect(x + 4.5, y + k, 7, 1.5); }
      break;
    }
    case 'flag': { // 竿と幟（はためく）
      const c = soft(nearest(d.c, P.odo), 0.25);
      const top = y + T - h;
      ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x + 8, y + T); ctx.lineTo(x + 8, top - 2); ctx.stroke();
      ctx.strokeStyle = WOOD_L; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 8.5, top);
      for (let k = 0; k <= 9; k += 3) ctx.lineTo(x + 8.5 + k, top + Math.sin(time * 3 + k * 0.4) * 0.8);
      for (let k = 0; k <= Math.min(h - 6, 26); k += 4) ctx.lineTo(x + 17.5 + Math.sin(time * 3 + k * 0.25) * 1.2, top + k);
      ctx.lineTo(x + 8.5, top + Math.min(h - 6, 26) + 1);
      ctx.closePath(); ctx.fillStyle = c; ctx.fill(); inkStroke(ctx);
      ctx.strokeStyle = soft(P.gofun, 0.2); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 9, top + 2); ctx.lineTo(x + 16, top + 2); ctx.stroke();
      break;
    }
    case 'tree': { // 松・楓風の樹（幹は肥痩の線、樹冠は平塗りの塊＋葉の点描）
      const cx = x + 8, base = y + T, crown = d.c ? soft(nearest(d.c, P.rokusho), 0.58) : soft(P.rokusho, 0.6); // 樹冠は地に寄せて明るく（足場と見間違えない: §2.4-1）
      ctx.fillStyle = WOOD;
      brush(ctx, [[cx - 1, base], [cx + 1, base - h * 0.35], [cx - 1, base - h * 0.7], [cx + 2, base - h * 0.95]], (t) => 6 - t * 3.5);
      ctx.fillStyle = P.sumi;
      brush(ctx, [[cx - 3.6, base], [cx - 1.6, base - h * 0.35], [cx - 3.6, base - h * 0.7]], harai(1.2));
      brush(ctx, [[cx, base - h * 0.55], [cx + 10, base - h * 0.68], [cx + 22 * Math.min(1.25, 0.75 + h / 260), base - h * 0.75]], harai(1.6));
      brush(ctx, [[cx, base - h * 0.42], [cx - 9, base - h * 0.55], [cx - 21 * Math.min(1.25, 0.75 + h / 260), base - h * 0.65]], harai(1.4));
      const cs = Math.min(1.25, 0.75 + h / 260);
      for (const [ox, oy, rx0, ry0] of [[0, -1.0, 26, 10], [-22, -0.66, 18, 7], [22, -0.76, 19, 7], [4, -1.16, 16, 6.5]] as const) {
        const rx = rx0 * cs, ry = ry0 * cs;
        ctx.beginPath(); ctx.ellipse(cx + ox, base + oy * h, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = crown; ctx.fill(); ctx.strokeStyle = rgba(P.usuzumi, 0.7); ctx.lineWidth = 0.5; ctx.stroke();
        ctx.strokeStyle = rgba(P.usuzumi, 0.5); ctx.lineWidth = 0.4;
        for (let k = 0; k < 5; k++) { const px = cx + ox - rx * 0.6 + k * rx * 0.3; ctx.beginPath(); ctx.moveTo(px, base + oy * h - 1); ctx.lineTo(px + 1.6, base + oy * h + 1.2); ctx.moveTo(px + 3.2, base + oy * h - 1); ctx.lineTo(px + 1.6, base + oy * h + 1.2); ctx.stroke(); }
      }
      break;
    }
    case 'lantern': { // 釣灯籠
      const ly = y + h;
      ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x + 8, y); ctx.lineTo(x + 8, ly); ctx.stroke();
      ctx.fillStyle = rgba(P.ni, 0.1 + Math.sin(time * 3 + x) * 0.03); ctx.beginPath(); ctx.arc(x + 8, ly + 8, 15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + 2, ly + 3); ctx.lineTo(x + 8, ly - 0.5); ctx.lineTo(x + 14, ly + 3); ctx.closePath(); ctx.fillStyle = WOOD; ctx.fill(); inkStroke(ctx);
      ctx.beginPath(); ctx.rect(x + 4, ly + 3, 8, 10); ctx.fillStyle = mix(P.kinpaku, P.gofun, 0.4); ctx.fill(); inkStroke(ctx);
      ctx.strokeStyle = rgba(P.sumi, 0.6); ctx.lineWidth = 0.5; ctx.beginPath(); for (let k = 6.5; k < 12; k += 2.5) { ctx.moveTo(x + k, ly + 3); ctx.lineTo(x + k, ly + 13); } ctx.stroke();
      ctx.beginPath(); ctx.rect(x + 3.5, ly + 13, 9, 2); ctx.fillStyle = WOOD; ctx.fill(); inkStroke(ctx, 0.6);
      break;
    }
    case 'roof': { // 檜皮葺の屋根（屋内の部屋は屋根を取り払った吹抜屋台なので輪郭だけ淡く）
      ctx.beginPath(); ctx.moveTo(x - 4, y + h); ctx.lineTo(x + w * 0.2, y); ctx.lineTo(x + w * 0.8, y); ctx.lineTo(x + w + 4, y + h); ctx.closePath();
      if (interior) { ctx.setLineDash([3, 2]); ctx.strokeStyle = rgba(P.usuzumi, 0.5); ctx.lineWidth = 0.6; ctx.stroke(); ctx.setLineDash([]); break; }
      ctx.fillStyle = soft(P.hiwada, 0.3); ctx.fill(); inkStroke(ctx);
      ctx.strokeStyle = rgba(P.sumi, 0.4); ctx.lineWidth = 0.4;
      for (let k = 4; k < h; k += 3.5) { const t = k / h; ctx.beginPath(); ctx.moveTo(x + w * 0.2 - (w * 0.2 + 4) * t, y + k); ctx.lineTo(x + w * 0.8 + (w * 0.2 + 4) * t, y + k); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(x + w * 0.2, y - 0.5); ctx.lineTo(x + w * 0.8, y - 0.5); ctx.strokeStyle = P.sumi; ctx.lineWidth = 2; ctx.stroke();
      break;
    }
    case 'window': { // 連子窓（格子）
      ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fillStyle = rgba(P.gofun, interior ? 0.35 : 0.55); ctx.fill(); inkStroke(ctx, 0.7);
      ctx.strokeStyle = rgba(P.sumi, 0.7); ctx.lineWidth = 0.6; ctx.beginPath();
      for (let k = 3; k < w - 1; k += 3) { ctx.moveTo(x + k, y); ctx.lineTo(x + k, y + h); }
      ctx.stroke();
      ctx.beginPath(); ctx.rect(x - 1, y - 1.5, w + 2, 1.5); ctx.rect(x - 1, y + h, w + 2, 1.5); ctx.fillStyle = WOOD; ctx.fill(); inkStroke(ctx, 0.5);
      break;
    }
    case 'barrel': { // 桶
      ctx.beginPath(); ctx.moveTo(x + 1.5, y + 2); ctx.lineTo(x + w - 1.5, y + 2); ctx.lineTo(x + w - 3, y + h); ctx.lineTo(x + 3, y + h); ctx.closePath();
      ctx.fillStyle = soft(P.taisha, 0.25); ctx.fill(); inkStroke(ctx);
      ctx.beginPath(); ctx.ellipse(x + w / 2, y + 2, w / 2 - 1.5, 1.6, 0, 0, Math.PI * 2); ctx.fillStyle = soft(P.hiwada, 0.2); ctx.fill(); inkStroke(ctx, 0.6);
      ctx.strokeStyle = soft(P.gunjo, 0.3); ctx.lineWidth = 1.6;
      for (const t of [0.35, 0.78]) { ctx.beginPath(); ctx.moveTo(x + 2 + t * 1.2, y + h * t); ctx.lineTo(x + w - 2 - t * 1.2, y + h * t); ctx.stroke(); }
      break;
    }
    case 'cart': { // 荷車（檜皮）
      ctx.beginPath(); ctx.rect(x + 1, y + 3, w - 2, h - 10); ctx.fillStyle = WOOD; ctx.fill(); inkStroke(ctx);
      ctx.strokeStyle = rgba(P.sumi, 0.5); ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = 6; k < w - 2; k += 6) { ctx.moveTo(x + k, y + 3); ctx.lineTo(x + k, y + h - 7); } ctx.stroke();
      for (const wx of [x + 9, x + w - 9]) {
        ctx.beginPath(); ctx.arc(wx, y + h - 5, 5, 0, Math.PI * 2); ctx.fillStyle = soft(P.hiwada, 0.2); ctx.fill(); inkStroke(ctx);
        ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; ctx.moveTo(wx, y + h - 5); ctx.lineTo(wx + Math.cos(a) * 5, y + h - 5 + Math.sin(a) * 5); } ctx.stroke();
        ctx.fillStyle = P.kindei; ctx.beginPath(); ctx.arc(wx, y + h - 5, 1.2, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'keys': { // 鍵掛け
      ctx.beginPath(); ctx.rect(x, y, w, 3.5); ctx.fillStyle = WOOD; ctx.fill(); inkStroke(ctx, 0.6);
      for (let k = 6; k < w - 4; k += 10) {
        const sw = Math.sin(time * 2 + k) * 1.2;
        ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(x + k, y + 3.5); ctx.lineTo(x + k + sw, y + 10); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + k + sw, y + 12, 2.2, 0, Math.PI * 2); ctx.rect(x + k + sw - 0.7, y + 14, 1.4, 5); ctx.fillStyle = mix(P.kindei, BG, 0.2); ctx.fill(); inkStroke(ctx, 0.5);
      }
      break;
    }
    case 'roots': { // 垂れ下がる根（肥痩の線）
      ctx.fillStyle = soft(P.hiwada, 0.15);
      for (let k = 0; k < w; k += 7) {
        const L = h * (0.6 + ((k * 13) % 5) / 12), sw = Math.sin(time * 0.8 + k) * 1.2;
        brush(ctx, [[x + k, y], [x + k + 3, y + L * 0.4], [x + k - 1 + sw, y + L * 0.75], [x + k + 1 + sw, y + L]], harai(2));
      }
      break;
    }
    case 'banner': { // 垂れ幕（布。端に房 ≤ 2px）
      const c = soft(nearest(d.c, P.suou), 0.25);
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + w, y); for (let k = 0; k <= h - 4; k += 6) ctx.lineTo(x + w + Math.sin(time * 2 + k * 0.1) * 1.2, y + k);
      ctx.lineTo(x + w + Math.sin(time * 2 + h * 0.1) * 1.2, y + h - 4);
      ctx.lineTo(x + w / 2, y + h);
      for (let k = h - 4; k >= 0; k -= 6) ctx.lineTo(x + Math.sin(time * 2 + k * 0.1) * 1.2, y + k);
      ctx.closePath(); ctx.fillStyle = c; ctx.fill(); inkStroke(ctx);
      // 文様（金泥の円紋）
      ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.4, Math.min(w, h) * 0.22, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.4, Math.min(w, h) * 0.1, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.rect(x - 3, y - 2, w + 6, 2.5); ctx.fillStyle = WOOD; ctx.fill(); inkStroke(ctx, 0.6);
      break;
    }
    case 'crate': { // 唐櫃風の木箱
      ctx.beginPath(); ctx.rect(x + 0.5, y + 0.5, w - 1, h - 1); ctx.fillStyle = soft(P.taisha, 0.3); ctx.fill(); inkStroke(ctx);
      ctx.beginPath(); ctx.rect(x + 0.5, y + 0.5, w - 1, 3); ctx.fillStyle = soft(P.hiwada, 0.25); ctx.fill(); inkStroke(ctx, 0.5);
      ctx.strokeStyle = rgba(P.sumi, 0.5); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(x + w / 2, y + 3.5); ctx.lineTo(x + w / 2, y + h - 0.5); ctx.stroke();
      ctx.fillStyle = P.kindei; ctx.fillRect(x + w / 2 - 1.5, y + h * 0.45, 3, 2.5); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.4; ctx.strokeRect(x + w / 2 - 1.5, y + h * 0.45, 3, 2.5);
      break;
    }
    case 'arch': { // 鳥居風の門（尖らせない。朱は使わず代赭）
      const c = soft(P.taisha, 0.2);
      ctx.beginPath(); ctx.moveTo(x - 6, y + 2); ctx.quadraticCurveTo(x + w / 2, y + 5, x + w + 6, y + 2); ctx.lineTo(x + w + 6, y + 6); ctx.quadraticCurveTo(x + w / 2, y + 9, x - 6, y + 6); ctx.closePath();
      ctx.fillStyle = soft(P.hiwada, 0.2); ctx.fill(); inkStroke(ctx);
      ctx.beginPath(); ctx.rect(x - 1, y + 13, w + 2, 3.5); ctx.fillStyle = c; ctx.fill(); inkStroke(ctx);
      for (const px of [x + 1, x + w - 6]) { ctx.beginPath(); ctx.rect(px, y + 6, 5, h - 6); ctx.fillStyle = c; ctx.fill(); inkStroke(ctx); }
      break;
    }
    case 'cloth': { // 吊るした端切れ（物干し）
      const pal = [soft(P.shu, 0.3), soft(P.gunjo, 0.3), soft(P.odo, 0.15), soft(P.moegi, 0.2), soft(P.gofun, 0.15)];
      ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x - 2, y); ctx.quadraticCurveTo(x + w / 2, y + 3, x + w + 2, y); ctx.stroke();
      for (let k = 0; k * 10 < w; k++) {
        const len = h * (0.6 + ((k * 7 + d.y) % 4) / 10), sw = Math.sin(time + k) * 0.8, cx0 = x + k * 10, sag = Math.sin((k * 10 + 4) / w * Math.PI) * 3 * 0.5;
        ctx.beginPath(); ctx.moveTo(cx0, y + sag); ctx.lineTo(cx0 + 7, y + sag); ctx.lineTo(cx0 + 7 + sw, y + sag + len); ctx.lineTo(cx0 + 3.5 + sw, y + sag + len - 1.5); ctx.lineTo(cx0 + sw, y + sag + len); ctx.closePath();
        ctx.fillStyle = pal[(k + Math.round(d.x)) % pal.length]; ctx.fill(); inkStroke(ctx, 0.6);
      }
      break;
    }
    default: ok = false;
  }
  ctx.restore();
  return ok;
}

// ---------------------------------------------------------------- 設置物
/** 糸車（セーブ）: 朱塗りの車、輻は墨、軸は金 */
export function drawWheelArt(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, spin: boolean, flash: number) {
  const a = spin ? time * 20 : time * 0.5;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (flash > 0) { ctx.globalAlpha = Math.min(1, flash / 0.35) * 0.7; ctx.fillStyle = P.gofun; ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  // 台と脚
  ctx.beginPath(); ctx.moveTo(x - 7, y + 14); ctx.lineTo(x - 2, y); ctx.moveTo(x + 7, y + 14); ctx.lineTo(x + 2, y); ctx.strokeStyle = P.sumi; ctx.lineWidth = 2.2; ctx.stroke(); ctx.strokeStyle = P.hiwada; ctx.lineWidth = 1; ctx.stroke();
  ctx.beginPath(); ctx.rect(x - 8, y + 12, 16, 2.5); ctx.fillStyle = P.hiwada; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.stroke();
  // 車輪
  ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.strokeStyle = P.sumi; ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = P.shu; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.beginPath();
  for (let i = 0; i < 8; i++) { const b = a + i / 8 * Math.PI * 2; ctx.moveTo(x + Math.cos(b) * 1.5, y + Math.sin(b) * 1.5); ctx.lineTo(x + Math.cos(b) * 7, y + Math.sin(b) * 7); }
  ctx.stroke();
  ctx.fillStyle = P.kindei; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.stroke();
  // 紡いだ糸
  ctx.strokeStyle = P.gofun; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x + 8, y); ctx.quadraticCurveTo(x + 11, y + 6, x + 10, y + 12); ctx.stroke();
  ctx.restore();
}

/** 渡し機（ワープ）: 御所車の車輪を立てた形。有効時は輻の間に金砂子が回る（またたくのはアイテムとこれだけ） */
export function drawWarpArt(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, active: boolean) {
  ctx.save(); ctx.lineJoin = 'round';
  const cy = y - 2;
  ctx.beginPath(); ctx.rect(x - 9, y + 9, 18, 3); ctx.fillStyle = P.hiwada; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, cy, 10, 0, Math.PI * 2); ctx.strokeStyle = P.sumi; ctx.lineWidth = 3.2; ctx.stroke(); ctx.strokeStyle = P.hiwada; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.beginPath();
  for (let i = 0; i < 12; i++) { const b = i / 12 * Math.PI * 2; ctx.moveTo(x + Math.cos(b) * 2.5, cy + Math.sin(b) * 2.5); ctx.lineTo(x + Math.cos(b) * 9, cy + Math.sin(b) * 9); }
  ctx.stroke();
  ctx.fillStyle = P.kindei; for (let i = 0; i < 6; i++) { const b = i / 6 * Math.PI * 2; ctx.fillRect(x + Math.cos(b) * 10 - 0.8, cy + Math.sin(b) * 10 - 0.8, 1.6, 1.6); }
  ctx.beginPath(); ctx.arc(x, cy, 2.6, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke();
  if (active) {
    for (let i = 0; i < 6; i++) {
      const b = time * 1.6 + i / 6 * Math.PI * 2 + Math.PI / 12, r = 6;
      const tw = 0.5 + 0.5 * Math.sin(time * 4 + i * 2);
      ctx.globalAlpha = 0.5 + tw * 0.5; ctx.fillStyle = P.kinpaku;
      ctx.fillRect(x + Math.cos(b) * r - 0.7, cy + Math.sin(b) * r - 0.7, 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** アイテム: 金泥＋胡粉の円光、金砂子が 1.5 秒周期で 2〜3 粒またたく。種別ごとの形 */
export function drawItemArt(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, time: number, sizeK = 1) {
  const it = ITEM_BY_ID[id]; if (!it) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(sizeK, sizeK); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 円光（胡粉の面＋金泥の輪）
  ctx.globalAlpha = 0.5; ctx.fillStyle = P.gofun; ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.9; ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 0.5; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ctx.moveTo(Math.cos(a) * 10.5, Math.sin(a) * 10.5); ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12); } ctx.stroke();
  ctx.globalAlpha = 1;
  ink(ctx, it.kind);
  // 金砂子のまたたき（1.5 秒周期、3 粒の位相をずらす）
  for (let i = 0; i < 3; i++) {
    const ph = ((time / 1.5) + i / 3) % 1; if (ph > 0.35) continue;
    const a = i * 2.3 + Math.floor(time / 1.5) * 1.7, r = 7 + (i % 2) * 3, k = Math.sin(ph / 0.35 * Math.PI);
    ctx.fillStyle = P.kinpaku; ctx.globalAlpha = k;
    const px = Math.cos(a) * r, py = Math.sin(a) * r, s = 0.6 + k * 1.2;
    ctx.beginPath(); ctx.moveTo(px, py - s * 1.6); ctx.lineTo(px + s * 0.5, py); ctx.lineTo(px, py + s * 1.6); ctx.lineTo(px - s * 0.5, py); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(px - s * 1.6, py); ctx.lineTo(px, py + s * 0.5); ctx.lineTo(px + s * 1.6, py); ctx.lineTo(px, py - s * 0.5); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
/** 種別の意匠（心臓=結び、芯=糸巻き、針=縫い針、紋=円紋、地図=小さな巻物、鍵=鍵、主要能力=宝珠） */
export function ink(ctx: CanvasRenderingContext2D, kind: string) {
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8;
  switch (kind) {
    case 'hp': knot(ctx, 0, 0, 1.1, P.shu, false); break;
    case 'energy':
      ctx.beginPath(); ctx.rect(-2.6, -4, 5.2, 8); ctx.fillStyle = P.sumi; ctx.fill();
      ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.5; for (let k = -2.5; k < 3.5; k += 1.3) { ctx.beginPath(); ctx.moveTo(-2.4, k); ctx.lineTo(2.4, k - 0.4); ctx.stroke(); }
      for (const yy of [-5.5, 4]) { ctx.beginPath(); ctx.rect(-4.5, yy, 9, 1.5); ctx.fillStyle = P.kindei; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke(); }
      break;
    case 'atk':
      ctx.beginPath(); ctx.moveTo(-5.5, 5.5); ctx.lineTo(5, -5); ctx.strokeStyle = P.sumi; ctx.lineWidth = 2; ctx.stroke(); ctx.strokeStyle = P.gindei; ctx.lineWidth = 1; ctx.stroke();
      ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.ellipse(-4, 4, 1, 0.5, -0.78, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = P.shu; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-4.4, 4.4); ctx.quadraticCurveTo(-7, 3, -6, 0); ctx.stroke();
      break;
    case 'passive':
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fillStyle = P.kinpaku; ctx.fill(); ctx.stroke();
      ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 5, Math.sin(a) * 5); } ctx.lineWidth = 0.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fillStyle = P.koki; ctx.fill(); ctx.stroke();
      break;
    case 'map':
      ctx.beginPath(); ctx.rect(-5, -3.5, 10, 7); ctx.fillStyle = P.torinoko; ctx.fill(); ctx.stroke();
      for (const xx of [-6, 5]) { ctx.beginPath(); ctx.rect(xx, -4.5, 1.6, 9); ctx.fillStyle = P.hiwada; ctx.fill(); ctx.stroke(); }
      ctx.strokeStyle = P.rokusho; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-3.5, 1.5); ctx.lineTo(-1, -1); ctx.lineTo(1.5, 1); ctx.lineTo(3.5, -1.5); ctx.stroke();
      break;
    case 'key':
      ctx.beginPath(); ctx.arc(-3, 0, 2.6, 0, Math.PI * 2); ctx.moveTo(-0.4, -0.8); ctx.lineTo(5.5, -0.8); ctx.lineTo(5.5, 2.6); ctx.lineTo(4.2, 2.6); ctx.lineTo(4.2, 0.8); ctx.lineTo(2.8, 0.8); ctx.lineTo(2.8, 2.2); ctx.lineTo(1.6, 2.2); ctx.lineTo(1.6, 0.8); ctx.lineTo(-0.4, 0.8);
      ctx.fillStyle = P.kindei; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(-3, 0, 1, 0, Math.PI * 2); ctx.fillStyle = P.gofun; ctx.fill();
      break;
    default: // major: 宝珠（火焔の先は丸める）
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.bezierCurveTo(2, -4.5, 5.5, -2.5, 5.2, 1.2); ctx.bezierCurveTo(5, 4.6, 2.5, 6, 0, 6); ctx.bezierCurveTo(-2.5, 6, -5, 4.6, -5.2, 1.2); ctx.bezierCurveTo(-5.5, -2.5, -2, -4.5, 0, -7); ctx.closePath();
      ctx.fillStyle = P.kinpaku; ctx.fill(); ctx.lineWidth = 0.9; ctx.stroke();
      ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(0, 1.5, 2.6, 0, Math.PI * 2); ctx.stroke();
  }
}
/** 花結び（体力・心臓の意匠）。outline=true で空（墨の輪郭だけ） */
export function knot(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, color: string, outline: boolean) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) { // 4 つの輪（上下左右）
    const a = i * Math.PI / 2 - Math.PI / 2;
    const cx = Math.cos(a) * 2.6, cy = Math.sin(a) * 2.6 - 0.6;
    ctx.moveTo(cx + 1.9, cy); ctx.arc(cx, cy, 1.9, 0, Math.PI * 2);
  }
  ctx.moveTo(1.4, -0.6); ctx.arc(0, -0.6, 1.4, 0, Math.PI * 2);
  if (!outline) { ctx.fillStyle = color; ctx.fill(); }
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke();
  // 垂れ（2 本の房）
  ctx.beginPath(); ctx.moveTo(-0.6, 0.8); ctx.quadraticCurveTo(-1.6, 3.5, -2.6, 4.8); ctx.moveTo(0.6, 0.8); ctx.quadraticCurveTo(1.6, 3.5, 2.6, 4.8);
  ctx.strokeStyle = outline ? P.sumi : color; ctx.lineWidth = outline ? 0.6 : 1.0; ctx.stroke();
  if (!outline) { ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.35; ctx.stroke(); }
  ctx.restore();
}

/** 刺繍文の短冊（生成り絹＋糸のほつれ）。近づくと縁が金泥で光る */
export function drawLoreArt(ctx: CanvasRenderingContext2D, e: RtEnt, g: Game, time: number) {
  const x = e.x + 8, y = e.y;
  const p = g.player, near = Math.abs(p.cx - x) < 20 && Math.abs(p.feet - (e.y + 16)) < 20;
  ctx.save(); ctx.lineJoin = 'round';
  // 掛け紐と杭
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x - 3, y + 2.5); ctx.lineTo(x, y - 1); ctx.lineTo(x + 3, y + 2.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + 14.5); ctx.lineTo(x, y + 16); ctx.lineWidth = 1.2; ctx.stroke();
  const sw = Math.sin(time * 1.3 + e.x) * 0.4;
  ctx.translate(x, y + 2); ctx.rotate(sw * 0.05);
  ctx.beginPath(); ctx.rect(-3.8, 0, 7.6, 12.5); ctx.fillStyle = P.kinu; ctx.fill();
  ctx.strokeStyle = near ? P.kindei : P.sumi; ctx.lineWidth = near ? 1.3 : 0.8; ctx.stroke();
  if (near) { ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.4; ctx.stroke(); }
  // 刺繍の文字（糸の縦線）
  ctx.strokeStyle = P.ai; ctx.lineWidth = 0.6; ctx.beginPath();
  for (let k = 2; k < 11; k += 2.3) { ctx.moveTo(-1.4, k); ctx.lineTo(1.2, k + 0.4); }
  ctx.stroke();
  ctx.strokeStyle = P.shu; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(-0.2, 1.5); ctx.lineTo(-0.2, 10.8); ctx.globalAlpha = 0.6; ctx.stroke(); ctx.globalAlpha = 1;
  // ほつれ糸
  ctx.strokeStyle = P.usuzumi; ctx.lineWidth = 0.4;
  for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-3 + k * 2.6, 12.5); ctx.quadraticCurveTo(-3.4 + k * 2.6 + sw, 14, -3.8 + k * 2.6 + sw * 2, 15 + (k % 2)); ctx.stroke(); }
  ctx.restore();
}

/** 扉（蔀戸・遣戸）: 檜皮の格子に金泥の金具。錠扉は金具が大きく中央に鍵の色の丸 */
export function drawDoorArt(ctx: CanvasRenderingContext2D, e: RtEnt) {
  const key = e.def.props?.key as string | undefined;
  const x = e.x + 2, y = e.y, w = 12, h = e.h;
  ctx.save(); ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fillStyle = P.hiwada; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = rgba(P.sumi, 0.85); ctx.lineWidth = 0.6; ctx.beginPath();
  for (let k = 3; k < w; k += 3) { ctx.moveTo(x + k, y + 1); ctx.lineTo(x + k, y + h - 1); }
  for (let k = 4; k < h; k += 4) { ctx.moveTo(x + 0.5, y + k); ctx.lineTo(x + w - 0.5, y + k); }
  ctx.stroke();
  ctx.fillStyle = mix(P.hiwada, '#000000', 0.25); ctx.fillRect(x - 1, y, w + 2, 2.5); ctx.fillRect(x - 1, y + h - 2.5, w + 2, 2.5);
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.strokeRect(x - 1, y, w + 2, 2.5); ctx.strokeRect(x - 1, y + h - 2.5, w + 2, 2.5);
  // 金具
  ctx.fillStyle = P.kindei;
  for (const yy of [y + 5, y + h - 8]) { ctx.fillRect(x + 1, yy, 3, 3); ctx.strokeRect(x + 1, yy, 3, 3); }
  const cy = y + h / 2;
  if (key) {
    const kc = key === 'K01' ? P.kindei : key === 'K02' ? P.gofun : P.byakugun;
    ctx.beginPath(); ctx.arc(x + w / 2, cy, 4.6, 0, Math.PI * 2); ctx.fillStyle = P.kindei; ctx.fill(); ctx.lineWidth = 0.8; ctx.stroke();
    ctx.beginPath(); ctx.arc(x + w / 2, cy, 2.6, 0, Math.PI * 2); ctx.fillStyle = kc; ctx.fill(); ctx.lineWidth = 0.6; ctx.stroke();
    ctx.fillStyle = P.sumi; ctx.fillRect(x + w / 2 - 0.5, cy - 0.5, 1, 2.2);
  } else {
    // 一方通行: 開く側へ向いた金泥の「く」（三角にしない）
    const dir = e.def.props?.oneWay === 'R' ? 1 : -1;
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(x + w / 2 - dir * 2, cy - 3.5); ctx.lineTo(x + w / 2 + dir * 1.8, cy); ctx.lineTo(x + w / 2 - dir * 2, cy + 3.5); ctx.stroke();
    ctx.strokeStyle = P.kindei; ctx.lineWidth = 1.1; ctx.stroke();
  }
  ctx.restore();
}

/** 糸粒: 金泥の小さな糸玉 3px */
export function drawGrainArt(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fillStyle = P.kindei; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.4; ctx.stroke();
  ctx.strokeStyle = rgba(P.hiwada, 0.8); ctx.lineWidth = 0.3; ctx.beginPath(); ctx.moveTo(x - 1, y - 0.5); ctx.lineTo(x + 1, y + 0.3); ctx.stroke();
}
