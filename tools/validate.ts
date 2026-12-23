// 部屋データ検証: 寸法・未定義タイル・出入口の整合・接続の双方向性・グリッド重なり・アイテム配置
import { ROOM_LIST, ROOMS, AREAS } from '../src/rooms';
import { ITEMS, ITEM_BY_ID, BOSSES } from '../src/items';
import type { RoomDef, ExitDef } from '../src/rooms/types';
import { isEnemyKind } from '../src/enemies';
import { PLAYER_W, PLAYER_H, TILE } from '../src/constants';

declare const process: { exit(code: number): never; exitCode?: number };

import { DECO_KINDS } from '../src/deco';
const TILES = new Set('.#I=^xh|~orbw'.split(''));
const SOLID = new Set('#Ixh'.split(''));
const KINDS = new Set(['item', 'save', 'warp', 'boss', 'lore', 'door', 'shortcut', 'gate', 'grains', 'crusher', 'npc']);
const errors: string[] = []; const warns: string[] = [];
const E = (m: string) => errors.push(m); const W = (m: string) => warns.push(m);

const opposite: Record<string, string> = { L: 'R', R: 'L', U: 'D', D: 'U' };

function edgeTile(r: RoomDef, side: string, i: number): string {
  const tw = r.w * 30, th = r.h * 17;
  if (side === 'L') return r.tiles[i]?.[0] ?? '#';
  if (side === 'R') return r.tiles[i]?.[tw - 1] ?? '#';
  if (side === 'U') return r.tiles[0]?.[i] ?? '#';
  return r.tiles[th - 1]?.[i] ?? '#';
}
function opening(r: RoomDef, e: ExitDef): [number, number] | null {
  const max = e.side === 'L' || e.side === 'R' ? r.h * 17 : r.w * 30;
  if (e.at < 0 || e.at >= max) return null;
  if (SOLID.has(edgeTile(r, e.side, e.at))) return null;
  let a = e.at, b = e.at;
  while (a - 1 >= 0 && !SOLID.has(edgeTile(r, e.side, a - 1))) a--;
  while (b + 1 < max && !SOLID.has(edgeTile(r, e.side, b + 1))) b++;
  return [a, b];
}

