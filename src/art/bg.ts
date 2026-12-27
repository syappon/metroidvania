// 背景の層（§4.4）: L1 遠景 0.2 / L2 遠霞 0.3 / L3 中景 0.5 / L4 近霞 0.6 / L5 前霞 1.15。吹抜屋台（屋内 3 部屋）
// すべて部屋入場時に実解像度のオフスクリーンへ焼き、毎フレームは drawImage だけ
import { TILE, VIEW_H, VIEW_W } from '../constants';
import type { RoomRT } from '../world';
import { AREA_ART, Baked, P, atL, bake, brush, hashStr, inBand, mix, putPart, rgba, rng, skyArea, styleOf, sunago, toLab } from './core';

/** 背景の帯（§2.4-1）: 背景の面の色はすべて地 ±13 に収める（重ねても帯を出ない）。CUR は焼き込み中のエリア */
let CUR = 'A1';
const M = (a: string, b: string, k: number) => inBand(mix(a, b, k), CUR);
const K = (c: string) => inBand(c, CUR, 12);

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
export function kasumi(x: CanvasRenderingContext2D, R: () => number, cx: number, cy: number, len: number, hgt: number, color: string, alpha: number, gold = true, edge: string | null = null) {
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
  // 金雲（A6）: 縁の金泥線（下に檜皮の淡い線を敷いて金地の上でも縁が切れない）
  if (edge) { shape(0); x.strokeStyle = rgba(P.hiwada, 0.28); x.lineWidth = 1.3; x.stroke(); x.strokeStyle = edge; x.lineWidth = 0.6; x.stroke(); }
  // 暗い地では金砂子を疎らに（霞の窓の平均を背景の帯に収める: §2.4-1）
  if (gold) sunago(x, R, cx - len / 2 + hgt * 0.3, cy - hgt / 2 + 2, len - hgt * 0.6, hgt - 4, styleOf(CUR).dark ? 120 : 40, styleOf(CUR).dark ? 0.7 : 0.85);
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

/** sky（ST-1 §12.2）: A1 屋外の空の時刻 1〜4。0（既定）は変更前と同じ絵。地下・屋内・A1 以外では読まない */
export function bakeBg(r: RoomRT, s: number, key: string, sky = 0): BgArt {
  const t0 = performance.now();
  const id = r.def.id, A = AREA_ART.A1, bg = A.bg;
  CUR = r.def.area;
  if (sky > 0 && hasSky(id, r.def.area)) CUR = skyArea(sky); else sky = 0;
  const seed = hashStr(id + 'bg');
  const layers: Layer[] = [];
  const under = UNDERGROUND.has(id);
  const area = r.def.area;
  if (area !== 'A1') {
    const L = area === 'A2' ? bgA2(r, s, seed) : area === 'A3' ? bgA3(r, s, seed) : area === 'A4' ? bgA4(r, s, seed) : area === 'A5' ? bgA5(r, s, seed) : area === 'A6' ? bgA6(r, s, seed) : area === 'A7' ? bgA7(r, s, seed) : bgA8(r, s, seed);
    layers.push(...L);
  }
  // 色（背景模様は地から ΔL* ≤ 15: §2.4-1）
  let mtn = M(bg, P.byakuroku, 0.55), mtn2 = M(bg, P.byakuroku, 0.35);
  if (sky) { // 山並み（§12.2 の表）: 昼過ぎ −2、夕は代赭寄り、夜は薄墨寄り L60 / 深い夜 L58（どれも実効の帯の中）
    const tone = (c: string, dL: number) => sky === 1 ? atL(c, toLab(c)[0] - 2) : sky === 2 ? M(c, P.taisha, 0.2) : inBand(atL(mix(c, P.usuzumi, 0.3), (sky === 3 ? 60 : 58) + dL), CUR);
    mtn = tone(mtn, 0); mtn2 = tone(mtn2, 2);
  }
  const line = rgba(P.usuzumi, 0.4);
  const roof = M(bg, P.hiwada, 0.3), wall = M(bg, K(P.gofun), 0.45), grass = M(bg, P.rokusho, 0.35);

  if (area !== 'A1') { /* 上で作った */ } else if (!under) {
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
      for (let i = 0; i < 3 + Math.floor(sz.w / 220); i++) minka(x, R, 20 + R() * (sz.w - 60), horizon + 4 + R() * 8, 14 + R() * 8, M(bg, P.hiwada, 0.18), M(bg, P.gofun, 0.3), rgba(P.usuzumi, 0.3), 0.5);
      if (sky >= 3) skyNight(x, sz.w, sky, rng(seed ^ 11));
      layers.push({ b, f });
    }
    // L2 遠霞（遠景の下半分を切る）
    {
      const f = 0.3, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 2);
      const y0 = sz.h * 0.62;
      let px = -60;
      while (px < sz.w + 60) { const len = 160 + R() * 220; kasumi(x, R, px + len / 2, y0 + (R() - 0.3) * 16, len, 16 + R() * 18, K(P.gofun), 0.55); px += len * (0.6 + R() * 0.5); }
      // 上空のすやり霞（段違いに 2 枚重ね、空の余白を区切る）
      px = -80 + R() * 60;
      while (px < sz.w + 60) {
        const len = 150 + R() * 200, yy = sz.h * (0.14 + R() * 0.16);
        const sc = skyKasumi(sky), hh = 12 + R() * 10;
        kasumi(x, R, px + len / 2, yy, len, hh, sc, 0.5);
        if (sky === 3 || sky === 4) kasumi(x, R, px + len * 0.35, yy - 12, len * 0.45, 8 + R() * 4, sc, 0.45); // 夜霞は 3 枚
        if (R() < 0.6) { const l2 = len * 0.55, h2 = 9 + R() * 5; kasumi(x, R, px + len * 0.75, yy + 11, l2, h2, sc, 0.45); if (sky === 2) skyEdge(x, px + len * 0.75, yy + 11, l2, h2); }
        else if (sky === 2) skyEdge(x, px + len / 2, yy, len, hh);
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
          const cols = [M(bg, P.shu, 0.3), M(bg, P.gunjo, 0.25), M(bg, P.moegi, 0.35), M(bg, K(P.gofun), 0.5), M(bg, P.kindei, 0.3)];
          for (let i = 4; i < w - 6; i += 7) { const ch = 6 + R() * 6; x.fillStyle = cols[Math.floor(R() * cols.length)]; x.fillRect(px + i, gy - 18 + Math.sin(i) * 0.6, 5, ch); x.strokeRect(px + i, gy - 18 + Math.sin(i) * 0.6, 5, ch); }
        } else akikusa(x, R, px, gy + 2, 1, grass, M(bg, P.beni, 0.3));
        px += 30 + R() * 70;
      }
      for (let i = 0; i < sz.w / 40; i++) akikusa(x, R, R() * sz.w, gy + 4 + R() * 6, 0.8, grass, M(bg, P.beni, 0.3));
      x.globalAlpha = 1;
      layers.push({ b, f });
    }
    // L4 近霞（中景の足元を切る）
    {
      const f = 0.6, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 4);
      let px = -40;
      while (px < sz.w + 40) {
        const len = 140 + R() * 200, cy = sz.h * 0.8 + (R() - 0.5) * 14;
        kasumi(x, R, px + len / 2, cy, len, 14 + R() * 16, K(P.gofun), 0.65);
        if (R() < 0.5) kasumi(x, R, px + len * 0.7, cy - 12, len * 0.5, 10 + R() * 6, K(P.gofun), 0.6);
        px += len * (0.7 + R() * 0.5);
      }
      layers.push({ b, f });
    }
  } else {
    // 地下: 土中の皴と根だけ（薄く）
    const f = 0.5, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 5);
    x.strokeStyle = rgba(P.usuzumi, 0.22); x.lineWidth = 0.6;
    for (let i = 0; i < sz.w * sz.h / 2200; i++) { const px = R() * sz.w, py = R() * sz.h; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 6, py + 2, px + 10, py + 8); x.stroke(); }
    let px = -40; while (px < sz.w) { const len = 120 + R() * 160; kasumi(x, R, px + len / 2, R() * sz.h, len, 14 + R() * 10, M(bg, '#ffffff', 0.4), 0.4, false); px += len; }
    layers.push({ b, f });
  }

  // L5 前霞（画面の上端／下端 24px の帯のみ、α ≤ 0.25）
  let front: Layer | null = null;
  {
    const f = 1.15, sz = layerSize(r, f), b = bake(sz.w, 48, s), x = b.x, R = rng(seed ^ 6);
    const fc = K(styleOf(area).front);
    for (const yy of [6, 42]) { let px = -30; while (px < sz.w + 30) { const len = 120 + R() * 160; kasumi(x, R, px + len / 2, yy + (R() - 0.5) * 4, len, 9 + R() * 4, fc, 0.22, false); px += len * (0.9 + R() * 0.5); } }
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
  const floor = M(bg, P.hiwada, 0.22), floorL = M(bg, P.gofun, 0.2), wallC = M(bg, P.gofun, 0.4), tatami = M(bg, P.byakuroku, 0.3), heri = M(bg, P.gunjo, 0.3);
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
    x.fillStyle = M(col, '#000000', 0.04); // 天面は本体より明るくしない（§2.4-2 Round 3 改訂）
    x.beginPath(); x.moveTo(X0, Y0 - hgt); x.lineTo(X0 + w, Y0 - hgt); x.lineTo(X0 + w + ox, Y0 - hgt + oy); x.lineTo(X0 + ox, Y0 - hgt + oy); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = M(col, '#000000', 0.08);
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
    const cols = [M(bg, P.moegi, 0.45), M(bg, K(P.gofun), 0.5), M(bg, P.moegi, 0.35)];
    for (let k = 0; k < 4; k++) {
      const cx0 = X0 + 1 + k * (w - 2) / 4, cw = (w - 2) / 4 - 0.6;
      x.fillStyle = cols[k % 3];
      x.beginPath(); x.moveTo(cx0, Y0 - hgt + 1); x.lineTo(cx0 + cw, Y0 - hgt + 1); x.lineTo(cx0 + cw + 0.5, Y0 - 3 - (k % 2)); x.lineTo(cx0 - 0.3, Y0 - 3 - (k % 2)); x.closePath(); x.fill();
      x.strokeStyle = rgba(P.usuzumi, 0.4); x.lineWidth = 0.4; x.stroke();
      x.strokeStyle = M(bg, P.shu, 0.4); x.beginPath(); x.moveTo(cx0 + cw / 2, Y0 - hgt + 2); x.lineTo(cx0 + cw / 2, Y0 - 5); x.stroke();
    }
  };
  if (I.kind === 'house') {
    tatamiAt(8, 6, 46, 18); tatamiAt(62, 6, 46, 18);
    kicho(18, 26, 26, 30);
    plinth(98, 16, 14, 10, 8, M(bg, P.hiwada, 0.3)); // 唐櫃
    // 灯台（細い柱と皿）
    const lx = 70 + 24 * DX, ly = fy + 24 * DY; x.strokeStyle = ln; x.lineWidth = 0.6; x.beginPath(); x.moveTo(lx, ly); x.lineTo(lx, ly - 26); x.moveTo(lx - 3, ly - 26); x.lineTo(lx + 3, ly - 26); x.stroke();
    x.fillStyle = M(bg, P.ni, 0.35); x.beginPath(); x.ellipse(lx, ly - 28, 1.5, 2.2, 0, 0, Math.PI * 2); x.fill();
  } else if (I.kind === 'wheel') {
    tatamiAt(6, 4, 40, 16);
    // 奥の糸車（淡彩の線描）
    const cx = 80 + 20 * DX, cy = fy + 20 * DY - 20;
    x.strokeStyle = ln; x.lineWidth = 0.6; x.beginPath(); x.ellipse(cx, cy, 14, 14, 0, 0, Math.PI * 2); x.stroke();
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14); x.stroke(); }
    x.beginPath(); x.moveTo(cx - 10, cy + 22); x.lineTo(cx, cy); x.lineTo(cx + 10, cy + 22); x.stroke();
    plinth(20, 22, 18, 8, 6, M(bg, P.hiwada, 0.25));
    // 糸綛（かせ）が掛かった竿
    x.beginPath(); x.moveTo(depth * DX + 2, 14); x.lineTo(W - 4, 14); x.stroke();
    for (let px = depth * DX + 8; px < W - 10; px += 9) { x.fillStyle = [M(bg, P.shu, 0.3), M(bg, P.gunjo, 0.3), M(bg, K(P.gofun), 0.5)][Math.floor(R() * 3)]; x.beginPath(); x.ellipse(px, 22, 2.5, 7, 0, 0, Math.PI * 2); x.fill(); x.stroke(); }
  } else {
    // 蔵: 棚と唐櫃、積まれた反物
    for (let k = 0; k < 3; k++) plinth(10 + k * 34, 18, 24, 12, 10 + k * 2, M(bg, P.hiwada, 0.28));
    x.strokeStyle = ln; x.lineWidth = 0.6;
    const sx = depth * DX + 6; for (let yy = 12; yy < by - 6; yy += 12) { x.beginPath(); x.moveTo(sx, yy); x.lineTo(W - 6, yy); x.stroke(); }
    for (let yy = 12; yy < by - 6; yy += 12) for (let px = sx + 2; px < W - 12; px += 7) { if (R() < 0.3) continue; x.fillStyle = [M(bg, P.shu, 0.28), M(bg, P.gunjo, 0.28), M(bg, P.moegi, 0.35), M(bg, P.kindei, 0.35)][Math.floor(R() * 4)]; x.fillRect(px, yy - 5, 5, 5); x.strokeRect(px, yy - 5, 5, 5); }
    kicho(W - 50, 24, 22, 28);
  }
  return b;
}

