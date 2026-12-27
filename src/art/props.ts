// A1 の装飾（deco）と設置物（糸車・渡し機・アイテム・刺繍文の短冊・扉・糸粒）
import { TILE } from '../constants';
import type { DecoDef } from '../rooms/types';
import type { Game, RtEnt } from '../game';
import { ITEM_BY_ID } from '../items';
import { AREA_ART, P, brush, harai, hashStr, inBand, mix, rgba, rng, styleOf } from './core';
import type { Proj } from '../enemies';
import { SILK, getOpView, omenLanternAngle, omenWindowAlpha } from './opening';
import { drawCrowd, type FolkAct } from './npc';
import { drawCoreHole, drawHusk, drawLamp, drawNameCloth, drawOffering, drawSeats, drawYoriStaff, type HuskShape } from './tale';

/** 導入演出の deco の追加の値（部屋データの型は変えない: 読むだけ） */
type DX = DecoDef & { state?: string; fallen?: boolean | number; dir?: string; act?: string; n?: number; size?: string; seed?: number;
  shape?: string; area?: string; core?: boolean; patched?: boolean; husk?: number; ghosts?: boolean };

let BG = '#d6c296';
let LINE: string = P.sumi; // 装飾の描き起こしの線（暗い地では金泥/銀泥: 紺紙金泥の要領）
let DARK = false;
const PAL = [P.shu, P.ni, P.suou, P.odo, P.kindei, P.moegi, P.rokusho, P.gunjo, P.hiwada, P.taisha, P.beni];
/** 部屋データの色（旧描画用の HEX）をパレットの最寄り色へ */
function nearest(c: string | undefined, fb: string): string {
  if (!c || c[0] !== '#' || c.length !== 7) return fb;
  const n = parseInt(c.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  let best = fb, bd = 1e9;
  for (const p of PAL) { const m = parseInt(p.slice(1), 16), d = (((m >> 16) & 255) - r) ** 2 + (((m >> 8) & 255) - g) ** 2 + ((m & 255) - b) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}
// 装飾は「中景の設置物」: 淡彩（地へ寄せた色）＋墨 0.75 の線。暗い地のエリアは地へ深く寄せ、線を金泥/銀泥に
let SOFTK = 0;
let decoArea = '';
/** 装飾（当たり判定なし）は背景の帯（地 ±13: §2.4-1 Round 2 改訂）。地へ寄せた淡彩を帯に収める */
const soft = (c: string, k = 0.35) => inBand(mix(c, BG, Math.min(0.85, k + SOFTK)), decoArea || 'A1');
/** 装飾の小さな面（金具・灯）も帯へ。細い線と 2px 以下の点は帯の外でよい（窓の平均で吸収される） */
const band = (c: string) => inBand(c, decoArea || 'A1');
let WOOD = soft(P.hiwada, 0.25), WOOD_L = soft(P.taisha, 0.3);
const LN = 0.75;
/** いまの deco のエリア（演出の小窓を焼くとき、A1 の版に切り替えて戻すため） */
export function decoAreaNow(): string { return decoArea; }
export function setDecoArea(area: string) {
  if (area === decoArea) return; decoArea = area;
  const st = styleOf(area);
  BG = (AREA_ART[area] ?? AREA_ART.A1).bg; DARK = st.dark; LINE = st.dark ? st.line : P.sumi; SOFTK = st.dark ? 0.22 : area === 'A7' ? 0.25 : 0; // A7 の霜の地は淡彩をさらに地へ寄せる（幟・柱の彩度が霜の地で浮かない）
  WOOD = soft(P.hiwada, 0.25); WOOD_L = soft(P.taisha, 0.3);
}
/** 茜（A3 の反物）: 朱は危険物専用なので、装飾の赤は蘇芳寄りの茜に読み替える */
const akane = (c: string) => (c === P.shu ? mix(P.suou, P.shu, 0.35) : c);

/** 装飾の描き起こし。暗い地の金泥/銀泥の線は α0.6（細い線でも窓の平均を背景の帯に収める） */
function inkStroke(ctx: CanvasRenderingContext2D, w = LN) { ctx.strokeStyle = DARK ? rgba(LINE, decoArea === 'A5' ? 0.42 : 0.6) : LINE; ctx.lineWidth = w; ctx.stroke(); }
/** 線描の横木・框（§2.4-2）: 明るい地は薄墨、暗い地は金泥/銀泥を淡く。板の面は塗らない */
const ULN = () => (DARK ? LINE : P.usuzumi);
function inkLine(ctx: CanvasRenderingContext2D, w = 0.7) { ctx.strokeStyle = DARK ? rgba(LINE, decoArea === 'A5' ? 0.4 : 0.5) : rgba(P.usuzumi, 0.85); ctx.lineWidth = w; ctx.stroke(); }

export function drawDecoArt(ctx: CanvasRenderingContext2D, d: DecoDef, time: number, interior: boolean): boolean {
  const T = TILE, x = d.x * T, y = d.y * T, w = (d.w ?? 1) * T, h = (d.h ?? 1) * T;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (!d.fg) ctx.globalAlpha = d.a ?? 0.92;
  let ok = true;
  switch (d.k) {
    case 'beam': { // 横木と方杖
      // §2.4-2（Round 3 改訂）: 横木は板の面を塗らない（`=` の檜皮の板と同じ素材にしない）。線描＋木目の細線だけ
      ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + w, y + 4.3); ctx.moveTo(x, y + 10.6); ctx.lineTo(x + w, y + 10.8); inkLine(ctx);
      ctx.strokeStyle = rgba(ULN(), 0.35); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(x + 4, y + 7.3); ctx.lineTo(x + w * 0.4, y + 7.5); ctx.moveTo(x + w * 0.55, y + 7.6); ctx.lineTo(x + w - 4, y + 7.4); ctx.stroke();
      for (const sx of [x + 3, x + w - 6]) { ctx.beginPath(); ctx.moveTo(sx, y + 11); ctx.lineTo(sx, y + 11 + T); ctx.moveTo(sx + 3, y + 11); ctx.lineTo(sx + 3, y + 11 + T); inkLine(ctx); }
      ctx.beginPath(); ctx.moveTo(x + 6, y + 11 + T * 0.7); ctx.lineTo(x + 14, y + 11); ctx.moveTo(x + w - 6, y + 11 + T * 0.7); ctx.lineTo(x + w - 14, y + 11); inkLine(ctx);
      break;
    }
    case 'post': { // 柱（檜皮、継ぎに金具）
      ctx.beginPath(); ctx.rect(x + 4.5, y, 7, h); ctx.fillStyle = WOOD; ctx.fill(); if (DARK) inkStroke(ctx); else inkLine(ctx, 0.6); // 明るい地は薄墨（背景の帯: 柱の両側の墨で窓が暗くならないように）
      ctx.strokeStyle = rgba(LINE, 0.35); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(x + 7, y); ctx.lineTo(x + 7.4, y + h); ctx.stroke();
      ctx.fillStyle = band(P.kindei); for (let k = 10; k < h - 4; k += 40) { ctx.fillRect(x + 4.5, y + k, 7, 1.5); }
      break;
    }
    case 'flag': { // 竿と幟（はためく）
      const c = soft(nearest(d.c, P.odo), 0.25);
      const top = y + T - h;
      ctx.strokeStyle = LINE; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x + 8, y + T); ctx.lineTo(x + 8, top - 2); ctx.stroke();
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
      ctx.fillStyle = LINE;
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
      const om = getOpView()?.omen; // S0 の予兆: 吊り点を支点に ±0.12rad の減衰振動（2 往復）
      if (om) { const a = omenLanternAngle(om); ctx.translate(x + 8, y); ctx.rotate(a); ctx.translate(-x - 8, -y); }
      ctx.strokeStyle = LINE; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x + 8, y); ctx.lineTo(x + 8, ly); ctx.stroke();
      ctx.fillStyle = rgba(band(P.ni), 0.1 + Math.sin(time * 3 + x) * 0.03); ctx.beginPath(); ctx.arc(x + 8, ly + 8, 15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + 2, ly + 3); ctx.lineTo(x + 8, ly - 0.5); ctx.lineTo(x + 14, ly + 3); ctx.closePath(); ctx.fillStyle = WOOD; ctx.fill(); inkStroke(ctx);
      ctx.beginPath(); ctx.rect(x + 4, ly + 3, 8, 10); ctx.fillStyle = band(mix(P.kinpaku, P.gofun, 0.4)); ctx.fill(); inkStroke(ctx, DARK ? 0.5 : LN);
      ctx.strokeStyle = rgba(LINE, DARK ? 0.3 : 0.6); ctx.lineWidth = DARK ? 0.4 : 0.5; ctx.beginPath(); for (let k = 6.5; k < 12; k += 2.5) { ctx.moveTo(x + k, ly + 3); ctx.lineTo(x + k, ly + 13); } ctx.stroke();
      ctx.beginPath(); ctx.rect(x + 3.5, ly + 13, 9, 2); ctx.fillStyle = WOOD; ctx.fill(); inkStroke(ctx, 0.6);
      break;
    }
    case 'roof': { // 檜皮葺の屋根（屋内の部屋は屋根を取り払った吹抜屋台なので輪郭だけ淡く）
      ctx.beginPath(); ctx.moveTo(x - 4, y + h); ctx.lineTo(x + w * 0.2, y); ctx.lineTo(x + w * 0.8, y); ctx.lineTo(x + w + 4, y + h); ctx.closePath();
      if (interior) { ctx.setLineDash([3, 2]); ctx.strokeStyle = rgba(P.usuzumi, 0.5); ctx.lineWidth = 0.6; ctx.stroke(); ctx.setLineDash([]); break; }
      ctx.fillStyle = soft(P.hiwada, 0.3); ctx.fill(); inkStroke(ctx);
      ctx.strokeStyle = rgba(LINE, 0.4); ctx.lineWidth = 0.4;
      for (let k = 4; k < h; k += 3.5) { const t = k / h; ctx.beginPath(); ctx.moveTo(x + w * 0.2 - (w * 0.2 + 4) * t, y + k); ctx.lineTo(x + w * 0.8 + (w * 0.2 + 4) * t, y + k); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(x + w * 0.2, y - 0.3); ctx.lineTo(x + w * 0.8, y - 0.3); ctx.strokeStyle = rgba(ULN(), 0.7); ctx.lineWidth = 0.75; ctx.stroke(); // 棟（§2.4-2: 上辺は薄墨の細線。太い帯にしない）
      break;
    }
    case 'window': { // 連子窓（格子）。A6 の楼閣は蔀戸（上半分の蔀を外へ吊り上げた形。Round 3 の尖頭アーチ風の花頭窓は §1 の様式外なので廃止: review-3 §2）
      if (decoArea === 'A6') {
        const ln = rgba(P.hiwada, 0.5), lnF = rgba(P.hiwada, 0.3), mid = y + h * 0.5;
        // 開口（奥の室内は地より少し暗い淡彩）と柱・長押（線描。上辺を明るくしない）
        ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fillStyle = soft(mix(P.byakugun, P.hiwada, 0.35), 0.55); ctx.fill();
        ctx.strokeStyle = ln; ctx.lineWidth = 0.7; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - 3, y); ctx.lineTo(x + w + 3, y); ctx.moveTo(x - 3, y + 2.2); ctx.lineTo(x + w + 3, y + 2.2); ctx.stroke();
        // 下の蔀（はめ殺し）: 正方形の格子（細い線）。御簾＝裂け幕（横桟＋縦糸）とも扉（檜皮の面＋金具）とも違う素材
        ctx.beginPath(); ctx.rect(x + 1, mid, w - 2, y + h - mid - 1); ctx.fillStyle = soft(P.byakugun, 0.5); ctx.fill(); ctx.strokeStyle = ln; ctx.lineWidth = 0.6; ctx.stroke();
        ctx.strokeStyle = lnF; ctx.lineWidth = 0.4; ctx.beginPath();
        for (let k = x + 1 + 3.2; k < x + w - 1.5; k += 3.2) { ctx.moveTo(k, mid); ctx.lineTo(k, y + h - 1); }
        for (let k = mid + 3.2; k < y + h - 1.5; k += 3.2) { ctx.moveTo(x + 1, k); ctx.lineTo(x + w - 1, k); }
        ctx.stroke();
        // 上の蔀: 外へ吊り上げた板を斜め下から見た細い平行四辺形（格子は粗く）＋吊り金具の線
        const lift = Math.min(6, h * 0.12), top = y + 2.2;
        ctx.beginPath(); ctx.moveTo(x + 1, top); ctx.lineTo(x + w - 1, top); ctx.lineTo(x + w + 3, top + lift); ctx.lineTo(x - 3, top + lift); ctx.closePath();
        ctx.fillStyle = soft(mix(P.byakugun, P.hiwada, 0.2), 0.45); ctx.fill(); ctx.strokeStyle = ln; ctx.lineWidth = 0.5; ctx.stroke();
        ctx.strokeStyle = lnF; ctx.lineWidth = 0.4; ctx.beginPath();
        for (let k = 1; k < 8; k++) { const u = k / 8; ctx.moveTo(x + 1 + (w - 2) * u, top); ctx.lineTo(x - 3 + (w + 6) * u, top + lift); }
        ctx.moveTo(x - 1, top + lift * 0.5); ctx.lineTo(x + w + 1, top + lift * 0.5); ctx.stroke();
        ctx.strokeStyle = ln; ctx.lineWidth = 0.5; ctx.beginPath(); for (const k of [x + w * 0.25, x + w * 0.75]) { ctx.moveTo(k, top + lift); ctx.lineTo(k, mid - 2); } ctx.stroke();
        break;
      }
      ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fillStyle = rgba(band(P.gofun), interior ? 0.35 : 0.55); ctx.fill(); inkStroke(ctx, 0.7);
      const om = getOpView()?.omen, oa = om ? omenWindowAlpha(om) : 0;
      if (oa > 0) { // S0 の予兆: 格子の隙間だけ紅（ぼかし・放射なし）
        ctx.fillStyle = rgba(P.beni, oa); for (let k = 0; k < w - 1; k += 3) ctx.fillRect(x + k + 0.35, y + 0.4, Math.min(3, w - k) - 0.7, h - 0.8);
        // opening-2: 隙間の向こうに空の裂け目が覗く（右上がりの不規則な紅の筋。隙間の中だけに描く＝格子の墨は上に残る）
        ctx.save(); ctx.beginPath(); for (let k = 0; k < w - 1; k += 3) ctx.rect(x + k + 0.35, y + 0.4, Math.min(3, w - k) - 0.7, h - 0.8); ctx.clip();
        ctx.beginPath(); ctx.moveTo(x - 1, y + h * 0.62); ctx.lineTo(x + w * 0.3, y + h * 0.44); ctx.lineTo(x + w * 0.55, y + h * 0.4); ctx.lineTo(x + w * 0.8, y + h * 0.22); ctx.lineTo(x + w + 1, y + h * 0.16);
        ctx.lineTo(x + w + 1, y + h * 0.26); ctx.lineTo(x + w * 0.78, y + h * 0.33); ctx.lineTo(x + w * 0.52, y + h * 0.47); ctx.lineTo(x + w * 0.28, y + h * 0.53); ctx.lineTo(x - 1, y + h * 0.7); ctx.closePath();
        ctx.fillStyle = rgba(P.beni, Math.min(0.9, oa * 1.6)); ctx.fill(); ctx.restore();
      }
      ctx.strokeStyle = rgba(LINE, 0.7); ctx.lineWidth = 0.6; ctx.beginPath();
      for (let k = 3; k < w - 1; k += 3) { ctx.moveTo(x + k, y); ctx.lineTo(x + k, y + h); }
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 1, y - 0.8); ctx.lineTo(x + w + 1, y - 0.8); ctx.moveTo(x - 1, y + h + 0.8); ctx.lineTo(x + w + 1, y + h + 0.8); inkLine(ctx, 0.6);
      break;
    }
    case 'barrel': { // 桶
      const fb = fallenK(d as DX);
      if (fb > 0) { drawBarrelFallen(ctx, x, y, w, h, fb); break; }
      ctx.beginPath(); ctx.moveTo(x + 1.5, y + 2); ctx.lineTo(x + w - 1.5, y + 2); ctx.lineTo(x + w - 3, y + h); ctx.lineTo(x + 3, y + h); ctx.closePath();
      ctx.fillStyle = soft(P.taisha, 0.25); ctx.fill(); inkStroke(ctx);
      ctx.beginPath(); ctx.ellipse(x + w / 2, y + 2, w / 2 - 1.5, 1.6, 0, 0, Math.PI * 2); ctx.fillStyle = soft(P.hiwada, 0.2); ctx.fill(); inkStroke(ctx, 0.6);
      ctx.strokeStyle = soft(P.gunjo, 0.3); ctx.lineWidth = 1.6;
      for (const t of [0.35, 0.78]) { ctx.beginPath(); ctx.moveTo(x + 2 + t * 1.2, y + h * t); ctx.lineTo(x + w - 2 - t * 1.2, y + h * t); ctx.stroke(); }
      break;
    }
    case 'cart': { // 荷車（檜皮）
      ctx.beginPath(); ctx.rect(x + 1, y + 3, w - 2, h - 10); ctx.fillStyle = WOOD; ctx.fill(); inkStroke(ctx);
      ctx.strokeStyle = rgba(LINE, 0.5); ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = 6; k < w - 2; k += 6) { ctx.moveTo(x + k, y + 3); ctx.lineTo(x + k, y + h - 7); } ctx.stroke();
      for (const wx of [x + 9, x + w - 9]) {
        ctx.beginPath(); ctx.arc(wx, y + h - 5, 5, 0, Math.PI * 2); ctx.fillStyle = soft(P.hiwada, 0.2); ctx.fill(); inkStroke(ctx);
        ctx.strokeStyle = LINE; ctx.lineWidth = 0.5; ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; ctx.moveTo(wx, y + h - 5); ctx.lineTo(wx + Math.cos(a) * 5, y + h - 5 + Math.sin(a) * 5); } ctx.stroke();
        ctx.fillStyle = P.kindei; ctx.beginPath(); ctx.arc(wx, y + h - 5, 1.2, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'keys': { // 鍵掛け
      ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.lineTo(x + w, y + 1); ctx.moveTo(x, y + 3.5); ctx.lineTo(x + w, y + 3.5); inkLine(ctx);
      for (let k = 6; k < w - 4; k += 10) {
        const sw = Math.sin(time * 2 + k) * 1.2;
        ctx.strokeStyle = LINE; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(x + k, y + 3.5); ctx.lineTo(x + k + sw, y + 10); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + k + sw, y + 12, 2.2, 0, Math.PI * 2); ctx.rect(x + k + sw - 0.7, y + 14, 1.4, 5); ctx.fillStyle = band(mix(P.kindei, BG, 0.2)); ctx.fill(); inkStroke(ctx, 0.5);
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
      const c = soft(akane(nearest(d.c, P.suou)), 0.25);
      // 下端は尖らせない（§2.4-3）: 緩い弧＋短い房
      const sw = (k: number) => Math.sin(time * 2 + k * 0.1) * 1.2;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + w, y); for (let k = 0; k <= h - 3; k += 6) ctx.lineTo(x + w + sw(k), y + k);
      ctx.lineTo(x + w + sw(h), y + h - 2);
      ctx.quadraticCurveTo(x + w / 2 + sw(h), y + h + 1.5, x + sw(h), y + h - 2);
      for (let k = h - 3; k >= 0; k -= 6) ctx.lineTo(x + sw(k), y + k);
      ctx.closePath(); ctx.fillStyle = c; ctx.fill(); inkStroke(ctx);
      // 文様（金泥の円紋）
      ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.4, Math.min(w, h) * 0.22, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.4, Math.min(w, h) * 0.1, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 3, y - 0.8); ctx.lineTo(x + w + 3, y - 0.8); inkLine(ctx, 1.0);
      break;
    }
    case 'crate': { // 唐櫃風の木箱
      const fc = fallenK(d as DX);
      if (fc > 0) { drawCrateFallen(ctx, x, y, w, h, fc); break; }
      ctx.beginPath(); ctx.rect(x + 0.5, y + 0.5, w - 1, h - 1); ctx.fillStyle = soft(P.taisha, 0.3); ctx.fill();
      // 輪郭は左・上・右の 3 辺だけ（底は床の線と重なるので引かない＝立てる面のすぐ上に背景の水平な墨線を置かない: §2.4-2）
      ctx.beginPath(); ctx.moveTo(x + 0.5, y + h); ctx.lineTo(x + 0.5, y + 0.5); ctx.lineTo(x + w - 0.5, y + 0.5); ctx.lineTo(x + w - 0.5, y + h);
      if (DARK) inkStroke(ctx); else { ctx.strokeStyle = rgba(LINE, 0.55); ctx.lineWidth = LN; ctx.stroke(); } // 明るい地は淡く（天板の線が足場の高さの横線に見えないように）
      ctx.beginPath(); ctx.moveTo(x + 1.5, y + 3.5); ctx.lineTo(x + w - 1.5, y + 3.5); ctx.strokeStyle = rgba(ULN(), 0.5); ctx.lineWidth = 0.4; ctx.stroke(); // 蓋の合わせ目（天板の帯は描かない）
      ctx.strokeStyle = rgba(LINE, 0.5); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(x + w / 2, y + 3.5); ctx.lineTo(x + w / 2, y + h - 0.5); ctx.stroke();
      ctx.fillStyle = band(P.kindei); ctx.fillRect(x + w / 2 - 1.5, y + h * 0.45, 3, 2.5); ctx.strokeStyle = LINE; ctx.lineWidth = 0.4; ctx.strokeRect(x + w / 2 - 1.5, y + h * 0.45, 3, 2.5);
      break;
    }
    case 'arch': { // 鳥居風の門（尖らせない。朱は使わず代赭）
      const c = soft(P.taisha, 0.2);
      // §2.4-2: 笠木（反り）と貫は線描（横木の面を塗らない。上辺を明るくしない）
      ctx.beginPath(); ctx.moveTo(x - 6, y + 2); ctx.quadraticCurveTo(x + w / 2, y + 5.5, x + w + 6, y + 1); ctx.moveTo(x - 4, y + 6); ctx.quadraticCurveTo(x + w / 2, y + 8.5, x + w + 4, y + 5.5); inkLine(ctx);
      ctx.beginPath(); ctx.moveTo(x - 1, y + 13); ctx.lineTo(x + w + 1, y + 13); ctx.moveTo(x - 1, y + 16); ctx.lineTo(x + w + 1, y + 16); inkLine(ctx, 0.6);
      for (const px of [x + 1, x + w - 6]) { ctx.beginPath(); ctx.rect(px, y + 6, 5, h - 6); ctx.fillStyle = c; ctx.fill(); inkStroke(ctx); }
      break;
    }
    case 'cloth': { // 吊るした端切れ（物干し）
      const pal = [soft(akane(P.shu), 0.3), soft(P.gunjo, 0.3), soft(P.odo, 0.15), soft(P.moegi, 0.2), soft(P.gofun, 0.15)];
      ctx.strokeStyle = LINE; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x - 2, y); ctx.quadraticCurveTo(x + w / 2, y + 3, x + w + 2, y); ctx.stroke();
      for (let k = 0; k * 10 < w; k++) {
        const len = h * (0.6 + ((k * 7 + d.y) % 4) / 10), sw = Math.sin(time + k) * 0.8, cx0 = x + k * 10, sag = Math.sin((k * 10 + 4) / w * Math.PI) * 3 * 0.5;
        ctx.beginPath(); ctx.moveTo(cx0, y + sag); ctx.lineTo(cx0 + 7, y + sag); ctx.lineTo(cx0 + 7 + sw, y + sag + len); ctx.lineTo(cx0 + 3.5 + sw, y + sag + len - 1.5); ctx.lineTo(cx0 + sw, y + sag + len); ctx.closePath();
        ctx.fillStyle = pal[(k + Math.round(d.x)) % pal.length]; ctx.fill(); inkStroke(ctx, 0.6);
      }
      break;
    }
    case 'chain': { // 鎖（縦）: 輪を交互に向けて
      ctx.strokeStyle = DARK ? rgba(LINE, decoArea === 'A5' ? 0.5 : 0.7) : LINE; ctx.lineWidth = DARK ? 0.7 : 0.9; // 暗い地は銀泥/金泥を淡く（背景の帯）
      for (let k = 0; k < h; k += 7) { ctx.beginPath(); if ((k / 7) % 2) ctx.ellipse(x + 8, y + k + 3.5, 0.8, 3.6, 0, 0, Math.PI * 2); else ctx.ellipse(x + 8, y + k + 3.5, 2.4, 3.6, 0, 0, Math.PI * 2); ctx.stroke(); }
      break;
    }
    case 'rope': { // 綱（撚り）
      const sw = Math.sin(time * 1.5) * 1.5;
      ctx.fillStyle = soft(P.odo, 0.3);
      brush(ctx, [[x + 8, y], [x + 8 + sw * 0.5, y + h * 0.5], [x + 8 + sw, y + h]], () => 2.2);
      ctx.strokeStyle = LINE; ctx.lineWidth = 0.4;
      ctx.beginPath(); for (let k = 2; k < h; k += 3) { const ox = sw * k / h; ctx.moveTo(x + 7 + ox, y + k); ctx.lineTo(x + 9 + ox, y + k + 1.8); } ctx.stroke();
      break;
    }
    case 'pipe': { // 樋（竹の管）。w>h なら横
      const horiz = w >= h, c = soft(P.rokusho, 0.45);
      ctx.beginPath(); ctx.rect(x, y + (horiz ? 1 : 0), horiz ? w : w, horiz ? h - 2 : h); ctx.fillStyle = c; ctx.fill(); inkStroke(ctx, 0.6);
      ctx.strokeStyle = rgba(LINE, 0.5); ctx.lineWidth = 0.4; ctx.beginPath();
      if (horiz) { ctx.moveTo(x, y + h * 0.38); ctx.lineTo(x + w, y + h * 0.38); } else { ctx.moveTo(x + w * 0.35, y); ctx.lineTo(x + w * 0.35, y + h); }
      ctx.stroke();
      ctx.strokeStyle = LINE; ctx.lineWidth = 0.9; ctx.beginPath(); // 節
      if (horiz) for (let k = 14; k < w; k += 22) { ctx.moveTo(x + k, y + 1); ctx.lineTo(x + k, y + h - 1); }
      else for (let k = 14; k < h; k += 22) { ctx.moveTo(x, y + k); ctx.lineTo(x + w, y + k); }
      ctx.stroke();
      break;
    }
    case 'waterfall': { // 滝（遠景の水。群青の淡彩に白群の流れの線。截金の格子は使わない）
      if (decoArea === 'A7') { // 凍った滝（A7_06）: 地形の柱に掛かる氷。上縁の帯（4px）は覆わない＝立てる面の上辺を隠さない（§2.4-2）。流れは止まっている
        const y0 = y + 4;
        ctx.globalAlpha = 0.4; ctx.fillStyle = P.byakugun; ctx.fillRect(x + 1, y0, w - 2, h - 4);
        ctx.globalAlpha = 0.65; ctx.strokeStyle = P.gofun; ctx.lineWidth = 0.6; ctx.beginPath();
        for (let k = 3; k < w - 2; k += 4.5) { const L = (h - 8) * (0.5 + ((k * 13) % 7) / 14); ctx.moveTo(x + k, y0 + 2); ctx.quadraticCurveTo(x + k + 1.2, y0 + L / 2, x + k + 0.4, y0 + L); }
        ctx.stroke();
        ctx.globalAlpha = 0.5; ctx.strokeStyle = P.usuzumi; ctx.lineWidth = 0.5; ctx.beginPath();
        for (let k = 5; k < w - 2; k += 9) { ctx.moveTo(x + k, y0 + 6); ctx.lineTo(x + k + 0.8, y0 + (h - 8) * 0.8); }
        ctx.stroke();
        break;
      }
      ctx.globalAlpha = 0.55; ctx.fillStyle = soft(P.gunjo, 0.35); ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 0.7; ctx.strokeStyle = soft(P.byakugun, 0.1); ctx.lineWidth = 0.6;
      for (let k = 2; k < w; k += 4) {
        const off = (time * 40 + k * 7) % 18;
        ctx.beginPath();
        for (let yy = -18 + off; yy < h; yy += 18) { const y0 = Math.max(0, yy), y1 = Math.min(h, yy + 11); if (y1 <= y0) continue; ctx.moveTo(x + k + Math.sin((y + y0) * 0.15) * 0.6, y + y0); ctx.quadraticCurveTo(x + k + 1, y + (y0 + y1) / 2, x + k + Math.sin((y + y1) * 0.15) * 0.6, y + y1); }
        ctx.stroke();
      }
      // 滝壺の飛沫（胡粉の小さな輪、霞の代わり）
      ctx.globalAlpha = 0.45; ctx.strokeStyle = soft(P.gofun, 0.15); ctx.lineWidth = 0.5;
      for (let k = 0; k < 4; k++) { const u = (time * 0.8 + k / 4) % 1; ctx.beginPath(); ctx.ellipse(x + w / 2 + (k - 1.5) * w * 0.25, y + h - 1, 2 + u * 4, 1 + u * 1.5, 0, 0, Math.PI * 2); ctx.stroke(); }
      break;
    }
    case 'furnace': { // 炉（土の竈）。火は丹、口は丸いアーチ（尖らせない・面積は小さく）
      const c = soft(P.taisha, 0.3);
      ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + h * 0.35); ctx.quadraticCurveTo(x + w / 2, y - h * 0.08, x + w, y + h * 0.35); ctx.lineTo(x + w, y + h); ctx.closePath();
      ctx.fillStyle = c; ctx.fill(); inkStroke(ctx, 0.9);
      ctx.strokeStyle = rgba(LINE, 0.45); ctx.lineWidth = 0.4; ctx.beginPath(); for (let yy = y + h * 0.45; yy < y + h; yy += 7) { ctx.moveTo(x + 1, yy); ctx.lineTo(x + w - 1, yy); } ctx.stroke();
      // 煙突
      ctx.beginPath(); ctx.rect(x + w / 2 - 5, y - 2 * T + 4, 10, 2 * T); ctx.fillStyle = soft(P.hiwada, 0.3); ctx.fill(); inkStroke(ctx, 0.7);
      // 口と火
      const mw = Math.min(w * 0.4, 14), mh = Math.min(h * 0.32, 12), mx = x + w / 2, my = y + h;
      ctx.beginPath(); ctx.moveTo(mx - mw / 2, my); ctx.lineTo(mx - mw / 2, my - mh * 0.55); ctx.arc(mx, my - mh * 0.55, mw / 2, Math.PI, 0); ctx.lineTo(mx + mw / 2, my); ctx.closePath();
      ctx.fillStyle = LINE; ctx.fill();
      const fl = 0.75 + Math.sin(time * 6) * 0.15;
      ctx.globalAlpha = fl; ctx.fillStyle = band(P.ni);
      ctx.beginPath(); ctx.ellipse(mx, my - 2.5, mw * 0.32, 2.6 + Math.sin(time * 9) * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = P.kinpaku; ctx.beginPath(); ctx.ellipse(mx, my - 2, mw * 0.14, 1.2, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'gear': { // 機の糸車（review-2: 歯車の鋸歯は「回る刃」に読めるので、丸い輪と輻に）。面は背景の帯
      const cx = x + w / 2, cy = y + w / 2, rr = w / 2, ang = time * (d.s ?? 0.6) * 0.5, nS = Math.max(6, Math.min(12, Math.round(rr * 0.25) * 2));
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
      ctx.beginPath(); ctx.arc(0, 0, rr * 0.92, 0, Math.PI * 2); ctx.arc(0, 0, rr * 0.74, 0, Math.PI * 2, true);
      ctx.fillStyle = soft(P.hiwada, 0.3); ctx.fill('evenodd'); inkStroke(ctx, 0.7);
      ctx.beginPath(); for (let i = 0; i < nS; i++) { const a = i / nS * Math.PI * 2; ctx.moveTo(Math.cos(a) * rr * 0.16, Math.sin(a) * rr * 0.16); ctx.lineTo(Math.cos(a) * rr * 0.76, Math.sin(a) * rr * 0.76); } ctx.strokeStyle = DARK ? rgba(LINE, 0.55) : LINE; ctx.lineWidth = 0.7; ctx.stroke();
      ctx.strokeStyle = rgba(LINE, 0.45); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.arc(0, 0, rr * 0.83, 0, Math.PI * 2); ctx.stroke(); // 輪に掛けた糸
      ctx.beginPath(); ctx.arc(0, 0, rr * 0.17, 0, Math.PI * 2); ctx.fillStyle = soft(P.kindei, 0.15); ctx.fill(); inkStroke(ctx, 0.6);
      ctx.restore();
      break;
    }
    case 'shelf': { // 棚（巻いた反物を寝かせる）
      // §2.4-2（Round 3 改訂）: 棚板は面を塗らず線描（鈍色/銀泥）。棚の奥は地に寄せた淡い面（板の色にしない）
      ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fillStyle = soft(P.nibi, 0.55); ctx.fill(); inkStroke(ctx, 0.6);
      const rows = Math.max(1, Math.round(h / 20)), pal = [P.suou, P.ai, P.odo, P.rokusho, P.koki, P.kinu].map((c) => soft(mix(c, P.nibi, 0.45), 0.45));
      for (let rI = 0; rI < rows; rI++) {
        const yy = y + rI * (h / rows), rh = h / rows;
        ctx.beginPath(); ctx.moveTo(x, yy + rh - 0.5); ctx.lineTo(x + w, yy + rh - 0.5); ctx.strokeStyle = rgba(ULN(), 0.55); ctx.lineWidth = 0.5; ctx.stroke();
        for (let xx = 3, i = 0; xx < w - 7; i++) {
          const bw = 5 + ((i * 7 + rI * 3 + d.x) % 3), bh = Math.min(rh - 6, 7 + (i % 2) * 2);
          ctx.beginPath(); ctx.ellipse(x + xx + bw / 2, yy + rh - 3 - bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2); ctx.fillStyle = pal[(i + rI * 2 + d.y) % pal.length]; ctx.fill(); inkStroke(ctx, 0.5);
          ctx.beginPath(); ctx.ellipse(x + xx + bw / 2, yy + rh - 3 - bh / 2, bw / 5, bh / 5, 0, 0, Math.PI * 2); ctx.strokeStyle = rgba(LINE, 0.6); ctx.lineWidth = 0.4; ctx.stroke();
          xx += bw + 1;
        }
      }
      break;
    }
    case 'abacus': { // 算盤（檜皮の枠、珠は帯の中の淡彩。矩形の截金格子にしない）
      ctx.beginPath(); ctx.rect(x + 1, y + 1, w - 2, h - 2); ctx.fillStyle = soft(P.nibi, 0.5); ctx.fill(); inkStroke(ctx, 0.6);
      ctx.beginPath(); ctx.rect(x + 2.6, y + 2.6, w - 5.2, h - 5.2); inkLine(ctx, 0.4);
      const bead = soft(P.odo, 0.3), barY = y + h * 0.32;
      ctx.beginPath(); ctx.moveTo(x + 2, barY); ctx.lineTo(x + w - 2, barY); inkLine(ctx, 0.6);
      for (let xx = x + 5; xx < x + w - 4; xx += 5) {
        ctx.strokeStyle = rgba(LINE, DARK ? 0.4 : 0.6); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(xx, y + 2); ctx.lineTo(xx, y + h - 2); ctx.stroke();
        const n = (xx * 7) % 4;
        ctx.fillStyle = bead;
        ctx.beginPath(); ctx.ellipse(xx, barY - 3.2 + ((xx * 3) % 2) * 1.2, 2, 1.1, 0, 0, Math.PI * 2); ctx.fill();
        for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(xx, barY + 3.2 + k * 2.4 + (k >= n ? 2 : 0), 2, 1.1, 0, 0, Math.PI * 2); ctx.fill(); }
      }
      break;
    }
    case 'globe': { // 渾天儀（輪の組み）。回るのは輪だけ、色は帯、尖らせない
      const cx = x, cy = y, rr = (d.w ?? 3) * T;
      ctx.strokeStyle = DARK ? rgba(LINE, 0.55) : LINE; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * Math.abs(Math.cos(time * 0.35)) + 1.5, 0.3, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, cy, rr * Math.abs(Math.sin(time * 0.25)) + 1.5, rr, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * 0.28, -0.4, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, Math.PI * 2); ctx.fillStyle = soft(P.kindei, 0.2); ctx.fill(); inkStroke(ctx, 0.5);
      // 台座（脚）
      ctx.beginPath(); ctx.moveTo(cx - rr * 0.5, cy + rr + 8); ctx.lineTo(cx, cy + rr); ctx.lineTo(cx + rr * 0.5, cy + rr + 8); ctx.strokeStyle = DARK ? rgba(LINE, 0.55) : LINE; ctx.lineWidth = 0.8; ctx.stroke();
      break;
    }
    case 'plumb': { // 下げ振り（糸と分銅。分銅は丸い宝珠形で、尖った三角にしない）
      const sw = Math.sin(time * 1.2) * 4;
      ctx.strokeStyle = rgba(LINE, DARK ? 0.5 : 0.8); ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(x + 8, y); ctx.lineTo(x + 8 + sw, y + h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 8 + sw, y + h); ctx.bezierCurveTo(x + 12.5 + sw, y + h + 2, x + 11 + sw, y + h + 8, x + 8 + sw, y + h + 9); ctx.bezierCurveTo(x + 5 + sw, y + h + 8, x + 3.5 + sw, y + h + 2, x + 8 + sw, y + h);
      ctx.fillStyle = soft(P.nibi, 0.3); ctx.fill(); inkStroke(ctx, 0.6);
      break;
    }
    case 'bell': { // 梵鐘（吊り。袈裟襷は縦横の細線、乳は点。面は帯の中）
      ctx.strokeStyle = DARK ? rgba(LINE, 0.6) : LINE; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + w / 2, y - T); ctx.lineTo(x + w / 2, y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + w * 0.3, y + 1); ctx.quadraticCurveTo(x + w * 0.5, y - 2, x + w * 0.7, y + 1);
      ctx.quadraticCurveTo(x + w * 0.82, y + h * 0.5, x + w * 0.92, y + h); ctx.lineTo(x + w * 0.08, y + h); ctx.quadraticCurveTo(x + w * 0.18, y + h * 0.5, x + w * 0.3, y + 1); ctx.closePath();
      ctx.fillStyle = soft(P.rokusho, 0.3); ctx.fill(); inkStroke(ctx, 0.8);
      ctx.strokeStyle = rgba(LINE, DARK ? 0.4 : 0.55); ctx.lineWidth = 0.5; ctx.beginPath();
      ctx.moveTo(x + w * 0.16, y + h * 0.62); ctx.lineTo(x + w * 0.84, y + h * 0.62); ctx.moveTo(x + w * 0.5, y + 2); ctx.lineTo(x + w * 0.5, y + h - 1);
      ctx.moveTo(x + w * 0.12, y + h * 0.86); ctx.lineTo(x + w * 0.88, y + h * 0.86); ctx.stroke();
      ctx.fillStyle = rgba(LINE, DARK ? 0.4 : 0.5); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { ctx.beginPath(); ctx.arc(x + w * (0.33 + j * 0.3), y + h * (0.18 + i * 0.12), 0.8, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'icicle': { // 氷柱（A7。当たり判定なし）。最終修正（review-4 残課題 1・playtest）: 三角の列（鋸歯）は天井の棘に読めるのでやめ、
      // 天井に沿った波打つ霜の薄い帯から、長さも間隔も不揃いな「垂れた細い氷の筋」（先を丸めた縦長の雫形）を下げる。白群の淡彩＋薄墨
      const R = rng(hashStr('icicle' + d.x + ':' + d.y));
      ctx.fillStyle = soft(P.byakugun, 0.3);
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k <= w; k += 6) ctx.quadraticCurveTo(x + k + 3, y + 2.5 + R() * 2, x + Math.min(w, k + 6), y + 1 + R());
      ctx.lineTo(x + w, y); ctx.closePath(); ctx.fill();
      let k = 2 + R() * 4;
      while (k < w - 2) {
        const len = R() < 0.35 ? 3 + R() * 4 : h * (0.3 + R() * 0.6), wd = 0.9 + R() * 0.9, bx = x + k, sway = (R() - 0.5) * 1.6;
        ctx.beginPath(); ctx.moveTo(bx - wd, y + 1);
        ctx.quadraticCurveTo(bx - wd * 0.7, y + len * 0.6, bx + sway - 0.8, y + len - 0.8);
        ctx.arc(bx + sway, y + len - 0.8, 0.8, Math.PI, 0, true);
        ctx.quadraticCurveTo(bx + wd * 0.7, y + len * 0.6, bx + wd, y + 1); ctx.closePath();
        ctx.fill(); ctx.strokeStyle = rgba(DARK ? LINE : P.usuzumi, 0.5); ctx.lineWidth = 0.45; ctx.stroke();
        ctx.strokeStyle = rgba('#ffffff', 0.7); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(bx - wd * 0.3, y + 2); ctx.lineTo(bx - wd * 0.2 + sway * 0.5, y + len * 0.6); ctx.stroke();
        k += 6 + R() * 12;
      }
      break;
    }
    case 'tent': { // 天幕（A7）: 帆布は白群/藍を地に寄せた縦縞、支柱は薄墨の線。裾の横線は引かない
      const c1 = soft(P.gofun, 0.45), c2 = soft(P.ai, 0.62), n = 6;
      for (let k = 0; k < n; k++) {
        ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w * k / n, y + h); ctx.lineTo(x + w * (k + 1) / n, y + h); ctx.closePath();
        ctx.fillStyle = k % 2 ? c2 : c1; ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + w / 2, y); ctx.lineTo(x + w, y + h); inkLine(ctx, 0.7);
      ctx.beginPath(); ctx.moveTo(x + w / 2 - w * 0.12, y + h); ctx.lineTo(x + w / 2, y + h * 0.45); ctx.lineTo(x + w / 2 + w * 0.12, y + h); ctx.closePath(); ctx.fillStyle = soft(P.ai, 0.4); ctx.fill(); inkLine(ctx, 0.5); // 入口
      ctx.beginPath(); ctx.moveTo(x + w / 2, y - 6); ctx.lineTo(x + w / 2, y + 2); inkLine(ctx, 1.0);
      break;
    }
    case 'snow': { // 雪の吹き溜まり → 静止した雪の点（A7: 上縁の胡粉の帯と同じ色の帯・山を背景に積まない）
      ctx.fillStyle = rgba('#ffffff', 0.85);
      for (let k = 0; k < Math.round(w / 6); k++) { const sx = x + ((k * 37 + d.x * 13) % w), sy = y + h - 4 - ((k * 23 + d.y * 7) % (2.5 * T)); ctx.fillRect(sx, sy, 1.1, 1.1); }
      break;
    }
    case 'threads': { // ほどけて垂れる糸（A8 の芯）: 紫と金泥の細い縦糸。紅は使わない（上縁色・破れ目の縁の色）
      if ((d as DX).dir === 'e') { drawThreadsEast(ctx, d as DX, x, y, w, h, time); break; }
      ctx.lineWidth = 0.6;
      for (let k = 0; k < w; k += 6) {
        const len = h * (0.5 + ((k * 11 + d.y) % 7) / 12), ph = k * 0.7 + d.x;
        ctx.strokeStyle = (k / 6) % 3 === 1 ? rgba(P.kindei, DARK ? 0.45 : 0.7) : soft(mix(P.murasaki, P.gindei, 0.35), 0.1);
        ctx.beginPath(); ctx.moveTo(x + k, y);
        ctx.bezierCurveTo(x + k + 4 * Math.sin(time * 0.8 + ph), y + len * 0.3, x + k - 4 * Math.cos(time * 0.6 + ph), y + len * 0.7, x + k + 2.5 * Math.sin(time + ph), y + len);
        ctx.stroke();
        // 糸の先のほつれ（2〜3 本に分かれる）
        const ex = x + k + 2.5 * Math.sin(time + ph), ey = y + len;
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - 1.5, ey + 3); ctx.moveTo(ex, ey); ctx.lineTo(ex + 1.2, ey + 3.5); ctx.lineWidth = 0.4; ctx.stroke(); ctx.lineWidth = 0.6;
      }
      break;
    }
    case 'laundry': case 'fence': case 'scarecrow': case 'cottonTree': case 'well': case 'railing': case 'tear': case 'scrap': case 'folk': case 'loom': case 'frame':
      drawOpDeco(ctx, d as DX, x, y, w, h, time); break;
    // 物語（ST-1 §12.3・§12.5・§12.8）。x,y はタイルの左上、置く足元はタイルの下端（y + T）
    case 'husk': case 'nameCloth': case 'yoriStaff': case 'seats': case 'lamp': case 'offering':
      drawTaleDeco(ctx, d as DX, x, y, w, time); break;
    default: ok = false;
  }
  ctx.restore();
  return ok;
}

