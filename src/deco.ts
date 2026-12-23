// 部屋の装飾（タイル以外の図形オブジェクト）。当たり判定は持たない。PT R3: 「モチーフが部屋名を読まないと分からない」への対応。
// 部屋データの deco 配列（DecoDef）で指定する。座標・寸法はタイル単位（小数可）。fg: true なら前景（プレイヤーより手前）に描く
import { TILE } from './constants';
import type { AreaMeta, DecoDef } from './rooms/types';

export const DECO_KINDS = [
  'beam', 'post', 'flag', 'tree', 'furnace', 'chain', 'rope', 'lantern', 'bell', 'gear', 'shelf', 'waterfall',
  'pipe', 'roof', 'window', 'plumb', 'barrel', 'cart', 'abacus', 'keys', 'globe', 'roots', 'banner', 'crate', 'arch', 'cloth',
  'icicle', 'tent', 'snow', 'threads',
  // 導入演出（OPENING W10・ART_BIBLE §11.6）。旧描画（#classic）では描かない
  'laundry', 'fence', 'scarecrow', 'cottonTree', 'well', 'railing', 'tear', 'scrap', 'folk', 'loom', 'frame',
] as const;

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

const WOOD = '#7a5434', WOOD_D = '#4a3020', IRON = '#8a8a96', IRON_D = '#4a4a56';

export function drawDecos(ctx: CanvasRenderingContext2D, decos: DecoDef[] | undefined, fg: boolean, area: AreaMeta, time: number) {
  if (!decos) return;
  for (const d of decos) if (!!d.fg === fg) drawDeco(ctx, d, area, time);
}