/** 層を描く（毎フレーム）。cx, cy はカメラ（論理） */
/** 背景の層を描く。hook（導入演出 §11.10）: after(i) は i 番目の層の直後に呼ぶ（A1 の屋外は 0=L1 遠景・1=L2 遠霞）、alpha(i) はその層の不透明度
 *  （A1_03 の「近い芯」へのクロスフェードで L1 を薄くする）。hook が無ければ従来どおり */
export function drawBgLayers(ctx: CanvasRenderingContext2D, bgA: BgArt, cx: number, cy: number, hook?: { after?: (i: number) => void; alpha?: (i: number) => number }) {
  if (!hook) { for (const L of bgA.layers) putPart(ctx, L.b, Math.round(cx * L.f * 2) / 2, Math.round(cy * L.f * 2) / 2, VIEW_W, VIEW_H, 0, 0); return; }
  bgA.layers.forEach((L, i) => {
    const a = hook.alpha ? hook.alpha(i) : 1;
    if (a > 0) { if (a < 1) ctx.globalAlpha = a; putPart(ctx, L.b, Math.round(cx * L.f * 2) / 2, Math.round(cy * L.f * 2) / 2, VIEW_W, VIEW_H, 0, 0); ctx.globalAlpha = 1; }
    hook.after?.(i);
  });
}
// ---------------------------------------------------------------- ST-1 §12.2 空の時刻（空の帯＝上空のすやり霞の色・夕映えの金泥の縁・星と月）
function skyKasumi(sky: number): string {
  if (sky === 1) return K(mix(P.gofun, P.torinoko, 0.5));
  if (sky === 2) return inBand(atL(mix(AREA_ART.A1.bg, P.ni, 0.30), 66), CUR);
  if (sky === 3) return inBand(atL(P.ai, 60), CUR);
  if (sky === 4) return inBand(atL(P.ai, 57), CUR);
  return K(P.gofun);
}
/** 夕映えの霞の約束: 下の 1 枚の下縁にだけ金泥 0.5px（霞の塗りは重ねない＝α0 で縁だけ） */
function skyEdge(x: CanvasRenderingContext2D, cx: number, cy: number, len: number, hgt: number) {
  x.save(); x.beginPath(); x.rect(cx - len, cy + 0.5, len * 2, hgt + 8); x.clip();
  const l = cx - len / 2, rr = cx + len / 2, b = cy + hgt / 2, n = Math.max(3, Math.round(len / 24)), rad = hgt / 2;
  x.beginPath(); x.moveTo(rr - rad, b);
  for (let i = 1; i <= n; i++) { const px = rr - rad - (len - 2 * rad) * (i / n); x.quadraticCurveTo(px + len / n / 2, b + (i % 2 ? 2.2 : -0.8), px, b); }
  x.strokeStyle = P.kindei; x.lineWidth = 0.5; x.stroke(); x.restore();
}
/** 夜（3）: 星＝金箔 1px 14〜20 粒/画面＋月（胡粉 L95 の円 9px、西の空）。深い夜（4）: 星 20〜28 粒、月なし。L1 の上 90px の中、静止 */
function skyNight(x: CanvasRenderingContext2D, w: number, sky: number, R: () => number) {
  const per = sky === 3 ? 14 + Math.floor(R() * 7) : 20 + Math.floor(R() * 9), n = Math.round(per * w / VIEW_W);
  x.fillStyle = P.kinpaku;
  for (let i = 0; i < n; i++) x.fillRect(Math.floor(R() * w) + 0.25, 6 + Math.floor(R() * 74) + 0.25, 1, 1);
  if (sky === 3) { x.beginPath(); x.arc(64, 28, 4.5, 0, Math.PI * 2); x.fillStyle = atL(P.gofun, 95); x.fill(); x.strokeStyle = P.usuzumi; x.lineWidth = 0.5; x.stroke(); }
}
/** 導入演出: その部屋の背景が「屋外の A1」（L0 の後に L1 遠景を持つ）か（裂け目・近い芯を出せる部屋） */
export function hasSky(id: string, area: string): boolean { return area === 'A1' && !INTERIORS[id] && !UNDERGROUND.has(id); }
export function drawFrontKasumi(ctx: CanvasRenderingContext2D, bgA: BgArt, cx: number) {
  const L = bgA.front; if (!L) return;
  const sx = Math.round(cx * L.f * 2) / 2;
  putPart(ctx, L.b, sx, 0, VIEW_W, 24, 0, 0);
  putPart(ctx, L.b, sx, 24, VIEW_W, 24, 0, VIEW_H - 24);
}

