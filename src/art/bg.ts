// 背景の層（§4.4）: L1 遠景 0.2 / L2 遠霞 0.3 / L3 中景 0.5 / L4 近霞 0.6 / L5 前霞 1.15。吹抜屋台（屋内 3 部屋）
// すべて部屋入場時に実解像度のオフスクリーンへ焼き、毎フレームは drawImage だけ
import { TILE, VIEW_H, VIEW_W } from '../constants';
import type { RoomRT } from '../world';
import { AREA_ART, Baked, P, bake, brush, hashStr, mix, putPart, rgba, rng, sunago } from './core';

interface Layer { b: Baked; f: number }
export interface BgArt { key: string; layers: Layer[]; front: Layer | null; yatai: Baked | null; yataiAt: { x: number; y: number } | null; ms: number }

/** 屋内（吹抜屋台）: 部屋 → 室内の矩形（タイル）。部屋データは変えず、描画側の設定として持つ */
const INTERIORS: Record<string, { x: number; y: number; w: number; h: number; kind: 'house' | 'wheel' | 'store' }> = {
  A1_01: { x: 9, y: 8, w: 9, h: 7, kind: 'house' },
  A1_09: { x: 11, y: 8, w: 8, h: 7, kind: 'wheel' },
  A1_13: { x: 26, y: 8, w: 12, h: 7, kind: 'store' },
};
const UNDERGROUND = new Set(['A1_06']);
export const isInterior = (id: string) => !!INTERIORS[id];

function layerSize(r: RoomRT, f: number) {
  return { w: Math.ceil(VIEW_W + Math.max(0, r.pw - VIEW_W) * f) + 2, h: Math.ceil(VIEW_H + Math.max(0, r.ph - VIEW_H) * f) + 2 };
}

/** すやり霞（横長の帯。両端は丸く、下辺はわずかに波打つ）。端は 3 段の淡い縁でぼかす（キャッシュ前提） */
export function kasumi(x: CanvasRenderingContext2D, R: () => number, cx: number, cy: number, len: number, hgt: number, color: string, alpha: number, gold = true) {
  const shape = (grow: number) => {
    const l = cx - len / 2 - grow, rr = cx + len / 2 + grow, t = cy - hgt / 2 - grow, b = cy + hgt / 2 + grow, rad = (b - t) / 2;
    x.beginPath();
    x.moveTo(l + rad, t);
    x.bezierCurveTo(l + (rr - l) * 0.35, t - 1.5, l + (rr - l) * 0.65, t + 1.5, rr - rad, t);
    x.arc(rr - rad, t + rad, rad, -Math.PI / 2, Math.PI / 2);
    const n = Math.max(3, Math.round((rr - l) / 24));
    for (let i = 1; i <= n; i++) {
      const px = rr - rad - (rr - l - 2 * rad) * (i / n);
      x.quadraticCurveTo(px + (rr - l) / n / 2, b + (i % 2 ? 2.2 : -0.8), px, b);
    }
    x.arc(l + rad, t + rad, rad, Math.PI / 2, Math.PI * 1.5);
    x.closePath();
  };
  x.fillStyle = color;
  for (const [g, a] of [[3, 0.18], [1.5, 0.35]] as const) { x.globalAlpha = alpha * a; shape(g); x.fill(); }
  x.globalAlpha = alpha; shape(0); x.fill();
  x.globalAlpha = 1;
  if (gold) sunago(x, R, cx - len / 2 + hgt * 0.3, cy - hgt / 2 + 2, len - hgt * 0.6, hgt - 4, 40, 0.85);
}

/** 秋草（すすき・萩）の束 */
function akikusa(x: CanvasRenderingContext2D, R: () => number, bx: number, by: number, sc: number, col: string, flower: string) {
  x.fillStyle = col;
  const n = 4 + Math.floor(R() * 4);
  for (let i = 0; i < n; i++) {
    const lean = (R() - 0.5) * 10 * sc, h = (8 + R() * 10) * sc;
    brush(x, [[bx + i * 1.2 * sc, by], [bx + i * 1.2 * sc + lean * 0.4, by - h * 0.55], [bx + i * 1.2 * sc + lean, by - h]], (t) => 1.1 * sc * (1 - t) + 0.15);
    if (R() < 0.5) { x.fillStyle = flower; for (let k = 0; k < 3; k++) x.fillRect(bx + i * 1.2 * sc + lean * (0.7 + k * 0.1), by - h * (0.75 + k * 0.08), 1, 1); x.fillStyle = col; }
  }
}