// --- 部屋単体
const cells = new Map<string, string>();
const placed = new Map<string, string>();
for (const r of ROOM_LIST) {
  const tw = r.w * 30, th = r.h * 17;
  if (!AREAS[r.area]) E(`${r.id}: 未知のエリア ${r.area}`);
  if (!r.id.startsWith(r.area + '_')) E(`${r.id}: id とエリアが不一致`);
  if (r.w < 1 || r.w > 3 || r.h < 1 || r.h > 3) E(`${r.id}: 画面数 ${r.w}x${r.h} が範囲外`);
  if (r.tiles.length !== th) E(`${r.id}: 行数 ${r.tiles.length} != ${th}`);
  r.tiles.forEach((row, y) => {
    if (row.length !== tw) E(`${r.id}: 行${y} の幅 ${row.length} != ${tw}`);
    for (let x = 0; x < row.length; x++) if (!TILES.has(row[x])) E(`${r.id}: 未定義タイル '${row[x]}' @${x},${y}`);
  });
  for (let dx = 0; dx < r.w; dx++) for (let dy = 0; dy < r.h; dy++) {
    const k = `${r.gx + dx},${r.gy + dy}`;
    if (cells.has(k)) E(`${r.id}: グリッド ${k} が ${cells.get(k)} と重なる`); else cells.set(k, r.id);
  }
  // 縁の穴は必ず出口の開口部であること
  const covered = new Set<string>();
  for (const e of r.exits) {
    const op = opening(r, e);
    if (!op) { E(`${r.id}: 出口 ${e.side}${e.at} の縁が開いていない`); continue; }
    for (let i = op[0]; i <= op[1]; i++) covered.add(e.side + i);
  }
  for (const side of ['L', 'R', 'U', 'D']) {
    const max = side === 'L' || side === 'R' ? th : tw;
    for (let i = 0; i < max; i++) if (!SOLID.has(edgeTile(r, side, i)) && !covered.has(side + i)) E(`${r.id}: 縁 ${side}${i} が開いているが出口がない`);
  }
  // エンティティ
  for (const en of r.entities) {
    if (!KINDS.has(en.kind) && !isEnemyKind(en.kind)) E(`${r.id}: 未知のエンティティ ${en.kind}`);
    if (en.x < 0 || en.y < 0 || en.x >= tw || en.y >= th) E(`${r.id}: ${en.kind} が範囲外 @${en.x},${en.y}`);
    const c = r.tiles[en.y]?.[en.x];
    if (c && SOLID.has(c) && en.kind !== 'gate' && en.kind !== 'shortcut') E(`${r.id}: ${en.kind} が壁の中 @${en.x},${en.y}`);
    if (en.kind === 'item') {
      const id = en.props?.id;
      if (!ITEM_BY_ID[id]) E(`${r.id}: 未定義アイテム ${id}`);
      else if (ITEM_BY_ID[id].area !== r.area) E(`${r.id}: ${id} の配置エリアが表(${ITEM_BY_ID[id].area})と違う`);
      if (placed.has(id)) E(`${id} が重複配置 (${placed.get(id)}, ${r.id})`); placed.set(id, r.id);
    }
    if (en.kind === 'boss') {
      const b = BOSSES[en.props?.id];
      if (!b) E(`${r.id}: 未定義ボス ${en.props?.id}`);
      else {
        if (b.reward !== (en.props?.reward ?? null)) E(`${r.id}: ${en.props?.id} の報酬が表と違う`);
        if (b.reward) { if (placed.has(b.reward)) E(`${b.reward} が重複配置`); placed.set(b.reward, r.id); }
      }
    }
    if (en.kind === 'door') {
      if (!en.props?.id) E(`${r.id}: door に id がない`);
      if (en.props?.key && !ITEM_BY_ID[en.props.key]) E(`${r.id}: door の鍵 ${en.props.key} が未定義`);
      if (!en.props?.key && !en.props?.oneWay && !en.props?.knots) W(`${r.id}: door に key も oneWay もない`);
    }
    if (en.kind === 'gate' && !en.props?.req) E(`${r.id}: gate に req がない`);
    // 色影 E8 は朱/藍の色を持つ（色がないと実体化の判定ができない）
    if (en.kind === 'E8' && en.props?.color !== 'r' && en.props?.color !== 'b') E(`${r.id}: E8 の色(props.color)が r/b でない @${en.x},${en.y}`);
    // 戦闘中だけ能力を貸す部屋（B5 仕立て場 / B6 風切りの塔）: ボスの部屋で、使うタイルがあること
    if (en.props?.dyeField && (en.kind !== 'boss' || !r.tiles.some((row) => /[rb]/.test(row)))) E(`${r.id}: dyeField はボスの部屋で朱/藍ブロックがある時だけ`);
    if (en.props?.windField && (en.kind !== 'boss' || !r.tiles.some((row) => row.includes('w')))) E(`${r.id}: windField はボスの部屋で上昇気流がある時だけ`);
  }
  // 上昇気流 w は柱（連結したかたまり）で置く。浮いた 1 マスの気流は置き間違いとして弾く
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) if (r.tiles[y][x] === 'w') {
    const n = [r.tiles[y - 1]?.[x], r.tiles[y + 1]?.[x], r.tiles[y][x - 1], r.tiles[y][x + 1]].filter((c) => c === 'w').length;
    if (n === 0) E(`${r.id}: 孤立した上昇気流 @${x},${y}`);
  }
}

