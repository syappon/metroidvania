// DESIGN §8.1 localStorage セーブ
import { SAVE_KEY } from './constants';
import { GameState } from './state';

export interface SaveData {
  version: 1; room: string; spawn: string; hp: number; maxHp: number; maxEnergy: number; atk: number;
  items: string[]; bosses: string[]; shortcuts: string[]; brokenWalls: string[]; visited: string[]; warps: string[];
  playTimeSec: number; deaths: number;
  // 追加フィールド（解釈メモ参照）
  seenItems?: string[]; seenGates?: string[]; color?: 'r' | 'b';
  cleared?: boolean; clearTimeSec?: number; clearCollected?: number; clearDeaths?: number;
}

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
    st.hp = st.maxHp; st.energy = st.maxEnergy;
    return st;
  } catch { return null; }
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