/** 檜皮葺の小さな家（遠景・中景用、淡彩） */
function minka(x: CanvasRenderingContext2D, R: () => number, bx: number, by: number, w: number, roof: string, wall: string, line: string, lw: number) {
  const h = w * 0.42, rh = w * 0.38;
  x.fillStyle = wall; x.fillRect(bx, by - h, w, h);
  x.strokeStyle = line; x.lineWidth = lw;
  x.strokeRect(bx, by - h, w, h);
  // 柱
  for (let k = 1; k < 3; k++) { x.beginPath(); x.moveTo(bx + w * k / 3, by - h); x.lineTo(bx + w * k / 3, by); x.stroke(); }
  // 屋根（入母屋風の台形＋棟）
  x.fillStyle = roof;
  x.beginPath(); x.moveTo(bx - w * 0.12, by - h); x.lineTo(bx + w * 0.18, by - h - rh); x.lineTo(bx + w * 0.82, by - h - rh); x.lineTo(bx + w * 1.12, by - h); x.closePath(); x.fill(); x.stroke();
  x.beginPath(); for (let k = 1; k < 4; k++) { const t = k / 4; x.moveTo(bx - w * 0.12 + w * 0.3 * t, by - h - rh * t); x.lineTo(bx + w * 1.12 - w * 0.3 * t, by - h - rh * t); } x.globalAlpha *= 0.5; x.stroke(); x.globalAlpha /= 0.5;
  x.beginPath(); x.moveTo(bx + w * 0.14, by - h - rh - 0.8); x.lineTo(bx + w * 0.86, by - h - rh - 0.8); x.lineWidth = lw * 2; x.stroke(); x.lineWidth = lw;
  void R;
}

