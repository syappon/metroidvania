// 足場の文法（ART_BIBLE §2.4-2 Round 3 改訂・§9.3）: 立てる面と危険物の範囲をタイルから読む（読むだけ。当たり判定には触らない）
// - 足元霞（背景の層の最後に置く、部屋に固定のすやり霞。§4.4 Round 4 改訂・最終）: 立てる面の ±12px・水平 48px と危険物の真上 48px の背景を、
//   L4 近霞の色の横長の帯（近い霞はつなぐ・上下の辺は波打つ・ぼかさない）で切る
// - 足場オーバーレイ（AD 確認用のデバッグ表示）: 立てる面の上辺をシアン 1px、危険物の範囲をマゼンタ 1px
import { TILE, VIEW_H, VIEW_W } from '../constants';
import type { RoomRT } from '../world';
import { Baked, P, bake, hashStr, rgba, rng, styleOf, sunago } from './core';

export interface Run { x0: number; x1: number; y: number }
const SOLID = '#hxI';
/** 立てる面の上辺（ワールド px の水平な連なり）: 地形の上面・`=` の上面・色ブロックの上面（色は問わない＝どちらも立てる時がある） */
export function standRuns(r: RoomRT): Run[] {
  const out: Run[] = [];
  const top = (c: string) => SOLID.includes(c) || c === '=' || c === 'r' || c === 'b';
  for (let ty = 0; ty < r.th; ty++) {
    let run = -1, kind = '';
    for (let tx = 0; tx <= r.tw; tx++) {
      const c = tx < r.tw ? r.tiles[ty][tx] : '.';
      const above = ty > 0 ? r.tiles[ty - 1][Math.min(tx, r.tw - 1)] : '#';
      const on = tx < r.tw && ty > 0 && top(c) && !(SOLID.includes(above) || (above === c && (c === 'r' || c === 'b')));
      const k = c === 'r' || c === 'b' ? c : 'S';
      if (on && run >= 0 && k !== kind) { out.push({ x0: run * TILE, x1: tx * TILE, y: ty * TILE }); run = -1; }
      if (on && run < 0) { run = tx; kind = k; }
      if (!on && run >= 0) { out.push({ x0: run * TILE, x1: tx * TILE, y: ty * TILE }); run = -1; }
    }
  }
  return out;
}
/** 危険物（棘・ほつれ水）の上面の連なり */
export function hazardRuns(r: RoomRT): (Run & { h: number })[] {
  const out: (Run & { h: number })[] = [];
  for (let ty = 0; ty < r.th; ty++) {
    let run = -1, kind = '';
    for (let tx = 0; tx <= r.tw; tx++) {
      const c = tx < r.tw ? r.tiles[ty][tx] : '.';
      const above = ty > 0 ? r.tiles[ty - 1][Math.min(tx, r.tw - 1)] : '#';
      const on = tx < r.tw && (c === '^' || c === '~') && above !== c && !SOLID.includes(above);
      if (on && run >= 0 && c !== kind) { out.push({ x0: run * TILE, x1: tx * TILE, y: ty * TILE, h: TILE }); run = -1; }
      if (on && run < 0) { run = tx; kind = c; }
      if (!on && run >= 0) { out.push({ x0: run * TILE, x1: tx * TILE, y: ty * TILE, h: TILE }); run = -1; }
    }
  }
  return out;
}

/** 足元霞の範囲（§2.4-2 の配置の範囲に余白を足す）: 立てる面 ±12 → 帯の芯の半分の高さ 19、水平 48 → 56。危険物の真上 48 → 57 */
export const VEIL = { hh: 19, ext: 56, hz: 57 };
/** 足元霞の形（§4.4 Round 4 改訂・最終）: 近い霞をつないだ横長の帯。GAP＝水平の隙間がこれ未満なら 1 枚に、HMAX＝1 枚にまとめる時の芯の高さの上限、
 *  WAVE＝上下の辺の波の外への振れ（最大）、MIN_LEN＝1 枚の長さの下限、ASPECT＝長さ/高さの下限、SEP＝別の帯どうしの間に必ず空ける地の幅、MIN_H＝芯の高さの下限 */