function drawDeco(ctx: CanvasRenderingContext2D, d: DecoDef, a: AreaMeta, time: number) {
  const T = TILE, x = d.x * T, y = d.y * T, w = (d.w ?? 1) * T, h = (d.h ?? 1) * T;
  const col = d.c ?? a.acc;
  ctx.save();
  if (!d.fg) ctx.globalAlpha = d.a ?? 0.9;
  switch (d.k) {
    case 'beam': { // 横木（両端に方杖）
      ctx.fillStyle = WOOD; ctx.fillRect(x, y + 4, w, 8);
      ctx.fillStyle = WOOD_D; ctx.fillRect(x, y + 10, w, 2);
      ctx.strokeStyle = WOOD_D; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + 4, y + 12); ctx.lineTo(x + 4, y + 12 + T); ctx.moveTo(x + w - 4, y + 12); ctx.lineTo(x + w - 4, y + 12 + T); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 4, y + 12 + T * 0.7); ctx.lineTo(x + 14, y + 12); ctx.moveTo(x + w - 4, y + 12 + T * 0.7); ctx.lineTo(x + w - 14, y + 12); ctx.stroke();
      break;
    }
    case 'post': { // 柱
      ctx.fillStyle = WOOD; ctx.fillRect(x + 4, y, 8, h);
      ctx.fillStyle = WOOD_D; for (let k = 0; k < h; k += 24) ctx.fillRect(x + 4, y + k, 8, 2);
      break;
    }
    case 'flag': { // 竿と旗（はためく）
      ctx.strokeStyle = '#c8b890'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 8, y + T); ctx.lineTo(x + 8, y + T - h); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath();
      const top = y + T - h;
      ctx.moveTo(x + 9, top);
      for (let k = 0; k <= 20; k += 4) ctx.lineTo(x + 9 + k, top + Math.sin(time * 5 + k * 0.3) * 2);
      for (let k = 20; k >= 0; k -= 4) ctx.lineTo(x + 9 + k, top + 12 + Math.sin(time * 5 + k * 0.3) * 2);
      ctx.fill();
      break;
    }
    case 'tree': { // 幹と樹冠（背景）
      const cx = x + 8, base = y + T;
      ctx.fillStyle = shade(WOOD, -0.2); ctx.fillRect(cx - 6, base - h, 12, h);
      ctx.strokeStyle = shade(WOOD, -0.4); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx, base - h * 0.6); ctx.lineTo(cx + 22, base - h * 0.8); ctx.moveTo(cx, base - h * 0.45); ctx.lineTo(cx - 20, base - h * 0.65); ctx.stroke();
      ctx.fillStyle = d.c ?? shade(a.fg, -0.1);
      for (const [ox, oy, r] of [[0, -1, 30], [-24, -0.85, 22], [24, -0.9, 22], [0, -1.15, 20]] as const) { ctx.beginPath(); ctx.arc(cx + ox, base + oy * h, r, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'furnace': { // 溶鉱炉（レンガ・炉口が明滅）
      ctx.fillStyle = '#5a3a2a'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#3a2418'; ctx.lineWidth = 1;
      for (let yy = 0; yy < h; yy += 8) { ctx.beginPath(); ctx.moveTo(x, y + yy); ctx.lineTo(x + w, y + yy); ctx.stroke(); for (let xx = (yy / 8) % 2 ? 0 : 8; xx < w; xx += 16) { ctx.beginPath(); ctx.moveTo(x + xx, y + yy); ctx.lineTo(x + xx, y + yy + 8); ctx.stroke(); } }
      const glow = 0.6 + Math.sin(time * 6) * 0.2;
      ctx.fillStyle = `rgba(255,${140 + Math.floor(glow * 60)},40,${glow})`;
      ctx.beginPath(); ctx.arc(x + w / 2, y + h - 10, Math.min(w, h) * 0.28, Math.PI, 0); ctx.fill(); ctx.fillRect(x + w / 2 - Math.min(w, h) * 0.28, y + h - 10, Math.min(w, h) * 0.56, 10);
      ctx.fillStyle = '#3a2418'; ctx.fillRect(x + w / 2 - 6, y - 2 * T, 12, 2 * T); // 煙突
      break;
    }
    case 'chain': { // 鎖（縦）
      ctx.strokeStyle = d.c ?? IRON; ctx.lineWidth = 1.5;
      for (let k = 0; k < h; k += 8) { ctx.beginPath(); ctx.ellipse(x + 8, y + k + 4, k % 16 ? 1.5 : 3, 4, 0, 0, Math.PI * 2); ctx.stroke(); }
      break;
    }
    case 'rope': {
      ctx.strokeStyle = d.c ?? '#c8b080'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x + 8, y); ctx.lineTo(x + 8 + Math.sin(time * 1.5) * 1.5, y + h); ctx.stroke();
      break;
    }
    case 'lantern': { // 吊り灯籠（紐つき。h = 紐の長さ）
      const ly = y + h;
      ctx.strokeStyle = '#a09070'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 8, y); ctx.lineTo(x + 8, ly); ctx.stroke();
      ctx.fillStyle = `rgba(255,220,140,${0.15 + Math.sin(time * 3 + x) * 0.05})`; ctx.beginPath(); ctx.arc(x + 8, ly + 8, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a2a1a'; ctx.fillRect(x + 3, ly, 10, 2); ctx.fillRect(x + 3, ly + 14, 10, 2);
      ctx.fillStyle = d.c ?? '#ffd080'; ctx.fillRect(x + 4, ly + 2, 8, 12);
      break;
    }
    case 'bell': { // 吊り鐘
      ctx.strokeStyle = IRON_D; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + w / 2, y - T); ctx.lineTo(x + w / 2, y); ctx.stroke();
      ctx.fillStyle = d.c ?? '#b08a3a';
      ctx.beginPath(); ctx.moveTo(x + w * 0.3, y); ctx.quadraticCurveTo(x + w * 0.2, y + h * 0.7, x, y + h); ctx.lineTo(x + w, y + h); ctx.quadraticCurveTo(x + w * 0.8, y + h * 0.7, x + w * 0.7, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x + w * 0.35, y + 4, 2, h - 8);
      break;
    }
    case 'gear': { // 歯車（回る）
      const cx = x + w / 2, cy = y + w / 2, r = w / 2, ang = time * (d.s ?? 0.6);
      ctx.fillStyle = d.c ?? shade(a.fg, -0.25);
      ctx.beginPath();
      for (let i = 0; i < 24; i++) { const t = ang + i / 24 * Math.PI * 2, rr = i % 2 ? r : r * 0.82; ctx.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = a.bg; ctx.beginPath(); ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'shelf': { // 棚（本・反物・帳面）
      ctx.fillStyle = WOOD_D; ctx.fillRect(x, y, w, h);
      const rows = Math.max(1, Math.round(h / 20));
      const pal = ['#c04030', '#3a5ae0', '#d8b040', '#507040', '#a070c0', '#e0d0b0'];
      for (let r = 0; r < rows; r++) {
        const yy = y + r * (h / rows);
        ctx.fillStyle = WOOD; ctx.fillRect(x, yy + h / rows - 3, w, 3);
        for (let xx = 3, i = 0; xx < w - 4; i++) { const bw = 3 + ((i * 7 + r * 3 + d.x) % 3); ctx.fillStyle = pal[(i + r * 2 + d.y) % pal.length]; ctx.fillRect(x + xx, yy + 4 + (i % 3), bw, h / rows - 8 - (i % 3)); xx += bw + 1; }
      }
      break;
    }
    case 'waterfall': { // 滝（流れる縞）
      ctx.fillStyle = 'rgba(150,200,255,0.35)'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(230,245,255,0.6)';
      for (let k = 0; k < w; k += 5) { const off = (time * 120 + k * 13) % 24; for (let yy = -24 + off; yy < h; yy += 24) ctx.fillRect(x + k + 1, y + Math.max(0, yy), 1, Math.min(10, h - Math.max(0, yy))); }
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(x + w / 2 + Math.sin(time * 4 + k) * w * 0.5, y + h - 2, 4 + k, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'pipe': { // 管（w>h なら横、そうでなければ縦。継ぎ目のリベット）
      const horiz = w >= h; ctx.fillStyle = d.c ?? '#6a7a80'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; if (horiz) ctx.fillRect(x, y + 2, w, 2); else ctx.fillRect(x + 2, y, 2, h);
      ctx.fillStyle = '#3a4448';
      if (horiz) for (let k = 0; k < w; k += 32) ctx.fillRect(x + k, y - 1, 4, h + 2); else for (let k = 0; k < h; k += 32) ctx.fillRect(x - 1, y + k, w + 2, 4);
      break;
    }
    case 'roof': { // 屋根（三角）
      ctx.fillStyle = d.c ?? '#6a3020';
      ctx.beginPath(); ctx.moveTo(x - 4, y + h); ctx.lineTo(x + w / 2, y); ctx.lineTo(x + w + 4, y + h); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; for (let k = 6; k < h; k += 6) { const t = k / h; ctx.beginPath(); ctx.moveTo(x + w / 2 - w / 2 * t, y + k); ctx.lineTo(x + w / 2 + w / 2 * t, y + k); ctx.stroke(); }
      break;
    }
    case 'window': { // 窓（アーチ。外の光）
      ctx.fillStyle = d.c ?? 'rgba(255,240,200,0.18)';
      ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + w / 2); ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = shade(a.fg, -0.3); ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.moveTo(x, y + h * 0.6); ctx.lineTo(x + w, y + h * 0.6); ctx.stroke();
      break;
    }
    case 'plumb': { // 下げ振り（揺れる）
      const sw = Math.sin(time * 1.2) * 4;
      ctx.strokeStyle = '#d0c8b0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 8, y); ctx.lineTo(x + 8 + sw, y + h); ctx.stroke();
      ctx.fillStyle = '#c0a040'; ctx.beginPath(); ctx.moveTo(x + 4 + sw, y + h); ctx.lineTo(x + 12 + sw, y + h); ctx.lineTo(x + 8 + sw, y + h + 10); ctx.closePath(); ctx.fill();
      break;
    }
    case 'barrel': { // 樽
      ctx.fillStyle = d.c ?? '#8a5a30'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a2818'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 2, y + h * 0.3); ctx.lineTo(x + w - 2, y + h * 0.3); ctx.moveTo(x + 2, y + h * 0.7); ctx.lineTo(x + w - 2, y + h * 0.7); ctx.stroke();
      break;
    }
    case 'cart': { // トロッコ
      ctx.fillStyle = IRON_D; ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + w, y + 4); ctx.lineTo(x + w - 4, y + h - 6); ctx.lineTo(x + 4, y + h - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#9a8a70'; ctx.beginPath(); ctx.arc(x + w / 2 - 6, y + 4, 6, Math.PI, 0); ctx.arc(x + w / 2 + 6, y + 4, 5, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(x + 8, y + h - 4, 4, 0, Math.PI * 2); ctx.arc(x + w - 8, y + h - 4, 4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'abacus': { // 算盤
      ctx.strokeStyle = WOOD; ctx.lineWidth = 3; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      ctx.lineWidth = 1; ctx.strokeStyle = '#c8b890';
      for (let r = 6; r < h - 4; r += 6) { ctx.beginPath(); ctx.moveTo(x + 2, y + r); ctx.lineTo(x + w - 2, y + r); ctx.stroke(); for (let k = 0; k < 4; k++) { ctx.fillStyle = '#c04030'; ctx.fillRect(x + 6 + ((k * 9 + r * 3) % (w - 14)), y + r - 2, 4, 4); } }
      break;
    }
    case 'keys': { // 鍵掛け
      ctx.fillStyle = WOOD_D; ctx.fillRect(x, y, w, 4);
      for (let k = 6; k < w - 4; k += 10) { const sw = Math.sin(time * 2 + k) * 1.5; ctx.strokeStyle = '#d0b050'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + k, y + 4); ctx.lineTo(x + k + sw, y + 10); ctx.stroke(); ctx.fillStyle = '#d0b050'; ctx.beginPath(); ctx.arc(x + k + sw, y + 13, 3, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(x + k + sw - 1, y + 15, 2, 6); }
      break;
    }
    case 'globe': { // 天球儀（回る輪）
      const cx = x, cy = y, r = (d.w ?? 3) * T;
      ctx.strokeStyle = d.c ?? '#d8c070'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, cy, r, r * Math.abs(Math.cos(time * 0.7)) + 2, 0.3, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, cy, r * Math.abs(Math.sin(time * 0.5)) + 2, r, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff0b0'; ctx.beginPath(); ctx.arc(cx + Math.cos(time) * r, cy + Math.sin(time) * r * 0.3, 3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'roots': { // 垂れ下がる根
      ctx.strokeStyle = d.c ?? shade(WOOD, -0.3); ctx.lineWidth = 2;
      for (let k = 0; k < w; k += 7) { ctx.beginPath(); ctx.moveTo(x + k, y); ctx.quadraticCurveTo(x + k + 5, y + h * 0.5, x + k - 2 + Math.sin(time + k) * 2, y + h * (0.6 + ((k * 13) % 5) / 12)); ctx.stroke(); }
      break;
    }
    case 'banner': { // 垂れ幕（揺れる布）
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + w, y); for (let k = 0; k <= h; k += 6) ctx.lineTo(x + w + Math.sin(time * 2 + k * 0.1) * 2, y + k);
      ctx.lineTo(x + w / 2, y + h - 8); for (let k = h; k >= 0; k -= 6) ctx.lineTo(x + Math.sin(time * 2 + k * 0.1) * 2, y + k);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x + 3, y + 6, w - 6, 2);
      ctx.fillStyle = WOOD_D; ctx.fillRect(x - 3, y - 2, w + 6, 3);
      break;
    }
    case 'crate': { // 木箱
      ctx.fillStyle = d.c ?? '#9a6a3a'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#4a3018'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      ctx.beginPath(); ctx.moveTo(x + 2, y + 2); ctx.lineTo(x + w - 2, y + h - 2); ctx.stroke();
      break;
    }
    case 'arch': { // アーチ（石組みの輪郭）
      ctx.strokeStyle = d.c ?? shade(a.fg, -0.2); ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + w / 2); ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.stroke();
      break;
    }
    case 'cloth': { // 吊るした反物・布（縦長の布）
      const pal = [col, '#e04a3a', '#3a5ae0', '#d8b040'];
      for (let k = 0; k * 10 < w; k++) { ctx.fillStyle = pal[(k + d.x) % pal.length]; const len = h * (0.6 + ((k * 7 + d.y) % 4) / 10); ctx.fillRect(x + k * 10 + Math.sin(time + k) * 1, y, 7, len); }
      ctx.fillStyle = WOOD_D; ctx.fillRect(x - 2, y - 2, w + 4, 3);
      break;
    }
    case 'icicle': { // 垂れる氷柱（幅 w に不揃いの三角。h = 最長の長さ）
      ctx.fillStyle = d.c ?? 'rgba(220,240,255,0.85)';
      for (let k = 0, i = 0; k < w; k += 5, i++) { const len = h * (0.35 + ((i * 7 + d.x) % 5) / 7); ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(x + k + 4, y); ctx.lineTo(x + k + 2, y + len); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(x, y, w, 2);
      break;
    }
    case 'tent': { // 天幕（三角の帆布・縞・支柱）
      ctx.fillStyle = d.c ?? '#d8e8ee';
      ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + w / 2, y); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(90,120,140,0.5)'; ctx.lineWidth = 1;
      for (let k = 1; k < 6; k++) { ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w * k / 6, y + h); ctx.stroke(); }
      ctx.fillStyle = 'rgba(40,60,80,0.55)'; ctx.beginPath(); ctx.moveTo(x + w / 2 - w * 0.12, y + h); ctx.lineTo(x + w / 2, y + h * 0.45); ctx.lineTo(x + w / 2 + w * 0.12, y + h); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = WOOD; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + w / 2, y - 6); ctx.lineTo(x + w / 2, y + 2); ctx.stroke();
      break;
    }
    case 'snow': { // 雪の吹きだまり（なだらかな山）
      ctx.fillStyle = d.c ?? 'rgba(240,248,255,0.9)';
      ctx.beginPath(); ctx.moveTo(x, y + h);
      for (let k = 0; k <= w; k += 4) ctx.lineTo(x + k, y + h - Math.sin(k / w * Math.PI) * h - Math.sin(k * 0.4 + d.x) * 1.5);
      ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; for (let k = 0; k < 5; k++) { const sx = x + ((k * 37 + time * 8) % w), sy = y - ((time * 20 + k * 23) % (3 * T)); ctx.fillRect(sx, sy, 1.5, 1.5); }
      break;
    }
    case 'threads': { // ほどけて垂れる糸（芯の布地）
      ctx.strokeStyle = col; ctx.lineWidth = 1;
      for (let k = 0; k < w; k += 6) {
        const len = h * (0.5 + ((k * 11 + d.y) % 7) / 12);
        ctx.globalAlpha = (d.a ?? 0.8) * (0.5 + ((k * 5) % 4) / 8);
        ctx.beginPath(); ctx.moveTo(x + k, y);
        ctx.bezierCurveTo(x + k + 6 * Math.sin(time + k), y + len * 0.3, x + k - 6 * Math.cos(time * 0.8 + k), y + len * 0.7, x + k + 3 * Math.sin(time * 1.3 + k), y + len);
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
}
