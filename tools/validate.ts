// 部屋データ検証: 寸法・未定義タイル・出入口の整合・接続の双方向性・グリッド重なり・アイテム配置
import { ROOM_LIST, ROOMS, AREAS } from '../src/rooms';
import { ITEMS, ITEM_BY_ID, BOSSES } from '../src/items';
import type { RoomDef, ExitDef } from '../src/rooms/types';
import { isEnemyKind } from '../src/enemies';

declare const process: { exit(code: number): never; exitCode?: number };

const TILES = new Set('.#I=^xh|~orbw'.split(''));
const SOLID = new Set('#Ixh'.split(''));
const KINDS = new Set(['item', 'save', 'warp', 'boss', 'lore', 'door', 'shortcut', 'gate', 'grains', 'crusher']);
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
      if (!en.props?.key && !en.props?.oneWay) W(`${r.id}: door に key も oneWay もない`);
    }
    if (en.kind === 'gate' && !en.props?.req) E(`${r.id}: gate に req がない`);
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

// --- エリア集計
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

console.log(`validate: 部屋 ${ROOM_LIST.length} / アイテム定義 ${ITEMS.length} / 配置済み ${placed.size}`);
for (const w of warns) console.log('  WARN ' + w);
for (const e of errors) console.log('  ERROR ' + e);
if (errors.length) { console.log(`validate: NG (${errors.length} errors)`); process.exit(1); }
console.log(`validate: OK (${warns.length} warnings)`);