export function bakeBg(r: RoomRT, s: number, key: string): BgArt {
  const t0 = performance.now();
  const id = r.def.id, A = AREA_ART.A1, bg = A.bg;
  const seed = hashStr(id + 'bg');
  const layers: Layer[] = [];
  const under = UNDERGROUND.has(id);
  // 色（背景模様は地から ΔL* ≤ 15: §2.4-1）
  const mtn = mix(bg, P.byakuroku, 0.55), mtn2 = mix(bg, P.byakuroku, 0.35);
  const line = rgba(P.usuzumi, 0.4);
  const roof = mix(bg, P.hiwada, 0.3), wall = mix(bg, P.gofun, 0.45), grass = mix(bg, P.rokusho, 0.35);

  if (!under) {
    // L1 遠景（山並み・遠い屋根）
    {
      const f = 0.2, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 1);
      const horizon = sz.h * 0.62;
      for (const [col, base, amp, alpha] of [[mtn2, horizon - 30, 34, 0.75], [mtn, horizon - 8, 26, 0.8]] as const) {
        x.globalAlpha = alpha; x.fillStyle = col; x.beginPath(); x.moveTo(-4, sz.h);
        let px = -4; const pts: number[][] = [];
        while (px < sz.w + 40) { const w = 40 + R() * 70, hgt = amp * (0.5 + R() * 0.6); pts.push([px, base], [px + w * 0.5, base - hgt], [px + w, base]); px += w * (0.7 + R() * 0.2); }
        x.lineTo(pts[0][0], pts[0][1]);
        for (let i = 0; i + 2 < pts.length; i += 3) x.bezierCurveTo(pts[i][0] + 8, pts[i + 1][1], pts[i + 2][0] - 8, pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]);
        x.lineTo(sz.w + 4, sz.h); x.closePath(); x.fill();
        x.globalAlpha = 1; x.strokeStyle = line; x.lineWidth = 0.6;
        x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
        for (let i = 0; i + 2 < pts.length; i += 3) x.bezierCurveTo(pts[i][0] + 8, pts[i + 1][1], pts[i + 2][0] - 8, pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]);
        x.stroke();
        // 山肌の皴（薄墨の短線）
        x.strokeStyle = rgba(P.usuzumi, 0.18); x.lineWidth = 0.5;
        for (let i = 0; i + 2 < pts.length; i += 3) for (let k = 0; k < 3; k++) {
          const mx = pts[i + 1][0] + (R() - 0.5) * 20, my = base - (base - pts[i + 1][1]) * (0.3 + R() * 0.4);
          x.beginPath(); x.moveTo(mx, my); x.quadraticCurveTo(mx + 3, my + 3, mx + 2, my + 7); x.stroke();
        }
      }
      // 遠い屋根
      for (let i = 0; i < 3 + Math.floor(sz.w / 220); i++) minka(x, R, 20 + R() * (sz.w - 60), horizon + 4 + R() * 8, 14 + R() * 8, mix(bg, P.hiwada, 0.18), mix(bg, P.gofun, 0.3), rgba(P.usuzumi, 0.3), 0.5);
      layers.push({ b, f });
    }
    // L2 遠霞（遠景の下半分を切る）
    {
      const f = 0.3, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 2);
      const y0 = sz.h * 0.62;
      let px = -60;
      while (px < sz.w + 60) { const len = 160 + R() * 220; kasumi(x, R, px + len / 2, y0 + (R() - 0.3) * 16, len, 16 + R() * 18, P.gofun, 0.55); px += len * (0.6 + R() * 0.5); }
      // 上空のすやり霞（段違いに 2 枚重ね、空の余白を区切る）
      px = -80 + R() * 60;
      while (px < sz.w + 60) {
        const len = 150 + R() * 200, yy = sz.h * (0.14 + R() * 0.16);
        kasumi(x, R, px + len / 2, yy, len, 12 + R() * 10, P.gofun, 0.5);
        if (R() < 0.6) kasumi(x, R, px + len * 0.75, yy + 11, len * 0.55, 9 + R() * 5, P.gofun, 0.45);
        px += len + 80 + R() * 160;
      }
      layers.push({ b, f });
    }
    // L3 中景（里: 家・柴垣・干した端切れ・秋草）
    {
      const f = 0.5, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 3);
      const gy = sz.h * 0.78;
      x.globalAlpha = 0.85;
      // 田の畦（緩い斜線）
      x.strokeStyle = rgba(P.usuzumi, 0.22); x.lineWidth = 0.5;
      for (let i = 0; i < sz.w / 60; i++) { const ax = R() * sz.w; x.beginPath(); x.moveTo(ax, gy + 6); x.quadraticCurveTo(ax + 40, gy + 2, ax + 90, gy + 10); x.stroke(); }
      let px = 10 + R() * 60;
      while (px < sz.w - 30) {
        const k = R();
        if (k < 0.4) minka(x, R, px, gy, 34 + R() * 16, roof, wall, line, 0.6);
        else if (k < 0.65) { // 柴垣
          const w = 40 + R() * 40; x.strokeStyle = rgba(P.usuzumi, 0.35); x.lineWidth = 0.5;
          for (let i = 0; i < w; i += 2) { x.beginPath(); x.moveTo(px + i, gy); x.lineTo(px + i + 1, gy - 8 - (i % 6 === 0 ? 2 : 0)); x.stroke(); }
          x.beginPath(); x.moveTo(px, gy - 5); x.lineTo(px + w, gy - 5); x.stroke();
        } else if (k < 0.85) { // 物干しの端切れ
          const w = 36 + R() * 30; x.strokeStyle = rgba(P.usuzumi, 0.4); x.lineWidth = 0.5;
          x.beginPath(); x.moveTo(px, gy); x.lineTo(px, gy - 20); x.moveTo(px + w, gy); x.lineTo(px + w, gy - 20); x.stroke();
          x.beginPath(); x.moveTo(px, gy - 19); x.quadraticCurveTo(px + w / 2, gy - 16, px + w, gy - 19); x.stroke();
          const cols = [mix(bg, P.shu, 0.3), mix(bg, P.gunjo, 0.25), mix(bg, P.moegi, 0.35), mix(bg, P.gofun, 0.5), mix(bg, P.kindei, 0.3)];
          for (let i = 4; i < w - 6; i += 7) { const ch = 6 + R() * 6; x.fillStyle = cols[Math.floor(R() * cols.length)]; x.fillRect(px + i, gy - 18 + Math.sin(i) * 0.6, 5, ch); x.strokeRect(px + i, gy - 18 + Math.sin(i) * 0.6, 5, ch); }
        } else akikusa(x, R, px, gy + 2, 1, grass, mix(bg, P.beni, 0.3));
        px += 30 + R() * 70;
      }
      for (let i = 0; i < sz.w / 40; i++) akikusa(x, R, R() * sz.w, gy + 4 + R() * 6, 0.8, grass, mix(bg, P.beni, 0.3));
      x.globalAlpha = 1;
      layers.push({ b, f });
    }
    // L4 近霞（中景の足元を切る）
    {
      const f = 0.6, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 4);
      let px = -40;
      while (px < sz.w + 40) {
        const len = 140 + R() * 200, cy = sz.h * 0.8 + (R() - 0.5) * 14;
        kasumi(x, R, px + len / 2, cy, len, 14 + R() * 16, P.gofun, 0.65);
        if (R() < 0.5) kasumi(x, R, px + len * 0.7, cy - 12, len * 0.5, 10 + R() * 6, P.gofun, 0.6);
        px += len * (0.7 + R() * 0.5);
      }
      layers.push({ b, f });
    }
  } else {
    // 地下: 土中の皴と根だけ（薄く）
    const f = 0.5, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 5);
    x.strokeStyle = rgba(P.usuzumi, 0.22); x.lineWidth = 0.6;
    for (let i = 0; i < sz.w * sz.h / 2200; i++) { const px = R() * sz.w, py = R() * sz.h; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 6, py + 2, px + 10, py + 8); x.stroke(); }
    let px = -40; while (px < sz.w) { const len = 120 + R() * 160; kasumi(x, R, px + len / 2, R() * sz.h, len, 14 + R() * 10, mix(bg, '#ffffff', 0.4), 0.4, false); px += len; }
    layers.push({ b, f });
  }

  // L5 前霞（画面の上端／下端 24px の帯のみ、α ≤ 0.25）
  let front: Layer | null = null;
  {
    const f = 1.15, sz = layerSize(r, f), b = bake(sz.w, 48, s), x = b.x, R = rng(seed ^ 6);
    for (const yy of [6, 42]) { let px = -30; while (px < sz.w + 30) { const len = 120 + R() * 160; kasumi(x, R, px + len / 2, yy + (R() - 0.5) * 4, len, 9 + R() * 4, P.gofun, 0.22, false); px += len * (0.9 + R() * 0.5); } }
    front = { b, f };
  }

  // 吹抜屋台（屋根・天井を取り払って斜め上から見下ろす室内。平行投影）
  let yatai: Baked | null = null, yataiAt: { x: number; y: number } | null = null;
  const I = INTERIORS[id];
  if (I) { yatai = bakeYatai(I, s, seed); yataiAt = { x: I.x * TILE, y: I.y * TILE }; }
  return { key, layers, front, yatai, yataiAt, ms: performance.now() - t0 };
}