const SHAPE = { GAP: 64, HMAX: 80, WAVE: 5.5, MIN_LEN: 96, ASPECT: 3.2, CAP: 22, SEP: 3, MIN_H: 14 };
export interface VeilBand { x0: number; x1: number; y0: number; y1: number }
/** 帯の両端の丸み（半楕円の横の半径）と外接矩形（芯＋両端の丸み＋波） */
const capOf = (b: VeilBand) => Math.min(SHAPE.CAP, (b.y1 - b.y0) / 2 + 2);
const outer = (b: VeilBand) => ({ x0: b.x0 - capOf(b), x1: b.x1 + capOf(b), y0: b.y0 - SHAPE.WAVE, y1: b.y1 + SHAPE.WAVE });
/** 2 枚の外接矩形が SEP 未満の隙間で触れるか */
const touch = (a: VeilBand, b: VeilBand) => {
  const A = outer(a), B = outer(b), g = SHAPE.SEP;
  return A.x0 - g < B.x1 && B.x0 - g < A.x1 && A.y0 - g < B.y1 && B.y0 - g < A.y1;
};
const union = (a: VeilBand, b: VeilBand): VeilBand => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) });
const needLen = (b: VeilBand) => Math.max(SHAPE.MIN_LEN, SHAPE.ASPECT * (b.y1 - b.y0 + 2 * SHAPE.WAVE));

/** 足元霞の帯（芯の矩形）を部屋のタイルから決める（決定的: 部屋の形だけで決まる）。最終修正: 帯どうしは触れさせない（1 枚 1 枚が横長の帯として読める）。
 *  1) 立てる面の ±19・左右 56 と危険物の真上 57 の矩形を作る 2) 縦の範囲が重なり水平の隙間が 64 未満で、まとめても芯の高さが 80 以下のものを 1 枚にまとめる
 *  3) 長さ 96 以上・長さ/高さ 3.2 以上まで、空いている側へ延ばす（両側とも塞がれていれば塞いだ帯とまとめる）
 *  4) それでも触れ合う高さ違いの帯は、重なりの中ほどで上下に分け、間に地を SEP だけ見せる（すやり霞の段違いの重なり） */
