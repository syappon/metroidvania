// 地形の焼き込み（§4.2）: 部屋入場時に静的タイルを部屋サイズのオフスクリーン 1 枚へ。料紙の地のパターン（§4.1）
import { TILE } from '../constants';
import type { RoomRT } from '../world';
import { AREA_ART, Baked, P, bake, brush, hashStr, mix, noise1, rgba, rng } from './core';

// ---------------------------------------------------------------- 料紙（128×128 の繰り返し。エリアごとに 1 枚）
const paperCache = new Map<string, { pat: CanvasPattern; s: number }>();
export function paperPattern(ctx: CanvasRenderingContext2D, area: string, s: number, silk = false): CanvasPattern {
  const key = area + ':' + s;
  const hit = paperCache.get(key);
  if (hit) return hit.pat;
  const A = AREA_ART[area], N = 128;
  const b = bake(N, N, s), x = b.x, R = rng(hashStr('paper' + area));
  x.fillStyle = A.bg; x.fillRect(0, 0, N, N);
  // 漉きむら
  for (let i = 0; i < 11; i++) {
    const r = 10 + R() * 20, px = R() * N, py = R() * N;
    x.fillStyle = rgba(R() < 0.5 ? '#ffffff' : '#7a6440', 0.03 + R() * 0.02);
    for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) { x.beginPath(); x.arc(px + ox, py + oy, r, 0, Math.PI * 2); x.fill(); }
  }
  // 繊維（長さ 3〜10px の緩い曲線）
  x.lineWidth = 0.5;
  for (let i = 0; i < 260; i++) {
    const px = R() * N, py = R() * N, len = 3 + R() * 7, a = R() * Math.PI, bend = (R() - 0.5) * 3;
    x.strokeStyle = rgba(R() < 0.55 ? '#fffaf0' : '#6a5030', 0.05 + R() * 0.04);
    for (const [ox, oy] of [[0, 0], [px > N - 10 ? -N : 0, py > N - 10 ? -N : 0]]) {
      x.beginPath(); x.moveTo(px + ox, py + oy);
      x.quadraticCurveTo(px + ox + Math.cos(a) * len / 2 - Math.sin(a) * bend, py + oy + Math.sin(a) * len / 2 + Math.cos(a) * bend, px + ox + Math.cos(a) * len, py + oy + Math.sin(a) * len);
      x.stroke();
    }
  }
  if (silk) {
    x.fillStyle = rgba('#000000', 0.035);
    for (let k = 0; k < N; k += 1) { x.fillRect(k, 0, 0.3, N); x.fillRect(0, k, N, 0.3); }
  }
  const pat = ctx.createPattern(b.c, 'repeat')!;
  pat.setTransform(new DOMMatrix([1 / s, 0, 0, 1 / s, 0, 0]));
  paperCache.set(key, { pat, s });
  return pat;
}

// ---------------------------------------------------------------- 地形タイルの変種（16×16 を実解像度で 4 種）
interface TileSet { body: Baked[]; deep: Baked[]; s: number }
const tileSets = new Map<string, TileSet>();
function tileSet(area: string, s: number): TileSet {
  const key = area + ':' + s; const hit = tileSets.get(key); if (hit) return hit;
  const A = AREA_ART[area];
  const mk = (base: string, seed: number, deep: boolean) => {
    const b = bake(TILE, TILE, s), x = b.x, R = rng(seed);
    x.fillStyle = base; x.fillRect(0, 0, TILE, TILE);
    // 岩絵具の粒子: 胴色の ±8% 明度の点 25〜35 個
    const n = 25 + Math.floor(R() * 10);
    for (let i = 0; i < n; i++) {
      x.globalAlpha = 0.15 + R() * 0.15;
      x.fillStyle = R() < 0.5 ? mix(base, '#ffffff', 0.08 + R() * 0.06) : mix(base, '#000000', 0.08 + R() * 0.06);
      const r = 0.35 + R() * 0.35;
      x.fillRect(R() * TILE, R() * TILE, r, r);
    }
    x.globalAlpha = 1;
    if (deep) { // 皴: 薄墨の短い斜線 2〜3 本
      x.strokeStyle = rgba(P.usuzumi, 0.3); x.lineWidth = 0.5;
      const m = 2 + Math.floor(R() * 2);
      for (let i = 0; i < m; i++) {
        const px = 2 + R() * 10, py = 2 + R() * 10, l = 3 + R() * 3;
        x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + l * 0.6, py + l * 0.2, px + l, py + l * 0.7); x.stroke();
      }
    }
    return b;
  };
  const ts: TileSet = { body: [], deep: [], s };
  for (let i = 0; i < 4; i++) { ts.body.push(mk(A.body, 101 + i * 7, false)); ts.deep.push(mk(A.deep, 301 + i * 13, true)); }
  tileSets.set(key, ts);
  return ts;
}

