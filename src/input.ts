export type Action = 'left' | 'right' | 'up' | 'down' | 'jump' | 'attack' | 'dash' | 'hook' | 'dye' | 'heal' | 'map' | 'pause';

const KEYMAP: Record<string, Action> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  KeyZ: 'jump', Space: 'jump', KeyX: 'attack', KeyJ: 'attack',
  KeyC: 'dash', KeyK: 'dash', KeyV: 'hook', KeyL: 'hook',
  KeyF: 'dye', KeyU: 'dye', KeyR: 'heal', KeyI: 'heal',
  KeyM: 'map', Tab: 'map', Escape: 'pause', Enter: 'pause',
};

export class Input {
  private down = new Set<Action>();
  private pressedQ = new Set<Action>();
  private releasedQ = new Set<Action>();
  private pressedNow = new Set<Action>();
  private releasedNow = new Set<Action>();
  onAny: (() => void) | null = null;

  attach(target: Window) {
    target.addEventListener('keydown', (e) => {
      const a = KEYMAP[e.code];
      if (this.onAny) this.onAny();
      if (!a) return;
      e.preventDefault();
      if (e.repeat) return;
      if (!this.down.has(a)) this.pressedQ.add(a);
      this.down.add(a);
    });
    target.addEventListener('keyup', (e) => {
      const a = KEYMAP[e.code];
      if (!a) return;
      e.preventDefault();
      this.down.delete(a);
      this.releasedQ.add(a);
    });
    target.addEventListener('blur', () => { for (const a of this.down) this.releasedQ.add(a); this.down.clear(); });
  }
  /** 1シミュレーションステップの頭で呼ぶ: キューされた押下を今ステップのものにする */
  beginStep() {
    this.pressedNow = this.pressedQ; this.pressedQ = new Set();
    this.releasedNow = this.releasedQ; this.releasedQ = new Set();
  }
  held(a: Action) { return this.down.has(a); }
  pressed(a: Action) { return this.pressedNow.has(a); }
  released(a: Action) { return this.releasedNow.has(a); }
  /** メニュー系で押下を消費 */
  consume(a: Action) { this.pressedNow.delete(a); }
  clearAll() { this.pressedNow.clear(); this.pressedQ.clear(); }
}
