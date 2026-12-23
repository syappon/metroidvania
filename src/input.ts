import { PHYS } from './constants';

export type Action = 'left' | 'right' | 'up' | 'down' | 'jump' | 'attack' | 'dash' | 'hook' | 'dye' | 'heal' | 'map' | 'pause';
/** 最後に使った入力源（MOBILE §4） */
export type InputSource = 'keyboard' | 'touch' | 'gamepad';
/** 接地を離れたときに入れるコヨーテ時間（MOBILE §5: タッチ入力中だけ 0.15 秒。PHYS.coyote は変えない） */
export const TOUCH_COYOTE = 0.15;
export function coyoteFor(source: InputSource): number { return source === 'touch' ? TOUCH_COYOTE : PHYS.coyote; }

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
  /** 最後に使った入力源。既定はキーボード（タッチ端末では起動時に mobile 側が 'touch' にする） */
  source: InputSource = 'keyboard';
  onSource: ((s: InputSource) => void) | null = null;
  setSource(s: InputSource) { if (this.source === s) return; this.source = s; if (this.onSource) this.onSource(s); }

  attach(target: Window) {
    target.addEventListener('keydown', (e) => {
      const a = KEYMAP[e.code];
      if (this.onAny) this.onAny();
      if (!a) return;
      e.preventDefault();
      if (e.repeat) return;
      this.setSource('keyboard');
      this.vPress(a, e.code);
    });
    target.addEventListener('keyup', (e) => {
      const a = KEYMAP[e.code];
      if (!a) return;
      e.preventDefault();
      this.vRelease(a, e.code);
    });
    target.addEventListener('blur', () => this.releaseAll());
  }
  /** 押下（キー・タッチ・ゲームパッド共通）。tag は押している物の識別子（キーコード、't3:jump'、'pad:0' など） */
  vPress(a: Action, tag: string) {
    const cs = this.codes.get(a) ?? this.codes.set(a, new Set()).get(a)!;
    if (cs.has(tag)) return;
    if (!this.down.has(a)) this.pressedQ.add(a);
    this.down.add(a);
    cs.add(tag);
  }
  /** 離し。同じアクションを別の物（別キー・別の指）がまだ押していれば離さない */
  vRelease(a: Action, tag: string) {
    const cs = this.codes.get(a); if (!cs || !cs.delete(tag)) return;
    if (cs.size > 0) return; // 同じアクションの別キーがまだ押されている
    if (!this.down.has(a)) return;
    this.down.delete(a);
    this.releasedQ.add(a);
  }
  /** tag の接頭辞が一致する押下をすべて離す（例: 't' ですべてのタッチ） */
  releaseTagged(prefix: string) {
    for (const [a, cs] of this.codes) for (const t of [...cs]) if (t.startsWith(prefix)) this.vRelease(a, t);
  }
  /** 全部離した扱い（blur・自動ポーズ） */
  releaseAll() { for (const a of this.down) this.releasedQ.add(a); this.down.clear(); this.codes.clear(); }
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