// ================================================================ 暗い地のエリア（紺紙金泥の要領: 背景の線は金泥/銀泥、面は地から ΔL* ≤ 15）
/** 遠景の稜線（なだらかな塊）。pts を返す */
function ridge(x: CanvasRenderingContext2D, R: () => number, w: number, h: number, base: number, amp: number, step: number, fill: string, alpha: number, line: string | null) {
  const pts: number[][] = []; let px = -10;
  while (px < w + step) { const ww = step * (0.6 + R() * 0.8); pts.push([px, base - amp * (0.3 + R() * 0.7)]); px += ww; }
  x.globalAlpha = alpha; x.fillStyle = fill; x.beginPath(); x.moveTo(-10, h);
  x.lineTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; x.quadraticCurveTo(a[0] + (b[0] - a[0]) / 2, Math.min(a[1], b[1]) - amp * 0.15, b[0], b[1]); }
  x.lineTo(w + 10, h); x.closePath(); x.fill(); x.globalAlpha = 1;
  if (line) {
    x.strokeStyle = line; x.lineWidth = 0.6; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; x.quadraticCurveTo(a[0] + (b[0] - a[0]) / 2, Math.min(a[1], b[1]) - amp * 0.15, b[0], b[1]); }
    x.stroke();
  }
  return pts;
}
function kasumiRow(x: CanvasRenderingContext2D, R: () => number, w: number, y: number, color: string, alpha: number, hMin: number, hVar: number, stack = 0.5, gold = true, edge: string | null = null) {
  let px = -60;
  while (px < w + 60) {
    const len = 150 + R() * 230, cy = y + (R() - 0.5) * 14;
    kasumi(x, R, px + len / 2, cy, len, hMin + R() * hVar, color, alpha, gold, edge);
    if (R() < stack) kasumi(x, R, px + len * (0.55 + R() * 0.3), cy - 9 - R() * 6, len * (0.4 + R() * 0.2), hMin * 0.7 + R() * 6, color, alpha * 0.9, gold, edge);
    px += len * (0.7 + R() * 0.5);
  }
}
/** 葦の群れ（銀泥の線） */
function ashi(x: CanvasRenderingContext2D, R: () => number, bx: number, by: number, sc: number, line: string) {
  x.fillStyle = line;
  const n = 5 + Math.floor(R() * 5);
  for (let i = 0; i < n; i++) {
    const lean = (R() - 0.3) * 8 * sc, h = (14 + R() * 16) * sc, ox = bx + i * 1.6 * sc;
    brush(x, [[ox, by], [ox + lean * 0.3, by - h * 0.5], [ox + lean, by - h]], (t) => 0.7 * sc * (1 - t) + 0.12);
    if (R() < 0.4) brush(x, [[ox + lean * 0.4, by - h * 0.45], [ox + lean * 0.4 + 4 * sc, by - h * 0.5 - 2 * sc], [ox + lean * 0.4 + 7 * sc, by - h * 0.45]], (t) => 0.6 * sc * (1 - t) + 0.1);
    if (R() < 0.35) { x.globalAlpha *= 0.9; x.beginPath(); x.ellipse(ox + lean, by - h - 2 * sc, 0.9 * sc, 2.6 * sc, lean * 0.04, 0, Math.PI * 2); x.fill(); x.globalAlpha /= 0.9; }
  }
}
/** 流水文（群青の波線の束）。截金の格子や矩形の枠は使わない */
function ryusui(x: CanvasRenderingContext2D, R: () => number, w: number, y0: number, h: number, col: string) {
  x.strokeStyle = col; x.lineWidth = 0.7;
  for (let yy = y0; yy < y0 + h; yy += 5 + R() * 3) {
    const ph = R() * 6, amp = 1 + R() * 1.6, wl = 18 + R() * 16;
    x.beginPath();
    for (let xx = -4; xx <= w + 4; xx += 3) { const y = yy + Math.sin(xx / wl * Math.PI * 2 + ph) * amp; if (xx === -4) x.moveTo(xx, y); else x.lineTo(xx, y); }
    x.stroke();
    // 渦（ところどころ）
    if (R() < 0.5) { const cx = R() * w; x.beginPath(); x.arc(cx, yy + 2, 2.5 + R() * 2, Math.PI * 0.9, Math.PI * 2.3); x.stroke(); }
  }
}

function bgA2(r: RoomRT, s: number, seed: number): Layer[] {
  const bg = AREA_ART.A2.bg, st = styleOf('A2'), out: Layer[] = [];
  const line = rgba(P.gindei, 0.42), lineF = rgba(P.gindei, 0.3);
  // L1 遠景: 月・低い土手・遠い水門
  {
    const f = 0.2, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 1);
    const mx = sz.w * (0.2 + R() * 0.6), my = sz.h * 0.2;
    x.fillStyle = M(bg, P.gofun, 0.12); x.beginPath(); x.arc(mx, my, 16, 0, Math.PI * 2); x.fill();
    x.strokeStyle = rgba(P.gindei, 0.5); x.lineWidth = 0.6; x.stroke();
    const hz = sz.h * 0.6;
    ridge(x, R, sz.w, sz.h, hz - 10, 26, 90, M(bg, P.ai, 0.5), 0.9, lineF);
    ridge(x, R, sz.w, sz.h, hz + 6, 14, 70, M(bg, P.gunjo, 0.22), 0.9, line);
    for (let i = 0; i < 2 + Math.floor(sz.w / 300); i++) { // 遠い水門
      const gx = 30 + R() * (sz.w - 80), gy = hz + 4, gw = 24 + R() * 12;
      x.strokeStyle = line; x.lineWidth = 0.6; x.beginPath();
      x.moveTo(gx, gy); x.lineTo(gx, gy - 20); x.moveTo(gx + gw, gy); x.lineTo(gx + gw, gy - 20); x.moveTo(gx - 3, gy - 18); x.lineTo(gx + gw + 3, gy - 18);
      for (let k = 4; k < 16; k += 4) { x.moveTo(gx, gy - k); x.lineTo(gx + gw, gy - k); }
      x.stroke();
    }
    out.push({ b, f });
  }
  // L2 遠霞（銀泥寄りの藍。低く長く）
  {
    const f = 0.3, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 2);
    kasumiRow(x, R, sz.w, sz.h * 0.64, K(st.kasumi), 0.5, 12, 12, 0.5);
    kasumiRow(x, R, sz.w, sz.h * 0.3, K(st.kasumi), 0.32, 9, 8, 0.3);
    out.push({ b, f });
  }
  // L3 中景: 流水文の水面・葦・小舟・橋
  {
    const f = 0.5, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 3);
    const wy = sz.h * 0.76;
    x.fillStyle = M(bg, P.gunjo, 0.3); x.fillRect(0, wy, sz.w, sz.h - wy);
    ryusui(x, R, sz.w, wy + 3, sz.h - wy, rgba(M(bg, P.gunjo, 0.85), 0.9));
    x.strokeStyle = line; x.lineWidth = 0.6; x.beginPath(); x.moveTo(0, wy); x.lineTo(sz.w, wy); x.stroke();
    let px = 10 + R() * 50;
    while (px < sz.w - 20) {
      const k = R();
      if (k < 0.45) ashi(x, R, px, wy + 2, 1, line);
      else if (k < 0.7) { // 小舟
        const bw = 30 + R() * 14, by = wy + 6;
        x.fillStyle = M(bg, P.hiwada, 0.3); x.beginPath(); x.moveTo(px, by - 4); x.quadraticCurveTo(px + bw / 2, by + 3, px + bw, by - 5); x.lineTo(px + bw - 4, by - 2); x.quadraticCurveTo(px + bw / 2, by + 0.5, px + 3, by - 1.5); x.closePath(); x.fill();
        x.strokeStyle = line; x.lineWidth = 0.6; x.stroke();
        x.beginPath(); x.moveTo(px + bw * 0.6, by - 2); x.lineTo(px + bw * 0.75, by - 22); x.stroke(); // 竿
      } else if (k < 0.85) { // 反橋
        const bw = 60 + R() * 30, by = wy;
        x.strokeStyle = line; x.lineWidth = 0.7; x.beginPath(); x.moveTo(px, by - 2); x.quadraticCurveTo(px + bw / 2, by - 22, px + bw, by - 2); x.stroke();
        x.beginPath(); x.moveTo(px, by - 6); x.quadraticCurveTo(px + bw / 2, by - 26, px + bw, by - 6); x.stroke();
        x.lineWidth = 0.5; x.beginPath(); for (let k2 = 0.15; k2 < 0.9; k2 += 0.14) { const xx = px + bw * k2, yy = by - 2 - Math.sin(k2 * Math.PI) * 10; x.moveTo(xx, yy); x.lineTo(xx, yy - 5); } x.stroke();
        for (const k2 of [0.2, 0.8]) { const xx = px + bw * k2; x.beginPath(); x.moveTo(xx, by - 2 - Math.sin(k2 * Math.PI) * 10); x.lineTo(xx, by + 6); x.stroke(); }
      } else ashi(x, R, px, wy + 3, 0.8, line);
      px += 40 + R() * 80;
    }
    out.push({ b, f });
  }
  // L4 近霞（水面の反射を霞で切る）
  {
    const f = 0.6, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 4);
    kasumiRow(x, R, sz.w, sz.h * 0.84, K(st.kasumi), 0.55, 12, 14, 0.5);
    out.push({ b, f });
  }
  return out;
}

