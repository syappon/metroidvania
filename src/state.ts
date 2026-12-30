import { PHYS, START_STATS, START_STATS as S } from './constants';
import { ITEM_BY_ID } from './items';
import { START_ROOM } from './rooms';

/** 詞書の帳の 1 項目（TEXT §7）。文は id から描く時に作る（取得・手ほどきは今の表記で埋め直す）。
 *  kind: narr 語り / voice 声 / guard 守り手 / memory 記憶 / say 台詞 / item 取得 / lesson 手ほどき / kill 撃破。
 *  who: 話者（NPC の who・名）、k: その時の結び目の数、mark: skip（飛ばした）/ seen（前に見た）/ left（読まずに出た: TEXT §TX-2.1）、pic: 記憶・里の小窓 */
export interface LogEntry { id: string; kind: string; who?: string; k: number; mark?: 'skip' | 'seen' | 'left'; pic?: number | 'sato4' }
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
  /** 詞書の帳（TEXT §7）: 新しい順に最新 80 件。セーブに入る（古いセーブは空） */
  log: LogEntry[] = [];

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
