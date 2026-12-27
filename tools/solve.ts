// 能力ゲートを考慮した到達可能性ソルバー（DESIGN §3.4 のゲート寸法表に基づくタイル抽象モデル）
//
// モデル（厳密な物理シミュではない）:
//  - プレイヤー = 1タイル幅 × 2タイル高（足セル (x,y) と頭セル (x,y-1)）
//  - 地上では 上昇予算 U=3（天上糸 A09 なら 12）、横移動予算 S=5（＝幅4の穴を越える）を持つ
//  - 跳ね糸 A01: 空中で1回 上昇+2・横+3（合計 高さ5 / 幅7）
//  - 疾走ボビン A02: 空中で1回 横+4（跳+疾 で幅10）、裂け幕 | を通過
//  - 張り爪 A03: 空中で通常壁(#)に隣接すると予算回復（壁蹴りで登れる。I は不可）
//  - 重錘 A04: 脆床 x を通過 / 蝋引き外套 A05: ほつれ水 ~ を自由に泳ぐ（未所持なら ~ は危険地帯）
//  - 鉤糸 A06: 7タイル以内・上方の杭 o の真下へ移動
//  - 染め替え A07: 状態に色 c を持つ（0 = 朱が実体: r は壁・足場・張り付き可、b は素通り / 1 = 藍が実体: その逆）。
//    初期は朱（c=0）。A07 があれば、体のセルが切替後の色で埋まらない限りどこでも（空中でも）切り替えられる。
//    色は部屋をまたいで持ち越す。A07 なしでは朱のまま（ゲームも未所持なら部屋に入るたび朱に戻す）
//  - 滑空布 A08: 落下1セルごとに横予算+3、上昇気流 w で上昇可
//  - 落下は自由。落下を始めたら上昇予算は0（二段ジャンプで再上昇）
//  - 未実装エリアは §4.2 の接続表と §5 の「入手に必要」列で抽象的に扱う
import { ROOM_LIST, ROOMS, AREAS } from '../src/rooms';
import { ITEMS, ITEM_BY_ID, BOSSES } from '../src/items';
import type { RoomDef } from '../src/rooms/types';
import { PLAYER_W, PLAYER_H, TILE, CLING_MIN_RUN } from '../src/constants';

/** プレイヤーの当たり判定（タイル単位）: 幅 0.75・高さ 1.5 */
const BODY_W = PLAYER_W / TILE, BODY_H = PLAYER_H / TILE;
/** 足元を行の下端に揃えたときに体が触れる行数（1.5 → 2）。幅 0.75 は 1 列に収まる */
const BODY_ROWS = Math.ceil(BODY_H - 1e-9);
if (Math.ceil(BODY_W - 1e-9) !== 1) throw new Error('solve: 幅 1 タイルを超える当たり判定は未対応');

declare const process: { exit(code: number): never; env: Record<string, string | undefined> };

type Have = Set<string>;
interface State { x: number; y: number; up: number; side: number; dj: number; ad: number; c: number }
interface Seed { room: string; s: State }

