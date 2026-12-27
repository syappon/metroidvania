// 地形の焼き込み（§4.2）: 部屋入場時に静的タイルを部屋サイズのオフスクリーン 1 枚へ。料紙の地のパターン（§4.1）
import { TILE, VIEW_H, VIEW_W } from '../constants';
import type { RoomRT } from '../world';
import { AREA_ART, Baked, P, atL, bake, brush, harai, hashStr, mix, noise1, rgba, rng, shiftL, styleOf } from './core';

// ---------------------------------------------------------------- 料紙（128×128 の繰り返し。エリアごとに 1 枚）
const paperCache = new Map<string, { pat: CanvasPattern; s: number }>();
export function paperPattern(ctx: CanvasRenderingContext2D, area: string, s: number, silk = false, bgOver?: string): CanvasPattern {
  // bgOver（ST-1 §12.2 の空の時刻）: 地の色だけ替えた料紙（漉きむら・繊維は同じ種）。無ければ変更前と同じ
  const key = area + ':' + s + (bgOver ? ':' + bgOver : '');
  const hit = paperCache.get(key);
  if (hit) return hit.pat;
  const A = AREA_ART[area], N = 128;
  const b = bake(N, N, s), x = b.x, R = rng(hashStr('paper' + area));
  x.fillStyle = bgOver ?? A.bg; x.fillRect(0, 0, N, N);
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
    x.fillStyle = area === 'A8' ? rgba('#8a66a8', 0.05) : rgba('#000000', 0.035); // A8 は黒紙の裏に透ける絹の経緯（紫の糸目、ごく淡く）
    for (let k = 0; k < N; k += 1) { x.fillRect(k, 0, 0.3, N); x.fillRect(0, k, N, 0.3); }
  }
  const pat = ctx.createPattern(b.c, 'repeat')!;
  pat.setTransform(new DOMMatrix([1 / s, 0, 0, 1 / s, 0, 0]));
  paperCache.set(key, { pat, s });
  return pat;
}

// ---------------------------------------------------------------- 岩絵具のテクスチャ（§4.2-4: 明暗 2 色の粒＋下地のむら）。層の色ごとに 128×128
const grainTex = new Map<string, Baked>();
function grainTexture(base: string, seed: number, s: number, tl: string = P.odo, td: string = P.hiwada, amp = 10): Baked {
  const key = base + ':' + seed + ':' + s + tl + td + amp; const hit = grainTex.get(key); if (hit) return hit;
  const N = 128, b = bake(N, N, s), x = b.x, R = rng(seed);
  const lt = shiftL(base, amp, tl, 0.3), dk = shiftL(base, -amp, td, 0.3);
  x.fillStyle = base; x.fillRect(0, 0, N, N);
  const wrap = (px: number, py: number, r: number, f: (X: number, Y: number) => void) => {
    const xs = [0], ys = [0];
    if (px < r) xs.push(N); else if (px > N - r) xs.push(-N);
    if (py < r) ys.push(N); else if (py > N - r) ys.push(-N);
    for (const ox of xs) for (const oy of ys) f(px + ox, py + oy);
  };
  // 下地のむら（岩絵具の塗りむら。大きな斑はごく淡く）
  for (let i = 0; i < 60; i++) {
    const px = R() * N, py = R() * N, r = 4 + R() * 7;
    x.globalAlpha = 0.06 + R() * 0.07; x.fillStyle = R() < 0.5 ? lt : dk;
    wrap(px, py, r, (X, Y) => { x.beginPath(); x.ellipse(X, Y, r, r * (0.5 + R() * 0.4), R() * 3, 0, Math.PI * 2); x.fill(); });
  }
  // 中くらいの斑（r 1〜2px）
  for (let i = 0; i < 1050; i++) {
    const px = R() * N, py = R() * N, r = 0.9 + R() * 1.1;
    x.globalAlpha = 0.32 + R() * 0.14; x.fillStyle = R() < 0.5 ? lt : dk;
    wrap(px, py, r, (X, Y) => { x.beginPath(); x.ellipse(X, Y, r, r * (0.55 + R() * 0.4), R() * 3, 0, Math.PI * 2); x.fill(); });
  }
  // 岩絵具の細かな結晶（粒より小さく淡い砂目。面のざらつき）
  for (let i = 0; i < 8000; i++) {
    const px = R() * N, py = R() * N, d = 0.45 + R() * 0.5;
    x.globalAlpha = 0.34 + R() * 0.14; x.fillStyle = R() < 0.5 ? lt : dk;
    x.fillRect(px, py, d, d * (0.6 + R() * 0.4));
  }
  // 粒: 16×16 あたり 25〜35 個、0.7〜1.2px、α0.35〜0.6
  const n = Math.round((N * N) / 256 * (32 + R() * 3));
  for (let i = 0; i < n; i++) {
    const px = R() * N, py = R() * N, d = 1.0 + R() * 0.2;
    x.globalAlpha = 0.5 + R() * 0.1; x.fillStyle = R() < 0.5 ? lt : dk;
    wrap(px, py, d, (X, Y) => { x.beginPath(); x.ellipse(X, Y, d / 2, d * (0.35 + R() * 0.15), R() * 3, 0, Math.PI * 2); x.fill(); });
  }
  x.globalAlpha = 1;
  grainTex.set(key, b);
  return b;
}
function grainPattern(ctx: CanvasRenderingContext2D, base: string, seed: number, s: number, area = 'A1'): CanvasPattern {
  const st = styleOf(area);
  // A3 の焼けた土は粒の明暗をやや強く（L* std ≥ 2.5）
  const pat = ctx.createPattern(grainTexture(base, seed, s, st.lt, st.dk, area === 'A3' ? 12 : area === 'A4' ? 11 : 10).c, 'repeat')!;
  pat.setTransform(new DOMMatrix([1 / s, 0, 0, 1 / s, 0, 0]));
  return pat;
}