// --- 接続の双方向性と座標整合
for (const r of ROOM_LIST) {
  for (const e of r.exits) {
    const t = ROOMS[e.to];
    const tArea = e.to.slice(0, 2) as keyof typeof AREAS;
    if (!t) {
      if (AREAS[tArea] && !AREAS[tArea].implemented) W(`${r.id}: 出口 ${e.side}${e.at} → ${e.to} は未実装エリア（スタブ）`);
      else E(`${r.id}: 出口 → ${e.to} が存在しない`);
      continue;
    }
    const back = t.exits.find((b) => b.to === r.id && b.side === opposite[e.side] && b.at === e.toAt && b.toAt === e.at);
    if (!back) E(`${r.id} ${e.side}${e.at} → ${e.to}:${e.toAt}: 逆方向の出口がない（片側だけの接続）`);
    // グリッド座標
    if (e.side === 'R' && t.gx !== r.gx + r.w) E(`${r.id} R → ${t.id}: gx が隣接していない`);
    if (e.side === 'L' && t.gx + t.w !== r.gx) E(`${r.id} L → ${t.id}: gx が隣接していない`);
    if (e.side === 'D' && t.gy !== r.gy + r.h) E(`${r.id} D → ${t.id}: gy が隣接していない`);
    if (e.side === 'U' && t.gy + t.h !== r.gy) E(`${r.id} U → ${t.id}: gy が隣接していない`);
    if (e.side === 'L' || e.side === 'R') {
      if (r.gy * 17 + e.at !== t.gy * 17 + e.toAt) E(`${r.id} ${e.side}${e.at} → ${t.id}:${e.toAt}: グローバル行が一致しない`);
    } else if (r.gx * 30 + e.at !== t.gx * 30 + e.toAt) E(`${r.id} ${e.side}${e.at} → ${t.id}:${e.toAt}: グローバル列が一致しない`);
    const a = opening(r, e), b = opening(t, { side: opposite[e.side] as any, at: e.toAt, to: r.id, toAt: e.at });
    if (a && b) {
      const off = e.side === 'L' || e.side === 'R' ? (t.gy - r.gy) * 17 : (t.gx - r.gx) * 30;
      if (a[0] !== b[0] + off || a[1] !== b[1] + off) W(`${r.id} ${e.side}${e.at} ↔ ${t.id}: 開口部の範囲が違う [${a}] vs [${b[0] + off},${b[1] + off}]`);
    }
  }
}

// --- 出口の通り抜け窓: プレイヤーの当たり判定（幅 0.75・高さ 1.5 タイル → 縦 2 セル）が境界をまたげるか（review R2 重-2）
// 横出口: 自室の内側の列・縁の列・相手の縁の列・相手の内側の列の 4 列すべてで、開口部の中の連続 2 行が空いている行があること
// 縦出口: 開口部の中の同じ列で、自室の境界側 2 行・相手の境界側 2 行がすべて空いている列があること
const BODY_ROWS = Math.ceil(PLAYER_H / TILE), BODY_COLS = Math.ceil(PLAYER_W / TILE);
// ゲートのタイル（脆床 x・隠し壁 h・色ブロック・裂け幕）は能力で通れるので窓に数える。常に通れないのは # と I だけ
const passable = (c: string | undefined) => c !== undefined && c !== '#' && c !== 'I';
for (const r of ROOM_LIST) {
  for (const e of r.exits) {
    const t = ROOMS[e.to]; if (!t) continue;
    const op = opening(r, e); if (!op) continue;
    const tw = r.w * 30, th = r.h * 17, ttw = t.w * 30, tth = t.h * 17;
    let ok = false;
    if (e.side === 'L' || e.side === 'R') {
      const off = (r.gy - t.gy) * 17;
      const cols: [RoomDef, number, number][] = e.side === 'R'
        ? [[r, tw - 2, 0], [r, tw - 1, 0], [t, 0, off], [t, 1, off]]
        : [[r, 1, 0], [r, 0, 0], [t, ttw - 1, off], [t, ttw - 2, off]];
      for (let y = op[0] + BODY_ROWS - 1; y <= op[1] && !ok; y++) {
        ok = cols.every(([rr, x, o]) => { for (let k = 0; k < BODY_ROWS; k++) if (!passable(rr.tiles[y - k + o]?.[x])) return false; return true; });
      }
    } else {
      const off = (r.gx - t.gx) * 30;
      for (let x = op[0]; x + BODY_COLS - 1 <= op[1] && !ok; x++) {
        const rowsA = e.side === 'U' ? [0, 1] : [th - 1, th - 2], rowsB = e.side === 'U' ? [tth - 1, tth - 2] : [0, 1];
        ok = true;
        for (let dx = 0; dx < BODY_COLS; dx++) {
          for (const y of rowsA) if (!passable(r.tiles[y]?.[x + dx]) && r.tiles[y]?.[x + dx] !== '=') ok = false;
          for (const y of rowsB) if (!passable(t.tiles[y]?.[x + dx + off]) && t.tiles[y]?.[x + dx + off] !== '=') ok = false;
        }
      }
    }
    if (!ok) E(`${r.id} ${e.side}${e.at} → ${t.id}: 出口の境界にプレイヤー（${PLAYER_W}×${PLAYER_H}px）が通れる窓がない`);
  }
}

