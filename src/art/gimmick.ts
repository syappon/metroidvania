// 毎フレーム状態の変わるタイル: 朱/藍の染め替えブロック（§2.5）と上昇気流 `w`（§2.3）
// ブロックは「隣接の形 × 色 × 実体/非実体」の 16×16 を実解像度で焼いてキャッシュし、毎フレームは drawImage だけ
import { TILE, VIEW_H, VIEW_W } from '../constants';
import type { RoomRT } from '../world';
import { Baked, P, bake, rgba } from './core';

const cache = new Map<string, Baked>();
const RAD = 1; // 角丸 1px

/** 露出した辺の bit: 1=上 2=右 4=下 8=左 */
function outlinePath(x: CanvasRenderingContext2D, m: number, inset: number) {
  const a = inset, b = TILE - inset, U = !!(m & 1), Rt = !!(m & 2), D = !!(m & 4), L = !!(m & 8);
  const tl = U && L ? RAD : 0, tr = U && Rt ? RAD : 0, br = D && Rt ? RAD : 0, bl = D && L ? RAD : 0;
  const x0 = L ? a : 0, x1 = Rt ? b : TILE, y0 = U ? a : 0, y1 = D ? b : TILE;
  x.beginPath();
  x.moveTo(x0, y0 + tl);
  if (tl) x.arcTo(x0, y0, x0 + tl, y0, tl);
  x.lineTo(x1 - tr, y0); if (tr) x.arcTo(x1, y0, x1, y0 + tr, tr);
  x.lineTo(x1, y1 - br); if (br) x.arcTo(x1, y1, x1 - br, y1, br);
  x.lineTo(x0 + bl, y1); if (bl) x.arcTo(x0, y1, x0, y1 - bl, bl);
  x.closePath();
}
/** 露出した辺だけをなぞる（角丸は両側が露出した角だけ） */
function edgeStroke(x: CanvasRenderingContext2D, m: number, inset: number) {
  const a = inset, b = TILE - inset, U = !!(m & 1), Rt = !!(m & 2), D = !!(m & 4), L = !!(m & 8);
  const tl = U && L ? RAD : 0, tr = U && Rt ? RAD : 0, br = D && Rt ? RAD : 0, bl = D && L ? RAD : 0;
  x.beginPath();
  if (U) { x.moveTo(L ? a + tl : 0, a); x.lineTo(Rt ? b - tr : TILE, a); if (tr) x.arcTo(b, a, b, a + tr, tr); }
  if (Rt) { x.moveTo(b, U ? a + tr : 0); x.lineTo(b, D ? b - br : TILE); if (br) x.arcTo(b, b, b - br, b, br); }
  if (D) { x.moveTo(Rt ? b - br : TILE, b); x.lineTo(L ? a + bl : 0, b); if (bl) x.arcTo(a, b, a, b - bl, bl); }
  if (L) { x.moveTo(a, D ? b - bl : TILE); x.lineTo(a, U ? a + tl : 0); if (tl) x.arcTo(a, a, a + tl, a, tl); }
  x.stroke();
}
/** 截金の襷格子（45° の 0.5px、4px 間隔。ワールド座標で揃うのでブロックをまたいで連続する） */
function lattice(x: CanvasRenderingContext2D, color: string) {
  x.strokeStyle = color; x.lineWidth = 0.5; x.lineCap = 'butt'; x.beginPath();
  for (let k = -TILE; k <= TILE * 2; k += 4) { x.moveTo(k, 0); x.lineTo(k + TILE, TILE); x.moveTo(k, TILE); x.lineTo(k + TILE, 0); }
  x.stroke(); x.lineCap = 'round';
}