const ABSTRACT_LINKS: { from: string; to: string; req: string[]; bosses?: string[] }[] = [
  { from: 'A3', to: 'A5', req: ['A04'] },
  { from: 'A4', to: 'A6', req: ['A06'] },
  { from: 'A5', to: 'A6', req: ['A07'] },
  { from: 'A6', to: 'A7', req: ['A08'] },
  { from: 'A7', to: 'A8', req: ['A09'], bosses: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7'] },
];
const KNOT_BOSSES = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7'];
const BOSS_OF_REWARD: Record<string, string> = {};
for (const [b, d] of Object.entries(BOSSES)) if (d.reward) BOSS_OF_REWARD[d.reward] = b;

const PROF = new Map<string, number>();

// ------------------------------------------------------------------ 診断: 敵の踏み台（SOLVE_POGO=1。DESIGN §3.5.3）
// 下突きの跳ね返り（頂点 = 敵の上端 + 3.0 タイル、W02 で最大 3.5、W05 で 3.75）を、敵の位置から作る「跳ね台セル」で近似する。
// 跳ね台セル = その足セルで落下中に下突きを当てると、上昇予算 up・横 4・二段とダッシュ回復の状態になるセル。
// 歩く敵は巡回する床の上（床が続く範囲）、E2 は上下 ±1 タイルと range、E9 は左右 6、E4 は糸の列。甘めの近似（各敵の動きを常に最良とみなす）。
// 既定の判定には入れない（ゲート漏れは WARN のみ、OK/NG に数えない）
let POGO_MODE = false;
const ENEMY_H: Record<string, number> = { E1: 10, E2: 12, E3: 12, E4: 14, E5: 10, E6: 24, E7: 16, E8: 24, E9: 12, E10: 18 };
function pogoApexTiles(have: Have) { return have.has('W05') ? 3.75 : have.has('W02') ? 3.5 : 3.0; }
class RoomModel {
  def: RoomDef; tw: number; th: number;
  doorAt = new Map<number, { id: string; key?: string; oneWay?: string; knots?: number; x: number; y0: number; y1: number }>();
  constructor(def: RoomDef) {
    this.def = def; this.tw = def.w * 30; this.th = def.h * 17;
    for (const e of def.entities) if (e.kind === 'door') {
      const h = e.props?.h ?? 3;
      const d = { id: e.props!.id, key: e.props?.key, oneWay: e.props?.oneWay, knots: e.props?.knots, x: e.x, y0: e.y, y1: e.y + h - 1 };
      for (let y = d.y0; y <= d.y1; y++) this.doorAt.set(y * this.tw + e.x, d);
    }
  }
  c(x: number, y: number) { return this.def.tiles[y][x]; }
}

class Explorer {
  models = new Map<string, RoomModel>();
  constructor(public have: Have, public doors: Set<string>) {}
  model(id: string) { let m = this.models.get(id); if (!m) { m = new RoomModel(ROOMS[id]); this.models.set(id, m); } return m; }
  pogoCache = new Map<string, Map<number, number>>();
  /** 跳ね台セル（足セルの番号 → 上昇予算）。POGO_MODE のときだけ使う */
  pogoCells(id: string): Map<number, number> {
    let pc = this.pogoCache.get(id); if (pc) return pc;
    pc = new Map(); this.pogoCache.set(id, pc);
    const m = this.model(id), tw = m.tw, th = m.th, Hw = pogoApexTiles(this.have);
    const solid = (x: number, y: number) => x < 0 || y < 0 || x >= tw || y >= th || '#Ixh'.includes(m.c(x, y));
    const sup = (x: number, y: number) => y + 1 < th && x >= 0 && x < tw && '#Ix=hrb'.includes(m.c(x, y + 1));
    const add = (x: number, y: number, up: number) => { if (x < 0 || y < 1 || x >= tw || y >= th) return; const k = y * tw + x; if ((pc!.get(k) ?? -1) < up) pc!.set(k, up); };
    for (const e of m.def.entities) {
      const h = ENEMY_H[e.kind]; if (h === undefined) continue;
      if (e.kind === 'E2') {
        const r = Math.ceil(e.props?.range ?? 0), up = Math.ceil(Hw);
        for (let dx = -r; dx <= r; dx++) for (let dy = -2; dy <= 0; dy++) add(e.x + dx, e.y + dy, up);
      } else if (e.kind === 'E9') {
        for (let dx = -6; dx <= 6; dx++) add(e.x + dx, e.y - 1, Math.ceil(Hw));
      } else if (e.kind === 'E4') {
        // 糸の列: 天井から床まで、どの高さでも上端に乗れるとみなす
        let y0 = e.y; while (y0 > 0 && !solid(e.x, y0 - 1)) y0--;
        let y1 = e.y; while (y1 + 1 < th && !solid(e.x, y1 + 1)) y1++;
        for (let y = y0 - 1; y <= y1 - 1; y++) add(e.x, y, Math.ceil(Hw));
      } else {
        // 歩く敵: 立っている床が続く範囲を巡回する。足セルは敵の上端の真上
        const hT = Math.ceil(h / TILE), diff = (hT * TILE - h) / TILE, up = Math.ceil(Hw - diff - 1e-9);
        let a = e.x, b = e.x;
        while (sup(a - 1, e.y) && !solid(a - 1, e.y)) a--;
        while (sup(b + 1, e.y) && !solid(b + 1, e.y)) b++;
        for (let x = a; x <= b; x++) add(x, e.y - hT, up);
      }
    }
    return pc;
  }
  grids = new Map<string, { cell: Uint8Array[]; sup: Uint8Array[]; cling: Uint8Array[]; hits: Map<number, { kind: string; id: string }[]>; bossCells: Map<number, string>; doorList: { id: string; oneWay?: string; x: number; y0: number; y1: number }[] }>();
  grid(id: string) {
    let gr = this.grids.get(id); if (gr) return gr;
    const m = this.model(id); const n = m.tw * m.th;
    const CODE = { free: 0, block: 1, hazard: 2, water: 3 } as const;
    // 色ごと（0 = 朱が実体, 1 = 藍が実体）のセル表
    const cell = [new Uint8Array(n), new Uint8Array(n)], sup = [new Uint8Array(n), new Uint8Array(n)], cling = [new Uint8Array(n), new Uint8Array(n)];
    for (let col = 0; col < 2; col++) for (let y = 0; y < m.th; y++) for (let x = 0; x < m.tw; x++) {
      const k = y * m.tw + x;
      cell[col][k] = CODE[this.cellRaw(m, x, y, col)]; sup[col][k] = this.supportRaw(m, x, y, col) ? 1 : 0;
      const c = m.c(x, y); cling[col][k] = c === '#' || c === 'h' || c === 'x' || (c === 'r' && col === 0) || (c === 'b' && col === 1) ? 1 : 0;
    }
    // ゲーム側と同じく、縦に 4 タイル未満しか続かない壁（箱・低い段）には張り付かない（PT R3 バグ3）
    for (let col = 0; col < 2; col++) for (let x = 0; x < m.tw; x++) {
      let y = 0;
      while (y < m.th) {
        if (!cling[col][y * m.tw + x]) { y++; continue; }
        let y2 = y; while (y2 + 1 < m.th && cling[col][(y2 + 1) * m.tw + x]) y2++;
        if (y2 - y + 1 < CLING_MIN_RUN) for (let yy = y; yy <= y2; yy++) cling[col][yy * m.tw + x] = 0;
        y = y2 + 1;
      }
    }
    // 圧搾機（H05 の罠）: 疾走ボビン A02 で抜ける。未所持なら通れない壁として扱う
    if (!this.h('A02')) for (const e of m.def.entities) if (e.kind === 'crusher') {
      const w = e.props?.w ?? 3, hh = e.props?.h ?? 4;
      for (let y = e.y; y < e.y + hh; y++) for (let x = e.x; x < e.x + w; x++) if (x >= 0 && y >= 0 && x < m.tw && y < m.th) { cell[0][y * m.tw + x] = CODE.block; cell[1][y * m.tw + x] = CODE.block; }
    }
    const hits = new Map<number, { kind: string; id: string }[]>(); const bossCells = new Map<number, string>();
    for (const e of m.def.entities) {
      if (e.kind === 'item' || e.kind === 'save' || e.kind === 'warp') {
        for (const yy of [e.y, e.y + 1]) { if (yy >= m.th) continue; const k = yy * m.tw + e.x; (hits.get(k) ?? hits.set(k, []).get(k)!).push({ kind: e.kind, id: e.props?.id ?? '' }); }
      }
      if (e.kind === 'boss') for (let dy = -3; dy <= 3; dy++) for (let dx = -6; dx <= 6; dx++) {
        const x = e.x + dx, y = e.y + dy; if (x >= 0 && y >= 0 && x < m.tw && y < m.th) bossCells.set(y * m.tw + x, e.props!.id);
      }
    }
    const doorList = [...new Set(m.doorAt.values())].filter((d) => d.oneWay && !this.doors.has(d.id));
    gr = { cell, sup, cling, hits, bossCells, doorList };
    this.grids.set(id, gr); return gr;
  }
  h(id: string) { return this.have.has(id); }
  colorRooms = new Map<string, boolean>();
  /** 色ブロックのない部屋では染め替えても何も変わらないので、切替の状態を作らない（色はそのまま持ち越す） */
  hasColor(id: string) {
    let v = this.colorRooms.get(id);
    if (v === undefined) { v = ROOMS[id].tiles.some((row) => row.includes('r') || row.includes('b')); this.colorRooms.set(id, v); }
    return v;
  }
  get U() { return this.h('A09') ? 12 : 3; }
  readonly S = 5;

  doorClosed(m: RoomModel, x: number, y: number) {
    const d = m.doorAt.get(y * m.tw + x); if (!d) return false;
    if (this.doors.has(d.id)) return false;
    if (d.key && this.h(d.key)) return false;
    // 芯の門（knots）: B1〜B7 の撃破（= 各報酬能力を得た）が揃えば開く
    if (d.knots && KNOT_BOSSES.slice(0, d.knots).every((b) => { const rw = BOSSES[b].reward; return !!rw && this.h(rw); })) return false;
    return true;
  }
  /** 体が入れるセルか: 'free' | 'block' | 'hazard' */
  cellRaw(m: RoomModel, x: number, y: number, col: number): 'free' | 'block' | 'hazard' | 'water' {
    if (x < 0 || y < 0 || x >= m.tw || y >= m.th) return 'block';
    if (this.doorClosed(m, x, y)) return 'block';
    switch (m.c(x, y)) {
      case '#': case 'I': return 'block';
      case 'x': return this.h('A04') ? 'free' : 'block';
      case '|': return this.h('A02') ? 'free' : 'block';
      case 'r': return col === 0 ? 'block' : 'free';
      case 'b': return col === 1 ? 'block' : 'free';
      case '^': return 'hazard';
      case '~': return this.h('A05') ? 'water' : 'hazard';
      default: return 'free';
    }
  }
  supportRaw(m: RoomModel, x: number, y: number, col: number) {
    if (y >= m.th || x < 0 || x >= m.tw) return false;
    if (this.doorClosed(m, x, y)) return true;
    const c = m.c(x, y);
    return c === '#' || c === 'I' || c === '=' || c === 'h' || c === 'x' || (c === 'r' && col === 0) || (c === 'b' && col === 1);
  }
  /** 出口判定: 範囲外へ出るセルがどの出口の開口部か */
  exitAt(m: RoomModel, side: string, coord: number): number {
    const ex = m.def.exits;
    for (let i = 0; i < ex.length; i++) {
      const e = ex[i]; if (e.side !== side) continue;
      const max = side === 'L' || side === 'R' ? m.th : m.tw;
      let a = e.at, b = e.at;
      const edge = (k: number) => side === 'L' ? m.c(0, k) : side === 'R' ? m.c(m.tw - 1, k) : side === 'U' ? m.c(k, 0) : m.c(k, m.th - 1);
      const open = (k: number) => !'#Ixh'.includes(edge(k));
      while (a - 1 >= 0 && open(a - 1)) a--; while (b + 1 < max && open(b + 1)) b++;
      if (coord >= a && coord <= b) return i;
    }
    return -1;
  }

  /** 1部屋内のBFS。seeds から到達できるものを返す */
  newCtx() {
    return { vis: new Map<number, number[]>(), out: { exits: new Set<number>(), items: new Set<string>(), saves: false, hazard: false, bosses: new Set<string>(), doorOpen: new Set<string>(), grounds: new Set<number>(), warp: false, hitGood: false } };
  }
  /** oneJump=true: 開始シード以外の「錨」状態（接地・壁張り付き・水中）は展開せず記録だけする（地面グラフ構築用） */
  /** good / stop: ソフトロック検査用。good の地面に触れたら out.hitGood、stop(out) が真になったら打ち切る */
  roomBFS(id: string, seeds: State[], oneJump = false, ctx = this.newCtx(), good?: Set<number>, stop?: (o: ReturnType<Explorer['newCtx']>['out']) => boolean) {
    const m = this.model(id); const tw = m.tw, th = m.th;
    const vis = ctx.vis, out = ctx.out, gr = this.grid(id);
    const A07 = this.h('A07') && this.hasColor(id);
    const A01 = this.h('A01') ? 1 : 0, A02 = this.h('A02') ? 1 : 0, A03 = this.h('A03'), A04 = this.h('A04'), A06 = this.h('A06'), A08 = this.h('A08');
    const U = this.U, S = this.S;
    const exr = this.exitRanges(m);
    const pogo = POGO_MODE ? this.pogoCells(id) : null;
    const pegs: number[] = [];
    if (A06) for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) if (m.c(x, y) === 'o') pegs.push(x, y);
    // 状態 = 整数: (((((x*64+y)*16+up)*32+side)*2+dj)*2+ad)*2+c
    const q: number[] = [];
    let seeding = true;
    let cell = gr.cell[0], sup = gr.sup[0], cling = gr.cling[0];
    const useColor = (c: number) => { cell = gr.cell[c]; sup = gr.sup[c]; cling = gr.cling[c]; };
    const C = (x: number, y: number) => (x < 0 || y < 0 || x >= tw || y >= th ? 1 : cell[y * tw + x]);
    /** 体の中心（足セル y の下端から 0.75 タイル上）から杭の中心まで、体の左右端の線も含めて固体セルを通らないか */
    const hookClear = (x: number, y: number, px: number, py: number) => {
      const x0 = x + 0.5, y0 = y + 1 - BODY_H / 2, x1 = px + 0.5, y1 = py + 0.5;
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 4);
      for (const off of [-BODY_W / 2 + 0.05, 0, BODY_W / 2 - 0.05]) for (let i = 1; i < n; i++) {
        const t = i / n; const cx = Math.floor(x0 + off + (x1 - x0) * t), cy = Math.floor(y0 + (y1 - y0) * t);
        if (C(cx, cy) === 1) return false;
      }
      return true;
    };
    const isCling = (x: number, y: number) => x >= 0 && y >= 0 && x < tw && y < th && cling[y * tw + x] === 1;
    const push = (x: number, y: number, up: number, side: number, dj: number, ad: number, c: number) => {
      useColor(c);
      // 体のセル: 足セル (x,y) から上へ BODY_ROWS 行（当たり判定 0.75×1.5 タイルを、足元を行の下端に揃えて置いたときに触れる行）
      const st = C(x, y); let hd = 0;
      if (st === 1) return;
      let hz = st === 2;
      for (let k = 1; k < BODY_ROWS; k++) { const c = C(x, y - k); if (c === 1) return; if (c === 2) hz = true; else if (c === 3) hd = 3; }
      if (hz) { out.hazard = true; return; }
      let anchor = false;
      if (y + 1 < th && sup[(y + 1) * tw + x]) { up = U; side = S; dj = A01; ad = A02; anchor = true; }
      else if (st === 3 || hd === 3) { up = 3; side = S; dj = A01; ad = A02; anchor = true; }
      else if (A03 && (isCling(x - 1, y) || isCling(x + 1, y) || isCling(x - 1, y - 1) || isCling(x + 1, y - 1))) { up = 3; side = S; dj = A01; ad = A02; anchor = true; }
      if (A08 && m.c(x, y) === 'w' && up < 1) up = 1;
      const key = (((y * tw + x) * 2 + dj) * 2 + ad) * 2 + c;
      const enc = up * 64 + side;
      const arr = vis.get(key);
      if (arr) {
        for (let i = 0; i < arr.length; i++) { const e = arr[i]; if ((e >> 6) >= up && (e & 63) >= side) return; }
        const keep: number[] = [enc];
        for (let i = 0; i < arr.length; i++) { const e = arr[i]; if (!(up >= (e >> 6) && side >= (e & 63))) keep.push(e); }
        vis.set(key, keep);
      } else vis.set(key, [enc]);
      if (anchor) { const gk = (y * tw + x) * 2 + c; out.grounds.add(gk); if (good && !seeding && good.has(gk)) out.hitGood = true; if (oneJump && !seeding) return; }
      q.push((((((x * 64 + y) * 16 + up) * 32 + side) * 2 + dj) * 2 + ad) * 2 + c);
    };
    for (const s of seeds) push(s.x, s.y, s.up, s.side, s.dj, s.ad, s.c);
    seeding = false;
    const exitHit = (side: string, coord: number) => { for (const [a, b, i] of exr[side]) if (coord >= a && coord <= b) return i; return -1; };
    while (q.length) {
      if (stop && stop(out)) break;
      let v = q.pop()!;
      const c = v & 1; v = (v - c) / 2;
      useColor(c);
      const ad = v & 1; v = (v - ad) / 2; const dj = v & 1; v = (v - dj) / 2;
      const side = v % 32; v = (v - side) / 32; const up = v % 16; v = (v - up) / 16;
      const y = v % 64; const x = (v - y) / 64;
      const ck = y * tw + x;
      const h1 = gr.hits.get(ck), h2 = gr.hits.get(ck - tw);
      for (const hs of [h1, h2]) if (hs) for (const hh of hs) { if (hh.kind === 'item') out.items.add(hh.id); else if (hh.kind === 'save') out.saves = true; else out.warp = true; }
      const bc = gr.bossCells.get(ck); if (bc) out.bosses.add(bc);
      for (const d of gr.doorList) {
        const sideX = d.oneWay === 'R' ? d.x + 1 : d.x - 1;
        if (x === sideX && y >= d.y0 && y - 1 <= d.y1) out.doorOpen.add(d.id);
      }
      const mv = (nx: number, ny: number, nup: number, nside: number, ndj: number, nad: number) => {
        useColor(c);
        if (nx < 0 || nx >= tw) {
          // 体の全行が同じ開口部に収まっているときだけ出られる
          const sd = nx < 0 ? 'L' : 'R'; const i1 = exitHit(sd, ny);
          let okAll = i1 >= 0; for (let k = 1; k < BODY_ROWS && okAll; k++) if (exitHit(sd, ny - k) !== i1) okAll = false;
          if (okAll) out.exits.add(i1 * 2 + c);
          return;
        }
        if (ny - 1 < 0) { const i = exitHit('U', nx); if (i >= 0 && C(nx, 0) !== 1) out.exits.add(i * 2 + c); return; }
        if (ny >= th) { const i = exitHit('D', nx); if (i >= 0) out.exits.add(i * 2 + c); return; }
        push(nx, ny, nup, nside, ndj, nad, c);
      };
      const grounded = y + 1 < th && sup[(y + 1) * tw + x] === 1;
      const inWater = C(x, y) === 3;
      if (up > 0) mv(x, y - 1, up - 1, side, dj, ad);
      if (side > 0) { mv(x - 1, y, up, side - 1, dj, ad); mv(x + 1, y, up, side - 1, dj, ad); }
      if (!grounded) mv(x, y + 1, inWater ? up : 0, A08 ? Math.min(30, side + 3) : side, dj, ad); // 滑空: 落下1セルにつき横+3（130px/s 対 50px/s）
      else { const below = m.c(x, y + 1); if (below === '=' || (below === 'x' && A04)) mv(x, y + 1, 0, side, dj, ad); }
      if (dj) push(x, y, 2, Math.min(30, side + 3), 0, ad, c);
      // 診断（SOLVE_POGO）: 跳ね台セルで落下中なら跳ね返り（上昇予算・横 4・二段とダッシュ回復）
      if (pogo && !grounded) { const pu = pogo.get(ck); if (pu !== undefined) push(x, y, pu, Math.max(side, 4), A01, A02, c); }
      if (ad) push(x, y, up, Math.min(30, side + 4), dj, 0, c);
      // 染め替え: 同じ位置・同じ予算で色だけ変える（切替後の色で体が埋まるなら push が弾く）
      if (A07) push(x, y, up, side, dj, ad, 1 - c);
      useColor(c);
      for (let i = 0; i < pegs.length; i += 2) {
        const px = pegs[i], py = pegs[i + 1];
        if (py >= y || Math.hypot(px - x, py - (y - 1)) > 7) continue;
        // 引き寄せの経路に壁・天井があれば外れる（ゲーム側は hitL/hitR/hitU で鉤糸が切れる。review R2 軽-3）
        if (!hookClear(x, y, px, py)) continue;
        push(px, py + 2, 2, S, A01, A02, c); useColor(c);
      }
    }
    return out;
  }
  exitCache = new Map<string, Record<string, [number, number, number][]>>();
  exitRanges(m: RoomModel) {
    let r = this.exitCache.get(m.def.id); if (r) return r;
    r = { L: [], R: [], U: [], D: [] };
    m.def.exits.forEach((e, i) => {
      const max = e.side === 'L' || e.side === 'R' ? m.th : m.tw;
      const edge = (k: number) => e.side === 'L' ? m.c(0, k) : e.side === 'R' ? m.c(m.tw - 1, k) : e.side === 'U' ? m.c(k, 0) : m.c(k, m.th - 1);
      const open = (k: number) => !'#Ixh'.includes(edge(k));
      let a = e.at, b = e.at;
      while (a - 1 >= 0 && open(a - 1)) a--; while (b + 1 < max && open(b + 1)) b++;
      r![e.side].push([a, b, i]);
    });
    this.exitCache.set(m.def.id, r); return r;
  }

  /** 出口から入った先の部屋のシード */
  /** ex = 出口番号*2 + 色 */
  entrySeeds(fromId: string, ex: number): Seed[] {
    const exitIdx = ex >> 1, col = ex & 1;
    const from = ROOMS[fromId], e = from.exits[exitIdx];
    const t = ROOMS[e.to]; if (!t) return [];
    const m = this.model(t.id);
    const seeds: Seed[] = [];
    const base = { up: 0, side: this.S, dj: this.h('A01') ? 1 : 0, ad: this.h('A02') ? 1 : 0, c: col };
    const off = e.side === 'L' || e.side === 'R' ? (from.gy - t.gy) * 17 : (from.gx - t.gx) * 30;
    // 開口部の範囲（出発側）
    const fm = this.model(fromId);
    const max = e.side === 'L' || e.side === 'R' ? fm.th : fm.tw;
    const edge = (k: number) => e.side === 'L' ? fm.c(0, k) : e.side === 'R' ? fm.c(fm.tw - 1, k) : e.side === 'U' ? fm.c(k, 0) : fm.c(k, fm.th - 1);
    let a = e.at, b = e.at;
    while (a - 1 >= 0 && !'#Ixh'.includes(edge(a - 1))) a--; while (b + 1 < max && !'#Ixh'.includes(edge(b + 1))) b++;
    for (let k = a; k <= b; k++) {
      const tk = k + off;
      if (e.side === 'R') seeds.push({ room: t.id, s: { ...base, x: 0, y: tk } });
      if (e.side === 'L') seeds.push({ room: t.id, s: { ...base, x: m.tw - 1, y: tk } });
      if (e.side === 'D') seeds.push({ room: t.id, s: { ...base, x: tk, y: 1 } });
      if (e.side === 'U') seeds.push({ room: t.id, s: { ...base, up: 3, x: tk, y: m.th - 1 } });
    }
    return seeds;
  }

  explore(start: Seed[]) {
    const pending = new Map<string, State[]>();
    for (const s of start) (pending.get(s.room) ?? pending.set(s.room, []).get(s.room)!).push(s.s);
    const res = { rooms: new Set<string>(), items: new Set<string>(), stubAreas: new Set<string>(), bosses: new Set<string>(), doorOpen: new Set<string>(), roomOut: new Map<string, ReturnType<Explorer['roomBFS']>>(), seeds: new Map<string, State[]>() };
    const seen = new Set<string>();
    const ctxs = new Map<string, ReturnType<Explorer['newCtx']>>();
    while (pending.size) {
      const [id, seeds] = pending.entries().next().value as [string, State[]];
      pending.delete(id);
      const fresh = seeds.filter((s) => { const k = `${id}:${s.x},${s.y},${s.up},${s.side},${s.c}`; if (seen.has(k)) return false; seen.add(k); return true; });
      if (!fresh.length) continue;
      const all = (res.seeds.get(id) ?? []).concat(fresh); res.seeds.set(id, all);
      let ctx = ctxs.get(id); if (!ctx) { ctx = this.newCtx(); ctxs.set(id, ctx); }
      const tb = Date.now();
      const out = this.roomBFS(id, fresh, false, ctx);
      PROF.set(id, (PROF.get(id) ?? 0) + Date.now() - tb);
      res.roomOut.set(id, out);
      res.rooms.add(id);
      out.items.forEach((i) => res.items.add(i));
      out.bosses.forEach((b) => res.bosses.add(b));
      out.doorOpen.forEach((d) => res.doorOpen.add(d));
      for (const ei of out.exits) {
        const e = ROOMS[id].exits[ei >> 1];
        if (!ROOMS[e.to]) { res.stubAreas.add(e.to.slice(0, 2)); continue; }
        for (const sd of this.entrySeeds(id, ei)) (pending.get(sd.room) ?? pending.set(sd.room, []).get(sd.room)!).push(sd.s);
      }
    }
    return res;
  }
}