// ---------------------------------------------------------------- 距離場と等値線（層線: 外縁を内側へオフセットした曲線）
const CELL = 4, PAD = 32;
/** 1 次元の二乗距離変換（Felzenszwalb） */
function edt1(f: Float32Array, n: number, d: Float32Array, v: Int32Array, z: Float32Array) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let sx = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (sx <= z[k]) { k--; sx = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = sx; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
}
/** 空気からの距離（論理 px）。グリッドは CELL px、周囲 PAD px（部屋の外は固体） */
function distField(gw: number, gh: number, solid: (i: number, j: number) => boolean): Float32Array {
  const INF = 1e10, D = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) D[j * gw + i] = solid(i, j) ? INF : 0;
  const n = Math.max(gw, gh), f = new Float32Array(n), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  for (let i = 0; i < gw; i++) { for (let j = 0; j < gh; j++) f[j] = D[j * gw + i]; edt1(f, gh, d, v, z); for (let j = 0; j < gh; j++) D[j * gw + i] = d[j]; }
  for (let j = 0; j < gh; j++) { for (let i = 0; i < gw; i++) f[i] = D[j * gw + i]; edt1(f, gw, d, v, z); for (let i = 0; i < gw; i++) D[j * gw + i] = d[i]; }
  for (let k = 0; k < D.length; k++) D[k] = D[k] > 0 ? Math.sqrt(D[k]) * CELL - CELL / 2 : 0;
  return D;
}
/** 箱ぼかし（横・縦を 2 回ずつ＝ほぼガウス）。端は端の値を延長 */
function blur(src: Float32Array, gw: number, gh: number, r: number): Float32Array {
  const a = Float32Array.from(src), b = new Float32Array(src.length), inv = 1 / (2 * r + 1);
  const row = (from: Float32Array, to: Float32Array) => {
    for (let j = 0; j < gh; j++) {
      const o = j * gw; let acc = from[o] * (r + 1);
      for (let l = 1; l <= r; l++) acc += from[o + Math.min(gw - 1, l)];
      for (let i = 0; i < gw; i++) { to[o + i] = acc * inv; acc += from[o + Math.min(gw - 1, i + r + 1)] - from[o + Math.max(0, i - r)]; }
    }
  };
  const col = (from: Float32Array, to: Float32Array) => {
    for (let i = 0; i < gw; i++) {
      let acc = from[i] * (r + 1);
      for (let l = 1; l <= r; l++) acc += from[Math.min(gh - 1, l) * gw + i];
      for (let j = 0; j < gh; j++) { to[j * gw + i] = acc * inv; acc += from[Math.min(gh - 1, j + r + 1) * gw + i] - from[Math.max(0, j - r) * gw + i]; }
    }
  };
  for (let k = 0; k < 2; k++) { row(a, b); col(b, a); }
  return a;
}
/** 粗い格子（8px）で求めたノイズを双一次補間してセルに配る */
function noiseGrid(gw: number, gh: number, scale: number, amp: number, base: number, seed: number): Float32Array {
  const st = 2, cw = Math.ceil(gw / st) + 2, ch = Math.ceil(gh / st) + 2, c = new Float32Array(cw * ch);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) c[j * cw + i] = noise2((i * st * CELL - PAD) / scale, (j * st * CELL - PAD) / scale, seed);
  const out = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) {
    const fj = j / st, j0 = Math.floor(fj), v = fj - j0;
    for (let i = 0; i < gw; i++) {
      const fi = i / st, i0 = Math.floor(fi), u = fi - i0, k = j0 * cw + i0;
      out[j * gw + i] = base + amp * ((c[k] * (1 - u) + c[k + 1] * u) * (1 - v) + (c[k + cw] * (1 - u) + c[k + cw + 1] * u) * v);
    }
  }
  return out;
}
/** 2 次元の値ノイズ -1..1（部屋 ID から決まる） */
function noise2(x: number, y: number, seed: number) { return (noise1(x + noise1(y * 0.7, seed ^ 0x55) * 3.1, seed) + noise1(y + noise1(x * 0.6, seed ^ 0x99) * 2.7, seed ^ 0x1234)) - 1; }

const MS: number[][] = [[], [3, 0], [0, 1], [3, 1], [1, 2], [], [0, 2], [3, 2], [2, 3], [0, 2], [], [1, 2], [1, 3], [0, 1], [3, 0], []];
/** 等値線（f ≥ 0 が内側）。グリッド外周は外側扱いで、すべて閉じたループになる。返す座標は論理 px */
function contours(f: Float32Array, gw: number, gh: number): number[][][] {
  const val = (i: number, j: number) => (i <= 0 || j <= 0 || i >= gw - 1 || j >= gh - 1 ? -1 : f[j * gw + i]);
  const NE = gw * gh * 2, px = new Float32Array(NE), py = new Float32Array(NE), adj = new Int32Array(NE * 2).fill(-1);
  const used: number[] = [];
  const edgePt = (id: number, i: number, j: number, vert: boolean) => {
    if (adj[id * 2] !== -1) return;
    const a = val(i, j), b = vert ? val(i, j + 1) : val(i + 1, j), t = a / (a - b);
    px[id] = (i + (vert ? 0 : t)) * CELL + CELL / 2 - PAD; py[id] = (j + (vert ? t : 0)) * CELL + CELL / 2 - PAD;
  };
  const link1 = (a: number, b: number) => { if (adj[a * 2] === -1) { adj[a * 2] = b; used.push(a); } else adj[a * 2 + 1] = b; };
  for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) {
    const v0 = val(i, j), v1 = val(i + 1, j), v2 = val(i + 1, j + 1), v3 = val(i, j + 1);
    const cs = (v0 >= 0 ? 1 : 0) | (v1 >= 0 ? 2 : 0) | (v2 >= 0 ? 4 : 0) | (v3 >= 0 ? 8 : 0);
    if (cs === 0 || cs === 15) continue;
    const E0 = (j * gw + i) * 2, E1 = (j * gw + i + 1) * 2 + 1, E2 = ((j + 1) * gw + i) * 2, E3 = (j * gw + i) * 2 + 1;
    const E = [E0, E1, E2, E3];
    let segs: number[][];
    if (cs === 5 || cs === 10) {
      const ctr = (v0 + v1 + v2 + v3) / 4 >= 0;
      segs = (cs === 5) === ctr ? [[0, 1], [2, 3]] : [[3, 0], [1, 2]];
    } else segs = [MS[cs]];
    for (const [a, b] of segs) {
      const ea = E[a], eb = E[b];
      for (const [e, k] of [[ea, a], [eb, b]]) edgePt(e, k === 0 ? i : k === 1 ? i + 1 : i, k === 2 ? j + 1 : j, k === 1 || k === 3);
      link1(ea, eb); link1(eb, ea);
    }
  }
  const loops: number[][][] = [], seen = new Uint8Array(NE);
  for (const start of used) {
    if (seen[start]) continue;
    const loop: number[][] = []; let prev = -1, cur = start;
    for (let guard = 0; guard < 400000; guard++) {
      seen[cur] = 1; loop.push([px[cur], py[cur]]);
      const n0 = adj[cur * 2], n1 = adj[cur * 2 + 1], nx = n0 !== prev ? n0 : n1;
      if (nx < 0 || nx === start || seen[nx]) break;
      prev = cur; cur = nx;
    }
    if (loop.length > 3) loops.push(loop);
  }
  return loops;
}
function chaikin(p: number[][], it: number): number[][] {
  let a = p;
  for (let k = 0; k < it; k++) {
    const o: number[][] = [];
    for (let i = 0; i < a.length; i++) { const P0 = a[i], P1 = a[(i + 1) % a.length]; o.push([P0[0] * 0.75 + P1[0] * 0.25, P0[1] * 0.75 + P1[1] * 0.25], [P0[0] * 0.25 + P1[0] * 0.75, P0[1] * 0.25 + P1[1] * 0.75]); }
    a = o;
  }
  return a;
}
function loopStats(p: number[][]) {
  let area = 0, per = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; area += a[0] * b[1] - b[0] * a[1]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return { area: Math.abs(area / 2), per };
}
/** 層線: 24〜64px ごとに 2〜4px 切る（筆継ぎ）。太さ 0.6〜1.2 の肥痩、両端を抜く */
function strataLine(x: CanvasRenderingContext2D, loop: number[][], R: () => number, seed: number, wMin: number, wMax: number) {
  const n = loop.length; if (n < 4) return;
  const pts = [...loop, loop[0]];
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  let s0 = R() * 20, i = 0;
  while (s0 < total - 4) {
    const len = Math.min(24 + R() * 40, total - s0), s1 = s0 + len;
    while (i < pts.length - 1 && cum[i + 1] < s0) i++;
    const seg: number[][] = []; let k = i;
    while (k < pts.length && cum[k] <= s1) { if (cum[k] >= s0) seg.push(pts[k]); k++; }
    if (seg.length >= 3) {
      const L = len;
      brush(x, seg, (t, j) => {
        const sAt = t * L, p = seg[j];
        const nz = noise1((p[0] * 0.7 + p[1] * 0.4) / 9, seed);
        const w = wMin + (wMax - wMin) * nz;
        return w * Math.min(1, sAt / 4 + 0.15, (L - sAt) / 5 + 0.1);
      });
    }
    s0 = s1 + 2 + R() * 2;
  }
}

