import { PHYS, START_STATS, START_STATS as S } from './constants';
import { ITEM_BY_ID } from './items';
import { START_ROOM } from './rooms';

/** プレイヤーの進行状態（セーブ対象） */
export class GameState {
  items = new Set<string>();
  bosses = new Set<string>();
  shortcuts = new Set<string>();   // 一方通行扉・落下穴・鍵扉の開通ID
  brokenWalls = new Set<string>(); // "A1_03:12,5"
  visited = new Set<string>();
  warps = new Set<string>();       // エリアID
  seenItems = new Set<string>();
  seenGates = new Set<string>();
  /** 物語のフラグ（OPENING W6: op.tear / op.view / op.nest / op.knot1 / op.yori.talked ほか） */
  flags = new Set<string>();
  saveRoom = START_ROOM;
  /** 死亡時の復活地点（最後に触れた糸車の部屋。DESIGN §8.1 Round 1 変更）。セーブには入れない（つづきからは saveRoom） */
  checkRoom = START_ROOM;
  spawn = 'save';
  hp = S.hp;
  energy = S.energy;
  playTimeSec = 0;
  deaths = 0;
  color: 'r' | 'b' = 'r';
  /** クリアの印（B8 撃破）と初回クリア時の記録 */
  cleared = false;
  clearTimeSec = 0;
  clearCollected = 0;
  clearDeaths = 0;

  has(id: string) { return this.items.has(id); }
  get maxHp() { let n = START_STATS.hp; for (const i of this.items) if (ITEM_BY_ID[i]?.kind === 'hp') n++; return n; }
  get maxEnergy() { let n = START_STATS.energy; for (const i of this.items) if (ITEM_BY_ID[i]?.kind === 'energy') n += 10; return n; }
  get atk() { let a = PHYS.baseAtk; for (const i of ['W01', 'W04', 'W06']) if (this.items.has(i)) a++; return a; }
  get attackW() { return this.has('W02') ? PHYS.attackW2 : PHYS.attackW; }
  get attackCd() { return this.has('P08') ? PHYS.attackCd2 : PHYS.attackCd; }
  get iframes() { return this.has('P01') ? PHYS.iframes2 : PHYS.iframes; }
  get healTime() { return this.has('P03') ? PHYS.healTime2 : PHYS.healTime; }
  get airDashes() { return this.has('P06') ? 2 : 1; }
  get hitEnergy() { return this.has('P07') ? PHYS.hitEnergy2 : PHYS.hitEnergy; }
  get collected() { let n = 0; for (const i of this.items) if (ITEM_BY_ID[i]) n++; return n; }
  hasMap(area: string) { if (area === 'A1') return true; return this.items.has('M0' + area.slice(1)); }
}