// ------------------------------------------------------------------ 進行ソルバー
const startRoom = ROOMS['A1_01'];
const startSave = startRoom.entities.find((e) => e.kind === 'save')!;
const START: Seed = { room: 'A1_01', s: { x: startSave.x, y: startSave.y, up: 0, side: 5, dj: 0, ad: 0, c: 0 } };

function progress() {
  const have: Have = new Set(); const doors = new Set<string>();
  const sphereOf = new Map<string, number>();
  const spheres: string[][] = [];
  const reachedAreas = new Set<string>(['A1']);
  let last: ReturnType<Explorer['explore']> | null = null;
  for (let sphere = 0; sphere < 60; sphere++) {
    // ドアの開通は同一スフィア内で収束させる
    let ex: Explorer; let r: ReturnType<Explorer['explore']>;
    for (;;) {
      ex = new Explorer(have, doors);
      r = ex.explore([START]);
      let nd = false; for (const d of r.doorOpen) if (!doors.has(d)) { doors.add(d); nd = true; }
      if (!nd) break;
    }
    last = r;
    const gained = new Set<string>();
    for (const i of r.items) if (!have.has(i)) gained.add(i);
    for (const b of r.bosses) { const rw = BOSSES[b]?.reward; if (rw && !have.has(rw)) gained.add(rw); }
    // 抽象エリア
    for (const id of r.rooms) reachedAreas.add(ROOMS[id].area);
    r.stubAreas.forEach((a) => reachedAreas.add(a));
    let grew = true;
    while (grew) {
      grew = false;
      for (const l of ABSTRACT_LINKS) {
        if (!reachedAreas.has(l.from) || reachedAreas.has(l.to)) continue;
        if (AREAS[l.from as keyof typeof AREAS].implemented) continue; // 実装済みエリアからの接続は部屋データの出口（スタブ）で判定する
        if (!l.req.every((q) => have.has(q))) continue;
        if (l.bosses && !l.bosses.every((b) => { const rw = BOSSES[b].reward; return rw && have.has(rw); })) continue;
        reachedAreas.add(l.to); grew = true;
      }
    }
    for (const it of ITEMS) {
      if (have.has(it.id) || AREAS[it.area].implemented) continue;
      if (reachedAreas.has(it.area) && it.req.every((q) => have.has(q))) gained.add(it.id);
    }
    if (!gained.size) break;
    spheres.push([...gained].sort());
    for (const g of gained) { have.add(g); sphereOf.set(g, sphere); }
  }
  return { have, doors, spheres, sphereOf, reachedAreas, last: last! };
}