// ---------------------------------------------------------------- 部屋の焼き込み
/** 焼き込みの内訳（描画専用の計測） */
export const bakeParts: { room: string; fill: number; field: number; loops: number; shun: number; strata: number; rest: number }[] = [];
export interface RoomArt {
  room: RoomRT; key: string; s: number; terrain: Baked;
  water: { x: number; y: number; w: number; h: number; surf: boolean }[];
  bakeMs: number;
  hasDye: boolean; hasWind: boolean;
  /** B8 の床（実行時に崩れる・朱藍に張り替わる・消える）: 床だけを別に焼いた帯。毎フレーム、今 '#' の列だけ切り出して置く */
  dynFloor?: { b: Baked; y: number; floorY: number; cols: number[] };
}
/** 実行時に地形が書き換わる部屋（B8 の芯）: 床の行と柱。焼いた地形の鍵（部屋・壊した壁・scale）が変わらないので、床は焼き込みから外す */
export function dynFloorOf(r: RoomRT): { floorY: number; cols: number[] } | null {
  const e = r.def.entities.find((q) => q.kind === 'boss' && q.props?.id === 'B8');
  if (!e) return null;
  const floorY = (e.props!.floorY as number) ?? 26, pillars = ((e.props!.pillars as [number, number][]) ?? []);
  const cols: number[] = [];
  for (let tx = 1; tx < r.tw - 1; tx++) if (!pillars.some(([a, b]) => tx >= a && tx <= b)) cols.push(tx);
  return { floorY, cols };
}
export function bakeRoom(r: RoomRT, s: number, key: string): RoomArt {
  const dyn = dynFloorOf(r);
  if (!dyn) return bakeRoomCore(r, s, key);
  const t0 = performance.now();
  // 本体: 床の列を空気にして焼く（柱は床の下まで通って最後まで残る）
  const base = Object.assign(Object.create(Object.getPrototypeOf(r)), r, { tiles: r.tiles.map((row) => row.slice()) }) as RoomRT;
  for (const tx of dyn.cols) for (let k = 0; k < 2; k++) base.tiles[dyn.floorY + k][tx] = '.';
  const art = bakeRoomCore(base, s, key);
  // 床だけの帯（上下 1 行の空気を付けた 4 行の部屋として焼く: 上縁・墨の外縁・層線が床の形で付く）
  const strip = Object.assign(Object.create(Object.getPrototypeOf(r)), r, { th: 4, ph: 4 * TILE, tiles: [] as string[][] }) as RoomRT;
  for (let k = -1; k < 3; k++) strip.tiles.push(Array.from({ length: r.tw }, (_, tx) => (tx === 0 || tx === r.tw - 1 ? '#' : k >= 0 && k < 2 ? '#' : '.')));
  const fl = bakeRoomCore(strip, s, key + ':floor');
  art.room = r; art.hasDye = true; art.hasWind = true;
  art.dynFloor = { b: fl.terrain, y: (dyn.floorY - 1) * TILE, floorY: dyn.floorY, cols: dyn.cols };
  art.bakeMs = performance.now() - t0;
  return art;
}
/** 棘の明るい朱（§2.4-3: 暗い地でも明度で浮く。朱 #d9402b より L* +8） */
const SPIKE = '#f05a3a';
const SOLID = '#hxI';
const isSolidC = (c: string) => SOLID.includes(c);

export function roomKey(r: RoomRT, broken: number, s: number) { return r.def.id + ':' + broken + ':' + s; }

