import { PHYS } from './constants';

export type Action = 'left' | 'right' | 'up' | 'down' | 'jump' | 'attack' | 'dash' | 'hook' | 'dye' | 'heal' | 'map' | 'pause' | 'ok';
/** 最後に使った入力源（MOBILE §4） */
export type InputSource = 'keyboard' | 'touch' | 'gamepad';
/** 接地を離れたときに入れるコヨーテ時間（MOBILE §5: タッチ入力中だけ 0.15 秒。PHYS.coyote は変えない） */
export const TOUCH_COYOTE = 0.15;
/** キーボード（マウス含む）の案内文の表記（DESIGN §3.1.4）: A=矢印＋ZXC、BM=WASD＋マウス、BK=WASD＋J/K/L */
export type KeyNotation = 'A' | 'BM' | 'BK';
export function coyoteFor(source: InputSource): number { return source === 'touch' ? TOUCH_COYOTE : PHYS.coyote; }

const KEYMAP: Record<string, Action> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  KeyZ: 'jump', Space: 'jump', KeyX: 'attack', KeyJ: 'attack',
  KeyC: 'dash', KeyK: 'dash', KeyV: 'hook', KeyL: 'hook',
  KeyF: 'dye', KeyU: 'dye', KeyR: 'heal', KeyI: 'heal',
  KeyM: 'map', Tab: 'map', Escape: 'pause', KeyP: 'pause',
  Enter: 'attack', KeyE: 'hook', // PC-1: Enter は攻撃（ポーズから外した）、E は鉤糸
};
/** 2 つ目のアクションも立てるキー（TEXT §2.2: Enter は攻撃と「文を送る」ok の両方。ゲーム中は ok は何もしない） */
const KEYMAP2: Record<string, Action> = { Enter: 'ok' };
/** 押したキーで表記を決める（§3.1.4）。共有キー F・R・Esc は表記を変えない */
const NOTE_A = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyM']);
const NOTE_BK = new Set(['KeyJ', 'KeyK', 'KeyL', 'KeyU', 'KeyI', 'Enter']);
const NOTE_B = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'KeyP', 'Tab']);
export function notationAfterKey(cur: KeyNotation, code: string): KeyNotation {
  if (NOTE_A.has(code)) return 'A';
  if (NOTE_BK.has(code)) return 'BK';
  if (NOTE_B.has(code)) return cur === 'A' ? 'BM' : cur;
  return cur;
}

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
  /** キーボード中の案内文の表記（§3.1.4）。既定は B-マウス */
  notation: KeyNotation = 'BM';
  setNotation(n: KeyNotation) { this.notation = n; }

  attach(target: Window) {
    target.addEventListener('keydown', (e) => {
      const a = KEYMAP[e.code];
      if (this.onAny) this.onAny();
      if (!a) return;
      e.preventDefault();
      if (e.repeat) return;
      this.setSource('keyboard');
      this.setNotation(notationAfterKey(this.notation, e.code));
      this.vPress(a, e.code);
      const a2 = KEYMAP2[e.code]; if (a2) this.vPress(a2, e.code);
    });
    target.addEventListener('keyup', (e) => {
      const a = KEYMAP[e.code];
      if (!a) return;
      e.preventDefault();
      this.vRelease(a, e.code);
      const a2 = KEYMAP2[e.code]; if (a2) this.vRelease(a2, e.code);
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
  /** その tag で押下中か */
  tagHeld(a: Action, tag: string) { return !!this.codes.get(a)?.has(tag); }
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
  /** このステップの押下・離しを次のステップへ持ち越す（ヒットストップ中の取りこぼし防止: CB-1 §3.5.2） */
  carryOver() {
    for (const a of this.pressedNow) this.pressedQ.add(a);
    for (const a of this.releasedNow) this.releasedQ.add(a);
    this.pressedNow = new Set(); this.releasedNow = new Set();
  }
  /** メニュー系で押下を消費 */
  consume(a: Action) { this.pressedNow.delete(a); }
  clearAll() { this.pressedNow.clear(); this.pressedQ.clear(); }
}