// ------------------------------------------------------------------ ソフトロック検査
function softlocks(have: Have, doors0: Set<string>) {
  // その能力セットで開けられる一方通行扉は開けた前提にする（扉の前まで来られる＝開けて出られる）
  const doors = new Set(doors0);
  let ex: Explorer, r: ReturnType<Explorer['explore']>;
  for (;;) {
    ex = new Explorer(have, doors); r = ex.explore([START]);
    let nd = false; for (const d of r.doorOpen) if (!doors.has(d)) { doors.add(d); nd = true; }
    if (!nd) break;
  }
  const problems: string[] = [];
  // (1) 部屋内: 到達できる各地面セルから「出口・糸車・危険地帯（死→復活）」のどれかに行けるか（地面→地面グラフの逆伝播）
  for (const [id, out] of r.roomOut) {
    const m = ex.model(id);
    const good = new Set<number>(); const radj = new Map<number, number[]>();
    const implExit = (o: { exits: Set<number> }) => { for (const i of o.exits) if (ROOMS[m.def.exits[i >> 1].to]) return true; return false; };
    const target = (o: ReturnType<Explorer['newCtx']>['out']) => o.hitGood || o.saves || o.hazard || o.warp || implExit(o);
    // 発見順に調べ、既に「戻れる」と分かった地面か目標に触れたら打ち切る（打ち切らずに終わった地面だけ逆辺を残して後で伝播）
    for (const g of out.grounds) {
      const x = (g >> 1) % m.tw, y = Math.floor((g >> 1) / m.tw);
      const o = ex.roomBFS(id, [{ x, y, up: 0, side: 0, dj: 0, ad: 0, c: g & 1 }], true, undefined, good, target);
      if (target(o)) { good.add(g); continue; }
      for (const k of o.grounds) if (k !== g) (radj.get(k) ?? radj.set(k, []).get(k)!).push(g);
    }
    const st = [...good];
    while (st.length) { const k = st.pop()!; for (const pv of radj.get(k) ?? []) if (!good.has(pv)) { good.add(pv); st.push(pv); } }
    const badCells = [...out.grounds].filter((g) => !good.has(g));
    if (badCells.length) problems.push(`${id}: ${badCells.length}箇所の地面から出口にも糸車にも戻れない 例(${(badCells[0] >> 1) % m.tw},${Math.floor((badCells[0] >> 1) / m.tw)}${badCells[0] & 1 ? ' 藍' : ''})`);
  }
  // (2) 部屋グラフ: 到達した各部屋から糸車のある部屋へ戻れるか
  const adj = new Map<string, Set<string>>();
  const saveRooms = new Set<string>();
  for (const [id, out] of r.roomOut) {
    if (out.saves || out.warp) saveRooms.add(id);
    const s = new Set<string>();
    for (const i of out.exits) { const to = ROOMS[id].exits[i >> 1].to; if (ROOMS[to]) s.add(to); }
    adj.set(id, s);
  }
  for (const id of r.rooms) {
    const seen = new Set([id]); const st = [id]; let ok = false;
    while (st.length) { const c = st.pop()!; if (saveRooms.has(c)) { ok = true; break; } for (const n of adj.get(c) ?? []) if (!seen.has(n)) { seen.add(n); st.push(n); } }
    if (!ok) problems.push(`${id}: ここから糸車のある部屋へ戻れない`);
  }
  return problems;
}