/** 深部の色（§4.2 の L* 表: 層線より内側＝深部 1、2 本目の内側＝深部 2。deep2 が null のエリアは塗りを足さない） */
export function areaArt(area: string) {
  const A = AREA_ART[area] ?? AREA_ART.A1;
  if (!A.deep && A.deepL != null) A.deep = atL(A.body, A.deepL);
  if (A.deep2 === undefined) A.deep2 = A.deep2L === null ? null : A.deep2L != null ? atL(A.body, A.deep2L) : shiftL(A.deep, -6);
  return A as typeof A & { deep2: string | null };
}
/** 皴の役のエリア別読み替え（§4.2）: A1＝薄墨の皴、A2＝銀泥の石垣の継ぎ目、A3＝板目、A4＝苔の毛羽、A5＝板壁の継ぎ目と漆喰、A6＝黒漆の木目 */
const AREA_SHUN: Record<string, 'sumi' | 'stone' | 'wood' | 'moss' | 'plank' | 'lacquer' | 'frost' | 'weave'> = { A1: 'sumi', A2: 'stone', A3: 'wood', A4: 'moss', A5: 'plank', A6: 'lacquer', A7: 'frost', A8: 'weave' };
const SHUN_COLOR: Record<string, string> = { sumi: mix(P.usuzumi, P.sumi, 0.45), stone: P.gindei, wood: mix(P.hiwada, P.sumi, 0.35), moss: P.byakuroku, plank: mix(P.sumi, P.nibi, 0.3), lacquer: mix(P.hiwada, P.taisha, 0.35), frost: mix(P.usuzumi, '#3c4652', 0.5), weave: '#2a1838' };