/** 擬似エリア（A1 の空の段 'A1s1' など）を元のエリアへ */
const realArea = () => decoArea.replace(/s\d$/, '');
function drawTaleDeco(ctx: CanvasRenderingContext2D, d: DX, x: number, y: number, w: number, time: number) {
  const base = y + TILE, cx = x + w / 2, area = d.area ?? realArea(), fc: 1 | -1 = d.dir === 'l' || d.dir === 'w' ? -1 : 1;
  ctx.globalAlpha = 1; // 帯の中の色で描いてあるので重ねて薄めない
  switch (d.k) {
    case 'husk': drawHusk(ctx, cx, base, (d.shape as HuskShape) ?? 'lie', area, fc, d.seed ?? d.x * 31 + d.y); break;
    case 'nameCloth': drawNameCloth(ctx, x, y, d.n ?? 9, d.seed ?? 1); break;
    case 'yoriStaff': drawYoriStaff(ctx, cx, base, time, decoArea); break;
    case 'seats': drawSeats(ctx, x + 6, base, d.n ?? 6, { huskAt: d.husk, ghosts: d.ghosts }); break;
    case 'lamp': drawLamp(ctx, cx, base, time); break;
    case 'offering': drawOffering(ctx, cx, base, area); break;
  }
}

// ---------------------------------------------------------------- 導入演出の deco（ART_BIBLE §11.6）。色はすべて背景の帯（soft/inBand）
const TAU = Math.PI * 2;
/** 倒れの進み 0..1（d.fallen か、演出の OpView.fallen） */
function fallenK(d: DX): number { const v = d.fallen ?? getOpView()?.fallen; return v === true ? 1 : typeof v === 'number' ? Math.max(0, Math.min(1, v)) : 0; }
/** 干し布・案山子・糸の状態（d.state か、演出の OpView.folkPull） */
function pullOf(d: DX): string { return d.state ?? getOpView()?.folkPull ?? 'still'; }
function drawCrateFallen(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number) {
  // 20〜35° 傾いて蓋がずれる（天面を水平にしない）。倒れる途中は 12°
  const a = (k < 1 ? 0.21 : 0.5), px = x + w - 1, py = y + h;
  ctx.translate(px, py); ctx.rotate(a); ctx.translate(-px, -py);
  ctx.beginPath(); ctx.rect(x + 0.5, y + 3.5, w - 1, h - 4); ctx.fillStyle = soft(P.taisha, 0.3); ctx.fill();
  ctx.strokeStyle = rgba(LINE, 0.55); ctx.lineWidth = LN; ctx.stroke();
  ctx.strokeStyle = rgba(LINE, 0.5); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(x + w / 2, y + 4); ctx.lineTo(x + w / 2, y + h - 0.5); ctx.stroke();
  // ずれた蓋（左上へ 4px 浮く）
  ctx.save(); ctx.translate(x - 3, y + 1); ctx.rotate(-0.16);
  ctx.beginPath(); ctx.rect(0, 0, w - 1, 3); ctx.fillStyle = soft(P.taisha, 0.4); ctx.fill(); ctx.strokeStyle = rgba(LINE, 0.55); ctx.lineWidth = 0.6; ctx.stroke();
  ctx.restore();
  ctx.fillStyle = band(P.kindei); ctx.fillRect(x + w / 2 - 1.5, y + h * 0.5, 3, 2.5);
}
function drawBarrelFallen(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number) {
  // 横倒し（箍が楕円に）。途中の 1 枚は 40° 傾けた桶
  const by = y + h;
  if (k < 1) { ctx.translate(x + w, by); ctx.rotate(0.7); ctx.translate(-x - w, -by); }
  const L = h - 1, R = Math.min(w, h) * 0.42 + 2, cx = x + w / 2 + (k < 1 ? 0 : -L / 2 + 4), cy = by - R;
  if (k < 1) { ctx.beginPath(); ctx.moveTo(x + 1.5, y + 2); ctx.lineTo(x + w - 1.5, y + 2); ctx.lineTo(x + w - 3, by); ctx.lineTo(x + 3, by); ctx.closePath(); ctx.fillStyle = soft(P.taisha, 0.25); ctx.fill(); inkStroke(ctx); return; }
  ctx.beginPath(); ctx.moveTo(cx, cy - R); ctx.lineTo(cx + L, cy - R + 1.2); ctx.lineTo(cx + L, cy + R - 1.2); ctx.lineTo(cx, cy + R); ctx.closePath();
  ctx.fillStyle = soft(P.taisha, 0.25); ctx.fill(); inkStroke(ctx);
  ctx.beginPath(); ctx.ellipse(cx, cy, 1.8, R, 0, 0, TAU); ctx.fillStyle = soft(P.hiwada, 0.2); ctx.fill(); inkStroke(ctx, 0.6); // 口
  ctx.strokeStyle = soft(P.gunjo, 0.3); ctx.lineWidth = 1.4;
  for (const t of [0.25, 0.75]) { ctx.beginPath(); ctx.ellipse(cx + L * t, cy, 1.6, R - 0.4 * t, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke(); }
}
function drawThreadsEast(ctx: CanvasRenderingContext2D, d: DX, x: number, y: number, w: number, h: number, time: number) {
  // A1_12: 枝から東へ斜め 10〜25° に張る糸 3〜6 本（薄墨 0.5、水平に張らない）
  const R = rng(hashStr('thE' + d.x + ',' + d.y)), n = 3 + Math.floor(R() * 4);
  ctx.strokeStyle = rgba(P.usuzumi, 0.85); ctx.lineWidth = 0.5;
  for (let i = 0; i < n; i++) {
    const sx = x + R() * w * 0.4, sy = y + R() * h, a = (10 + R() * 15) * Math.PI / 180, L = w * (0.5 + R() * 0.5), ex = sx + Math.cos(a) * L, ey = sy - Math.sin(a) * L;
    const sw = Math.sin(time * TAU / 2.4 + i) * 0.8;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo((sx + ex) / 2, (sy + ey) / 2 + 1.5 + sw, ex, ey); ctx.stroke();
  }
}
/** 継ぎはぎの小さな胴（案山子）: 生成り・鳥の子の多角形＋暗い当て布、縫い目の破線 */
function patchBody(ctx: CanvasRenderingContext2D, cx: number, top: number, bw: number, bh: number) {
  const body = new Path2D(); body.moveTo(cx - bw * 0.35, top); body.lineTo(cx + bw * 0.35, top); body.lineTo(cx + bw * 0.5, top + bh); body.lineTo(cx - bw * 0.5, top + bh); body.closePath();
  ctx.save(); ctx.clip(body);
  ctx.fillStyle = soft(P.kinu, 0.1); ctx.fillRect(cx - bw, top, bw * 2, bh);
  ctx.fillStyle = soft(P.torinoko, 0.1); ctx.beginPath(); ctx.moveTo(cx - 0.5, top); ctx.lineTo(cx + bw, top); ctx.lineTo(cx + bw, top + bh * 0.55); ctx.lineTo(cx + 0.6, top + bh * 0.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = soft(P.taisha, 0.2); ctx.fillRect(cx - bw * 0.45, top + bh * 0.55, bw * 0.4, bh * 0.35);
  ctx.strokeStyle = rgba(P.usuzumi, 0.9); ctx.lineWidth = 0.5; ctx.setLineDash([1, 1]);
  ctx.beginPath(); ctx.moveTo(cx - 0.5, top); ctx.lineTo(cx + 0.6, top + bh); ctx.moveTo(cx - bw, top + bh * 0.58); ctx.lineTo(cx + bw, top + bh * 0.55); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  ctx.strokeStyle = LINE; ctx.lineWidth = 0.8; ctx.stroke(body);
}
function drawOpDeco(ctx: CanvasRenderingContext2D, d: DX, x: number, y: number, w: number, h: number, time: number) {
  const T = TILE, base = y + T, R = rng(hashStr(d.k + d.x + ',' + d.y));
  switch (d.k) {
    case 'laundry': { // 干し布の綱: 竿 2 本（檜皮を帯に寄せた 1.2px の線）の間に綱（薄墨 0.6、弛み ≥ 6px/48px）。端切れ 3〜5 枚
      const st = pullOf(d), x0 = x + 2, x1 = x + w - 2, top = base - h;
      ctx.strokeStyle = WOOD; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x0, base); ctx.lineTo(x0 + 0.4, top - 1); ctx.moveTo(x1, base); ctx.lineTo(x1 - 0.4, top - 1); ctx.stroke();
      ctx.strokeStyle = rgba(LINE, 0.55); ctx.lineWidth = 0.4; ctx.stroke();
      const sag = st === 'pulled' ? 3 : Math.max(6, (x1 - x0) / 48 * 6.5);
      const rope = (t: number) => [x0 + (x1 - x0) * t, top + 4 * sag * t * (1 - t)] as const; // 放物線（弛み = sag）
      ctx.strokeStyle = rgba(P.usuzumi, 0.95); ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x0, top); ctx.quadraticCurveTo((x0 + x1) / 2, top + sag * 2, x1, top); ctx.stroke();
      const n = Math.max(3, Math.min(5, Math.round((x1 - x0) / 13))), cols = [P.kinu, P.byakuroku, P.odo, P.taisha];
      for (let i = 0; i < n; i++) {
        const t = (i + 0.6) / (n + 0.2), [ax, ay] = rope(t), cw = 8 + R() * 6, ch = 8 + R() * 6, col = soft(cols[(i + Math.floor(R() * 4)) % 4], 0.3);
        const ang = st === 'pulled' ? -(50 + R() * 15) * Math.PI / 180 : st === 'limp' ? 0 : Math.sin(time * TAU / 2.4 + i) * 0.08;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
        const cut = 2 + R() * 3; // 裾は斜めに裂けた形（下辺を水平にしない）
        ctx.beginPath(); ctx.moveTo(-cw / 2, 0); ctx.lineTo(cw / 2, 0); ctx.lineTo(cw / 2 - 0.5, ch); ctx.lineTo(cw * 0.1, ch - cut * 0.5); ctx.lineTo(-cw * 0.2, ch - cut); ctx.lineTo(-cw / 2 + 0.4, ch - cut * 1.4); ctx.closePath();
        ctx.fillStyle = col; ctx.fill(); inkStroke(ctx, 0.6);
        if (st === 'limp') { ctx.strokeStyle = rgba(P.usuzumi, 0.85); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(cw / 2 - 1, ch); ctx.quadraticCurveTo(cw / 2 - 0.4, ch + 3, cw / 2 - 1.4, ch + 5 + i % 2); if (i % 2) { ctx.moveTo(-cw * 0.2, ch - cut); ctx.lineTo(-cw * 0.25, ch - cut + 4); } ctx.stroke(); }
        ctx.restore();
      }
      break;
    }
    case 'fence': { // 柴垣: 細枝の束（0.6〜1px の縦の筆線、3〜5 本ずつ、2px の隙間）、高さ 16〜20、上端 3〜5px 不揃い、16px ごとに隙間
      const H = Math.max(16, Math.min(20, h || 18));
      let px = x;
      while (px < x + w - 2) {
        if (((px - x) % 16) > 12) { px += 4; continue; } // 16px ごとに隙間（24px 以上の連続した上辺を作らない）
        const nb = 3 + Math.floor(R() * 3);
        for (let i = 0; i < nb; i++) {
          const top = base - H + R() * 4.5, lean = (R() - 0.5) * 1.6;
          ctx.fillStyle = i % 2 ? rgba(P.usuzumi, 0.9) : rgba(P.sumi, 0.75);
          brush(ctx, [[px + i * 0.9, base], [px + i * 0.9 + lean * 0.5, (base + top) / 2], [px + i * 0.9 + lean, top]], (t) => (0.6 + R() * 0.4) * (1 - t * 0.5));
        }
        px += nb * 0.9 + 2;
      }
      break;
    }
    case 'scarecrow': { // 案山子: 縦の棒（1.2px）＋腕木（0.8px の線、水平から 10° 傾ける）、胴は端切れの継ぎはぎ、頭は包み（目なし）、高さ 30
      const cx = x + 8, H = 30, top = base - H;
      ctx.strokeStyle = WOOD; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(cx, base); ctx.lineTo(cx, top + 6); ctx.stroke();
      const a = 10 * Math.PI / 180, ay = top + 11; // 腕木（床から 19px 上: 20px 以上を保つため胴の上端で）
      ctx.strokeStyle = rgba(P.usuzumi, 0.95); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(cx - 9 * Math.cos(a), ay + 9 * Math.sin(a)); ctx.lineTo(cx + 9 * Math.cos(a), ay - 9 * Math.sin(a)); ctx.stroke();
      patchBody(ctx, cx, top + 9, 10, 11);
      ctx.beginPath(); ctx.ellipse(cx, top + 5, 3.4, 3.2, 0, 0, TAU); ctx.fillStyle = soft(P.torinoko, 0.1); ctx.fill(); ctx.strokeStyle = LINE; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 2.4, top + 2.6); ctx.lineTo(cx - 4.4, top + 0.8); ctx.moveTo(cx + 2.4, top + 2.6); ctx.lineTo(cx + 4.2, top + 1.0); ctx.stroke();
      if (pullOf(d) !== 'limp' && (d.state === 'fraying' || getOpView()?.folkPull === 'pulled')) { // 胴の継ぎ目から糸 3 本が東へなびく
        ctx.strokeStyle = rgba(P.usuzumi, 0.9); ctx.lineWidth = 0.45;
        for (let i = 0; i < 3; i++) { const sy = top + 12 + i * 3, sw = Math.sin(time * TAU / 2.4 + i) * 1.2; ctx.beginPath(); ctx.moveTo(cx + 4, sy); ctx.quadraticCurveTo(cx + 8, sy - 1 + sw * 0.5, cx + 12 + i, sy - 2.5 + sw); ctx.stroke(); }
      }
      break;
    }
    case 'cottonTree': { // 綿の木: 幹（肥痩の線）、樹冠は白緑を帯に寄せた塊（下辺は波打つ）、綿の実＝鳥の子の 2〜3px の点
      const cx = x + 8, H = Math.max(40, Math.min(56, h || 48));
      ctx.fillStyle = WOOD; brush(ctx, [[cx - 0.5, base], [cx + 1, base - H * 0.4], [cx - 0.5, base - H * 0.7]], (t) => 4 - t * 2.4);
      ctx.fillStyle = LINE; brush(ctx, [[cx - 2.4, base], [cx - 1, base - H * 0.4], [cx - 2.4, base - H * 0.68]], harai(0.9));
      const cy = base - H * 0.78, rx = 14, ry = H * 0.22;
      ctx.beginPath(); ctx.moveTo(cx - rx, cy);
      ctx.bezierCurveTo(cx - rx, cy - ry * 1.4, cx + rx, cy - ry * 1.4, cx + rx, cy);
      for (let i = 0; i <= 6; i++) { const px = cx + rx - (2 * rx) * i / 6; ctx.quadraticCurveTo(px + rx / 6, cy + ry * (i % 2 ? 0.9 : 0.3), px, cy + ry * 0.55); }
      ctx.closePath(); ctx.fillStyle = soft(P.byakuroku, 0.45); ctx.fill(); ctx.strokeStyle = rgba(P.usuzumi, 0.7); ctx.lineWidth = 0.5; ctx.stroke();
      if (d.state !== 'bare') { ctx.fillStyle = band(P.torinoko); for (let i = 0; i < 9; i++) { const a = R() * TAU, rr = Math.sqrt(R()); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rx * 0.8 * rr, cy - ry * 0.3 + Math.sin(a) * ry * 0.7 * rr, 1 + R() * 0.5, 0, TAU); ctx.fill(); } }
      break;
    }
    case 'well': { // 釣瓶: 井桁は描かない。滑車（直径 6）と縄（0.6 の縦線）と桶（6×5、線描）、横木は 0.8 の線（24px 未満）
      const cx = x + w / 2, ty = y + 2;
      ctx.strokeStyle = rgba(P.usuzumi, 0.95); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(cx - 10, ty + 1.6); ctx.lineTo(cx + 10, ty - 1.6); ctx.stroke(); // 横木（8° 以上傾ける）
      ctx.beginPath(); ctx.arc(cx, ty + 4, 3, 0, TAU); ctx.lineWidth = 0.7; ctx.stroke(); ctx.beginPath(); ctx.arc(cx, ty + 4, 0.7, 0, TAU); ctx.stroke();
      ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(cx + 3, ty + 4); ctx.lineTo(cx + 3, ty + h - 8); ctx.moveTo(cx - 3, ty + 4); ctx.lineTo(cx - 3, ty + h * 0.45); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 0, ty + h - 8); ctx.lineTo(cx + 6, ty + h - 8); ctx.lineTo(cx + 5.4, ty + h - 3); ctx.lineTo(cx + 0.6, ty + h - 3); ctx.closePath(); ctx.lineWidth = 0.6; ctx.stroke();
      break;
    }
    case 'railing': { // 欄干（線描だけ）: 架木と平桁を薄墨 0.7 α0.6、束を 12〜16px ごとに。架木は橋の面から 14px 以上上
      const top = base - 16, mid = base - 8;
      ctx.strokeStyle = rgba(P.usuzumi, 0.6); ctx.lineWidth = 0.7; ctx.beginPath();
      ctx.moveTo(x, top); ctx.quadraticCurveTo(x + w / 2, top + 1.2, x + w, top);
      ctx.moveTo(x, mid); ctx.quadraticCurveTo(x + w / 2, mid + 1, x + w, mid);
      for (let px = x + 2; px <= x + w - 1; px += 12 + R() * 4) { ctx.moveTo(px, base); ctx.lineTo(px, top - 1.2); }
      ctx.stroke();
      break;
    }
    case 'tear': { // 料紙の破れ: 内側は裏の絹（L66 前後＋経緯の糸目）、縁は薄墨 0.6 のちぎれ線＋紅 0.5 α0.5。上辺・下辺を水平にしない
      if (d.core || d.patched) { drawCoreHole(ctx, x + w / 2, y + h / 2, d.patched ? 'patched' : d.size === 'L' || d.size === 'large' ? 'large' : 'small', realArea()); break; } // A4_04 の大樹の穴（§12.8）
      const big = d.size === 'L' || d.size === 'large', D = big ? 48 + R() * 16 : 24 + R() * 8, cx = x + w / 2, cy = y + h / 2;
      const p = new Path2D(), n = 18, rot = 0.5 + R() * 0.6;
      for (let i = 0; i <= n; i++) { const a = i / n * TAU, rr = D / 2 * (0.62 + 0.3 * Math.sin(a * 2 + rot) * 0.6 + R() * 0.18) * (Math.abs(Math.sin(a + rot)) * 0.35 + 0.75); const px = cx + Math.cos(a + rot) * rr * 1.25, py = cy + Math.sin(a + rot) * rr * 0.85; i ? p.lineTo(px, py) : p.moveTo(px, py); }
      p.closePath();
      ctx.save(); ctx.clip(p); ctx.fillStyle = SILK; ctx.fillRect(cx - D, cy - D, D * 2, D * 2);
      ctx.translate(cx, cy); ctx.rotate(0.3); ctx.strokeStyle = rgba(P.beni, 0.35); ctx.lineWidth = 0.5; ctx.beginPath();
      for (let k = -D; k <= D; k += 3) { ctx.moveTo(k, -D); ctx.lineTo(k, D); ctx.moveTo(-D, k); ctx.lineTo(D, k); } ctx.stroke(); ctx.restore();
      ctx.strokeStyle = rgba(P.usuzumi, 0.95); ctx.lineWidth = 0.6; ctx.stroke(p);
      ctx.strokeStyle = rgba(P.beni, 0.5); ctx.lineWidth = 0.5; ctx.setLineDash([3, 2]); ctx.stroke(p); ctx.setLineDash([]);
      break;
    }
    case 'scrap': { // 齧られた反物の切れ端（8〜16px）: B1 の尾の反物と同じ色。齧り口は小さく丸く
      const L = 8 + R() * 8, a = (R() - 0.5) * 0.5, cx = x + 8, cy = base - 2;
      ctx.translate(cx, cy); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(-L / 2, -1.6); ctx.lineTo(L / 2 - 2, -2);
      for (let k = 0; k < 3; k++) ctx.arc(L / 2 - 1.6, -1.2 + k * 1.3, 0.75, -Math.PI / 2, Math.PI / 2); // 丸い齧り跡
      ctx.lineTo(-L / 2, 2); ctx.closePath();
      ctx.fillStyle = soft(mix(P.moegi, P.kinu, 0.35), 0.15); ctx.fill(); inkStroke(ctx, 0.6);
      ctx.strokeStyle = rgba(P.rokusho, 0.6); ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(-L / 2 + 1, 0); ctx.lineTo(L / 2 - 2, -0.3); ctx.stroke();
      break;
    }
    case 'folk': drawCrowd(ctx, x, base, w, d.n ?? 4, (d.act as FolkAct) ?? 'huddle', time, d.seed ?? Math.round(d.x * 7 + d.y)); break;
    case 'loom': { // ヨリの機（吹抜屋台の線描。胸木・棚は線描）
      const top = base - 30;
      ctx.strokeStyle = rgba(P.usuzumi, 0.85); ctx.lineWidth = 0.7; ctx.beginPath();
      ctx.moveTo(x + 2, base); ctx.lineTo(x + 4, top); ctx.moveTo(x + w - 2, base); ctx.lineTo(x + w - 4, top);   // 柱
      ctx.moveTo(x + 4, top + 1); ctx.lineTo(x + w - 4, top + 2.6);                                               // 上の梁（傾けた線）
      ctx.moveTo(x + 1, base - 12); ctx.lineTo(x + w - 1, base - 9);                                             // 胸木（線）
      ctx.stroke();
      ctx.strokeStyle = rgba(P.usuzumi, 0.45); ctx.lineWidth = 0.4; ctx.beginPath();
      for (let k = 6; k < w - 6; k += 2.2) { ctx.moveTo(x + k, top + 2 + k * 0.06); ctx.lineTo(x + k + 1, base - 11.5 + k * 0.1); } ctx.stroke(); // 経糸
      ctx.beginPath(); ctx.ellipse(x + w / 2, base - 18, w * 0.32, 1.4, 0.06, 0, TAU); ctx.fillStyle = soft(P.kinu, 0.15); ctx.fill(); inkLine(ctx, 0.5); // 杼
      break;
    }
    case 'frame': { // 糸枠（線描）
      const cx = x + w / 2, cy = base - 8;
      ctx.strokeStyle = rgba(P.usuzumi, 0.85); ctx.lineWidth = 0.7; ctx.strokeRect(cx - 5, cy - 5, 10, 10);
      ctx.strokeStyle = rgba(P.usuzumi, 0.5); ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = -4; k <= 4; k += 1.4) { ctx.moveTo(cx - 5, cy + k); ctx.lineTo(cx + 5, cy + k + 0.6); } ctx.stroke();
      ctx.strokeStyle = rgba(P.usuzumi, 0.85); ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(cx, cy + 5); ctx.lineTo(cx - 3, base); ctx.moveTo(cx, cy + 5); ctx.lineTo(cx + 3, base); ctx.stroke();
      break;
    }
  }
}