// --- §3.4 Round 2 垂直シャフト規格: 幅 3 固定・上端の開口に張り出し/狭まりなし・抜けた先 3 タイル以内に足場・部屋またぎも全区間 幅 3
// 全部屋をグローバル座標の 1 枚のタイル図にして、「両側を壁に挟まれた幅 ≤ 5（旧規格の上限）の縦の通路」が 6 行以上続くものをシャフトとみなす。
// 除外: 水・上昇気流・つるつる壁 I の通路（別ゲート）、片道足場 = を含む通路（落下口・足場で登る通路で A03 ゲートではない）、
//       上端が脆床 x の通路（重錘で割って降りる落下路）
export const shaftReport: string[] = [];
{
  const G = new Map<number, string>();
  const key = (x: number, y: number) => y * 100000 + x;
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const r of ROOM_LIST) {
    const ox = r.gx * 30, oy = r.gy * 17;
    r.tiles.forEach((row, y) => { for (let x = 0; x < row.length; x++) G.set(key(ox + x, oy + y), row[x]); });
    minX = Math.min(minX, ox); minY = Math.min(minY, oy); maxX = Math.max(maxX, ox + r.w * 30 - 1); maxY = Math.max(maxY, oy + r.h * 17 - 1);
  }
  const at = (x: number, y: number) => G.get(key(x, y)) ?? '#';
  const roomAt = (x: number, y: number) => ROOM_LIST.find((r) => x >= r.gx * 30 && x < (r.gx + r.w) * 30 && y >= r.gy * 17 && y < (r.gy + r.h) * 17);
  const free = (c: string) => !SOLID.has(c);
  // 行ごとの「両側が壁の幅 ≤ 6 の区間」
  type Seg = { y: number; x0: number; x1: number };
  const segs = new Map<number, Seg[]>();
  for (let y = minY; y <= maxY; y++) {
    const list: Seg[] = [];
    let x = minX;
    while (x <= maxX) {
      if (!free(at(x, y))) { x++; continue; }
      let x1 = x; while (x1 + 1 <= maxX && free(at(x1 + 1, y))) x1++;
      if (x1 - x + 1 <= 5 && !free(at(x - 1, y)) && !free(at(x1 + 1, y))) list.push({ y, x0: x, x1 });
      x = x1 + 1;
    }
    segs.set(y, list);
  }
  // 縦につながる区間の鎖
  const used = new Set<Seg>();
  const chains: Seg[][] = [];
  for (let y = minY; y <= maxY; y++) for (const s0 of segs.get(y)!) {
    if (used.has(s0)) continue;
    const ch = [s0]; used.add(s0);
    let cur = s0;
    for (;;) {
      const nx = (segs.get(cur.y + 1) ?? []).filter((s) => s.x0 <= cur.x1 && s.x1 >= cur.x0);
      if (nx.length !== 1 || used.has(nx[0])) break;
      cur = nx[0]; ch.push(cur); used.add(cur);
    }
    if (ch.length >= 6) chains.push(ch);
  }
  for (const ch of chains) {
    const cells: string[] = [];
    for (const s of ch) for (let x = s.x0; x <= s.x1; x++) cells.push(at(x, s.y));
    const walls: string[] = []; for (const s of ch) { walls.push(at(s.x0 - 1, s.y), at(s.x1 + 1, s.y)); }
    const top = ch[0], bot = ch[ch.length - 1];
    const r0 = roomAt(top.x0, top.y), r1 = roomAt(bot.x0, bot.y);
    const name = `${r1?.id ?? '?'}(${bot.x0 - (r1?.gx ?? 0) * 30},${bot.y - (r1?.gy ?? 0) * 17})〜${r0?.id ?? '?'}(${top.x0 - (r0?.gx ?? 0) * 30},${top.y - (r0?.gy ?? 0) * 17})`;
    const capAbove = [...Array(top.x1 - top.x0 + 1)].map((_, i) => at(top.x0 + i, top.y - 1));
    if (capAbove.every((c) => c === '#' || c === 'I')) { shaftReport.push(`除外(上が閉じた袋) ${name} 高さ${ch.length}`); continue; }
    if (cells.some((c) => c === '~' || c === 'w' || c === '=') || walls.includes('I') || capAbove.includes('x') || capAbove.includes('=')) {
      shaftReport.push(`除外 ${name} 高さ${ch.length}`); continue;
    }
    const probs: string[] = [];
    const widths = new Set(ch.map((s) => s.x1 - s.x0 + 1));
    const cols = new Set(ch.map((s) => s.x0));
    if (widths.size !== 1 || !widths.has(3) || cols.size !== 1) probs.push(`幅が 3 で一定でない（幅 ${[...widths].join('/')}・左端の列 ${cols.size} 種）`);
    // 上端: 真上の行で、シャフトの列がすべて空いている（張り出し・狭まりなし）
    if (capAbove.some((c) => !free(c))) probs.push('上端が塞がっている／開口が狭まる');
    else {
      // 抜けた先 3 タイル以内に立てる足場（足元が壁か片道足場、体の 2 セルが空き）
      let foot = false;
      for (let fy = top.y - 4; fy <= top.y - 1 && !foot; fy++) for (let fx = top.x0 - 3; fx <= top.x1 + 3 && !foot; fx++) {
        const below = at(fx, fy + 1);
        if ((below === '#' || below === '=' || below === 'h' || below === 'x') && free(at(fx, fy)) && free(at(fx, fy - 1)) && at(fx, fy) !== '^' && !(fx >= top.x0 && fx <= top.x1 && fy + 1 >= top.y)) foot = true;
      }
      if (!foot) probs.push('上端を抜けた先 3 タイル以内に立てる足場がない');
    }
    shaftReport.push(`${probs.length ? 'NG' : 'OK'} ${name} 高さ${ch.length} 幅${[...widths].join('/')}${probs.length ? ' — ' + probs.join('、') : ''}`);
    if (probs.length) E(`§3.4 竪穴規格: ${name}: ${probs.join('、')}`);
  }
}