function bakeRoomCore(r: RoomRT, s: number, key: string): RoomArt {
  const t0 = performance.now();
  const area = r.def.area, A = areaArt(area);
  const W = r.pw, H = r.ph, tw = r.tw, th = r.th;
  const tb = bake(W, H, s), x = tb.x;
  const seed = hashStr(r.def.id);
  const T = (tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= tw || ty >= th ? '#' : r.tiles[ty][tx]);
  const solid = (tx: number, ty: number) => isSolidC(T(tx, ty));
  const inR = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < tw && ty < th;

  // 1) 地（平塗り＋粒）: 固体タイルをまとめて胴のテクスチャで塗る
  x.fillStyle = grainPattern(x, A.body, 101, s, area);
  x.beginPath();
  for (let ty = 0; ty < th; ty++) {
    let run = -1;
    for (let tx = 0; tx <= tw; tx++) {
      const c = tx < tw ? r.tiles[ty][tx] : '.';
      const on = c === '#' || c === 'h' || c === 'x';
      if (on && run < 0) run = tx;
      if (!on && run >= 0) { x.rect(run * TILE, ty * TILE, (tx - run) * TILE, TILE); run = -1; }
    }
  }
  x.fill();

  const tA = performance.now();
  // 2) 層線と深部（外縁から 8px / 20px 内側の等値線。タイル格子の段を作らない）
  const gw = Math.ceil((W + PAD * 2) / CELL), gh = Math.ceil((H + PAD * 2) / CELL);
  const solidT = new Uint8Array((tw + 4) * (th + 4));
  for (let ty = -2; ty < th + 2; ty++) for (let tx = -2; tx < tw + 2; tx++) solidT[(ty + 2) * (tw + 4) + tx + 2] = solid(tx, ty) ? 1 : 0;
  const D = distField(gw, gh, (i, j) => solidT[(Math.floor((j * CELL + CELL / 2 - PAD) / TILE) + 2) * (tw + 4) + Math.floor((i * CELL + CELL / 2 - PAD) / TILE) + 2] === 1);
  const S1 = blur(D, gw, gh, 1), S2 = blur(S1, gw, gh, 1);
  const f1 = noiseGrid(gw, gh, 30, 1.5, 8.5, seed), f2 = noiseGrid(gw, gh, 44, 2.8, 21, seed ^ 0x777);
  for (let k = 0; k < f1.length; k++) { f1[k] = S1[k] - f1[k]; f2[k] = S2[k] - f2[k]; }
  const tB = performance.now();
  const keep = (l: number[][]) => { const st = loopStats(l); return st.per > 18 && st.area > 40 && (2 * st.area) / st.per > 2.2; };
  const L1 = contours(f1, gw, gh).map((l) => chaikin(l, 2)).filter(keep);
  const L2 = contours(f2, gw, gh).map((l) => chaikin(l, 3)).filter(keep);
  const fillLoops = (loops: number[][][], pat: CanvasPattern) => {
    if (!loops.length) return;
    x.fillStyle = pat; x.beginPath();
    for (const l of loops) { x.moveTo(l[0][0], l[0][1]); for (let i = 1; i < l.length; i++) x.lineTo(l[i][0], l[i][1]); x.closePath(); }
    x.fill('evenodd');
  };
  fillLoops(L1, grainPattern(x, A.deep, 303, s, area));
  if (A.deep2) fillLoops(L2, grainPattern(x, A.deep2, 505, s, area)); // 暗い地の A2/A3 は 2 本目の層線だけ（地との差 25 を割らない）

  const tC = performance.now();
  // 3) 皴（打ち込み→抜きの短線。層線とほぼ平行 ±20°、2〜3 本の束）
  const Dat = (px: number, py: number) => { const i = Math.round((px + PAD - CELL / 2) / CELL), j = Math.round((py + PAD - CELL / 2) / CELL); return i < 0 || j < 0 || i >= gw || j >= gh ? 0 : S1[j * gw + i]; };
  const F1at = (px: number, py: number) => { const i = Math.round((px + PAD - CELL / 2) / CELL), j = Math.round((py + PAD - CELL / 2) / CELL); return i < 0 || j < 0 || i >= gw || j >= gh ? -1 : f1[j * gw + i]; };
  const okTile = (px: number, py: number) => { const c = T(Math.floor(px / TILE), Math.floor(py / TILE)); return c === '#' || c === 'h'; };
  let deepCells = 0, bandCells = 0;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const px = i * CELL + 1 - PAD, py = j * CELL + 1 - PAD;
    if (px < 0 || py < 0 || px >= W || py >= H) continue;
    const k = j * gw + i;
    if (f1[k] > 0) deepCells++; else if (D[k] > 3) bandCells++;
  }
  const R = rng(seed ^ 0xbeef);
  const shunMode = AREA_SHUN[area] ?? 'sumi';
  const cluster = (cx0: number, cy0: number, deep: boolean) => {
    const gx = Dat(cx0 + 1, cy0) - Dat(cx0 - 1, cy0), gy = Dat(cx0, cy0 + 1) - Dat(cx0, cy0 - 1);
    let ang = Math.atan2(gx, -gy); // 接線（等値線に沿う）
    if (shunMode === 'stone' || shunMode === 'wood') ang = (R() - 0.5) * 0.25; // 石垣・板目は横に流れる
    const m = 2 + (R() < 0.5 ? 1 : 0); let drawn = 0;
    for (let k = 0; k < m; k++) {
      const a = ang + (R() - 0.5) * 0.7, off = (k - (m - 1) / 2) * (1.6 + R() * 0.9), sh = (R() - 0.5) * 4;
      const px = cx0 - Math.sin(ang) * off + Math.cos(ang) * sh, py = cy0 + Math.cos(ang) * off + Math.sin(ang) * sh;
      const L = 4 + R() * 5, ux = Math.cos(a) * L / 2, uy = Math.sin(a) * L / 2;
      if (!okTile(px - ux, py - uy) || !okTile(px + ux, py + uy) || Dat(px - ux, py - uy) < 3 || Dat(px + ux, py + uy) < 3) continue;
      if (!deep && (F1at(px - ux, py - uy) > -0.5 || F1at(px + ux, py + uy) > -0.5)) continue;
      const bend = (R() - 0.5) * 1.6;
      const pts = [[px - ux, py - uy], [px - Math.sin(a) * bend * 0.5, py + Math.cos(a) * bend * 0.5], [px + ux, py + uy]];
      x.globalAlpha = deep ? 0.45 : 0.3;
      brush(x, pts, harai(1.0));
      drawn++;
    }
    return drawn;
  };
  x.fillStyle = SHUN_COLOR[shunMode]; // 薄墨は深部色と明度が近く沈むので、薄墨の明度を下げた色（§2.1 末尾の「明度だけ変えた色」）
  const place = (target: number, deep: boolean) => {
    let made = 0;
    for (let tries = 0; made < target && tries < target * 12; tries++) {
      const px = R() * W, py = R() * H, v = F1at(px, py);
      if (deep ? v < 1 : (v > -1 || Dat(px, py) < 3.5)) continue;
      if (!okTile(px, py)) continue;
      made += shunMode === 'moss' ? mossTuft(px, py, deep) : cluster(px, py, deep);
    }
  };
  // A4 苔の毛羽: 白緑の短い線を上向きに（打ち込み→抜き）
  const mossTuft = (px: number, py: number, deep: boolean) => {
    const m = 3 + Math.floor(R() * 3); let d = 0;
    for (let k = 0; k < m; k++) {
      const bx = px + (k - m / 2) * 1.3 + (R() - 0.5), by = py + (R() - 0.5) * 1.5, L = 3 + R() * 3.5, a = -Math.PI / 2 + (R() - 0.5) * 0.9;
      const ex = bx + Math.cos(a) * L, ey = by + Math.sin(a) * L;
      if (!okTile(bx, by) || !okTile(ex, ey) || Dat(ex, ey) < 3) continue;
      x.globalAlpha = deep ? 0.42 : 0.32;
      brush(x, [[bx, by], [(bx + ex) / 2 + (R() - 0.5) * 0.8, (by + ey) / 2], [ex, ey]], harai(0.9)); d++;
    }
    return d;
  };
  if (shunMode === 'stone') { // A2 石垣の継ぎ目: 横長の不揃いな石（銀泥 α0.5）
    const RS = rng(seed ^ 0x5701);
    const ok2 = (px: number, py: number) => okTile(px, py) && Dat(px, py) >= 3;
    let y0 = 2 + RS() * 4, row = 0;
    while (y0 < H) {
      const ch = 5.5 + RS() * 6; let px = -RS() * 22;
      while (px < W) {
        const L = 9 + RS() * 20, wob = (RS() - 0.5) * 1.6;
        const a0 = [px + 1, y0 + wob], a1 = [px + L - 1, y0 - wob * 0.5];
        x.globalAlpha = 0.5;
        if (ok2(a0[0], a0[1]) && ok2(a1[0], a1[1]) && ok2((a0[0] + a1[0]) / 2, a0[1])) brush(x, [a0, [(a0[0] + a1[0]) / 2, y0 + wob * 0.3 + (RS() - 0.5)], a1], (t) => 0.75 * Math.sin(Math.PI * (0.1 + t * 0.8)));
        const jx = px + L + (RS() - 0.5);
        if (RS() < 0.7 && ok2(jx, y0 + 1) && ok2(jx, y0 + ch - 1)) brush(x, [[jx, y0 + 0.5], [jx + (RS() - 0.5) * 0.8, y0 + ch / 2], [jx + (RS() - 0.5), y0 + ch - 0.5]], (t) => 0.7 * Math.sin(Math.PI * (0.1 + t * 0.8)));
        px += L;
      }
      y0 += ch; row++;
    }
    x.globalAlpha = 1;
  } else if (shunMode === 'plank') { // A5 板壁: 縦の板の継ぎ目（墨寄りの鈍色、不揃いの幅）＋横の貫＋漆喰の剥げ（胴の L*+6 の斑）
    const RP = rng(seed ^ 0x5a5);
    const ok2 = (px: number, py: number) => okTile(px, py) && Dat(px, py) >= 3;
    x.fillStyle = shiftL(A.body, 6); // 漆喰の剥げ（ごく淡い斑）
    for (let i = 0, n = Math.round(W * H / 3000); i < n; i++) {
      const px = RP() * W, py = RP() * H; if (!ok2(px, py) || Dat(px, py) < 6) continue;
      x.globalAlpha = 0.22; const rr = 3 + RP() * 6; x.beginPath(); x.ellipse(px, py, rr * 1.3, rr * 0.8, RP() * 3, 0, Math.PI * 2); x.fill();
    }
    x.fillStyle = SHUN_COLOR.plank;
    let px0 = -RP() * 10;
    while (px0 < W) {
      const pw = 9 + RP() * 9; px0 += pw;
      let yy = -RP() * 20;
      while (yy < H) { // 継ぎ目は 18〜50px ごとに切る（筆継ぎ）
        const L = 18 + RP() * 32, a0 = [px0 + (RP() - 0.5) * 0.6, yy], a1 = [px0 + (RP() - 0.5) * 0.8, yy + L];
        if (ok2(a0[0], a0[1]) && ok2(a1[0], a1[1]) && ok2(a0[0], yy + L / 2)) { x.globalAlpha = 0.42; brush(x, [a0, [px0 + (RP() - 0.5) * 0.5, yy + L / 2], a1], (t) => 0.75 * Math.sin(Math.PI * (0.08 + t * 0.84)) + 0.1); }
        yy += L + 3 + RP() * 6;
      }
    }
    for (let yy = 10 + RP() * 30; yy < H; yy += 40 + RP() * 30) { // 貫（横の帯の上下の線）
      for (let px = 0; px < W; px += 4) {
        if (!ok2(px, yy) || !ok2(px + 4, yy)) continue;
        x.globalAlpha = 0.32; x.fillRect(px, yy, 4, 0.6); x.fillRect(px, yy + 4.5, 4, 0.6);
      }
    }
    x.globalAlpha = 1;
  } else if (shunMode === 'wood' || shunMode === 'lacquer') { // A3 板目: 横に流れる木目（檜皮寄りの暗色）＋煤の薄墨 α0.2 ／ A6 黒漆と檜皮: 胴より明るい檜皮の木目（煤なし）
    const RW = rng(seed ^ 0x3001);
    x.fillStyle = P.usuzumi;
    for (let i = 0, n = shunMode === 'lacquer' ? 0 : Math.round(W * H / 2600); i < n; i++) {
      const px = RW() * W, py = RW() * H; if (!okTile(px, py) || Dat(px, py) < 5) continue;
      x.globalAlpha = 0.2; const rr = 4 + RW() * 7;
      x.beginPath(); x.ellipse(px, py, rr * 1.6, rr * 0.7, (RW() - 0.5) * 0.4, 0, Math.PI * 2); x.fill();
    }
    x.fillStyle = SHUN_COLOR[shunMode];
    let yy = 1 + RW() * 3;
    while (yy < H) {
      let px = -RW() * 30;
      while (px < W) {
        const L = 20 + RW() * 40, amp = 0.6 + RW() * 1.2, ph = RW() * 6;
        const pts: number[][] = [];
        for (let k = 0; k <= 8; k++) { const xx = px + L * k / 8; pts.push([xx, yy + Math.sin(ph + k * 0.8) * amp]); }
        if (pts.every((p) => okTile(p[0], p[1]) && Dat(p[0], p[1]) >= 3)) {
          x.globalAlpha = 0.38 + RW() * 0.12;
          brush(x, pts, (t) => (0.5 + RW() * 0.05) * Math.sin(Math.PI * (0.08 + t * 0.84)) + 0.15);
          if (RW() < 0.12) { const kx = px + L * 0.5, ky = yy + 1.2; x.globalAlpha = 0.45; x.beginPath(); x.ellipse(kx, ky, 2.2, 1.1, 0, 0, Math.PI * 2); x.lineWidth = 0.5; x.strokeStyle = SHUN_COLOR[shunMode]; x.stroke(); }
        }
        px += L + 3 + RW() * 10;
      }
      yy += 3 + RW() * 4;
    }
    x.globalAlpha = 1;
  } else if (shunMode === 'weave') { // A8 紫の織り地: 経緯の糸目（縦横の細線。経糸は胴より明るく、緯糸は暗く。粒より糸目で質感を出す）
    const RV = rng(seed ^ 0x8a8);
    const ok2 = (px: number, py: number) => okTile(px, py) && Dat(px, py) >= 2.5;
    const warp = shiftL(A.body, 7), weft = shiftL(A.body, -9);
    for (let px = 1 + RV() * 2; px < W; px += 2.6 + RV() * 1.2) { // 経糸（縦）
      x.fillStyle = warp; x.globalAlpha = 0.18 + RV() * 0.1;
      let yy = 0; while (yy < H) { const L = 6 + RV() * 18; if (ok2(px, yy) && ok2(px, yy + L)) x.fillRect(px, yy, 0.55, L); yy += L + 1 + RV() * 3; }
    }
    for (let yy = 1 + RV() * 2; yy < H; yy += 2.4 + RV() * 1.3) { // 緯糸（横）: 糸の浮き沈みで途切れる
      x.fillStyle = weft; x.globalAlpha = 0.22 + RV() * 0.1;
      let px = -RV() * 6; while (px < W) { const L = 3 + RV() * 6; if (ok2(px, yy) && ok2(px + L, yy)) x.fillRect(px, yy, L, 0.6); px += L + 1.5 + RV() * 3; }
    }
    // ほつれ（深部に糸の切れ端が少し: 胴より暗い短い曲線）
    x.fillStyle = SHUN_COLOR.weave;
    for (let i = 0, n = Math.round(W * H / 5000); i < n; i++) {
      const px = RV() * W, py = RV() * H; if (!ok2(px, py) || F1at(px, py) < 0.5) continue;
      x.globalAlpha = 0.3; brush(x, [[px, py], [px + 2 + RV() * 2, py + (RV() - 0.5) * 3], [px + 4 + RV() * 3, py + (RV() - 0.5) * 2]], harai(0.7));
    }
    x.globalAlpha = 1;
  } else {
    place(Math.round(deepCells * CELL * CELL / 256 * 1.5), true);
    place(Math.round(bandCells * CELL * CELL / 5 / 32), false);
  }
  x.globalAlpha = 1;

  const tD = performance.now();
  // 層線（薄墨、0.6〜1.2、α0.55）
  x.fillStyle = rgba(P.usuzumi, 0.55);
  const RL = rng(seed ^ 0x51);
  for (const l of L1) strataLine(x, l, RL, seed, 0.6, 1.2);
  for (const l of L2) strataLine(x, l, RL, seed ^ 3, 0.6, 1.1);

  const tE = performance.now();
  bakeParts.push({ room: r.def.id, fill: +(tA - t0).toFixed(1), field: +(tB - tA).toFixed(1), loops: +(tC - tB).toFixed(1), shun: +(tD - tC).toFixed(1), strata: +(tE - tD).toFixed(1), rest: 0 });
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
    // A7: 胡粉の雪（L*95）は霜の地（85）と近いので、上縁の帯の下に墨の線を必ず引く（review-2/3 §5）
    if (area === 'A7') { x.fillStyle = rgba(P.sumi, 0.85); x.fillRect(tx * TILE, ty * TILE + 3, TILE, 0.9); }
    // A8: 上縁は紅の糸（帯の中に撚りの斜線と、帯の下に暗い紫の糸）
    if (area === 'A8') {
      x.fillStyle = rgba(mix(P.beni, P.sumi, 0.45), 0.7);
      for (let k = 0; k < TILE; k += 2.2) x.fillRect(tx * TILE + k, ty * TILE + 0.6, 0.6, 1.8);
      x.fillStyle = rgba(P.sumi, 0.8); x.fillRect(tx * TILE, ty * TILE + 3, TILE, 0.8);
    }
  }

  // 苔点（A1/A4）: 上縁の帯の上と直下に、上縁色の L*−12 の 1.5×1px の点を 16px あたり 2〜4 個、2〜3 個ずつ群に
  if (area === 'A1' || area === 'A4') {
    const moss = shiftL(A.top, -12), RM = rng(seed ^ 0x3a3);
    x.fillStyle = moss;
    for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
      if (!solid(tx, ty) || !inR(tx, ty) || solid(tx, ty - 1) || !inR(tx, ty - 1) || r.tiles[ty][tx] === 'I') continue;
      let n = 2 + Math.floor(RM() * 3);
      while (n > 0) {
        const g = Math.min(n, 2 + (RM() < 0.5 ? 1 : 0)), gx = tx * TILE + 2 + RM() * 12, gy = ty * TILE + (RM() < 0.6 ? 0.6 + RM() * 1.6 : 3.4 + RM() * 1.6);
        for (let k = 0; k < g; k++) { x.beginPath(); x.ellipse(gx + (k - g / 2) * 1.9 + RM() * 0.6, gy + (RM() - 0.5) * 0.9, 0.75, 0.5, 0, 0, Math.PI * 2); x.fill(); }
        n -= g;
      }
    }
  }

  // 6) 墨の外縁（空気に接する辺のみ。肥痩あり・凸角で太く溜める）
  inkOutline(x, r, solid, inR, seed);

  // 7) 上縁の際: A1＝草の葉先（2〜3px 跳ねる）、A4＝苔の毛羽、A2＝濡れた光（白群の短い横線）、A3＝なし（煤けた土間）
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (!solid(tx, ty) || !inR(tx, ty) || solid(tx, ty - 1) || !inR(tx, ty - 1)) continue;
    if (r.tiles[ty][tx] === 'I') continue;
    const R = rng(seed ^ (tx * 7919 + ty * 104729));
    if (area === 'A1' || area === 'A4') {
      x.fillStyle = A.top;
      const n = area === 'A4' ? 3 + Math.floor(R() * 3) : 2 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) {
        const bx = tx * TILE + 1 + R() * 14, hgt = area === 'A4' ? 1.2 + R() * 1.2 : 2 + R() * 1.5, lean = (R() - 0.4) * (area === 'A4' ? 1.2 : 2.2);
        brush(x, [[bx, ty * TILE + 1.2], [bx + lean * 0.5, ty * TILE - hgt * 0.5], [bx + lean, ty * TILE - hgt]], (t) => (area === 'A4' ? 0.8 : 1.1) * (1 - t) + 0.1);
      }
    } else if (area === 'A2') {
      x.fillStyle = rgba(P.gofun, 0.55);
      for (let i = 0; i < 2; i++) { const bx = tx * TILE + 1 + R() * 10; x.fillRect(bx, ty * TILE + 0.8, 2 + R() * 3, 0.5); }
    }
  }

  // 御簾（裂け幕 |）: 檜皮の細い横桟＋縦糸、α0.6、上端に萌黄の縁布と朱房（2px 以下）
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (r.tiles[ty][tx] !== '|') continue;
    const X = tx * TILE, Y = ty * TILE, top = T(tx, ty - 1) !== '|';
    x.globalAlpha = 0.6;
    x.fillStyle = mix(P.hiwada, P.odo, 0.25);
    for (let k = 0.5; k < TILE; k += 1.6) x.fillRect(X + 2, Y + k, TILE - 4, 0.8);
    x.fillStyle = P.sumi; x.fillRect(X + 4.5, Y, 0.4, TILE); x.fillRect(X + 8, Y, 0.4, TILE); x.fillRect(X + 11.5, Y, 0.4, TILE);
    x.globalAlpha = 1;
    x.fillStyle = P.sumi; x.fillRect(X + 1.4, Y, 0.6, TILE); x.fillRect(X + TILE - 2, Y, 0.6, TILE);
    if (top) {
      x.fillStyle = P.moegi; x.fillRect(X + 1, Y, TILE - 2, 3); x.strokeStyle = P.sumi; x.lineWidth = 0.5; x.strokeRect(X + 1.25, Y + 0.25, TILE - 2.5, 2.5);
      x.fillStyle = P.kindei; x.fillRect(X + 3, Y + 1, 1, 1); x.fillRect(X + 12, Y + 1, 1, 1);
      x.fillStyle = P.shu; x.beginPath(); x.ellipse(X + 8, Y + 4.4, 0.8, 1, 0, 0, Math.PI * 2); x.fill(); // 朱房（丸く、2px 以下）
    }
  }
  // 杭（o）: 金泥の擬宝珠（直径 8px、墨輪郭）
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (r.tiles[ty][tx] !== 'o') continue;
    giboshi(x, tx * TILE + 8, ty * TILE + 8);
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

  // 9) 棘 ^: 朱の鋸歯（最終修正: playtest art-1 §8-1。1 倍で床の縁の模様に見えない大きさに）。1 タイル幅いっぱいに刃 2 枚（底辺 8px）、
  //    刃先は当たり判定の上端（タイルの上端）の 1.5px 下まで＝高さ 14.5px。明るい朱の面、墨 1.2px の輪郭、刃の片側に胡粉 0.8px、根元に墨の帯 3px
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (r.tiles[ty][tx] !== '^') continue;
    let rot = 0; // 0: 上向き（床）
    if (!solid(tx, ty + 1)) { if (solid(tx, ty - 1)) rot = Math.PI; else if (solid(tx - 1, ty)) rot = Math.PI / 2; else if (solid(tx + 1, ty)) rot = -Math.PI / 2; }
    x.save(); x.translate(tx * TILE + 8, ty * TILE + 8); x.rotate(rot);
    const tip = -6.5, base = 8, n = 2, bw = 16 / n;
    x.beginPath();
    x.moveTo(-8, base);
    for (let k = 0; k < n; k++) { x.lineTo(-8 + k * bw + bw / 2, tip); x.lineTo(-8 + (k + 1) * bw, base); }
    x.closePath();
    x.fillStyle = SPIKE; x.fill();
    // 刃の暗い側（右の面を一段暗く: 平塗り 2 色で刃の稜を立てる）
    x.fillStyle = P.shu;
    for (let k = 0; k < n; k++) { const cx0 = -8 + k * bw + bw / 2; x.beginPath(); x.moveTo(cx0, tip + 1); x.lineTo(-8 + (k + 1) * bw - 0.6, base); x.lineTo(cx0 + 0.6, base); x.closePath(); x.fill(); }
    x.strokeStyle = P.sumi; x.lineWidth = 1.2; x.lineJoin = 'miter';
    x.beginPath(); x.moveTo(-8, base); for (let k = 0; k < n; k++) { x.lineTo(-8 + k * bw + bw / 2, tip); x.lineTo(-8 + (k + 1) * bw, base); } x.stroke(); x.lineJoin = 'round';
    x.strokeStyle = P.gofun; x.lineWidth = 0.8;
    for (let k = 0; k < n; k++) { const cx0 = -8 + k * bw + bw / 2; x.beginPath(); x.moveTo(cx0 - 0.4, tip + 1.6); x.lineTo(cx0 - bw * 0.3, base - 4.5); x.stroke(); }
    x.fillStyle = P.sumi; x.fillRect(-8, base - 3, 16, 3);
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
  bakeParts[bakeParts.length - 1].rest = +(performance.now() - tE).toFixed(1);
  if (bakeParts.length > 40) bakeParts.shift();
  const flat = r.tiles.map((row) => row.join('')).join('');
  return { room: r, key, s, terrain: tb, water, bakeMs: performance.now() - t0, hasDye: /[rb]/.test(flat), hasWind: flat.includes('w') };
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
    const pts: number[][] = []; const cv: number[] = []; const thin: number[] = [];
    const m = corners.length, loop = closed ? m : m - 1;
    for (let i = 0; i < loop; i++) {
      const A0 = corners[i], B0 = corners[(i + 1) % m];
      const dx = B0.p[0] - A0.p[0], dy = B0.p[1] - A0.p[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const ra = closed || i > 0 ? 1.6 : 0, rb = closed || i < loop - 1 ? 1.6 : 0;
      for (let s = ra; s <= len - rb; s += 1) {
        pts.push([A0.p[0] + ux * s, A0.p[1] + uy * s]);
        const dc = Math.min(s, len - s);
        cv.push(dc < 5 ? ((s < len / 2 ? A0.convex : B0.convex) ? 1 - dc / 5 : 0) : 0);
        // 32px 以上の直線区間の中ほどで細く
        const u = len >= 32 ? Math.max(0, Math.min(1, (dc - 6) / 14)) : 0; thin.push(u * u * (3 - 2 * u));
      }
      if (closed || i < loop - 1) {
        const C = B0, N0 = corners[(i + 2) % m];
        const ex = N0.p[0] - C.p[0], ey = N0.p[1] - C.p[1], el = Math.hypot(ex, ey);
        const p0 = [C.p[0] - ux * rb, C.p[1] - uy * rb], p2 = [C.p[0] + ex / el * 1.6, C.p[1] + ey / el * 1.6];
        for (let t = 0.25; t < 1; t += 0.25) { const u = 1 - t; pts.push([u * u * p0[0] + 2 * u * t * C.p[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * C.p[1] + t * t * p2[1]]); cv.push(C.convex ? 1 : 0); thin.push(0); }
      }
    }
    if (closed && pts.length) { pts.push(pts[0]); cv.push(cv[0]); thin.push(thin[0]); }
    const base = (seed & 1023) * 0.37;
    brush(x, pts, (_t, i) => {
      const p = pts[i]; const nz = noise1((p[0] + p[1]) / 22 + base, seed);
      // §3/§4.2-6: 最細 0.8・最太 2.2。凸角で溜め、長い直線の中ほどで細く
      return Math.max(0.8, Math.min(2.2, 1.45 + (nz - 0.5) * 0.6 + cv[i] * 0.8 - thin[i] * 0.55));
    });
  }
}
function dirOf(dx: number, dy: number) { return dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3; }