// ---------------------------------------------------------------- 部屋の焼き込み
export interface RoomArt {
  room: RoomRT; key: string; s: number; terrain: Baked;
  water: { x: number; y: number; w: number; h: number; surf: boolean }[];
  bakeMs: number;
}
const SOLID = '#hxI';
const isSolidC = (c: string) => SOLID.includes(c);

export function roomKey(r: RoomRT, broken: number, s: number) { return r.def.id + ':' + broken + ':' + s; }

export function bakeRoom(r: RoomRT, s: number, key: string): RoomArt {
  const t0 = performance.now();
  const area = r.def.area, A = AREA_ART[area] ?? AREA_ART.A1;
  const W = r.pw, H = r.ph, tw = r.tw, th = r.th;
  const tb = bake(W, H, s), x = tb.x;
  const ts = tileSet(AREA_ART[area] ? area : 'A1', s);
  const seed = hashStr(r.def.id);
  const T = (tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= tw || ty >= th ? '#' : r.tiles[ty][tx]);
  const solid = (tx: number, ty: number) => isSolidC(T(tx, ty));
  const inR = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < tw && ty < th;

  // 表面からの距離（4 近傍 BFS。部屋の外は固体）
  const dist = new Int16Array(tw * th).fill(99);
  const q: number[] = [];
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) if (!solid(tx, ty)) { dist[ty * tw + tx] = 0; q.push(ty * tw + tx); }
  for (let qi = 0; qi < q.length; qi++) {
    const k = q[qi], tx = k % tw, ty = (k - tx) / tw, d = dist[k] + 1;
    for (const [nx, ny] of [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]) {
      if (!inR(nx, ny)) continue; const nk = ny * tw + nx;
      if (dist[nk] > d) { dist[nk] = d; q.push(nk); }
    }
  }

  // 1) 胴の平塗り（変種）
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    const c = r.tiles[ty][tx]; if (c !== '#' && c !== 'h' && c !== 'x') continue;
    const v = (Math.imul(tx * 73856093 ^ ty * 19349663, 1) >>> 0) % 4;
    const deep = dist[ty * tw + tx] >= 3;
    const src = (deep ? ts.deep : ts.body)[v];
    x.drawImage(src.c, tx * TILE, ty * TILE, TILE, TILE);
  }
  // 深部との境に薄い隈（段の重なりを示す）
  x.fillStyle = rgba(A.deep, 0.5);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (dist[ty * tw + tx] !== 2) continue;
    for (const [nx, ny, rx, ry, rw, rh] of [[tx, ty + 1, 0, 13, 16, 3], [tx, ty - 1, 0, 0, 16, 3], [tx + 1, ty, 13, 0, 3, 16], [tx - 1, ty, 0, 0, 3, 16]]) {
      if (inR(nx, ny) && dist[ny * tw + nx] >= 3) x.fillRect(tx * TILE + rx, ty * TILE + ry, rw, rh);
    }
  }

  // 2) つるつる壁 I: 黒漆＋銀泥の縦縞＋蒔絵の金粒
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (r.tiles[ty][tx] !== 'I') continue;
    const X = tx * TILE, Y = ty * TILE, R = rng(seed ^ (tx * 131 + ty * 977));
    x.fillStyle = P.sumi; x.fillRect(X, Y, TILE, TILE);
    x.fillStyle = rgba(P.gindei, 0.55); x.fillRect(X + 3.2, Y, 0.8, TILE); x.fillStyle = rgba(P.gindei, 0.3); x.fillRect(X + 10.5, Y, 0.6, TILE);
    x.fillStyle = rgba(P.kinpaku, 0.75);
    for (let i = 0, n = 1 + Math.floor(R() * 2); i < n; i++) x.fillRect(X + 1 + R() * 14, Y + 1 + R() * 14, 0.7, 0.7);
  }

  // 3) 脆床 x: 金泥のひび（截金のような折れ線）
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (r.tiles[ty][tx] !== 'x') continue;
    const X = tx * TILE, Y = ty * TILE, R = rng(seed ^ (tx * 911 + ty * 37));
    x.strokeStyle = P.sumi; x.lineWidth = 0.6; x.globalAlpha = 0.5; x.strokeRect(X + 0.8, Y + 0.8, TILE - 1.6, TILE - 1.6); x.globalAlpha = 1;
    const cracks = 3 + Math.floor(R() * 2);
    for (let i = 0; i < cracks; i++) {
      let px = X + 2 + R() * 12, py = Y + (i % 2 ? 0.5 : 2 + R() * 4);
      const pts: number[][] = [[px, py]];
      for (let k = 0; k < 3; k++) { px = Math.max(X + 1, Math.min(X + 15, px + (R() - 0.5) * 8)); py = Math.min(Y + 15.5, py + 2 + R() * 4.5); pts.push([px, py]); }
      x.strokeStyle = P.sumi; x.lineWidth = 1.3; x.beginPath(); pts.forEach((p, j) => (j ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke();
      x.strokeStyle = P.kinpaku; x.lineWidth = 0.7; x.stroke();
    }
  }
  // 4) 隠し壁 h: 薄墨 0.5px の短いひびを 1 本（よく見れば分かる）
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (r.tiles[ty][tx] !== 'h') continue;
    const X = tx * TILE, Y = ty * TILE;
    x.strokeStyle = rgba(P.usuzumi, 0.7); x.lineWidth = 0.5;
    x.beginPath(); x.moveTo(X + 5, Y + 4); x.lineTo(X + 7.5, Y + 8); x.lineTo(X + 6, Y + 11.5); x.stroke();
  }

  // 5) 上縁: 立てる面に緑青の帯 3px
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (!solid(tx, ty) || !inR(tx, ty) || solid(tx, ty - 1) || !inR(tx, ty - 1)) continue;
    x.fillStyle = A.top; x.fillRect(tx * TILE, ty * TILE, TILE, 3);
    x.fillStyle = rgba(mix(A.top, '#000000', 0.3), 0.6); x.fillRect(tx * TILE, ty * TILE + 2.4, TILE, 0.6);
  }

  // 6) 墨の外縁（空気に接する辺のみ。肥痩あり・凸角で太く溜める）
  inkOutline(x, r, solid, inR, seed);

  // 7) 草の葉先（上縁から 2〜3px 跳ねる）
  x.fillStyle = A.top;
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (!solid(tx, ty) || !inR(tx, ty) || solid(tx, ty - 1) || !inR(tx, ty - 1)) continue;
    if (r.tiles[ty][tx] === 'I') continue;
    const R = rng(seed ^ (tx * 7919 + ty * 104729));
    const n = 2 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const bx = tx * TILE + 1 + R() * 14, hgt = 2 + R() * 1.5, lean = (R() - 0.4) * 2.2;
      brush(x, [[bx, ty * TILE + 1.2], [bx + lean * 0.5, ty * TILE - hgt * 0.5], [bx + lean, ty * TILE - hgt]], (t) => 1.1 * (1 - t) + 0.1);
    }
  }

  // 8) 足場 =: 檜皮の薄板（厚さ 5px、上下に墨 1px、木口に金泥の金具。下に影を描かない）
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (r.tiles[ty][tx] !== '=') continue;
    const X = tx * TILE, Y = ty * TILE;
    const L = T(tx - 1, ty) !== '=', Rr = T(tx + 1, ty) !== '=';
    const x0 = X + (L ? 0.5 : 0), x1 = X + TILE - (Rr ? 0.5 : 0);
    x.fillStyle = P.hiwada; x.fillRect(x0, Y, x1 - x0, 5);
    x.fillStyle = A.top; x.fillRect(x0, Y, x1 - x0, 1.6);
    x.strokeStyle = rgba(P.sumi, 0.35); x.lineWidth = 0.4;
    x.beginPath(); x.moveTo(x0, Y + 3.2); x.lineTo(x1, Y + 3.4); x.stroke();
    x.fillStyle = P.sumi; x.fillRect(x0, Y, x1 - x0, 0.9); x.fillRect(x0, Y + 4.2, x1 - x0, 0.9);
    if (L) { x.fillRect(x0 - 0.5, Y, 1, 5); x.fillStyle = P.kindei; x.fillRect(x0 + 0.7, Y + 1.2, 2.2, 2.6); x.strokeStyle = P.sumi; x.lineWidth = 0.4; x.strokeRect(x0 + 0.7, Y + 1.2, 2.2, 2.6); }
    if (Rr) { x.fillStyle = P.sumi; x.fillRect(x1 - 0.5, Y, 1, 5); x.fillStyle = P.kindei; x.fillRect(x1 - 2.9, Y + 1.2, 2.2, 2.6); x.strokeStyle = P.sumi; x.lineWidth = 0.4; x.strokeRect(x1 - 2.9, Y + 1.2, 2.2, 2.6); }
  }

  // 9) 棘 ^: 朱の鋸歯（底辺 4px・高さ 7px）、墨 1px の輪郭、刃先片側に胡粉、根元に墨の帯 1.5px
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (r.tiles[ty][tx] !== '^') continue;
    let rot = 0; // 0: 上向き（床）
    if (!solid(tx, ty + 1)) { if (solid(tx, ty - 1)) rot = Math.PI; else if (solid(tx - 1, ty)) rot = Math.PI / 2; else if (solid(tx + 1, ty)) rot = -Math.PI / 2; }
    x.save(); x.translate(tx * TILE + 8, ty * TILE + 8); x.rotate(rot);
    x.beginPath();
    x.moveTo(-8, 8);
    for (let k = 0; k < 4; k++) { x.lineTo(-8 + k * 4 + 2, 1); x.lineTo(-8 + k * 4 + 4, 8); }
    x.closePath();
    x.fillStyle = P.shu; x.fill();
    x.strokeStyle = P.sumi; x.lineWidth = 1; x.lineJoin = 'miter'; x.stroke(); x.lineJoin = 'round';
    x.strokeStyle = P.gofun; x.lineWidth = 0.5;
    for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(-8 + k * 4 + 2, 1.9); x.lineTo(-8 + k * 4 + 1.0, 5); x.stroke(); }
    x.fillStyle = P.sumi; x.fillRect(-8, 6.5, 16, 1.5);
    x.restore();
  }

  // 水（毎フレーム描く）
  const water: RoomArt['water'] = [];
  for (let ty = 0; ty < th; ty++) {
    let run = -1;
    for (let tx = 0; tx <= tw; tx++) {
      const w = tx < tw && r.tiles[ty][tx] === '~';
      if (w && run < 0) run = tx;
      if (!w && run >= 0) {
        const surf = ty === 0 || r.tiles[ty - 1][run] !== '~';
        water.push({ x: run * TILE, y: ty * TILE, w: (tx - run) * TILE, h: TILE, surf });
        run = -1;
      }
    }
  }
  return { room: r, key, s, terrain: tb, water, bakeMs: performance.now() - t0 };
}