// --- 同型部屋の検出（DESIGN「同型部屋の繰り返しを避け、各部屋に発見要素」/ PT R2 §2 H2）
// 同じ画面数（w×h）の部屋どうしで、内側（縁の壁 上下2行・左右1列を除く。床の行は壁でない所だけ）の「空でないタイル」の Jaccard 係数を求める。
// 内側が空っぽの部屋どうしは 100%（箱部屋の繰り返し）とみなす。
// タイルは 固体(# I h x)・足場(=)・棘(^)・水(~)・その他ギミック(| o r b w) に分類し、同じ分類のときだけ一致とする。左右反転も比べて大きい方。
// 70% 以上を WARN。
export const SIMILAR_THRESHOLD = 0.7;
export const similarPairs: string[] = [];
{
  const cat = (c: string) => '#Ihx'.includes(c) ? 1 : c === '=' ? 2 : c === '^' ? 3 : c === '~' ? 4 : c === '.' ? 0 : 5;
  const grids = ROOM_LIST.map((r) => {
    const tw = r.w * 30, th = r.h * 17; const g = new Uint8Array(tw * th);
    for (let y = 2; y < th - 2; y++) for (let x = 1; x < tw - 1; x++) g[y * tw + x] = cat(r.tiles[y][x]);
    // 床の行（th-2）は既定が壁なので、壁でないところ（穴・足場・棘・水）だけを特徴として数える
    for (let x = 1; x < tw - 1; x++) { const c = r.tiles[th - 2][x]; if (c !== '#') g[(th - 2) * tw + x] = 10 + cat(c); }
    return { r, tw, th, g };
  });
  const jac = (a: Uint8Array, b: Uint8Array, tw: number, th: number, mirror: boolean) => {
    let inter = 0, uni = 0;
    for (let y = 2; y < th - 1; y++) for (let x = 1; x < tw - 1; x++) {
      const ca = a[y * tw + x], cb = b[y * tw + (mirror ? tw - 1 - x : x)];
      if (ca || cb) { uni++; if (ca === cb) inter++; }
    }
    return uni ? inter / uni : 1;
  };
  for (let i = 0; i < grids.length; i++) for (let j = i + 1; j < grids.length; j++) {
    const A = grids[i], B = grids[j];
    if (A.r.w !== B.r.w || A.r.h !== B.r.h) continue;
    const v = Math.max(jac(A.g, B.g, A.tw, A.th, false), jac(A.g, B.g, A.tw, A.th, true));
    if (v >= SIMILAR_THRESHOLD) { similarPairs.push(`${A.r.id} ~ ${B.r.id} ${(v * 100).toFixed(0)}%`); W(`同型部屋: ${A.r.id} と ${B.r.id} の内側タイルが ${(v * 100).toFixed(0)}% 一致（基準 ${SIMILAR_THRESHOLD * 100}%）`); }
  }
}

