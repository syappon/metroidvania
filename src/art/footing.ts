// 足場の文法（ART_BIBLE §2.4-2 Round 3 改訂・§9.3）: 立てる面と危険物の範囲をタイルから読む（読むだけ。当たり判定には触らない）
// - 足元霞（背景の層の最後に置く、部屋に固定のすやり霞）: 立てる面の ±12px・水平 48px と危険物の真上 48px の背景を霞で切る
// - 足場オーバーレイ（AD 確認用のデバッグ表示）: 立てる面の上辺をシアン 1px、危険物の範囲をマゼンタ 1px
import { TILE } from '../constants';
import type { RoomRT } from '../world';
import { Baked, bake, rng, hashStr } from './core';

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

/** 足元霞の帯（すやり霞の形: 両端は丸く、上下の辺はわずかに波打つ。波は外側にだけ出して内側の寸法を保つ） */
function band(x: CanvasRenderingContext2D, R: () => number, x0: number, x1: number, yc: number, hh: number) {
  const l = x0, rr = x1, t = yc - hh, b = yc + hh;
  if (rr - l < hh * 2 + 2) { x.moveTo(rr, yc); x.ellipse((l + rr) / 2, yc, Math.max(hh, (rr - l) / 2), hh, 0, 0, Math.PI * 2); return; }
  x.moveTo(l + hh, t);
  const n = Math.max(1, Math.round((rr - l - 2 * hh) / 30));
  for (let i = 1; i <= n; i++) { const px = l + hh + (rr - l - 2 * hh) * i / n, mx = px - (rr - l - 2 * hh) / n / 2; x.quadraticCurveTo(mx, t - 1 - R() * 3, px, t); }
  x.arc(rr - hh, yc, hh, -Math.PI / 2, Math.PI / 2);
  for (let i = n - 1; i >= 0; i--) { const px = l + hh + (rr - l - 2 * hh) * i / n, mx = px + (rr - l - 2 * hh) / n / 2; x.quadraticCurveTo(mx, b + 1 + R() * 3, px, b); }
  x.arc(l + hh, yc, hh, Math.PI / 2, Math.PI * 1.5);
  x.closePath();
}

/** 足元霞の範囲（§2.4-2 の配置の範囲に余白を足す）: 立てる面 ±12 → 帯の半分の高さ 19（＋ぼかし 3）、水平 48 → 56。危険物の真上 48 → 57 */
export const VEIL = { hh: 19, ext: 56, hz: 57 };

/** 足元霞を部屋の大きさで焼く（料紙の地そのもので塗る＝背景を「描かない所」にする）。毎フレームは画面分を切り出して置くだけ */
export function bakeVeil(r: RoomRT, s: number, paper: (x: CanvasRenderingContext2D) => CanvasPattern, alpha: number): Baked {
  const b = bake(r.pw, r.ph, s), x = b.x;
  const st = standRuns(r), hz = hazardRuns(r);
  const shapes = (g: number) => {
    const R = rng(hashStr(r.def.id + 'veil'));
    x.beginPath();
    for (const u of st) band(x, R, u.x0 - VEIL.ext - g, u.x1 + VEIL.ext + g, u.y, VEIL.hh + g);
    for (const u of hz) { const hh = (VEIL.hz + 16) / 2 + g, yc = u.y - VEIL.hz + (VEIL.hz + 16) / 2; band(x, R, u.x0 - hh + 4 - g, u.x1 + hh - 4 + g, yc, hh); }
  };
  x.fillStyle = paper(x);
  // 端だけ 2 段の淡い縁でぼかす（§4.4: 霞の端の 4px のぼかしはキャッシュ前提で可）
  for (const [g, a] of [[3, 0.25], [1.5, 0.45]] as const) { x.globalAlpha = alpha * a; shapes(g); x.fill('nonzero'); }
  x.globalAlpha = alpha; shapes(0); x.fill('nonzero');
  x.globalAlpha = 1;
  return b;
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