// ---------------------------------------------------------------- ボス戦の閉鎖（一時的な固体）: エリアごとの柵
export function drawFenceCell(ctx: CanvasRenderingContext2D, area: string, X: number, Y: number, up: boolean, down: boolean, time: number) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (area === 'A2') { // 水門の板: 藍の厚板に銀泥の帯金
    ctx.fillStyle = mix(P.ai, P.gunjo, 0.35); ctx.fillRect(X + 1, Y, 14, 16);
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.strokeRect(X + 1.4, Y + (up ? 0 : 0.4), 13.2, 16 - (up ? 0 : 0.4) - (down ? 0 : 0.4));
    ctx.strokeStyle = rgba(P.sumi, 0.6); ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(X + 1.5, Y + 5.3); ctx.lineTo(X + 14.5, Y + 5.3); ctx.moveTo(X + 1.5, Y + 10.6); ctx.lineTo(X + 14.5, Y + 10.6); ctx.stroke();
    ctx.fillStyle = P.gindei; ctx.fillRect(X + 1, Y + 7, 14, 1.6); ctx.fillStyle = P.sumi; ctx.fillRect(X + 4, Y + 7.3, 1, 1); ctx.fillRect(X + 11, Y + 7.3, 1, 1);
  } else if (area === 'A3') { // 焼けた格子: 墨の角材に金泥の鋲
    ctx.fillStyle = mix(P.sumi, P.hiwada, 0.35);
    ctx.fillRect(X + 2, Y, 3, 16); ctx.fillRect(X + 11, Y, 3, 16); ctx.fillRect(X + 1, Y + 6.5, 14, 3);
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.strokeRect(X + 2, Y, 3, 16); ctx.strokeRect(X + 11, Y, 3, 16); ctx.strokeRect(X + 1, Y + 6.5, 14, 3);
    ctx.fillStyle = P.kindei; for (const px of [X + 3.5, X + 12.5]) { ctx.beginPath(); ctx.arc(px, Y + 8, 0.9, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = rgba(P.ni, 0.25 + Math.sin(time * 5 + X) * 0.08); ctx.fillRect(X + 2.5, Y + 12, 2, 1); // 熾火の名残（小さく）
  } else if (area === 'A4') { // 蔦の杭: 苔むした杭に蔦が絡む
    ctx.fillStyle = mix(P.hiwada, P.rokusho, 0.25); ctx.fillRect(X + 4, Y, 8, 16);
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(X + 4, Y); ctx.lineTo(X + 4, Y + 16); ctx.moveTo(X + 12, Y); ctx.lineTo(X + 12, Y + 16); ctx.stroke();
    if (!up) { ctx.beginPath(); ctx.ellipse(X + 8, Y + 0.8, 4, 1.2, 0, 0, Math.PI * 2); ctx.fillStyle = P.rokusho; ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = P.rokusho;
    brush(ctx, [[X + 3, Y + 2], [X + 9, Y + 6], [X + 13, Y + 10], [X + 6, Y + 15]], () => 1.1);
    ctx.fillStyle = P.byakuroku; for (const [px, py] of [[X + 9, Y + 5], [X + 12.5, Y + 11], [X + 5, Y + 14]]) { ctx.beginPath(); ctx.ellipse(px, py, 1.6, 0.9, 0.6, 0, Math.PI * 2); ctx.fill(); }
  } else if (area === 'A7') { // 幔幕の帳（墨の支柱に白群と藍の縦縞の幕。霜の地に沈まないよう墨の枠）
    ctx.fillStyle = P.sumi; ctx.fillRect(X + 1, Y, 2, 16); ctx.fillRect(X + 13, Y, 2, 16);
    ctx.fillStyle = mix(P.ai, P.byakugun, 0.35); ctx.fillRect(X + 3, Y, 10, 16);
    ctx.fillStyle = P.gofun; ctx.fillRect(X + 6, Y, 2.5, 16);
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.strokeRect(X + 3, Y + (up ? 0 : 0.3), 10, 16 - (up ? 0 : 0.3) - (down ? 0 : 0.3));
    ctx.fillStyle = P.shu; if (!up) { ctx.beginPath(); ctx.ellipse(X + 8, Y + 2, 1, 1.2, 0, 0, Math.PI * 2); ctx.fill(); } // 朱房（小さく）
  } else if (area === 'A8') { // 綻びの芯: 紫の織りの板を金泥の糸で綴じた柵
    ctx.fillStyle = '#4a2c62'; ctx.fillRect(X + 1, Y, 14, 16);
    ctx.strokeStyle = rgba('#8a66a8', 0.6); ctx.lineWidth = 0.5; ctx.beginPath(); for (let k = X + 3; k < X + 15; k += 2.5) { ctx.moveTo(k, Y); ctx.lineTo(k, Y + 16); } ctx.stroke();
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.9; ctx.strokeRect(X + 1.4, Y + 0.4, 13.2, 15.2);
    ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(X + 3, Y + 4); ctx.lineTo(X + 13, Y + 12); ctx.moveTo(X + 13, Y + 4); ctx.lineTo(X + 3, Y + 12); ctx.stroke();
  } else { // A1 柴垣（檜皮の柵）
    ctx.fillStyle = P.hiwada; ctx.fillRect(X + 1, Y, 14, 16);
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.strokeRect(X + 1.4, Y + 0.4, 13.2, 15.2);
    ctx.beginPath(); ctx.moveTo(X + 1.5, Y + 8); ctx.lineTo(X + 14.5, Y + 8); ctx.moveTo(X + 8, Y); ctx.lineTo(X + 8, Y + 16); ctx.stroke();
    ctx.fillStyle = P.kindei; ctx.fillRect(X + 6.8, Y + 6.8, 2.4, 2.4);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- 圧砕機（A3）: 檜皮の大槌。打面は朱の鋸歯（危険物）。持ち上がる間は丹の隈で予兆
export function drawCrusherArt(ctx: CanvasRenderingContext2D, e: RtEnt, area: string) {
  const ext = e.ext ?? 1, hh = Math.max(4, e.h * ext), x0 = e.x + 1, w = e.w - 2;
  const rising = ext > 0 && ext < 1;
  void area;
  ctx.save(); ctx.lineJoin = 'round';
  // 梁と吊り綱
  ctx.beginPath(); ctx.rect(e.x + 4, e.y - 4, e.w - 8, 4); ctx.fillStyle = P.hiwada; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.stroke();
  // 槌の胴（檜皮の厚板を金泥の帯金で締める）
  const body = Math.max(0, hh - 6);
  ctx.beginPath(); ctx.rect(x0 + 1, e.y, w - 2, body); ctx.fillStyle = mix(P.hiwada, P.taisha, 0.3); ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = rgba(P.sumi, 0.45); ctx.lineWidth = 0.5; ctx.beginPath();
  for (let k = 5; k < w - 3; k += 6) { ctx.moveTo(x0 + k, e.y + 1); ctx.lineTo(x0 + k + 0.5, e.y + body - 1); } ctx.stroke();
  ctx.fillStyle = P.kindei; for (let k = 8; k < body - 4; k += 16) { ctx.fillRect(x0 + 1, e.y + k, w - 2, 1.6); }
  if (rising) { ctx.globalAlpha = 0.85; ctx.fillStyle = P.ni; ctx.fillRect(x0 + 2, e.y + body - 5, w - 4, 4); ctx.globalAlpha = 1; } // 予兆: 打面の上に丹の隈
  // 打面: 朱の鋸歯（下向き）
  const fy = e.y + body;
  ctx.beginPath(); ctx.moveTo(x0, fy);
  const n = Math.max(3, Math.round(w / 4));
  for (let k = 0; k < n; k++) { ctx.lineTo(x0 + (k + 0.5) * w / n, fy + 6); ctx.lineTo(x0 + (k + 1) * w / n, fy); }
  ctx.closePath(); ctx.fillStyle = P.shu; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.lineJoin = 'miter'; ctx.stroke(); ctx.lineJoin = 'round';
  ctx.fillStyle = P.sumi; ctx.fillRect(x0, fy - 0.5, w, 1.5);
  ctx.restore();
}

// ---------------------------------------------------------------- 弾: 敵弾は朱の芯＋胡粉 1px の縁（丸・針形）。ツムギの投げ針は銀
export function drawProjArt(ctx: CanvasRenderingContext2D, p: Proj, time: number) {
  const a = Math.atan2(p.vy, p.vx);
  ctx.save(); ctx.translate(p.x, p.y);
  if (!p.hostile) {
    ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(-5, -0.8); ctx.lineTo(4, -0.5); ctx.lineTo(6, 0); ctx.lineTo(4, 0.5); ctx.lineTo(-5, 0.8); ctx.closePath();
    ctx.fillStyle = P.gindei; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke();
    ctx.strokeStyle = P.shu; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(-5, 0); ctx.quadraticCurveTo(-8, Math.sin(time * 20) * 1.5, -10, 0.5); ctx.stroke();
  } else if (p.color === '#e8f8ff' || p.color === '#e0f8ff') { // 氷針（B7・E10）: 白群の胴＋朱の芯。最終修正（playtest art-1 §8-2）: 胡粉の縁 1.2px＋墨の外線で
    // 線の多い背景（A8 の経緯の糸・紅の毛羽）の上でも面として読めるよう、長さ 14px・太さ 7px（縁込み）を下限にする
    ctx.rotate(a);
    const L = Math.max(6.5, p.r * 2.4), w = Math.max(2.4, p.r * 0.85);
    const body = () => { ctx.beginPath(); ctx.moveTo(-L, 0); ctx.quadraticCurveTo(-L * 0.1, -w * 1.6, L + 1.5, 0); ctx.quadraticCurveTo(-L * 0.1, w * 1.6, -L, 0); ctx.closePath(); };
    body(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.strokeStyle = P.gofun; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = P.byakugun; ctx.fill();
    ctx.strokeStyle = P.shu; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-L * 0.6, 0); ctx.lineTo(L * 0.75, 0); ctx.stroke();
  } else if (p.color === '#e8e8ff') { // 糸の針形（朱の芯＋胡粉の縁）: 同じく下限の大きさ
    ctx.rotate(a);
    const L = Math.max(7.5, p.r * 2.4), w = Math.max(2.4, p.r * 0.8);
    ctx.beginPath(); ctx.moveTo(-L, 0); ctx.quadraticCurveTo(-L * 0.2, -w * 1.5, L, 0); ctx.quadraticCurveTo(-L * 0.2, w * 1.5, -L, 0); ctx.closePath();
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 3.2; ctx.stroke();
    ctx.strokeStyle = P.gofun; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = P.shu; ctx.fill();
  } else { // 丸い弾: 半径 3.5px を下限に、朱の芯＋胡粉の縁 1.4px＋墨の外線
    const rr = Math.max(3.5, p.r);
    ctx.beginPath(); ctx.arc(0, 0, rr + 1.2, 0, Math.PI * 2); ctx.fillStyle = P.sumi; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, rr + 0.5, 0, Math.PI * 2); ctx.fillStyle = P.gofun; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, rr - 0.6, 0, Math.PI * 2); ctx.fillStyle = P.shu; ctx.fill();
    ctx.fillStyle = P.gofun; ctx.beginPath(); ctx.arc(-rr * 0.35, -rr * 0.35, rr * 0.25, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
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
  if (decoArea === 'A6') { ctx.globalAlpha = 0.85; ctx.fillStyle = P.gofun; ctx.beginPath(); ctx.arc(0, 0, 8.6, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 10.2, 0, Math.PI * 2); ctx.stroke(); } // 金地: 胡粉の円光を濃く＋墨 1px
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
  ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fillStyle = P.kindei; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = decoArea === 'A6' ? 1 : 0.4; ctx.stroke(); // 金地では墨 1px
  ctx.strokeStyle = rgba(P.hiwada, 0.8); ctx.lineWidth = 0.3; ctx.beginPath(); ctx.moveTo(x - 1, y - 0.5); ctx.lineTo(x + 1, y + 0.3); ctx.stroke();
}