export function veilBands(r: RoomRT, tiles?: string[][]): VeilBand[] {
  const rt = tiles ? ({ ...r, tiles } as RoomRT) : r;
  let B: VeilBand[] = [];
  for (const u of standRuns(rt)) B.push({ x0: u.x0 - VEIL.ext, x1: u.x1 + VEIL.ext, y0: u.y - VEIL.hh, y1: u.y + VEIL.hh });
  for (const u of hazardRuns(rt)) B.push({ x0: u.x0 - 8, x1: u.x1 + 8, y0: u.y - VEIL.hz, y1: u.y + 16 });
  const join = (a: VeilBand, b: VeilBand) => {
    const A = outer(a), C = outer(b);
    return a.y0 < b.y1 && b.y0 < a.y1 && Math.max(a.y1, b.y1) - Math.min(a.y0, b.y0) <= SHAPE.HMAX && A.x0 - C.x1 < SHAPE.GAP && C.x0 - A.x1 < SHAPE.GAP;
  };
  const mergeAll = () => {
    for (let guard = 0; guard < 50; guard++) {
      let changed = false;
      for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
        if (!join(B[i], B[j])) continue;
        B[i] = union(B[i], B[j]); B.splice(j, 1); j = i; changed = true;
      }
      if (!changed) break;
    }
  };
  mergeAll();
  // 3) 延ばす: 空いている側へ。部屋の外へは延ばさない（ただし部屋より長くはできないので、その時は部屋の幅まで）
  for (let guard = 0; guard < 30; guard++) {
    let changed = false;
    for (let i = 0; i < B.length; i++) {
      const b = B[i]; let d = needLen(b) - (outer(b).x1 - outer(b).x0);
      if (d <= 0) continue;
      changed = true;
      const free = (x0: number, x1: number) => !B.some((c, j) => j !== i && touch({ ...b, x0, x1 }, c));
      // 左右に 4px ずつ交互に（塞がれた側はあきらめて反対へ）
      let L = true, R = true;
      while (d > 0 && (L || R)) {
        const st = Math.min(4, d);
        if (L && b.x0 - capOf(b) - st >= -8 && free(b.x0 - st, b.x1)) { b.x0 -= st; d -= st; } else L = false;
        if (d <= 0) break;
        const st2 = Math.min(4, d);
        if (R && b.x1 + capOf(b) + st2 <= r.pw + 8 && free(b.x0, b.x1 + st2)) { b.x1 += st2; d -= st2; } else R = false;
      }
      if (d > 0) {
        // 塞がれた: 触れる帯とまとめる（高さが HMAX を越えても、帯の数を増やさないことを優先）。部屋の幅で足りない時はそのまま
        const k = B.findIndex((c, j) => j !== i && touch({ ...b, x0: b.x0 - d, x1: b.x1 + d }, c));
        if (k >= 0 && Math.max(b.y1, B[k].y1) - Math.min(b.y0, B[k].y0) <= SHAPE.HMAX) { B[i] = union(b, B[k]); B.splice(k, 1); }
        else { b.x0 -= d / 2; b.x1 += d / 2; } // 延ばして重なる分は 4) で上下に分ける
      }
    }
    if (!changed) break;
  }
  // 同じ帯に完全に含まれる帯は捨てる
  B = B.filter((b, i) => !B.some((c, j) => j !== i && c.x0 <= b.x0 && c.x1 >= b.x1 && c.y0 <= b.y0 && c.y1 >= b.y1 && (j < i || c.x0 !== b.x0 || c.x1 !== b.x1 || c.y0 !== b.y0 || c.y1 !== b.y1)));
  // 4) 触れ合う帯を上下に分ける（芯を縮めるだけ。長さは変えないので長さ/高さは悪くならない）。
  //    分け目（上の帯の下辺〜下の帯の上辺、波を含む）は立てる面の ±13・危険物の真上 50 に掛けない（足元に地の線を出さない）。掛かる所しかなければ分けずに重ねたままにする
  const sep = 2 * SHAPE.WAVE + SHAPE.SEP, W = SHAPE.WAVE;
  const stands = standRuns(rt), hazards = hazardRuns(rt);
  const okEdge = (b: VeilBand, e0: number, e1: number) => {
    const o = outer(b);
    for (const u of stands) if (u.x0 - 52 < o.x1 && u.x1 + 52 > o.x0 && u.y > e0 - 13 && u.y < e1 + 13) return false;
    for (const u of hazards) if (u.x0 - 8 < o.x1 && u.x1 + 8 > o.x0 && u.y - 50 < e1 && u.y + 2 > e0) return false;
    return true;
  };
  // 縮めた帯が、もともと覆っていた立てる面・危険物を覆い続けるか
  const keeps = (b: VeilBand, y0: number, y1: number) => {
    const o = outer(b);
    for (const u of stands) if (u.x0 - 52 < o.x1 && u.x1 + 52 > o.x0 && u.y >= b.y0 && u.y <= b.y1 && !(u.y >= y0 && u.y <= y1)) return false;
    for (const u of hazards) if (u.x0 - 8 < o.x1 && u.x1 + 8 > o.x0 && u.y >= b.y0 && u.y - 50 <= b.y1 && !(u.y - 50 >= y0 && u.y <= y1 + 16)) return false;
    return true;
  };
  const keep = new Set<string>();
  for (let guard = 0; guard < 200; guard++) {
    let changed = false;
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      if (!touch(B[i], B[j])) continue;
      let a = B[i], c = B[j];
      const id = [a, c].map((v) => `${v.x0},${v.y0}`).sort().join('|');
      if (keep.has(id)) continue;
      if (a.y0 + a.y1 > c.y0 + c.y1) [a, c] = [c, a]; // a が上
      const m0 = (Math.max(a.y0, Math.min(a.y1, c.y0)) + Math.min(c.y1, Math.max(c.y0, a.y1))) / 2;
      let done = false;
      for (let k = 0; k <= 40 && !done; k++) for (const sg of k ? [-1, 1] : [1]) {
        const mid = Math.round(m0 + sg * k);
        const ny1 = Math.min(a.y1, Math.floor(mid - sep / 2)), ny0 = Math.max(c.y0, Math.ceil(mid + sep / 2));
        if (ny1 - a.y0 < SHAPE.MIN_H || c.y1 - ny0 < SHAPE.MIN_H) continue;
        if (!okEdge(a, ny1, ny1 + W) || !okEdge(c, ny0 - W, ny0) || !keeps(a, a.y0, ny1) || !keeps(c, ny0, c.y1)) continue; // 縮めない側の辺も、相手が退いて地の上に出るので調べる
        a.y1 = ny1; c.y0 = ny0; done = true; changed = true; break;
      }
      if (!done) keep.add(id); // 分けられない: 重ねたまま（1 つの塊になる）
    }
    if (!changed) break;
  }
  return B;
}

