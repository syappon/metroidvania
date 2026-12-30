// DESIGN §8.1 localStorage セーブ
import { SAVE_KEY } from './constants';
import { GameState, type LogEntry } from './state';

export interface SaveData {
  version: 1; room: string; spawn: string; hp: number; maxHp: number; maxEnergy: number; atk: number;
  items: string[]; bosses: string[]; shortcuts: string[]; brokenWalls: string[]; visited: string[]; warps: string[];
  playTimeSec: number; deaths: number;
  // 追加フィールド（解釈メモ参照）
  seenItems?: string[]; seenGates?: string[]; color?: 'r' | 'b';
  cleared?: boolean; clearTimeSec?: number; clearCollected?: number; clearDeaths?: number;
  /** 物語のフラグ（OPENING W6。無い古いセーブは空として読み、§W6 の救済をかける） */
  flags?: string[];
  /** 物語の版（STORY ST-1 で 1）。無いセーブは ST-1 より前: rescueStory をかける */
  story?: number;
  /** 詞書の帳（TEXT §7。80 件まで。無い古いセーブは空） */
  log?: LogEntry[];
}

/** ★イベントの部屋とフラグ（STORY §6.1）。古いセーブの救済にも使う */
export const STORY_EVENTS: Record<string, { room: string; flag: string }> = {
  a2: { room: 'A2_02', flag: 'st.a2' }, a3: { room: 'A3_03', flag: 'st.a3' }, a5: { room: 'A5_19', flag: 'st.a5' },
  a6: { room: 'A6_15', flag: 'st.a6' }, y7: { room: 'A7_13', flag: 'st.y7' }, b8pre: { room: 'A8_11', flag: 'st.b8pre' },
};

function storage(): Storage | null { try { return window.localStorage; } catch { return null; } }

export function hasSave(): boolean { const s = storage(); return !!(s && s.getItem(SAVE_KEY)); }

/** 糸車でのセーブ・進行フラグ即時保存のどちらもこれ。位置(room/spawn)は常に最後の糸車 */
export function writeSave(st: GameState) {
  const s = storage(); if (!s) return;
  const d: SaveData = {
    version: 1, room: st.saveRoom, spawn: st.spawn, hp: st.maxHp, maxHp: st.maxHp, maxEnergy: st.maxEnergy, atk: st.atk,
    items: [...st.items], bosses: [...st.bosses], shortcuts: [...st.shortcuts], brokenWalls: [...st.brokenWalls],
    visited: [...st.visited], warps: [...st.warps], playTimeSec: Math.floor(st.playTimeSec), deaths: st.deaths,
    seenItems: [...st.seenItems], seenGates: [...st.seenGates], color: st.color,
    cleared: st.cleared, clearTimeSec: st.clearTimeSec, clearCollected: st.clearCollected, clearDeaths: st.clearDeaths,
    flags: [...st.flags], story: 1, log: st.log.slice(0, 80),
  };
  try { s.setItem(SAVE_KEY, JSON.stringify(d)); } catch { /* quota */ }
}

export function loadSave(): GameState | null {
  const s = storage(); if (!s) return null;
  const raw = s.getItem(SAVE_KEY); if (!raw) return null;
  try {
    const d = JSON.parse(raw) as SaveData;
    if (d.version !== 1) return null;
    const st = new GameState();
    st.saveRoom = d.room; st.checkRoom = d.room; st.spawn = d.spawn || 'save';
    d.items.forEach((i) => st.items.add(i)); d.bosses.forEach((i) => st.bosses.add(i));
    d.shortcuts.forEach((i) => st.shortcuts.add(i)); d.brokenWalls.forEach((i) => st.brokenWalls.add(i));
    d.visited.forEach((i) => st.visited.add(i)); d.warps.forEach((i) => st.warps.add(i));
    (d.seenItems ?? []).forEach((i) => st.seenItems.add(i)); (d.seenGates ?? []).forEach((i) => st.seenGates.add(i));
    st.playTimeSec = d.playTimeSec || 0; st.deaths = d.deaths || 0; st.color = d.color ?? 'r';
    st.cleared = !!d.cleared; st.clearTimeSec = d.clearTimeSec ?? 0; st.clearCollected = d.clearCollected ?? 0; st.clearDeaths = d.clearDeaths ?? 0;
    if (d.flags) d.flags.forEach((f) => st.flags.add(f));
    else rescueFlags(st);
    if (!d.story) rescueStory(st);
    if (Array.isArray(d.log)) st.log = d.log.filter((e) => e && typeof e.id === 'string').slice(0, 80);
    st.hp = st.maxHp; st.energy = st.maxEnergy;
    return st;
  } catch { return null; }
}

/** 古いセーブの救済（OPENING W6）: flags の欄が無く、A1_01・A1_02 より先の部屋に来ている／ボスを倒しているなら、
 *  導入（S2）を見た扱いにする。B1 撃破済みなら S9・S10 も済ませた扱い。続きから始めた人に導入を見せない */
export function rescueFlags(st: GameState) {
  const ahead = [...st.visited].some((r) => r !== 'A1_01' && r !== 'A1_02');
  if (ahead || st.bosses.size > 0) st.flags.add('op.tear');
  if (st.bosses.has('B1')) { st.flags.add('op.nest'); st.flags.add('op.knot1'); }
}

/** ST-1 より前のセーブの救済（STORY §9）: もう入ったことのある部屋の★は済ませた扱いにする（つづきから戻った部屋で、
 *  通り過ぎた後の出来事を急に見せない。水門番は消えた後・ヨリは門の前にいる＝終わりの状態）。B8 撃破済みなら開戦前も済み */
export function rescueStory(st: GameState) {
  for (const e of Object.values(STORY_EVENTS)) if (st.visited.has(e.room)) st.flags.add(e.flag);
  if (st.bosses.has('B8')) st.flags.add(STORY_EVENTS.b8pre.flag);
}

/** タイトル画面用: クリアの印と初回クリアの記録（なければ null） */
export function saveClearInfo(): { time: number; collected: number; deaths: number; now: number } | null {
  const s = storage(); if (!s) return null;
  try {
    const d = JSON.parse(s.getItem(SAVE_KEY) ?? 'null') as SaveData | null;
    if (!d || !d.cleared) return null;
    return { time: d.clearTimeSec ?? 0, collected: d.clearCollected ?? 0, deaths: d.clearDeaths ?? 0, now: d.items.filter((i) => /^[AHEWPMK]\d\d$/.test(i)).length };
  } catch { return null; }
}

export function clearSave() { const s = storage(); if (s) s.removeItem(SAVE_KEY); }