function bgA3(r: RoomRT, s: number, seed: number): Layer[] {
  const bg = AREA_ART.A3.bg, st = styleOf('A3'), out: Layer[] = [];
  const line = rgba(P.kindei, 0.4), lineF = rgba(P.kindei, 0.26);
  // L1 遠景: 焼け落ちた棟の骨組み・煙の柱
  {
    const f = 0.2, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 1);
    const hz = sz.h * 0.62;
    ridge(x, R, sz.w, sz.h, hz, 10, 60, M(bg, P.sumi, 0.35), 0.9, null);
    for (let i = 0; i < 2 + Math.floor(sz.w / 220); i++) {
      const gx = 10 + R() * (sz.w - 60), gw = 40 + R() * 40, gh = 30 + R() * 20;
      x.strokeStyle = lineF; x.lineWidth = 0.6; x.beginPath();
      x.moveTo(gx, hz); x.lineTo(gx, hz - gh); x.moveTo(gx + gw, hz); x.lineTo(gx + gw, hz - gh * (0.5 + R() * 0.5));
      x.moveTo(gx - 6, hz - gh + 4); x.lineTo(gx + gw * 0.5, hz - gh - 12); x.lineTo(gx + gw * (0.7 + R() * 0.2), hz - gh - 4); // 折れた垂木
      x.stroke();
      // 煙の柱（煤の淡い帯）
      x.fillStyle = M(bg, P.usuzumi, 0.35); x.globalAlpha = 0.5;
      x.beginPath(); x.moveTo(gx + gw / 2 - 4, hz - gh); x.bezierCurveTo(gx + gw / 2 - 12, hz - gh - 40, gx + gw / 2 + 14, hz - gh - 70, gx + gw / 2 - 2, sz.h * 0.05);
      x.lineTo(gx + gw / 2 + 12, sz.h * 0.05); x.bezierCurveTo(gx + gw / 2 + 26, hz - gh - 70, gx + gw / 2 - 2, hz - gh - 40, gx + gw / 2 + 4, hz - gh); x.closePath(); x.fill(); x.globalAlpha = 1;
    }
    out.push({ b, f });
  }
  // L2 遠霞（煤の薄墨）
  {
    const f = 0.3, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 2);
    kasumiRow(x, R, sz.w, sz.h * 0.62, K(st.kasumi), 0.5, 12, 14, 0.5);
    kasumiRow(x, R, sz.w, sz.h * 0.24, K(st.kasumi), 0.35, 9, 8, 0.3);
    out.push({ b, f });
  }
  // L3 中景: 工房の内部を吹抜屋台で（機台・糸枠が並ぶ）、垂れた茜の反物、炉の火（丹、小さく）
  {
    const f = 0.5, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 3);
    const fy = sz.h * 0.8, DX = 0.8, DY = -0.5, depth = 30;
    // 床（平行四辺形の帯）と奥の壁の線
    // 床（平行四辺形）は檜皮で塗らず線描だけ（§2.4-2 Round 3 改訂）
    x.strokeStyle = lineF; x.lineWidth = 0.5;
    for (let d = 5; d < depth; d += 6) { const yy = fy + d * DY; x.beginPath(); x.moveTo(0, yy); x.lineTo(sz.w, yy); x.stroke(); }
    for (let px = -30; px < sz.w; px += 26) { x.beginPath(); x.moveTo(px, fy); x.lineTo(px + depth * DX, fy + depth * DY); x.stroke(); }
    x.strokeStyle = line; x.lineWidth = 0.6; x.beginPath(); x.moveTo(0, fy); x.lineTo(sz.w, fy); x.moveTo(0, fy + depth * DY); x.lineTo(sz.w, fy + depth * DY); x.stroke();
    // 機台（はた）: 斜投影の木枠＋経糸
    const loom = (px: number, d: number, w: number, hgt: number) => {
      const X0 = px + d * DX, Y0 = fy + d * DY, ox = 10 * DX, oy = 10 * DY;
      x.strokeStyle = line; x.lineWidth = 0.6; x.beginPath();
      for (const [a, b2] of [[0, 0], [w, 0], [0, 1], [w, 1]] as const) { const bx = X0 + a + ox * b2, by = Y0 + oy * b2; x.moveTo(bx, by); x.lineTo(bx, by - hgt); }
      x.moveTo(X0, Y0 - hgt); x.lineTo(X0 + w, Y0 - hgt); x.lineTo(X0 + w + ox, Y0 - hgt + oy); x.lineTo(X0 + ox, Y0 - hgt + oy); x.closePath();
      x.moveTo(X0, Y0 - hgt * 0.45); x.lineTo(X0 + w, Y0 - hgt * 0.45);
      x.stroke();
      x.strokeStyle = lineF; x.lineWidth = 0.4; x.beginPath(); for (let k = 2; k < w; k += 2.5) { x.moveTo(X0 + k + ox * 0.5, Y0 - hgt + oy * 0.5); x.lineTo(X0 + k, Y0 - hgt * 0.45); } x.stroke();
      // 織りかけの布（茜、小さく）
      x.fillStyle = M(bg, mix(P.suou, P.shu, 0.35), 0.55); x.fillRect(X0 + 2, Y0 - hgt * 0.45, w - 4, hgt * 0.18);
    };
    const itowaku = (px: number, d: number, rr: number) => { // 糸枠（四角い枠に糸）
      const X0 = px + d * DX, Y0 = fy + d * DY - rr - 4;
      x.strokeStyle = line; x.lineWidth = 0.6; x.beginPath(); x.moveTo(X0, Y0 + rr + 4); x.lineTo(X0, Y0); x.stroke();
      x.beginPath(); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; x.moveTo(X0, Y0); x.lineTo(X0 + Math.cos(a) * rr, Y0 + Math.sin(a) * rr); } x.stroke();
      x.fillStyle = M(bg, P.odo, 0.4); x.beginPath(); x.ellipse(X0, Y0, rr * 0.55, rr * 0.4, 0.4, 0, Math.PI * 2); x.fill(); x.stroke();
    };
    let px = 10 + R() * 40;
    while (px < sz.w - 40) {
      const k = R();
      if (k < 0.45) loom(px, 6 + R() * 10, 34 + R() * 12, 26 + R() * 8);
      else if (k < 0.7) itowaku(px, 8 + R() * 12, 7 + R() * 3);
      else { // 炉（遠景の小さな火）
        const X0 = px + 14 * DX, Y0 = fy + 14 * DY;
        x.fillStyle = M(bg, P.taisha, 0.35); x.beginPath(); x.moveTo(X0 - 10, Y0); x.quadraticCurveTo(X0, Y0 - 24, X0 + 10, Y0); x.closePath(); x.fill();
        x.strokeStyle = line; x.lineWidth = 0.6; x.stroke();
        x.fillStyle = M(bg, P.ni, 0.65); x.beginPath(); x.ellipse(X0, Y0 - 3, 3.2, 2.4, 0, 0, Math.PI * 2); x.fill();
      }
      px += 50 + R() * 60;
    }
    // 梁から垂れる茜の反物（尖らせない・面積は小さく）
    for (let i = 0; i < sz.w / 120; i++) {
      const cx = R() * sz.w, len = 30 + R() * 30, cw = 8 + R() * 4, top = sz.h * 0.12 + R() * 20;
      x.fillStyle = M(bg, mix(P.suou, P.shu, 0.35), 0.5);
      x.beginPath(); x.moveTo(cx, top); x.lineTo(cx + cw, top); x.quadraticCurveTo(cx + cw + 2, top + len * 0.6, cx + cw - 1, top + len); x.lineTo(cx + 1, top + len); x.quadraticCurveTo(cx - 2, top + len * 0.5, cx, top); x.closePath(); x.fill();
      x.strokeStyle = lineF; x.lineWidth = 0.5; x.stroke();
      x.beginPath(); x.moveTo(cx - 6, top); x.lineTo(cx + cw + 6, top); x.strokeStyle = line; x.stroke();
    }
    out.push({ b, f });
  }
  // L4 近霞（煙）
  {
    const f = 0.6, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 4);
    kasumiRow(x, R, sz.w, sz.h * 0.86, K(st.kasumi), 0.55, 12, 16, 0.5);
    out.push({ b, f });
  }
  return out;
}