// --- 敵配置の型の繰り返し（PT R2 §2 H2）: 入口直後の E3 針鼠（横出口の内側 8 タイル以内・高さの差 4 以内）と、E6+E3+E1 の三点セット
for (const r of ROOM_LIST) {
  const tw = r.w * 30;
  for (const en of r.entities) if (en.kind === 'E3') for (const e of r.exits) {
    if (e.side !== 'L' && e.side !== 'R') continue;
    const dx = e.side === 'L' ? en.x : tw - 1 - en.x;
    if (dx <= 8 && Math.abs(en.y - (e.at + 3)) <= 4) W(`入口直後の針鼠: ${r.id} の E3(${en.x},${en.y}) が出口 ${e.side}${e.at} から ${dx} タイル`);
  }
  const kinds = new Set(r.entities.map((e) => e.kind));
  if (kinds.has('E6') && kinds.has('E3') && kinds.has('E1')) W(`敵の三点セット: ${r.id} に E6+E3+E1`);
}

// --- エリア集計
// 装飾（deco）: 種類が既知で、部屋の範囲内
for (const r of ROOM_LIST) for (const d of r.deco ?? []) {
  if (!(DECO_KINDS as readonly string[]).includes(d.k)) E(`${r.id}: 未知の装飾 ${d.k}`);
  const tw = r.w * 30, th = r.h * 17;
  if (d.x < -2 || d.y < -2 || d.x > tw + 2 || d.y > th + 2 || (d.w ?? 1) <= 0 || (d.h ?? 1) <= 0) E(`${r.id}: 装飾 ${d.k} が範囲外 (${d.x},${d.y})`);
}