/** 固体と空気の境界の辺を連結して輪郭線にし、肥痩のある塗りで描く */
function inkOutline(x: CanvasRenderingContext2D, r: RoomRT, solid: (tx: number, ty: number) => boolean, inR: (tx: number, ty: number) => boolean, seed: number) {
  const tw = r.tw, th = r.th, VW = tw + 1;
  // 有向辺（固体を右手に見て時計回り）: 始点 → 終点（格子点）
  const out = new Map<number, number[]>(); // 始点 → 終点の配列
  const add = (ax: number, ay: number, bx: number, by: number) => { const k = ay * VW + ax; const v = out.get(k); const e = by * VW + bx; if (v) v.push(e); else out.set(k, [e]); };
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (!solid(tx, ty)) continue;
    const air = (nx: number, ny: number) => inR(nx, ny) && !solid(nx, ny);
    if (air(tx, ty - 1)) add(tx, ty, tx + 1, ty);
    if (air(tx + 1, ty)) add(tx + 1, ty, tx + 1, ty + 1);
    if (air(tx, ty + 1)) add(tx + 1, ty + 1, tx, ty + 1);
    if (air(tx - 1, ty)) add(tx, ty + 1, tx, ty);
  }
  const chains: number[][] = [];
  const take = (k: number, prevDir: number): number | null => {
    const v = out.get(k); if (!v || !v.length) return null;
    if (v.length === 1 || prevDir < 0) return v.pop()!;
    // 分岐（対角の接点）では右へ曲がる側を選ぶ
    const kx = k % VW, ky = (k - kx) / VW;
    let best = 0, bestScore = -9;
    v.forEach((e, i) => {
      const ex = e % VW, ey = (e - ex) / VW; const d = dirOf(ex - kx, ey - ky);
      const turn = (d - prevDir + 4) % 4; const score = turn === 1 ? 3 : turn === 0 ? 2 : turn === 3 ? 1 : 0;
      if (score > bestScore) { bestScore = score; best = i; }
    });
    return v.splice(best, 1)[0];
  };
  for (const [k0, v0] of out) {
    while (v0.length) {
      const chain = [k0]; let k = k0, prev = -1;
      for (let guard = 0; guard < 100000; guard++) {
        const e = take(k, prev); if (e === null) break;
        const kx = k % VW, ky = (k - kx) / VW, ex = e % VW, ey = (e - ex) / VW;
        prev = dirOf(ex - kx, ey - ky);
        chain.push(e); k = e;
        if (e === k0) break;
      }
      chains.push(chain);
    }
  }
  x.fillStyle = '#1e1a17';
  for (const ch of chains) {
    if (ch.length < 2) continue;
    const closed = ch[0] === ch[ch.length - 1];
    // 頂点だけ残す（直線上の点を間引き）
    const V: number[][] = ch.map((k) => { const kx = k % VW; return [kx * TILE, ((k - kx) / VW) * TILE]; });
    if (closed) V.pop(); // 閉路は重複した終点を落として巡回で扱う
    const corners: { p: number[]; convex: boolean }[] = [];
    const n = V.length;
    for (let i = 0; i < n; i++) {
      const a = V[(i - 1 + n) % n], b = V[i], c = V[(i + 1) % n];
      if (!closed && (i === 0 || i === n - 1)) { corners.push({ p: b, convex: false }); continue; }
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (cr !== 0) corners.push({ p: b, convex: cr > 0 });
    }
    if (corners.length < 2) continue;
    // 角を小さく丸めながら 1px 間隔の点列に
    const pts: number[][] = []; const cv: number[] = [];
    const m = corners.length, loop = closed ? m : m - 1;
    for (let i = 0; i < loop; i++) {
      const A0 = corners[i], B0 = corners[(i + 1) % m];
      const dx = B0.p[0] - A0.p[0], dy = B0.p[1] - A0.p[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const ra = closed || i > 0 ? 1.6 : 0, rb = closed || i < loop - 1 ? 1.6 : 0;
      for (let s = ra; s <= len - rb; s += 1) {
        pts.push([A0.p[0] + ux * s, A0.p[1] + uy * s]);
        const dc = Math.min(s, len - s);
        cv.push(dc < 4 ? ((s < len / 2 ? A0.convex : B0.convex) ? 1 - dc / 4 : 0) : 0);
      }
      if (closed || i < loop - 1) {
        const C = B0, N0 = corners[(i + 2) % m];
        const ex = N0.p[0] - C.p[0], ey = N0.p[1] - C.p[1], el = Math.hypot(ex, ey);
        const p0 = [C.p[0] - ux * rb, C.p[1] - uy * rb], p2 = [C.p[0] + ex / el * 1.6, C.p[1] + ey / el * 1.6];
        for (let t = 0.25; t < 1; t += 0.25) { const u = 1 - t; pts.push([u * u * p0[0] + 2 * u * t * C.p[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * C.p[1] + t * t * p2[1]]); cv.push(C.convex ? 1 : 0); }
      }
    }
    if (closed && pts.length) { pts.push(pts[0]); cv.push(cv[0]); }
    const base = (seed & 1023) * 0.37;
    brush(x, pts, (_t, i) => {
      const p = pts[i]; const nz = noise1((p[0] + p[1]) / 22 + base, seed);
      return Math.max(1.0, Math.min(2.0, 1.3 + (nz - 0.5) * 0.7 + cv[i] * 0.55));
    });
  }
}
function dirOf(dx: number, dy: number) { return dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3; }

/** ほつれ水: 蘇芳 α0.55＋底へ濃く、水面に朱の解け糸の波線 2 本 */
export function drawWater(ctx: CanvasRenderingContext2D, ra: RoomArt, time: number, vx0: number, vx1: number) {
  for (const w of ra.water) {
    if (w.x > vx1 || w.x + w.w < vx0) continue;
    ctx.fillStyle = rgba(P.suou, 0.55); ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.fillStyle = rgba(P.suou, 0.35); ctx.fillRect(w.x, w.y + (w.surf ? 8 : 0), w.w, w.surf ? 8 : 16);
    if (!w.surf) continue;
    ctx.lineWidth = 0.8; ctx.strokeStyle = P.shu;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      const yy = w.y + 1.5 + k * 3.2, ph = time * (1.2 + k * 0.5) + k * 2;
      for (let xx = 0; xx <= w.w; xx += 2) {
        const y = yy + Math.sin((w.x + xx) * 0.28 + ph) * 1.1;
        if (xx === 0) ctx.moveTo(w.x + xx, y); else ctx.lineTo(w.x + xx, y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(w.x, w.y + 0.3); ctx.lineTo(w.x + w.w, w.y + 0.3); ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1;
  }
}