function bgA4(r: RoomRT, s: number, seed: number): Layer[] {
  const bg = AREA_ART.A4.bg, st = styleOf('A4'), out: Layer[] = [];
  const line = rgba(P.kindei, 0.38), lineF = rgba(P.kindei, 0.24);
  const trunk = (x: CanvasRenderingContext2D, R: () => number, tx: number, base: number, top: number, w: number, fill: string, ln: string, moss: string) => {
    const lean = (R() - 0.5) * 8;
    x.fillStyle = fill; x.beginPath();
    x.moveTo(tx - w * 0.75, base); x.bezierCurveTo(tx - w * 0.5, base - 8, tx - w * 0.5 + lean * 0.4, (base + top) / 2, tx - w * 0.45 + lean, top);
    x.lineTo(tx + w * 0.45 + lean, top); x.bezierCurveTo(tx + w * 0.5 + lean * 0.4, (base + top) / 2, tx + w * 0.5, base - 8, tx + w * 0.8, base); x.closePath(); x.fill();
    x.strokeStyle = ln; x.lineWidth = 0.6; x.stroke();
    // 苔（幹に付く斑。上縁の白緑の帯は使わない）
    x.fillStyle = moss;
    for (let k = 0; k < 4; k++) { const yy = base - (base - top) * (0.15 + R() * 0.7); x.beginPath(); x.ellipse(tx + (R() - 0.5) * w * 0.6 + lean * 0.5, yy, w * 0.25, 2 + R() * 3, 0, 0, Math.PI * 2); x.fill(); }
    x.strokeStyle = ln; x.lineWidth = 0.4; for (let k = 0; k < 5; k++) { const yy = base - (base - top) * R(); x.beginPath(); x.moveTo(tx - w * 0.2, yy); x.quadraticCurveTo(tx, yy + 2, tx + w * 0.15, yy - 1); x.stroke(); }
  };
  const fuji = (x: CanvasRenderingContext2D, R: () => number, fx: number, fy: number, len: number) => { // 藤の房
    x.fillStyle = M(bg, P.murasaki, 0.75);
    for (let k = 0; k < len; k += 1.6) { const w = (1 - k / len) * 2.6 + 0.6; x.beginPath(); x.ellipse(fx + Math.sin(k * 0.6) * 0.8, fy + k, w, 1.1, 0, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = M(bg, P.gofun, 0.3); for (let k = 0; k < len; k += 3) { x.fillRect(fx - 0.5 + Math.sin(k) * 1.2, fy + k, 0.8, 0.8); }
    void R;
  };
  // L1 遠景: 樹間の遠い幹の列（淡く）
  {
    const f = 0.2, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 1);
    for (let px = R() * 30; px < sz.w; px += 26 + R() * 30) trunk(x, R, px, sz.h * 0.75, -10, 6 + R() * 5, M(bg, P.rokusho, 0.2), lineF, M(bg, P.rokusho, 0.32));
    ridge(x, R, sz.w, sz.h, sz.h * 0.72, 12, 50, M(bg, P.rokusho, 0.25), 0.9, lineF);
    out.push({ b, f });
  }
  // L2 遠霞（樹間に何層も）
  {
    const f = 0.3, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 2);
    kasumiRow(x, R, sz.w, sz.h * 0.68, K(st.kasumi), 0.45, 12, 12, 0.6);
    kasumiRow(x, R, sz.w, sz.h * 0.42, K(st.kasumi), 0.35, 10, 10, 0.5);
    kasumiRow(x, R, sz.w, sz.h * 0.18, K(st.kasumi), 0.28, 8, 8, 0.3);
    out.push({ b, f });
  }
  // L3 中景: 苔むした大木・藤の房・秋草・沼
  {
    const f = 0.5, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 3);
    const gy = sz.h * 0.8;
    x.fillStyle = M(bg, P.ai, 0.35); x.fillRect(0, gy + 4, sz.w, sz.h - gy - 4); // 沼
    x.strokeStyle = lineF; x.lineWidth = 0.5;
    for (let yy = gy + 7; yy < sz.h; yy += 5) for (let k = 0; k < sz.w / 70; k++) { const xx = R() * sz.w; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + 10 + R() * 20, yy); x.stroke(); }
    let px = 20 + R() * 40;
    while (px < sz.w) {
      const w = 16 + R() * 12;
      trunk(x, R, px, gy + 6, -20, w, M(bg, P.hiwada, 0.3), line, M(bg, P.rokusho, 0.55));
      // 枝と藤
      const by = sz.h * (0.15 + R() * 0.15);
      x.fillStyle = M(bg, P.hiwada, 0.3);
      brush(x, [[px, by + 10], [px + 20, by], [px + 46 + R() * 20, by + 4]], (t) => 4 * (1 - t) + 0.8);
      for (let k = 0; k < 4; k++) fuji(x, R, px + 14 + k * 9 + R() * 4, by + 4 + R() * 3, 12 + R() * 14);
      for (let k = 0; k < 3; k++) akikusa(x, R, px + 20 + R() * 60, gy + 4, 0.9, M(bg, P.rokusho, 0.5), M(bg, P.murasaki, 0.7));
      px += 110 + R() * 90;
    }
    out.push({ b, f });
  }
  // L4 近霞
  {
    const f = 0.6, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 4);
    kasumiRow(x, R, sz.w, sz.h * 0.85, K(st.kasumi), 0.5, 12, 14, 0.5);
    out.push({ b, f });
  }
  return out;
}

// ================================================================ A5 鈍色の地下蔵（黒紙・銀泥の線描。霞は少なく暗さを保つ）
// 反物は背景の帯（L* ≤ 23）に沈め、ブロックの素材（矩形の截金格子・破線の輪郭）は使わない（§2.4-4・review-2 §5）
function bgA5(r: RoomRT, s: number, seed: number): Layer[] {
  const bg = AREA_ART.A5.bg, st = styleOf('A5'), out: Layer[] = [];
  const line = rgba(P.gindei, 0.36), lineF = rgba(P.gindei, 0.22);
  // L1 遠景: 蔵の大壁と鬼瓦の並ぶ屋根の稜線（ごく淡く）
  {
    const f = 0.2, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 1);
    let px = -20 + R() * 30;
    while (px < sz.w) {
      const w = 60 + R() * 50, top = sz.h * (0.2 + R() * 0.18), base = sz.h * 0.9;
      x.fillStyle = M(bg, P.nibi, 0.32); x.fillRect(px, top, w, base - top);
      x.strokeStyle = lineF; x.lineWidth = 0.6; x.strokeRect(px, top, w, base - top);
      // 屋根（反りのある庇と鬼瓦の小さな丸）
      x.fillStyle = M(bg, P.sumi, 0.2);
      x.beginPath(); x.moveTo(px - 8, top + 2); x.quadraticCurveTo(px + w / 2, top - 6, px + w + 8, top + 2); x.lineTo(px + w + 4, top - 6); x.quadraticCurveTo(px + w / 2, top - 14, px - 4, top - 6); x.closePath(); x.fill();
      x.strokeStyle = line; x.lineWidth = 0.6; x.stroke();
      x.beginPath(); x.arc(px - 4, top - 7, 2.2, 0, Math.PI * 2); x.arc(px + w + 4, top - 7, 2.2, 0, Math.PI * 2); x.stroke();
      // 腰板（下 1/3 の縦板。間隔は不揃い）
      const kz = base - (base - top) * 0.34;
      x.strokeStyle = lineF; x.lineWidth = 0.5; x.beginPath(); x.moveTo(px, kz); x.lineTo(px + w, kz);
      for (let bx = px + 4 + R() * 4; bx < px + w - 2; bx += 5 + R() * 4) { x.moveTo(bx, kz); x.lineTo(bx, base); }
      x.stroke();
      x.fillStyle = M(bg, P.sumi, 0.1); x.fillRect(px, kz, w, base - kz);
      x.strokeStyle = line; x.lineWidth = 0.6;
      // 鉢巻（壁の帯）と小窓（丸窓。矩形の格子にしない）
      x.beginPath(); x.moveTo(px, top + 8); x.lineTo(px + w, top + 8); x.stroke();
      if (R() < 0.7) { x.beginPath(); x.arc(px + w * (0.3 + R() * 0.4), top + 22 + R() * 10, 4, 0, Math.PI * 2); x.stroke(); }
      px += w + 20 + R() * 40;
    }
    out.push({ b, f });
  }
  // L2 遠霞（少なく、低く）
  {
    const f = 0.3, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 2);
    kasumiRow(x, R, sz.w, sz.h * 0.7, K(st.kasumi), 0.32, 10, 8, 0.25, false);
    out.push({ b, f });
  }
  // L3 中景: 蔵の棚（吹抜屋台の斜投影）・唐櫃・几帳・巻いた反物（木口の円で描く）
  {
    const f = 0.5, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 3);
    const DX = 0.8, DY = -0.5, fy = sz.h * 0.86;
    // §2.4-2（Round 3 改訂）: 棚板・唐櫃は檜皮の面にしない（鈍色の面＋銀泥の線描）。反物の木口は朱/藍を鈍色へ寄せて彩度を落とす（ボス・ブロックと競わない）
    const wood = M(bg, mix(P.nibi, P.hiwada, 0.25), 0.4);
    const roll = [M(bg, mix(P.shuBlock, P.nibi, 0.55), 0.3), M(bg, mix(P.aiBlock, P.nibi, 0.55), 0.35), M(bg, P.nibi, 0.5), M(bg, P.kindei, 0.2)];
    // 棘の列（8 タイル以上）がある部屋は唐櫃を置かない（棘の上の逃げ場に見える: review-3 §3 A5_22）
    const spikeRow = r.tiles.some((row) => /\^{8,}/.test(row.join('')));
    const plinth = (X0: number, Y0: number, w: number, dd: number, hgt: number, col: string) => {
      const ox = dd * DX, oy = dd * DY;
      x.fillStyle = col; x.beginPath(); x.moveTo(X0, Y0); x.lineTo(X0 + w, Y0); x.lineTo(X0 + w, Y0 - hgt); x.lineTo(X0, Y0 - hgt); x.closePath(); x.fill(); x.strokeStyle = line; x.lineWidth = 0.5; x.stroke();
      x.fillStyle = M(col, '#000000', 0.06); x.beginPath(); x.moveTo(X0, Y0 - hgt); x.lineTo(X0 + w, Y0 - hgt); x.lineTo(X0 + w + ox, Y0 - hgt + oy); x.lineTo(X0 + ox, Y0 - hgt + oy); x.closePath(); x.fill(); x.stroke(); // 天面は本体より明るくしない
      x.fillStyle = M(col, '#000000', 0.1); x.beginPath(); x.moveTo(X0 + w, Y0); x.lineTo(X0 + w + ox, Y0 + oy); x.lineTo(X0 + w + ox, Y0 - hgt + oy); x.lineTo(X0 + w, Y0 - hgt); x.closePath(); x.fill(); x.stroke();
    };
    let px = 6 + R() * 30;
    while (px < sz.w - 20) {
      const k = R();
      if (k < 0.55) { // 棚（3〜4 段、斜めに奥へ）
        const w = 54 + R() * 30, dd = 14, hgt = 60 + R() * 30, n = 3 + Math.floor(R() * 2);
        x.strokeStyle = line; x.lineWidth = 0.6;
        for (const sx of [px, px + w]) { x.beginPath(); x.moveTo(sx, fy); x.lineTo(sx, fy - hgt); x.lineTo(sx + dd * DX, fy - hgt + dd * DY); x.stroke(); }
        x.beginPath(); x.moveTo(px + w + dd * DX, fy + dd * DY); x.lineTo(px + w + dd * DX, fy - hgt + dd * DY); x.stroke();
        for (let i = 0; i <= n; i++) {
          const yy = fy - hgt * i / n;
          x.beginPath(); x.moveTo(px, yy); x.lineTo(px + w, yy); x.lineTo(px + w + dd * DX, yy + dd * DY); x.lineTo(px + dd * DX, yy + dd * DY); x.closePath(); x.stroke(); // 棚板は平行四辺形の線描だけ
          if (i === n) break;
          // 段の上: 巻いた反物（木口の円を並べる。円なのでブロックの矩形と混ざらない）
          const rr = 3.2 + R() * 0.8;
          for (let cx = px + rr + 2; cx < px + w - rr; cx += rr * 2 + 0.6) {
            if (R() < 0.18) continue;
            const stack = R() < 0.4 ? 2 : 1;
            for (let j = 0; j < stack; j++) {
              const cy = yy - rr - j * rr * 1.7 - 0.5;
              x.fillStyle = roll[Math.floor(R() * roll.length)]; x.beginPath(); x.arc(cx + j * rr, cy, rr, 0, Math.PI * 2); x.fill();
              x.strokeStyle = lineF; x.lineWidth = 0.4; x.stroke(); x.beginPath(); x.arc(cx + j * rr, cy, rr * 0.35, 0, Math.PI * 2); x.stroke();
            }
          }
          x.strokeStyle = line; x.lineWidth = 0.6;
        }
      } else if (k < 0.8 && !spikeRow) { // 唐櫃（脚付きの箱）を 1〜2 段
        const w = 26 + R() * 10;
        plinth(px, fy, w, 10, 12, wood);
        x.strokeStyle = line; x.lineWidth = 0.5; x.beginPath(); for (const lx of [px + 3, px + w - 3]) { x.moveTo(lx, fy); x.lineTo(lx, fy + 3); } x.stroke();
        if (R() < 0.6) plinth(px + 4, fy - 12, w - 8, 9, 10, M(bg, mix(P.nibi, P.hiwada, 0.25), 0.32));
      } else { // 几帳（帳は鈍色と淡い藍。野筋は朱を細く）
        const w = 28 + R() * 10, hgt = 40 + R() * 10;
        x.strokeStyle = line; x.lineWidth = 0.7;
        x.beginPath(); x.moveTo(px, fy); x.lineTo(px, fy - hgt); x.moveTo(px + w, fy); x.lineTo(px + w, fy - hgt); x.moveTo(px - 1, fy - hgt); x.lineTo(px + w + 1, fy - hgt); x.stroke();
        const cols = [M(bg, P.nibi, 0.5), M(bg, P.aiBlock, 0.35), M(bg, P.nibi, 0.4)];
        for (let i = 0; i < 4; i++) {
          const c0 = px + 1 + i * (w - 2) / 4, cw = (w - 2) / 4 - 0.6;
          x.fillStyle = cols[i % 3]; x.beginPath(); x.moveTo(c0, fy - hgt + 1); x.lineTo(c0 + cw, fy - hgt + 1); x.lineTo(c0 + cw + 0.5, fy - 3 - (i % 2)); x.lineTo(c0 - 0.3, fy - 3 - (i % 2)); x.closePath(); x.fill();
          x.strokeStyle = lineF; x.lineWidth = 0.4; x.stroke();
          x.strokeStyle = M(bg, P.shuBlock, 0.4); x.beginPath(); x.moveTo(c0 + cw / 2, fy - hgt + 2); x.lineTo(c0 + cw / 2, fy - 6); x.stroke();
        }
      }
      px += 40 + R() * 60 + (k < 0.55 ? 60 : 20);
    }
    // 床の線（板の継ぎ目は奥へ）
    x.strokeStyle = lineF; x.lineWidth = 0.5; x.beginPath(); x.moveTo(0, fy); x.lineTo(sz.w, fy); for (let xx = 0; xx < sz.w; xx += 26) { x.moveTo(xx, fy); x.lineTo(xx + 10 * DX, fy + 10 * DY); } x.stroke();
    out.push({ b, f });
  }
  // L4 近霞（床際だけ薄く）
  {
    const f = 0.6, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 4);
    kasumiRow(x, R, sz.w, sz.h * 0.9, K(st.kasumi), 0.35, 10, 10, 0.3, false);
    out.push({ b, f });
  }
  return out;
}