/** 帯 1 枚の輪郭: 上下の辺はゆるく大きく波打つ（長さ 32〜60px の弧を交互に外へ 2.5〜5.5px 膨らませる。すやり霞の上辺・下辺のうねり）、両端は半楕円 */
function bandPath(x: CanvasRenderingContext2D, R: () => number, b: VeilBand) {
  const cap = capOf(b), yc = (b.y0 + b.y1) / 2, hh = (b.y1 - b.y0) / 2;
  const cuts = (): number[] => { const out = [b.x0]; let px = b.x0; while (b.x1 - px > 70) { px += 32 + R() * 28; out.push(px); } out.push(b.x1); return out; };
  const amp = (i: number) => (i % 2 ? 2.5 + R() * 1.5 : 3.5 + R() * (SHAPE.WAVE - 3.5));
  const top = cuts(), bot = cuts();
  x.moveTo(b.x0, b.y0);
  for (let i = 1; i < top.length; i++) { const a = top[i - 1], c = top[i]; x.quadraticCurveTo((a + c) / 2 + (R() - 0.5) * (c - a) * 0.3, b.y0 - amp(i) * 2, c, b.y0); }
  x.ellipse(b.x1, yc, cap, hh, 0, -Math.PI / 2, Math.PI / 2);
  for (let i = bot.length - 2; i >= 0; i--) { const a = bot[i + 1], c = bot[i]; x.quadraticCurveTo((a + c) / 2 + (R() - 0.5) * (a - c) * 0.3, b.y1 + amp(i + 1) * 2, c, b.y1); }
  x.ellipse(b.x0, yc, cap, hh, 0, Math.PI / 2, Math.PI * 1.5);
  x.closePath();
}

/** 足元霞の色（§4.4: その部屋の L4 近霞の色相。上縁色は使わない）。地との色差は ΔE76 ≥ 7（置く時の α0.8 の後）、明度は地 +7（α の後 +5.6）に揃える:
 *  霞の明るい面と地の明度差を 8 未満に抑えて、霞の上辺が「棚の天面」の段に見えないようにする（色相・彩度の差で霞と分かる）。
 *  A1 胡粉 / A2 銀泥寄りの藍 / A3 煤の薄墨 / A4 白緑寄り / A5 鈍色 / A6 金雲 / A7 胡粉＋白群 / A8 地に寄せた紫 */
const VEIL_FILL: Record<string, string> = { A1: '#dbd5c6', A2: '#2e3248', A3: '#3f2f28', A4: '#2e452a', A5: '#302b24', A6: '#c8ae72', A7: '#d0e2ee', A8: '#201027' }; // A8 は地 +5（黒紙の背景の帯 ≤17 に窓の平均を収める。色差は紫の彩度で取る）
export function veilColors(area: string): { fill: string; line: string; dark: boolean } {
  const dark = styleOf(area).dark;
  // 縁の線: 暗い地は銀泥、明るい地は金泥（A6 は金雲の縁の金泥）。細く淡く（霞の縁を 1 段で切るだけ。線そのものが横線に見えない濃さ）
  // A8 の黒い地では銀泥の線を淡く（線だけが横線として立たないように）。A7 は金泥を混ぜると上縁色（胡粉の雪）に近い暖色の画素ができるので、A7 の線色（鼠）にする
  return { fill: VEIL_FILL[area] ?? VEIL_FILL.A1, line: dark ? rgba(P.gindei, area === 'A8' ? 0.18 : 0.3) : area === 'A6' ? rgba(P.kindei, 0.6) : area === 'A7' ? rgba(styleOf('A7').line, 0.4) : rgba(P.kindei, 0.4), dark };
}

/** 焼いた足元霞: 重なり合う帯の塊ごとに、その外接矩形（部屋の内側に切り詰める）の大きさで 1 枚ずつ焼く（部屋全体の大きさのキャンバスを作らない） */
export interface VeilArt { parts: { b: Baked; x: number; y: number }[] }

/** 足元霞を焼く: L4 近霞の色の帯（不透明で焼き、置く時に α を掛ける）＋静止の金砂子＋0.5px の縁の線。ぼかさない。
 *  tiles を渡すとそのタイルで帯を決める（B8 の床のように実行時に変わる部屋は、変わる前の形で決めて焼き直さない） */