// 片道足場の階段（PT R3 §2: 「片道足場の段が続くだけ」の部屋の再発防止）:
// 片道足場の横の連なりを 1 段とし、「2〜5 行上で、横の隙間が 6 タイル以内」の段へ登れる関係で鎖を作る。鎖が 4 段以上なら警告
const STAIR_MAX = 3;
for (const r of ROOM_LIST) {
  const segs: { y: number; x0: number; x1: number }[] = [];
  r.tiles.forEach((row, y) => { let x = 0; while (x < row.length) { if (row[x] !== '=') { x++; continue; } let x1 = x; while (x1 + 1 < row.length && row[x1 + 1] === '=') x1++; segs.push({ y, x0: x, x1 }); x = x1 + 1; } });
  segs.sort((a, b) => b.y - a.y);
  const len = segs.map(() => 1), prev = segs.map(() => -1);
  for (let j = 0; j < segs.length; j++) for (let i = 0; i < j; i++) {
    const a = segs[i], b = segs[j]; const dy = a.y - b.y;
    if (dy < 2 || dy > 5) continue;
    const gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1) - 1;
    if (gap > 6) continue;
    if (len[i] + 1 > len[j]) { len[j] = len[i] + 1; prev[j] = i; }
  }
  let best = -1; for (let j = 0; j < segs.length; j++) if (best < 0 || len[j] > len[best]) best = j;
  if (best >= 0 && len[best] > STAIR_MAX) {
    const chain: string[] = []; for (let k = best; k >= 0; k = prev[k]) chain.push(`${segs[k].x0}-${segs[k].x1}@${segs[k].y}`);
    W(`${r.id}: 片道足場が縦に ${len[best]} 段の階段状（${chain.reverse().join(' → ')}）。部屋固有の地形で作り直す`);
  }
}

const byArea: Record<string, { rooms: number; saves: number; warps: number; shortcuts: number; items: number }> = {};
for (const r of ROOM_LIST) {
  const s = (byArea[r.area] ??= { rooms: 0, saves: 0, warps: 0, shortcuts: 0, items: 0 });
  s.rooms++;
  for (const e of r.entities) {
    if (e.kind === 'save') s.saves++;
    if (e.kind === 'warp') s.warps++;
    if (e.kind === 'shortcut' || (e.kind === 'door' && e.props?.oneWay)) s.shortcuts++;
  }
}
for (const [id, s] of Object.entries(byArea)) {
  const meta = AREAS[id as keyof typeof AREAS];
  s.items = ITEMS.filter((i) => i.area === id && placed.has(i.id)).length;
  const expect = ITEMS.filter((i) => i.area === id).length;
  if (s.rooms !== meta.rooms) E(`${id}: 部屋数 ${s.rooms} != 設計 ${meta.rooms}`);
  if (s.saves < 3 || s.saves > 4) E(`${id}: セーブ部屋 ${s.saves}（設計 3〜4）`);
  if (s.warps !== 1) E(`${id}: 渡し機 ${s.warps}（設計 1）`);
  if (s.shortcuts < 2) E(`${id}: 一方通行ショートカット ${s.shortcuts}（設計 2以上）`);
  if (s.items !== expect) E(`${id}: アイテム ${s.items}/${expect} 個しか配置されていない`);
  console.log(`  ${id} ${meta.name}: 部屋${s.rooms} セーブ${s.saves} 渡し機${s.warps} 近道${s.shortcuts} アイテム${s.items}/${expect}`);
}
if (ITEMS.length !== 50) E(`アイテム定義が ${ITEMS.length} 個（設計 50）`);
const ids = new Set(ITEMS.map((i) => i.id)); if (ids.size !== ITEMS.length) E('アイテムIDが重複');

for (const l of shaftReport) console.log('  shaft ' + l);
console.log(`validate: 部屋 ${ROOM_LIST.length} / アイテム定義 ${ITEMS.length} / 配置済み ${placed.size}`);
for (const w of warns) console.log('  WARN ' + w);
for (const e of errors) console.log('  ERROR ' + e);
if (errors.length) { console.log(`validate: NG (${errors.length} errors)`); process.exit(1); }
console.log(`validate: OK (${warns.length} warnings)`);