// ------------------------------------------------------------------ 実行
const t0 = Date.now();
const P = progress();
if (process.env?.SOLVE_TIMING) console.log(`  (progress ${Date.now() - t0}ms)`);
if (process.env?.SOLVE_TIMING) console.log('  prof', [...PROF].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k}:${v}`).join(' '));
console.log('solve: 進行スフィア（各段で新たに取れるアイテム）');
P.spheres.forEach((s, i) => console.log(`  sphere ${i}: ${s.join(' ')}`));
const missing = ITEMS.filter((i) => !P.have.has(i.id)).map((i) => i.id);
let bad = 0;
if (missing.length) { console.log(`  ERROR 到達不能アイテム: ${missing.join(' ')}`); bad++; }
else console.log(`  全${ITEMS.length}アイテム到達可能`);
// ゲート漏れ検査: 入手に必要な能力より前のスフィアで取れてしまうアイテム
for (const it of ITEMS) {
  const s = P.sphereOf.get(it.id); if (s === undefined) continue;
  for (const q of it.req) {
    const qs = P.sphereOf.get(q);
    if (qs === undefined || qs >= s) { console.log(`  WARN ゲート漏れ: ${it.id}(${it.place}) が ${q} より前(sphere ${s})に取れる`); }
  }
}
if (process.env?.SOLVE_TIMING) console.log(`  (gate-check ${Date.now() - t0}ms)`);
// 使えない出口: 全アイテム所持・開けられる扉は開けた状態で、どちらの側からも抜けられない接続（データ上の接続が実際には通れない: review R2 重-2）
{
  const ex = new Explorer(P.have, P.doors); const r = ex.explore([START]);
  // a→b が使える = a の内側から a の出口に出られ、かつ b に入ったシードだけから b の「別の出口・アイテム・糸車・ボス」に届く
  // （入ってすぐの溝に落ちて元の出口へ戻るしかない接続を弾く）
  const used = new Set<string>();
  const sk = (st: State) => `${st.x},${st.y},${st.c}`;
  /** seeds から届く接地点のうち、どのシードからもマンハッタン距離 4 以上離れたもの（「部屋の奥まで入れた」の判定） */
  const deepGrounds = (id: string, seeds: State[]): State[] => {
    if (!seeds.length) return [];
    const tw = ROOMS[id].w * 30; const o = ex.roomBFS(id, seeds);
    const res: State[] = [];
    for (const g of o.grounds) { const x = (g >> 1) % tw, y = Math.floor((g >> 1) / tw); if (seeds.every((s0) => Math.abs(s0.x - x) + Math.abs(s0.y - y) >= 4)) res.push({ x, y, up: 0, side: 0, dj: 0, ad: 0, c: g & 1 }); }
    return res;
  };
  for (const [id, out] of r.roomOut) for (const i of new Set([...out.exits].map((xi) => xi >> 1))) {
    const e = ROOMS[id].exits[i]; if (!ROOMS[e.to]) continue;
    const tx0 = Date.now();
    try {
    // a の側: この接続から a に入ってきたシードを除いても a の出口に出られるか
    const back0 = ROOMS[e.to].exits.findIndex((b) => b.to === id && b.at === e.toAt);
    const fromB = new Set(back0 >= 0 ? [0, 1].flatMap((cc) => ex.entrySeeds(e.to, back0 * 2 + cc)).map((sd) => sk(sd.s)) : []);
    // 他の入口からのシード ＋ この接続から入って 4 タイル以上奥まで行けた地面（袋になった区画・行き止まりの部屋の往復を認める）
    const all = r.seeds.get(id) ?? [];
    const ownSeeds = all.filter((st) => !fromB.has(sk(st))).concat(deepGrounds(id, all.filter((st) => fromB.has(sk(st)))));
    if (!ownSeeds.length) continue;
    const ownExits = ex.roomBFS(id, ownSeeds).exits;
    const cols = [0, 1].filter((cc) => ownExits.has(i * 2 + cc));
    if (!cols.length) continue;
    const seeds = cols.flatMap((cc) => ex.entrySeeds(id, i * 2 + cc)).map((sd) => sd.s);
    const o = ex.roomBFS(e.to, seeds);
    const back = ROOMS[e.to].exits.findIndex((b) => b.to === id && b.at === e.toAt);
    const deadEnd = ROOMS[e.to].exits.filter((b) => ROOMS[b.to]).length === 1;
    const onward = [...o.exits].some((j) => (j >> 1) !== back) || o.items.size > 0 || o.saves || o.warp || o.bosses.size > 0
      || (deadEnd && deepGrounds(e.to, seeds).length > 0);
    if (onward) used.add(`${id}>${e.to}:${e.side}${e.at}`);
    } finally { const dt = Date.now() - tx0; if (process.env?.SOLVE_TIMING && dt > 300) console.log(`   slow exit ${id}->${e.to} ${dt}ms`); }
  }
  const seenPair = new Set<string>(); let nUnused = 0, nOneWay = 0;
  for (const rm of ROOM_LIST) for (const e of rm.exits) {
    if (!ROOMS[e.to]) continue;
    const opp = { L: 'R', R: 'L', U: 'D', D: 'U' }[e.side];
    const a = `${rm.id}>${e.to}:${e.side}${e.at}`, b = `${e.to}>${rm.id}:${opp}${e.toAt}`;
    const pair = [a, b].sort().join('|'); if (seenPair.has(pair)) continue; seenPair.add(pair);
    if (!used.has(a) && !used.has(b)) { console.log(`  ERROR 使えない出口: ${rm.id} ${e.side}${e.at} ↔ ${e.to}（どちらの側からも抜けられない）`); bad++; nUnused++; }
    else if ((e.side === 'L' || e.side === 'R') && (!used.has(a) || !used.has(b))) {
      nOneWay++; console.log(`  WARN 片方向だけの横出口: ${used.has(a) ? rm.id + '→' + e.to : e.to + '→' + rm.id} のみ`);
    }
  }
  if (!nUnused) console.log(`  全接続が少なくとも片方向に通れる（全アイテム所持時。片方向のみの横出口 ${nOneWay}）`);
}
if (process.env?.SOLVE_TIMING) console.log(`  (exit-check ${Date.now() - t0}ms)`);
// 実装エリアの部屋到達
const unreached = ROOM_LIST.filter((r) => !P.last.rooms.has(r.id)).map((r) => r.id);
if (unreached.length) { console.log(`  ERROR 到達できない部屋: ${unreached.join(' ')}`); bad++; }
else console.log(`  実装済み全${ROOM_LIST.length}部屋に到達可能`);
// 能力セットごとのソフトロック検査
const stages: Have[] = [new Set()];
{ const acc = new Set<string>(); for (const s of P.spheres) { s.forEach((i) => acc.add(i)); stages.push(new Set(acc)); } }
const seenProblems = new Set<string>();
// 実装済みエリアのアイテムが全部取れる段階まで検査する（それ以降は能力が増えるだけで、移動の自由度は単調増加）
const implStage = Math.max(...ITEMS.filter((i) => AREAS[i.area].implemented).map((i) => (P.sphereOf.get(i.id) ?? 0) + 1));
const checkStages = stages.slice(0, Math.min(stages.length, implStage + 1));
checkStages.forEach((h, i) => {
  const ts = Date.now();
  const doors = new Set<string>();
  // その段階で開けられる一方通行扉は開けた前提（開ける前の状態は段階0..で検査済み）
  for (const d of P.doors) doors.add(d);
  for (const pr of softlocks(h, i === 0 ? new Set() : doors)) if (!seenProblems.has(pr)) { seenProblems.add(pr); console.log(`  ERROR ソフトロック(stage ${i}): ${pr}`); bad++; }
  if (process.env?.SOLVE_TIMING) console.log(`  (stage ${i} ${Date.now() - ts}ms)`);
});
if (!seenProblems.size) console.log(`  ソフトロックなし（${checkStages.length} 段階の能力セットで検査: 実装エリアの全アイテムが取れる段階まで）`);
// 能力ごとの到達アイテム一覧（初期状態から単独で与えた場合）
console.log('  単独能力での到達（初期状態 + その能力のみ）:');
for (const a of ['', 'A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09']) {
  const h = new Set<string>(a ? [a] : []); if (a && a !== 'A01') h.add('A01');
  const r = new Explorer(h, new Set()).explore([START]);
  const items = [...r.items].filter((i) => ITEM_BY_ID[i]).sort();
  const miss = ROOM_LIST.filter((rr) => !r.rooms.has(rr.id)).map((rr) => rr.id);
  console.log(`    ${a || '(なし)'}${a && a !== 'A01' ? '+A01' : ''}: 部屋${r.rooms.size} アイテム ${items.join(' ') || '-'}${r.bosses.size ? ' ボス ' + [...r.bosses].join(' ') : ''}${r.stubAreas.size ? ' 未実装エリア入口 ' + [...r.stubAreas].join(' ') : ''}${miss.length && miss.length < 10 ? ' 未到達 ' + miss.join(' ') : ''}`);
}
// A09 の I シャフト（gate type skyShaft, DESIGN §7.2 Round 4）: A09 なしでは上端に届かず、A09 があれば届くこと
{
  const noSky = new Set([...P.have].filter((i) => i !== 'A09'));
  const exAll = new Explorer(P.have, P.doors), exNo = new Explorer(noSky, P.doors);
  const rAll = exAll.explore([START]), rNo = exNo.explore([START]);
  const sk = (st: State) => `${st.x},${st.y},${st.c}`;
  let n = 0; const bad0 = bad;
  for (const rm of ROOM_LIST) for (const en of rm.entities) {
    if (en.kind !== 'gate' || en.props?.type !== 'skyShaft') continue;
    n++;
    const gw = en.props?.w ?? 1, gh = en.props?.h ?? 1;
    // 部屋をまたぐ近道: ゲートの列を含む D 出口の先（下の部屋）から、その U 出口へ出られるか
    const di = rm.exits.findIndex((e) => e.side === 'D' && en.x >= e.at && en.x < e.at + 3);
    const reach = (ex: Explorer, r: ReturnType<Explorer['explore']>): boolean => {
      if (di >= 0) {
        const e = rm.exits[di]; const low = e.to;
        const ui = ROOMS[low].exits.findIndex((b) => b.side === 'U' && b.to === rm.id && b.at === e.toAt);
        const fromTop = new Set([0, 1].flatMap((cc) => ex.entrySeeds(rm.id, di * 2 + cc)).map((sd) => sk(sd.s)));
        const seeds = (r.seeds.get(low) ?? []).filter((st) => !fromTop.has(sk(st)));
        const o = ex.roomBFS(low, seeds);
        return o.exits.has(ui * 2) || o.exits.has(ui * 2 + 1);
      }
      // 同じ部屋の寄り道: ゲートの矩形に体（足セル）が入れるか
      const tw = rm.w * 30; const ctx = ex.newCtx();
      ex.roomBFS(rm.id, r.seeds.get(rm.id) ?? [], false, ctx);
      for (const k of ctx.vis.keys()) { const cell = k >> 3; const x = cell % tw, y = Math.floor(cell / tw); if (x >= en.x && x < en.x + gw && y >= en.y && y < en.y + gh) return true; }
      return false;
    };
    const okAll = reach(exAll, rAll), leak = reach(exNo, rNo);
    if (!okAll) { console.log(`  ERROR I シャフト ${rm.id}(${en.x},${en.y}): A09 があっても上端に届かない`); bad++; }
    if (leak) { console.log(`  ERROR I シャフト ${rm.id}(${en.x},${en.y}): A09 なし（他の全アイテム）で上端に届く`); bad++; }
  }
  if (bad === bad0) console.log(`  I シャフト（A09）${n} か所: すべて A09 必須・A09 で到達可`);
}
// 診断: 敵の踏み台（SOLVE_POGO=1）。既定の進行と比べて、能力より前に取れてしまうアイテム・早く届く部屋を WARN で出す（OK/NG に数えない）
if (process.env?.SOLVE_POGO) {
  POGO_MODE = true;
  const tp = Date.now();
  const Q = progress();
  console.log('  [SOLVE_POGO] 敵の踏み台モデル（跳ね返りの頂点 3.0 / W02 3.5 / W05 3.75 タイル、横 4、二段・ダッシュ回復）');
  let nw = 0;
  for (const it of ITEMS) {
    const s = Q.sphereOf.get(it.id); if (s === undefined) continue;
    for (const q of it.req) {
      const qs = Q.sphereOf.get(q);
      if (qs === undefined || qs >= s) {
        const base = P.sphereOf.get(it.id), bq = P.sphereOf.get(q);
        const already = base !== undefined && (bq === undefined || bq >= base);
        if (!already) { nw++; console.log(`  WARN [SOLVE_POGO] ゲート漏れ: ${it.id}(${it.place}) が ${q} より前(sphere ${s})に取れる`); }
      }
    }
  }
  // 能力なし・各段階で新たに届く部屋
  const stagesQ: Have[] = [new Set()];
  { const acc = new Set<string>(); for (const s of P.spheres) { s.forEach((i) => acc.add(i)); stagesQ.push(new Set(acc)); } }
  stagesQ.forEach((h, i) => {
    if (i >= stagesQ.length - 1) return;
    POGO_MODE = false; const r0 = new Explorer(h, new Set(P.doors)).explore([START]);
    POGO_MODE = true; const r1 = new Explorer(h, new Set(P.doors)).explore([START]);
    const more = [...r1.rooms].filter((id) => !r0.rooms.has(id));
    const items = [...r1.items].filter((it) => !r0.items.has(it) && ITEM_BY_ID[it]);
    if (more.length || items.length) { nw++; console.log(`  WARN [SOLVE_POGO] stage ${i}（${[...h].sort().join(' ') || '能力なし'}）: 踏み台で新たに 部屋${more.length} ${more.slice(0, 8).join(' ')}${more.length > 8 ? ' …' : ''}${items.length ? ' アイテム ' + items.sort().join(' ') : ''}`); }
  });
  for (const pr of softlocks(new Set(), new Set())) { nw++; console.log(`  WARN [SOLVE_POGO] ソフトロック(stage 0): ${pr}`); }
  POGO_MODE = false;
  console.log(`  [SOLVE_POGO] WARN ${nw} 件（診断のみ。OK/NG に数えない） (${Date.now() - tp}ms)`);
}
console.log(`solve: ${bad ? 'NG' : 'OK'} (${Date.now() - t0}ms)`);
if (bad) process.exit(1);
void BOSS_OF_REWARD;
