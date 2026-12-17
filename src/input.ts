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
  private codes = new Map<Action, Set<string>>(); // アクションごとの押下中キー（レビュー 軽-6）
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
      (this.codes.get(a) ?? this.codes.set(a, new Set()).get(a)!).add(e.code);
    });
    target.addEventListener('keyup', (e) => {
      const a = KEYMAP[e.code];
      if (!a) return;
      e.preventDefault();
      const cs = this.codes.get(a); cs?.delete(e.code);
      if (cs && cs.size > 0) return; // 同じアクションの別キーがまだ押されている
      if (!this.down.has(a)) return;
      this.down.delete(a);
      this.releasedQ.add(a);
    });
    target.addEventListener('blur', () => { for (const a of this.down) this.releasedQ.add(a); this.down.clear(); this.codes.clear(); });
  }
  /** 1シミュレーションステップの頭で呼ぶ: キューされた押下を今ステップのものにする */
  beginStep() {
    this.pressedNow = this.pressedQ; this.pressedQ = new Set();
    // 押下と離しが同じステップに入ったら、離しは次のステップへ回す（プレイテスト R1 バグ5: ジャンプの即カット防止）
    const rel = this.releasedQ; this.releasedQ = new Set();
    this.releasedNow = new Set();
    for (const a of rel) { if (this.pressedNow.has(a)) this.releasedQ.add(a); else this.releasedNow.add(a); }
  }
  held(a: Action) { return this.down.has(a); }
  pressed(a: Action) { return this.pressedNow.has(a); }
  released(a: Action) { return this.releasedNow.has(a); }
  /** メニュー系で押下を消費 */
  consume(a: Action) { this.pressedNow.delete(a); }
  clearAll() { this.pressedNow.clear(); this.pressedQ.clear(); }
}