type Kind = 'solid' | 'ghost' | 'base' | 'lat';
function sprite(c: 'r' | 'b', kind: Kind, m: number, s: number): Baked {
  const key = c + kind + m + ':' + s;
  const hit = cache.get(key); if (hit) return hit;
  const b = bake(TILE, TILE, s), x = b.x;
  const col = c === 'r' ? P.shuBlock : P.aiBlock, kin = c === 'r' ? P.kindei : P.gindei;
  if (kind === 'ghost') { // 非実体: 塗り α0.18、截金の破線（2px 線・2px 空き、0.75px）だけ
    outlinePath(x, m, 0.4); x.fillStyle = rgba(col, 0.18); x.fill();
    x.setLineDash([2, 2]); x.lineDashOffset = 0; x.strokeStyle = kin; x.lineWidth = 0.75; edgeStroke(x, m, 0.5); x.setLineDash([]);
  } else if (kind === 'lat') { // 切替の瞬間に走らせる格子だけ
    outlinePath(x, m, 1); x.save(); x.clip(); lattice(x, kin); x.restore();
  } else { // 実体: 平滑なベタ（粒・層線・皴なし）＋截金の襷格子＋墨 1px の輪郭、角は 1px の角丸
    outlinePath(x, m, 0); x.fillStyle = col; x.fill();
    if (kind === 'solid') { outlinePath(x, m, 1); x.save(); x.clip(); lattice(x, kin); x.restore(); }
    x.strokeStyle = P.sumi; x.lineWidth = 1; edgeStroke(x, m, 0.5);
  }
  cache.set(key, b);
  return b;
}

/** 部屋入場の焼き込みと同じフレームで、その部屋で使う形のブロックを先に焼く（初回描画のつかえを避ける） */
export function prepDye(r: RoomRT, s: number) {
  const T = (x: number, y: number) => (x < 0 || y < 0 || x >= r.tw || y >= r.th ? '' : r.tiles[y][x]);
  for (let ty = 0; ty < r.th; ty++) for (let tx = 0; tx < r.tw; tx++) {
    const c = r.tiles[ty][tx]; if (c !== 'r' && c !== 'b') continue;
    const m = (T(tx, ty - 1) !== c ? 1 : 0) | (T(tx + 1, ty) !== c ? 2 : 0) | (T(tx, ty + 1) !== c ? 4 : 0) | (T(tx - 1, ty) !== c ? 8 : 0);
    for (const k of ['solid', 'ghost', 'base', 'lat'] as const) sprite(c, k, m, s);
  }
}

const sw = { room: null as RoomRT | null, color: '' as string, t0: -1 };
const SWITCH = 0.15;

export function drawDyeBlocks(ctx: CanvasRenderingContext2D, r: RoomRT, s: number, time: number, cx: number, cy: number) {
  // 切り替えの瞬間（描画側で追う。状態は読むだけ）
  if (sw.room !== r) { sw.room = r; sw.color = r.color; sw.t0 = -1; }
  else if (sw.color !== r.color) { sw.color = r.color; sw.t0 = time; }
  const k = sw.t0 >= 0 ? (time - sw.t0) / SWITCH : 1;
  const tx0 = Math.max(0, Math.floor(cx / TILE)), tx1 = Math.min(r.tw - 1, Math.floor((cx + VIEW_W) / TILE));
  const ty0 = Math.max(0, Math.floor(cy / TILE)), ty1 = Math.min(r.th - 1, Math.floor((cy + VIEW_H) / TILE));
  const T = (x: number, y: number) => (x < 0 || y < 0 || x >= r.tw || y >= r.th ? '' : r.tiles[y][x]);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const c = r.tiles[ty][tx];
    if (c !== 'r' && c !== 'b') continue;
    const m = (T(tx, ty - 1) !== c ? 1 : 0) | (T(tx + 1, ty) !== c ? 2 : 0) | (T(tx, ty + 1) !== c ? 4 : 0) | (T(tx - 1, ty) !== c ? 8 : 0);
    const X = tx * TILE, Y = ty * TILE, solid = r.color === c;
    if (!solid) { draw(ctx, sprite(c, 'ghost', m, s), X, Y); continue; }
    if (k >= 1) { draw(ctx, sprite(c, 'solid', m, s), X, Y); continue; }
    // 実体になった側: 格子が左上から右下へ走る（画面の対角で進む）
    draw(ctx, sprite(c, 'base', m, s), X, Y);
    const front = (k * 1.15) * (VIEW_W + VIEW_H) + cx + cy - (X + Y);
    if (front <= 0) continue;
    if (front >= 2 * TILE) { draw(ctx, sprite(c, 'lat', m, s), X, Y); continue; }
    ctx.save(); ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X + front, Y); ctx.lineTo(X, Y + front); ctx.closePath(); ctx.clip();
    draw(ctx, sprite(c, 'lat', m, s), X, Y);
    ctx.restore();
  }
}
function draw(ctx: CanvasRenderingContext2D, b: Baked, X: number, Y: number) { ctx.drawImage(b.c, X, Y, TILE, TILE); }