export function bakeVeil(r: RoomRT, s: number, tiles?: string[][]): VeilArt {
  const bands = veilBands(r, tiles), col = veilColors(r.def.area);
  const R = rng(hashStr(r.def.id + 'veil'));
  // 重なる帯（外接矩形が触れるもの）を塊にまとめる
  const grp = bands.map((_, i) => i);
  const root = (i: number): number => (grp[i] === i ? i : (grp[i] = root(grp[i])));
  for (let i = 0; i < bands.length; i++) for (let j = i + 1; j < bands.length; j++) {
    const A = outer(bands[i]), B = outer(bands[j]);
    if (A.x0 - 2 < B.x1 && B.x0 - 2 < A.x1 && A.y0 - 2 < B.y1 && B.y0 - 2 < A.y1) grp[root(i)] = root(j);
  }
  const clusters = new Map<number, VeilBand[]>();
  bands.forEach((v, i) => { const k = root(i); const c = clusters.get(k); if (c) c.push(v); else clusters.set(k, [v]); });
  const parts: VeilArt['parts'] = [];
  for (const cl of clusters.values()) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const v of cl) { const o = outer(v); x0 = Math.min(x0, o.x0 - 2); y0 = Math.min(y0, o.y0 - 2); x1 = Math.max(x1, o.x1 + 2); y1 = Math.max(y1, o.y1 + 2); }
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(r.pw, Math.ceil(x1)); y1 = Math.min(r.ph, Math.ceil(y1));
    if (x1 <= x0 || y1 <= y0) continue;
    const b = bake(x1 - x0, y1 - y0, s), x = b.x;
    x.translate(-x0, -y0);
    const path = () => { x.beginPath(); for (const v of cl) bandPath(x, rng(hashStr(r.def.id + 'veil' + Math.round(v.x0) + ':' + v.y0)), v); };
    // 縁の線（外側 0.5px が残る）→ 帯の和を不透明で塗る（重なった帯の内側の縁の線は塗りの下に消える）
    x.strokeStyle = col.line; x.lineWidth = 1.2; path(); x.stroke();
    x.fillStyle = col.fill; path(); x.fill('nonzero');
    // 金砂子（静止。§4.3 の密度）: 帯の芯の矩形は必ず霞の内側（波と丸みは外へ出す）なので、芯の中にだけ撒けば切り抜きが要らない
    for (const v of cl) sunago(x, R, v.x0 + 2, v.y0 + 2, v.x1 - v.x0 - 4, v.y1 - v.y0 - 4, r.def.area === 'A8' ? 200 : col.dark ? 120 : 40, col.dark ? 0.7 : 0.85);
    parts.push({ b, x: x0, y: y0 });
  }
  return { parts };
}
/** 焼いた足元霞を置く（ctx はワールド座標。画面に掛かる塊だけ） */
export function drawVeil(ctx: CanvasRenderingContext2D, v: VeilArt, cx: number, cy: number, alpha: number) {
  const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * alpha;
  for (const p of v.parts) {
    if (p.x > cx + VIEW_W || p.y > cy + VIEW_H || p.x + p.b.w < cx || p.y + p.b.h < cy) continue;
    ctx.drawImage(p.b.c, 0, 0, p.b.c.width, p.b.c.height, p.x, p.y, p.b.w, p.b.h);
  }
  ctx.globalAlpha = a0;
}

/** 足場オーバーレイ（AD 確認用）: 立てる面の上辺をシアン 1px、危険物の範囲をマゼンタ 1px。ctx はワールド座標 */
export function drawFootingOverlay(ctx: CanvasRenderingContext2D, r: RoomRT, color: 'r' | 'b') {
  ctx.save();
  ctx.fillStyle = '#00e5ff';
  for (const u of standRuns(r)) {
    const c = r.tiles[u.y / TILE][u.x0 / TILE];
    if ((c === 'r' || c === 'b') && c !== color) continue; // 非実体の色ブロックは立てない
    ctx.fillRect(u.x0, u.y - 0.5, u.x1 - u.x0, 1);
  }
  ctx.strokeStyle = '#ff2bd6'; ctx.lineWidth = 1;
  for (const u of hazardRuns(r)) ctx.strokeRect(u.x0 + 0.5, u.y + 0.5, u.x1 - u.x0 - 1, u.h - 1);
  ctx.restore();
}
