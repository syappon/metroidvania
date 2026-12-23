// MOBILE §4 ゲームパッド（Gamepad API）。各ステップの beginStep 前に読み、押下/離しを Input のキューへ入れる
import type { Action, Input } from '../input';

const STD: [number, Action][] = [[0, 'jump'], [2, 'attack'], [1, 'dash'], [3, 'hook'], [5, 'dye'], [4, 'heal'], [8, 'map'], [9, 'pause'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']];
/** 非標準配置は十字とボタン 0〜3 だけ */
const NONSTD: [number, Action][] = [[0, 'jump'], [2, 'attack'], [1, 'dash'], [3, 'hook'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']];
const prev = new Map<string, boolean>();

export function pollGamepads(input: Input) {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
  let pads: (Gamepad | null)[];
  try { pads = Array.from(navigator.getGamepads()); } catch { return; }
  for (const pad of pads) {
    if (!pad || !pad.connected) continue;
    const set = (key: string, a: Action, on: boolean) => {
      const tag = `pad${pad.index}:${key}`;
      if ((prev.get(tag) ?? false) === on) return;
      prev.set(tag, on);
      if (on) { input.setSource('gamepad'); input.vPress(a, tag); } else input.vRelease(a, tag);
    };
    for (const [i, a] of pad.mapping === 'standard' ? STD : NONSTD) {
      const b = pad.buttons[i]; if (!b) continue;
      set(`b${i}`, a, b.pressed || b.value > 0.5);
    }
    // 左スティック: 閾値 0.5。↑↓ は鉛直から 37° 以内（タッチと同じ形）
    const ax = pad.axes[0] ?? 0, ay = pad.axes[1] ?? 0, len = Math.hypot(ax, ay);
    const on = len >= 0.5;
    set('ax-l', 'left', on && ax <= -0.5);
    set('ax-r', 'right', on && ax >= 0.5);
    set('ax-u', 'up', on && ay / len <= -0.8);
    set('ax-d', 'down', on && ay / len >= 0.8);
  }
}