/** 上昇気流: 胡粉の細い霞の筋が下から上へ（α0.35、幅 2px、長さ 10〜24px）。金地（A6）は胡粉を濃くし檜皮の細線を添える */
export function drawUpdrafts(ctx: CanvasRenderingContext2D, r: RoomRT, area: string, time: number, cx: number, cy: number) {
  const tx0 = Math.max(0, Math.floor(cx / TILE)), tx1 = Math.min(r.tw - 1, Math.floor((cx + VIEW_W) / TILE));
  const ty0 = Math.max(0, Math.floor(cy / TILE)), ty1 = Math.min(r.th - 1, Math.floor((cy + VIEW_H) / TILE) + 1);
  const gold = area === 'A6';
  const segs: number[] = [];
  for (let tx = tx0; tx <= tx1; tx++) {
    // 列ごとに縦の連なりを見て、連なりの中だけに筋を流す（壁へはみ出さない）
    let ty = ty0;
    while (ty <= ty1) {
      if (r.tiles[ty][tx] !== 'w') { ty++; continue; }
      let a = ty; while (a > 0 && r.tiles[a - 1][tx] === 'w') a--;
      let b = ty; while (b < r.th - 1 && r.tiles[b + 1][tx] === 'w') b++;
      const top = a * TILE, bot = (b + 1) * TILE;
      for (let i = 0; i < 2; i++) { // 1 列に 2 系統（位置と速さをずらす）
        const h = (tx * 7919 + i * 104729) >>> 0, hx = (h % 97) / 97, sp = 34 + (h % 23);
        const xx = tx * TILE + 3 + hx * 9 + i * 3;
        for (let y = bot - ((time * sp + (h % 211)) % 40); y > top - 24; y -= 40) {
          const len = 10 + ((h >> 3) % 15), y0 = Math.max(top, y - len), y1 = Math.min(bot, y);
          if (y1 - y0 > 2 && y1 > cy && y0 < cy + VIEW_H) segs.push(xx + Math.sin(time * 1.3 + y * 0.05 + i) * 0.8, y0, y1);
        }
      }
      ty = b + 1;
    }
  }
  if (!segs.length) return;
  ctx.save();
  const col = P.gofun;
  // 頭（上端）は細く薄く、尾は太い（筆の払い）
  for (const [k0, k1, w, a] of [[0, 0.35, 0.9, 0.22], [0.35, 1, 2, 0.35]] as const) {
    ctx.fillStyle = rgba(col, gold ? a * 1.7 : a);
    ctx.beginPath();
    for (let i = 0; i < segs.length; i += 3) { const x = segs[i], y0 = segs[i + 1], y1 = segs[i + 2], L = y1 - y0; ctx.rect(x - w / 2, y0 + L * k0, w, L * (k1 - k0)); }
    ctx.fill();
  }
  if (gold) { // 金地: 筋の片側に檜皮の髪の毛ほどの線（胡粉が金に沈まないように）
    ctx.fillStyle = rgba(P.hiwada, 0.45); ctx.beginPath();
    for (let i = 0; i < segs.length; i += 3) { const x = segs[i], y0 = segs[i + 1], y1 = segs[i + 2]; ctx.rect(x + 1, y0 + (y1 - y0) * 0.3, 0.5, (y1 - y0) * 0.7); }
    ctx.fill();
  }
  ctx.restore();
}