function bakeYatai(I: { w: number; h: number; kind: string }, s: number, seed: number): Baked {
  const W = I.w * TILE, H = I.h * TILE, b = bake(W, H, s), x = b.x, R = rng(seed ^ 77);
  const bg = AREA_ART.A1.bg;
  const floor = mix(bg, P.hiwada, 0.22), floorL = mix(bg, P.gofun, 0.2), wallC = mix(bg, P.gofun, 0.4), tatami = mix(bg, P.byakuroku, 0.3), heri = mix(bg, P.gunjo, 0.3);
  const ln = rgba(P.usuzumi, 0.55);
  // 斜投影: 奥行き方向は右上へ 30°（dx = d*0.8, dy = -d*0.5）
  const DX = 0.8, DY = -0.5, depth = 34;
  const fy = H - 2; // 手前の床の縁（床面の下端＝タイルの床の高さ）
  const by = fy + depth * DY; // 奥の壁の下端
  // 奥の壁
  x.fillStyle = wallC; x.fillRect(0, 0, W, by);
  // 長押（なげし）と柱（奥の壁）
  x.strokeStyle = ln; x.lineWidth = 0.6;
  x.beginPath(); x.moveTo(0, by * 0.32); x.lineTo(W, by * 0.32); x.moveTo(0, by * 0.36); x.lineTo(W, by * 0.36); x.stroke();
  for (let px = depth * DX; px < W; px += 34) { x.beginPath(); x.moveTo(px, 0); x.lineTo(px, by); x.stroke(); }
  // 床面（平行四辺形）＋板目
  x.fillStyle = floor; x.beginPath(); x.moveTo(0, fy); x.lineTo(W, fy); x.lineTo(W, by); x.lineTo(0, by); x.closePath(); x.fill();
  x.strokeStyle = rgba(P.usuzumi, 0.3); x.lineWidth = 0.5;
  for (let d = 4; d < depth; d += 5) { const yy = fy + d * DY; x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke(); }
  for (let px = -40; px < W + 40; px += 22) { x.beginPath(); x.moveTo(px, fy); x.lineTo(px + depth * DX, by); x.stroke(); }
  // 側壁（左端の奥行き線）
  x.strokeStyle = ln; x.lineWidth = 0.6;
  x.beginPath(); x.moveTo(0, fy); x.lineTo(depth * DX, by); x.lineTo(depth * DX, 0); x.stroke();
  x.fillStyle = rgba(P.usuzumi, 0.08); x.beginPath(); x.moveTo(0, 0); x.lineTo(depth * DX, 0); x.lineTo(depth * DX, by); x.lineTo(0, fy); x.closePath(); x.fill();

  // 調度（種類ごと）
  const plinth = (px: number, d: number, w: number, dd: number, hgt: number, col: string) => { // 箱: 床上 (px, 奥行き d) に幅 w・奥行き dd・高さ hgt
    const X0 = px + d * DX, Y0 = fy + d * DY, ox = dd * DX, oy = dd * DY;
    x.fillStyle = col; x.strokeStyle = ln; x.lineWidth = 0.5;
    x.beginPath(); x.moveTo(X0, Y0); x.lineTo(X0 + w, Y0); x.lineTo(X0 + w, Y0 - hgt); x.lineTo(X0, Y0 - hgt); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = mix(col, '#ffffff', 0.2);
    x.beginPath(); x.moveTo(X0, Y0 - hgt); x.lineTo(X0 + w, Y0 - hgt); x.lineTo(X0 + w + ox, Y0 - hgt + oy); x.lineTo(X0 + ox, Y0 - hgt + oy); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = mix(col, '#000000', 0.08);
    x.beginPath(); x.moveTo(X0 + w, Y0); x.lineTo(X0 + w + ox, Y0 + oy); x.lineTo(X0 + w + ox, Y0 - hgt + oy); x.lineTo(X0 + w, Y0 - hgt); x.closePath(); x.fill(); x.stroke();
  };
  const tatamiAt = (px: number, d: number, w: number, dd: number) => {
    const X0 = px + d * DX, Y0 = fy + d * DY, ox = dd * DX, oy = dd * DY;
    x.fillStyle = tatami; x.beginPath(); x.moveTo(X0, Y0); x.lineTo(X0 + w, Y0); x.lineTo(X0 + w + ox, Y0 + oy); x.lineTo(X0 + ox, Y0 + oy); x.closePath(); x.fill();
    x.strokeStyle = heri; x.lineWidth = 1.2; x.stroke();
    x.strokeStyle = rgba(P.usuzumi, 0.2); x.lineWidth = 0.4;
    for (let k = 3; k < dd; k += 3) { x.beginPath(); x.moveTo(X0 + k * DX, Y0 + k * DY); x.lineTo(X0 + w + k * DX, Y0 + k * DY); x.stroke(); }
  };
  const kicho = (px: number, d: number, w: number, hgt: number) => { // 几帳: 横木と帳（萌黄・朱の野筋）
    const X0 = px + d * DX, Y0 = fy + d * DY;
    x.strokeStyle = ln; x.lineWidth = 0.7;
    x.beginPath(); x.moveTo(X0, Y0); x.lineTo(X0, Y0 - hgt); x.moveTo(X0 + w, Y0); x.lineTo(X0 + w, Y0 - hgt); x.moveTo(X0 - 1, Y0 - hgt); x.lineTo(X0 + w + 1, Y0 - hgt); x.stroke();
    const cols = [mix(bg, P.moegi, 0.45), mix(bg, P.gofun, 0.5), mix(bg, P.moegi, 0.35)];
    for (let k = 0; k < 4; k++) {
      const cx0 = X0 + 1 + k * (w - 2) / 4, cw = (w - 2) / 4 - 0.6;
      x.fillStyle = cols[k % 3];
      x.beginPath(); x.moveTo(cx0, Y0 - hgt + 1); x.lineTo(cx0 + cw, Y0 - hgt + 1); x.lineTo(cx0 + cw + 0.5, Y0 - 3 - (k % 2)); x.lineTo(cx0 - 0.3, Y0 - 3 - (k % 2)); x.closePath(); x.fill();
      x.strokeStyle = rgba(P.usuzumi, 0.4); x.lineWidth = 0.4; x.stroke();
      x.strokeStyle = mix(bg, P.shu, 0.4); x.beginPath(); x.moveTo(cx0 + cw / 2, Y0 - hgt + 2); x.lineTo(cx0 + cw / 2, Y0 - 5); x.stroke();
    }
  };
  if (I.kind === 'house') {
    tatamiAt(8, 6, 46, 18); tatamiAt(62, 6, 46, 18);
    kicho(18, 26, 26, 30);
    plinth(98, 16, 14, 10, 8, mix(bg, P.hiwada, 0.3)); // 唐櫃
    // 灯台（細い柱と皿）
    const lx = 70 + 24 * DX, ly = fy + 24 * DY; x.strokeStyle = ln; x.lineWidth = 0.6; x.beginPath(); x.moveTo(lx, ly); x.lineTo(lx, ly - 26); x.moveTo(lx - 3, ly - 26); x.lineTo(lx + 3, ly - 26); x.stroke();
    x.fillStyle = mix(bg, P.ni, 0.35); x.beginPath(); x.ellipse(lx, ly - 28, 1.5, 2.2, 0, 0, Math.PI * 2); x.fill();
  } else if (I.kind === 'wheel') {
    tatamiAt(6, 4, 40, 16);
    // 奥の糸車（淡彩の線描）
    const cx = 80 + 20 * DX, cy = fy + 20 * DY - 20;
    x.strokeStyle = ln; x.lineWidth = 0.6; x.beginPath(); x.ellipse(cx, cy, 14, 14, 0, 0, Math.PI * 2); x.stroke();
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14); x.stroke(); }
    x.beginPath(); x.moveTo(cx - 10, cy + 22); x.lineTo(cx, cy); x.lineTo(cx + 10, cy + 22); x.stroke();
    plinth(20, 22, 18, 8, 6, mix(bg, P.hiwada, 0.25));
    // 糸綛（かせ）が掛かった竿
    x.beginPath(); x.moveTo(depth * DX + 2, 14); x.lineTo(W - 4, 14); x.stroke();
    for (let px = depth * DX + 8; px < W - 10; px += 9) { x.fillStyle = [mix(bg, P.shu, 0.3), mix(bg, P.gunjo, 0.3), mix(bg, P.gofun, 0.5)][Math.floor(R() * 3)]; x.beginPath(); x.ellipse(px, 22, 2.5, 7, 0, 0, Math.PI * 2); x.fill(); x.stroke(); }
  } else {
    // 蔵: 棚と唐櫃、積まれた反物
    for (let k = 0; k < 3; k++) plinth(10 + k * 34, 18, 24, 12, 10 + k * 2, mix(bg, P.hiwada, 0.28));
    x.strokeStyle = ln; x.lineWidth = 0.6;
    const sx = depth * DX + 6; for (let yy = 12; yy < by - 6; yy += 12) { x.beginPath(); x.moveTo(sx, yy); x.lineTo(W - 6, yy); x.stroke(); }
    for (let yy = 12; yy < by - 6; yy += 12) for (let px = sx + 2; px < W - 12; px += 7) { if (R() < 0.3) continue; x.fillStyle = [mix(bg, P.shu, 0.28), mix(bg, P.gunjo, 0.28), mix(bg, P.moegi, 0.35), mix(bg, P.kindei, 0.35)][Math.floor(R() * 4)]; x.fillRect(px, yy - 5, 5, 5); x.strokeRect(px, yy - 5, 5, 5); }
    kicho(W - 50, 24, 22, 28);
  }
  return b;
}

/** 層を描く（毎フレーム）。cx, cy はカメラ（論理） */
export function drawBgLayers(ctx: CanvasRenderingContext2D, bgA: BgArt, cx: number, cy: number) {
  for (const L of bgA.layers) putPart(ctx, L.b, Math.round(cx * L.f * 2) / 2, Math.round(cy * L.f * 2) / 2, VIEW_W, VIEW_H, 0, 0);
}
export function drawFrontKasumi(ctx: CanvasRenderingContext2D, bgA: BgArt, cx: number) {
  const L = bgA.front; if (!L) return;
  const sx = Math.round(cx * L.f * 2) / 2;
  putPart(ctx, L.b, sx, 0, VIEW_W, 24, 0, 0);
  putPart(ctx, L.b, sx, 24, VIEW_W, 24, 0, VIEW_H - 24);
}