/** 擬宝珠（杭）。中心 (cx, cy)、直径 8px */
export function giboshi(x: CanvasRenderingContext2D, cx: number, cy: number) {
  x.lineJoin = 'round';
  x.beginPath(); x.rect(cx - 2.2, cy + 2.2, 4.4, 2.4); x.fillStyle = P.hiwada; x.fill(); x.strokeStyle = P.sumi; x.lineWidth = 0.7; x.stroke();
  x.beginPath(); x.moveTo(cx, cy - 5); x.quadraticCurveTo(cx + 0.8, cy - 3.4, cx + 2.6, cy - 2.4); x.bezierCurveTo(cx + 4.6, cy - 1, cx + 4.4, cy + 2.4, cx + 2.6, cy + 2.6);
  x.lineTo(cx - 2.6, cy + 2.6); x.bezierCurveTo(cx - 4.4, cy + 2.4, cx - 4.6, cy - 1, cx - 2.6, cy - 2.4); x.quadraticCurveTo(cx - 0.8, cy - 3.4, cx, cy - 5); x.closePath();
  x.fillStyle = P.kindei; x.fill(); x.strokeStyle = P.sumi; x.lineWidth = 1; x.stroke();
  x.fillStyle = P.kinpaku; x.beginPath(); x.ellipse(cx - 1.4, cy - 0.6, 0.9, 1.4, -0.4, 0, Math.PI * 2); x.fill();
  x.strokeStyle = P.sumi; x.lineWidth = 0.5; x.beginPath(); x.moveTo(cx - 3.6, cy + 1); x.lineTo(cx + 3.6, cy + 1); x.stroke();
}