// ================================================================ A6 金糸の高楼（金地。楼閣の各階を吹抜屋台で縦に重ね、金雲を大きく）
// 背景の帯は L* 51〜77（地 64 ±13）。朱の柱は細く頭を平らに（尖らせない: §2.4-3）
function bgA6(r: RoomRT, s: number, seed: number): Layer[] {
  const bg = AREA_ART.A6.bg, st = styleOf('A6'), out: Layer[] = [];
  const line = rgba(P.hiwada, 0.42), lineF = rgba(P.hiwada, 0.26);
  const cloud = K(st.kasumi), edge = rgba(P.kindei, 0.9);
  /** 楼閣の一層（屋根＋高欄＋柱）。roofC は群青/白緑を地に寄せた色 */
  const storey = (x: CanvasRenderingContext2D, R: () => number, X: number, Y: number, w: number, h: number, roofC: string, pillar: string, ln: string, detail: number) => {
    // 床と高欄（§2.4-2 Round 3 改訂: 床は檜皮の板の面を塗らず線描、笠木は薄墨寄りの細線。金箔は使わない）
    x.strokeStyle = ln; x.lineWidth = 0.6;
    x.beginPath(); x.moveTo(X - 4, Y - 0.5); x.lineTo(X + w + 4, Y - 0.5); x.stroke();
    x.strokeStyle = lineF; x.lineWidth = 0.5;
    x.beginPath(); x.moveTo(X - 4, Y - 8.5); x.quadraticCurveTo(X + w / 2, Y - 9.3, X + w + 4, Y - 8.5);
    for (let k = X - 4; k <= X + w + 4; k += 6) { x.moveTo(k, Y - 0.5); x.lineTo(k, Y - 8.5); }
    x.stroke();
    // 柱（細い朱、頭は平ら）
    x.fillStyle = pillar;
    for (let k = 0; k <= 3; k++) { const px = X + (w - 2) * k / 3; x.fillRect(px, Y - h, 2, h - 3); }
    // 内部（吹抜屋台: 奥の壁に淡い障子の割付は描かず、御簾は使わない。几帳の影と人の居ない畳）
    if (detail) { x.strokeStyle = lineF; x.lineWidth = 0.4; x.beginPath(); for (let k = X + 8; k < X + w - 4; k += 9) { x.moveTo(k, Y - 3); x.lineTo(k + 5, Y - 7); } x.stroke(); } // 畳の縁の斜線（面は塗らない）
    // 屋根（最終修正: playtest art-1 §1-2。平らな天面の台形は「板の足場」に見えたので、反りの強い入母屋の山形に）:
    // 軒は両端が反り上がって中央が下がる弧、屋根面は軒から棟へ凹んで上がり、棟は短く（20px 以下）両端に鴟尾の反り。上辺に水平な天面を作らない
    const ry = Y - h, ex0 = X - 12, ex1 = X + w + 12, rc = X + w / 2, rl = Math.min(20, w * 0.28), top = ry - 15;
    x.fillStyle = roofC; x.beginPath();
    x.moveTo(ex0, ry - 4); x.quadraticCurveTo(rc, ry + 6, ex1, ry - 4);
    x.quadraticCurveTo(rc + rl * 0.9, ry - 5, rc + rl / 2, top);
    x.quadraticCurveTo(rc, top + 2.5, rc - rl / 2, top);
    x.quadraticCurveTo(rc - rl * 0.9, ry - 5, ex0, ry - 4); x.closePath(); x.fill();
    x.strokeStyle = ln; x.lineWidth = 0.6; x.stroke();
    // 鴟尾（棟の両端の反り）
    x.beginPath(); x.moveTo(rc - rl / 2, top); x.quadraticCurveTo(rc - rl / 2 - 1, top - 3, rc - rl / 2 + 1.5, top - 4.5); x.moveTo(rc + rl / 2, top); x.quadraticCurveTo(rc + rl / 2 + 1, top - 3, rc + rl / 2 - 1.5, top - 4.5); x.stroke();
    // 瓦の筋は縦（軒から棟へ集まる）。横の筋と金箔の棟は引かない（足場の上辺に見えるため: review-3 §3）
    x.beginPath(); for (let k = 1; k < 7; k++) { const t = k / 7, bx = ex0 + (ex1 - ex0) * t, by = ry - 4 + 10 * t * (1 - t) * 2 * 0.5, tx = rc - rl / 2 + rl * t; x.moveTo(bx, by); x.lineTo(tx, top + 1.5); } x.globalAlpha *= 0.5; x.stroke(); x.globalAlpha /= 0.5;
    void R;
  };
  // L1 遠景: 遠い楼閣の群れ（淡く、地に溶ける）
  {
    const f = 0.2, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 1);
    let px = -10 + R() * 40;
    while (px < sz.w) {
      const w = 26 + R() * 16, n = 2 + Math.floor(R() * 3); let y = sz.h * (0.85 + R() * 0.08);
      for (let i = 0; i < n; i++) { const h = 16 + R() * 6; storey(x, R, px, y, w - i * 3, h, M(bg, R() < 0.5 ? P.gunjo : P.byakuroku, 0.25), M(bg, P.shu, 0.2), lineF, 0); y -= h + 10; px += 1.5; }
      px += w + 30 + R() * 60;
    }
    out.push({ b, f });
  }
  // L2 金雲（大きく。縁の金泥線と砂子）
  {
    const f = 0.3, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 2);
    for (const [yy, a, hm] of [[0.2, 0.75, 16], [0.52, 0.8, 20], [0.82, 0.8, 18]] as const) {
      let px = -60 + R() * 40;
      while (px < sz.w + 60) {
        const len = 140 + R() * 220, cy = sz.h * yy + (R() - 0.5) * 20;
        kasumi(x, R, px + len / 2, cy, len, hm + R() * 14, cloud, a, true, edge);
        if (R() < 0.55) kasumi(x, R, px + len * (0.55 + R() * 0.3), cy - 12 - R() * 6, len * (0.4 + R() * 0.2), hm * 0.7 + R() * 6, cloud, a, true, edge);
        px += len + 40 + R() * 120;
      }
    }
    out.push({ b, f });
  }
  // L3 中景: 楼閣（各階を縦に重ねる）と吊り灯籠の影、金雲の切れ間から覗く
  {
    const f = 0.5, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 3);
    let px = 10 + R() * 40;
    // B6（ボス部屋は画面の横が固定）: 楼閣の中景を足場の高さの横に置かない＝中景の楼閣を外し、遠景の楼閣と金雲だけにする（review-3 §3）
    if (r.def.entities.some((e) => e.kind === 'boss')) px = sz.w;
    while (px < sz.w - 30) {
      const w = 54 + R() * 26, n = 2 + Math.floor(R() * 4); let y = sz.h * (0.95 + R() * 0.04);
      const roofC = M(bg, R() < 0.5 ? P.gunjo : P.byakuroku, 0.32); // 地に寄せる（灰色の面が足場の明度に近づかないように）
      for (let i = 0; i < n && y > 40; i++) { const h = 26 + R() * 10; storey(x, R, px + i * 2, y, w - i * 4, h, roofC, M(bg, P.shu, 0.5), line, 1); y -= h + 12; }
      px += w + 60 + R() * 90;
    }
    out.push({ b, f });
  }
  // L4 金雲（中景の足元を切る）
  {
    const f = 0.6, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 4);
    kasumiRow(x, R, sz.w, sz.h * 0.86, cloud, 0.8, 14, 14, 0.5, true, edge);
    out.push({ b, f });
  }
  return out;
}