/** ほつれ水: 蘇芳 α0.55＋底へ濃く、水面に朱の解け糸の波線 2 本 */
export function drawWater(ctx: CanvasRenderingContext2D, ra: RoomArt, time: number, vx0: number, vx1: number, vy0 = -1e9, vy1 = 1e9) {
  for (const w of ra.water) {
    if (w.x > vx1 || w.x + w.w < vx0 || w.y > vy1 || w.y + w.h < vy0) continue;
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

/** B8 の床: 今 '#' の列だけ、焼いた床の帯から切り出して置く。崩れた列との境には墨の縁（1px） */
export function drawDynFloor(ctx: CanvasRenderingContext2D, ra: RoomArt, r: RoomRT, cx: number, cy: number) {
  const d = ra.dynFloor; if (!d) return;
  const s = ra.s, y0 = d.floorY * TILE;
  if (y0 > cy + VIEW_H || y0 + 2 * TILE < cy) return;
  const isF = (tx: number) => r.tiles[d.floorY][tx] === '#';
  ctx.fillStyle = P.sumi;
  for (const tx of d.cols) {
    const X = tx * TILE; if (X > cx + VIEW_W || X + TILE < cx || !isF(tx)) continue;
    ctx.drawImage(d.b.c, X * s, TILE * s, TILE * s, 2 * TILE * s, X, y0, TILE, 2 * TILE);
    if (d.cols.includes(tx - 1) && !isF(tx - 1)) ctx.fillRect(X, y0, 1, 2 * TILE);
    if (d.cols.includes(tx + 1) && !isF(tx + 1)) ctx.fillRect(X + TILE - 1, y0, 1, 2 * TILE);
  }
}