// ================================================================ A7 白霜の天幕（霜の胡粉の地 L*85・明るい地。背景の帯は L*72〜98）
// 雪＝上縁色（胡粉）なので、背景の雪は「静止した点」か白群寄りの地の帯で描く。枝・幔幕の横木・屋根の上に雪を帯で積まない（§2.4-2・review-3 §5）。
// 幔幕と松は銀泥/鼠の線描＋地に寄せた淡彩。A2 の石垣（横長の石の継ぎ目）の見え方は使わない
function bgA7(r: RoomRT, s: number, seed: number): Layer[] {
  const bg = AREA_ART.A7.bg, st = styleOf('A7'), out: Layer[] = [];
  const line = rgba(st.line, 0.5), lineF = rgba(st.line, 0.3);
  const snowDots = (x: CanvasRenderingContext2D, R: () => number, w: number, h: number, n: number, a: number) => { // 静止した雪の点（またたかない）
    x.fillStyle = rgba('#ffffff', a);
    for (let i = 0; i < n; i++) { const d = 0.6 + R() * 0.7; x.fillRect(R() * w, R() * h, d, d); }
  };
  /** 霜の降りた松: 幹は肥痩の線、樹冠は平たい塊（白緑を地に寄せた色）。霜は塊の中の白い点（塊の上辺に帯で積まない） */
  const pine = (x: CanvasRenderingContext2D, R: () => number, px: number, base: number, hgt: number, crown: string, trunk: string, ln: string) => {
    x.fillStyle = trunk;
    const lean = (R() - 0.5) * 16;
    brush(x, [[px, base], [px + lean * 0.4, base - hgt * 0.5], [px + lean, base - hgt]], (t) => 3.2 * (1 - t) + 0.8);
    for (let k = 0; k < 3 + Math.floor(R() * 2); k++) {
      const yy = base - hgt * (0.45 + k * 0.18), dir = k % 2 ? 1 : -1, len = 14 + R() * 16, bx = px + lean * (0.45 + k * 0.18);
      x.fillStyle = trunk; brush(x, [[bx, yy], [bx + dir * len * 0.5, yy - 3], [bx + dir * len, yy - 1]], (t) => 1.6 * (1 - t) + 0.4);
      // 樹冠（平たい楕円の塊を 2〜3 個。上辺はなめらかにせず小さな凹凸＝雪の帯に見せない）
      x.fillStyle = crown;
      for (let j = 0; j < 3; j++) { const cx = bx + dir * len * (0.4 + j * 0.25), cy = yy - 3 - R() * 2; x.beginPath(); x.ellipse(cx, cy, 7 + R() * 5, 3 + R() * 1.6, (R() - 0.5) * 0.3, 0, Math.PI * 2); x.fill(); }
      x.strokeStyle = ln; x.lineWidth = 0.5;
      for (let j = 0; j < 5; j++) { const cx = bx + dir * len * (0.3 + R() * 0.7), cy = yy - 3 - R() * 3; x.beginPath(); x.moveTo(cx - 2, cy + 1); x.lineTo(cx, cy - 1); x.lineTo(cx + 2, cy + 1); x.stroke(); } // 松葉の線
      x.fillStyle = rgba('#ffffff', 0.7);
      for (let j = 0; j < 6; j++) x.fillRect(bx + dir * len * R(), yy - 5 + R() * 4, 0.9, 0.9); // 霜（点）
    }
  };
  /** 幔幕（とばり）: 支柱の間に張った縦縞の幕。裾は風で波打つ。上端の綱は細い線（帯にしない） */
  const tobari = (x: CanvasRenderingContext2D, R: () => number, X: number, top: number, w: number, h: number, c1: string, c2: string, ln: string, ph: number) => {
    const n = Math.max(3, Math.round(w / 9)), sw = w / n;
    for (let i = 0; i < n; i++) {
      const x0 = X + i * sw, sag = Math.sin(ph + i * 0.7) * 2.5;
      x.fillStyle = i % 2 ? c1 : c2;
      x.beginPath(); x.moveTo(x0, top + Math.sin((i / n) * Math.PI) * 4); x.lineTo(x0 + sw, top + Math.sin(((i + 1) / n) * Math.PI) * 4);
      x.lineTo(x0 + sw + sag, top + h + Math.sin(ph + i) * 2); x.quadraticCurveTo(x0 + sw / 2 + sag, top + h + 3, x0 + sag * 0.6, top + h + Math.sin(ph + i + 1) * 2); x.closePath(); x.fill();
    }
    x.strokeStyle = ln; x.lineWidth = 0.5;
    x.beginPath(); x.moveTo(X - 3, top - 1); x.quadraticCurveTo(X + w / 2, top + 6, X + w + 3, top - 1); x.stroke(); // 綱（垂れた曲線）
    x.beginPath(); for (const px of [X - 2, X + w + 2]) { x.moveTo(px, top - 6); x.lineTo(px, top + h + 8); } x.stroke(); // 支柱
    void R;
  };
  // L1 遠景: 雪原の遠い山並み（白群・銀泥を地に寄せた塊。山頂に雪の帯は置かない）
  {
    const f = 0.2, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 1);
    ridge(x, R, sz.w, sz.h, sz.h * 0.62, 34, 70, M(bg, P.byakugun, 0.35), 0.75, lineF);
    ridge(x, R, sz.w, sz.h, sz.h * 0.74, 22, 50, M(bg, P.gindei, 0.45), 0.85, lineF);
    snowDots(x, R, sz.w, sz.h, Math.round(sz.w * sz.h / 900), 0.55);
    out.push({ b, f });
  }
  // L2 遠霞（胡粉＋白群の霞）
  {
    const f = 0.3, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 2);
    kasumiRow(x, R, sz.w, sz.h * 0.7, K(st.kasumi), 0.55, 12, 12, 0.6, false);
    kasumiRow(x, R, sz.w, sz.h * 0.36, K(st.kasumi), 0.4, 10, 10, 0.4, false);
    out.push({ b, f });
  }
  // L3 中景: 幔幕（吹抜屋台風に、幕の内側を斜め上から）と霜の松・天幕
  {
    const f = 0.5, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 3);
    const gy = sz.h * 0.84;
    let px = 10 + R() * 40;
    const c1 = M(bg, P.ai, 0.22), c2 = M(bg, P.gofun, 0.5), crown = M(bg, P.rokusho, 0.32), trunk = M(bg, P.sumi, 0.3);
    while (px < sz.w) {
      const k = R();
      if (k < 0.45) { const w = 70 + R() * 60, hh = 30 + R() * 18; tobari(x, R, px, gy - hh - 14, w, hh, c1, c2, line, R() * 6); px += w + 30 + R() * 50; }
      else { pine(x, R, px, gy + 4, 60 + R() * 40, crown, trunk, line); px += 50 + R() * 60; }
    }
    snowDots(x, R, sz.w, sz.h, Math.round(sz.w * sz.h / 1400), 0.75);
    out.push({ b, f });
  }
  // L4 近霞（中景の足元を切る）
  {
    const f = 0.6, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 4);
    kasumiRow(x, R, sz.w, sz.h * 0.88, K(st.kasumi), 0.65, 14, 14, 0.5, false);
    out.push({ b, f });
  }
  return out;
}

// ================================================================ A8 綻びの芯（破れた黒紙 L*2。背景の帯は L*≤17）
// 料紙が破れて裏の絹の経緯が覗く。破れ目の縁は紅の「ほつれた毛羽」（鋸歯にしない）。背景の横糸に紅を使わない。
// 横糸（緯）は立てる面の高さ ±12px を避けるため、ワールド固定の層（f=1）に置き、立てる面と危険物の真上を避けて引く（§2.4-2・review-3 §5）
function bgA8(r: RoomRT, s: number, seed: number): Layer[] {
  const bg = AREA_ART.A8.bg, st = styleOf('A8'), out: Layer[] = [];
  const gold = rgba(P.kindei, 0.32), goldF = rgba(P.kindei, 0.2);
  /** 破れ目（裂け目）: 縦長のいびつな穴。内側は絹の地（少し明るい紫）、縁は紅の毛羽（短い曲線の束）と金泥の細線 */
  const tear = (x: CanvasRenderingContext2D, R: () => number, cx: number, cy: number, w: number, h: number, inner: string) => {
    const pts: number[][] = [], n = 18;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = 0.75 + R() * 0.25; pts.push([cx + Math.cos(a) * w / 2 * rr, cy + Math.sin(a) * h / 2 * (0.85 + R() * 0.15)]); }
    x.fillStyle = inner; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= n; i++) { const p = pts[i % n], q = pts[i - 1]; x.quadraticCurveTo(q[0], q[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
    x.closePath(); x.fill();
    // 穴の中: 絹の経緯（縦は長く、横は短く途切れる）
    x.save(); x.clip();
    x.strokeStyle = rgba(P.murasaki, 0.55); x.lineWidth = 0.5;
    x.beginPath(); for (let k = cx - w / 2; k < cx + w / 2; k += 2.2) { x.moveTo(k, cy - h / 2); x.lineTo(k + (R() - 0.5), cy + h / 2); } x.stroke();
    x.strokeStyle = rgba(P.gindei, 0.12);
    x.beginPath(); for (let k = cy - h / 2; k < cy + h / 2; k += 2.6) { const x0 = cx - w / 2 + R() * w * 0.4; x.moveTo(x0, k); x.lineTo(x0 + 4 + R() * 8, k); } x.stroke();
    x.restore();
    // 縁: 紅の毛羽（短い曲線の束が外へほつれる）＋金泥の細い縁
    x.strokeStyle = gold; x.lineWidth = 0.4; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= n; i++) { const p = pts[i % n], q = pts[i - 1]; x.quadraticCurveTo(q[0], q[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); } x.stroke();
    x.lineWidth = 0.45;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = Math.atan2(p[1] - cy, p[0] - cx);
      for (let k = 0; k < 3; k++) {
        const L = 2 + R() * 4, b0 = a + (R() - 0.5) * 0.9, bx = p[0] + (R() - 0.5) * 3, by = p[1] + (R() - 0.5) * 3;
        x.strokeStyle = rgba(P.beni, 0.35 + R() * 0.2);
        x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo(bx + Math.cos(b0 + 0.6) * L * 0.6, by + Math.sin(b0 + 0.6) * L * 0.6, bx + Math.cos(b0) * L, by + Math.sin(b0) * L); x.stroke();
      }
    }
  };
  // L1 遠景: 遠い破れ目と、縦に垂れる経糸（暗い紫・金泥をごく淡く）
  {
    const f = 0.2, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 1);
    x.lineWidth = 0.5;
    for (let px = R() * 8; px < sz.w; px += 5 + R() * 9) { x.strokeStyle = R() < 0.2 ? goldF : rgba(P.murasaki, 0.35); x.beginPath(); x.moveTo(px, 0); x.bezierCurveTo(px + (R() - 0.5) * 6, sz.h * 0.3, px + (R() - 0.5) * 6, sz.h * 0.7, px + (R() - 0.5) * 4, sz.h); x.stroke(); }
    for (let i = 0; i < Math.max(2, sz.w / 160); i++) tear(x, R, R() * sz.w, sz.h * (0.2 + R() * 0.6), 30 + R() * 40, 60 + R() * 80, M(bg, P.koki, 0.35));
    out.push({ b, f });
  }
  // L2 遠霞: 裂け目の暗い紫の霞（ほつれの霞）
  {
    const f = 0.3, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 2);
    kasumiRow(x, R, sz.w, sz.h * 0.66, K(st.kasumi), 0.6, 12, 14, 0.5, false);
    kasumiRow(x, R, sz.w, sz.h * 0.3, K(st.kasumi), 0.45, 10, 10, 0.4, false);
    out.push({ b, f });
  }
  // L3 中景: 大きな破れ目（綻び）と垂れた糸の束
  {
    const f = 0.5, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 3);
    let px = 30 + R() * 60;
    while (px < sz.w) {
      tear(x, R, px, sz.h * (0.3 + R() * 0.4), 40 + R() * 40, 90 + R() * 70, M(bg, P.murasaki, 0.4));
      // 垂れた糸の束（縦。先がほつれる）
      x.lineWidth = 0.6;
      for (let k = 0; k < 5; k++) {
        const tx = px + 40 + R() * 50, L = 40 + R() * 90;
        x.strokeStyle = R() < 0.3 ? gold : rgba(mix(P.murasaki, P.gindei, 0.3), 0.45);
        x.beginPath(); x.moveTo(tx, 0); x.bezierCurveTo(tx + (R() - 0.5) * 10, L * 0.4, tx + (R() - 0.5) * 10, L * 0.8, tx + (R() - 0.5) * 6, L); x.stroke();
      }
      px += 120 + R() * 120;
    }
    out.push({ b, f });
  }
  // 横糸（緯）: ワールド固定（f=1）。立てる面の高さ ±14px・危険物の真上 50px を避けて、部屋の幅いっぱいに数本だけ
  {
    const f = 1, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 7);
    const avoid: [number, number, number, number][] = []; // x0, x1, y0, y1
    for (let ty = 1; ty < r.th; ty++) { // 行ごとに連なりへまとめる（判定の回数を減らす）
      let s0 = -1, h0 = -1;
      for (let tx = 0; tx <= r.tw; tx++) {
        const c = tx < r.tw ? r.tiles[ty][tx] : '.', up = tx < r.tw ? r.tiles[ty - 1][tx] : '#';
        const st = '#hxI=rb'.includes(c) && !'#hxI'.includes(up), hz = c === '^' || c === '~';
        if (st && s0 < 0) s0 = tx; if (!st && s0 >= 0) { avoid.push([s0 * TILE - 48, tx * TILE + 48, ty * TILE - 14, ty * TILE + 14]); s0 = -1; }
        if (hz && h0 < 0) h0 = tx; if (!hz && h0 >= 0) { avoid.push([h0 * TILE - 8, tx * TILE + 8, ty * TILE - 52, ty * TILE + TILE]); h0 = -1; }
      }
    }
    const free = (x0: number, x1: number, y: number) => !avoid.some((a) => x1 > a[0] && x0 < a[1] && y > a[2] && y < a[3]);
    for (let yy = 20 + R() * 30; yy < sz.h; yy += 34 + R() * 40) {
      x.strokeStyle = R() < 0.35 ? goldF : rgba(mix(P.murasaki, P.gindei, 0.25), 0.4); x.lineWidth = 0.5;
      let px = -R() * 40;
      while (px < sz.w) {
        const L = 30 + R() * 90, y2 = yy + (R() - 0.5) * 3;
        if (free(px, px + L, yy) && free(px, px + L, y2)) { x.beginPath(); x.moveTo(px, yy); x.quadraticCurveTo(px + L / 2, (yy + y2) / 2 + 1.5, px + L, y2); x.stroke(); }
        px += L + 10 + R() * 40;
      }
    }
    out.push({ b, f });
  }
  // L4 近霞
  {
    const f = 0.6, sz = layerSize(r, f), b = bake(sz.w, sz.h, s), x = b.x, R = rng(seed ^ 4);
    kasumiRow(x, R, sz.w, sz.h * 0.9, K(st.kasumi), 0.6, 14, 14, 0.5, false);
    out.push({ b, f });
  }
  return out;
}
