// MOBILE §2 タッチ操作: 浮動スティック（左）＋能力ボタン 6 個（右）＋右上の 止・図。
// タッチは Input の押下/離しキューへ（キーボードと同じ論理入力）。反映は次のステップ頭（beginStep）
import type { Action, Input } from '../input';
import type { Game } from '../game';
import { PHYS } from '../constants';
import { START_ROOM } from '../rooms';
import { touchCfg, saveTouchCfg } from './settings';
import { view } from './screen';
import { hudTouch } from './layout';

export type BtnId = 'jump' | 'attack' | 'dash' | 'hook' | 'dye' | 'heal';
export interface BtnDef { id: BtnId; ch: string; act: Action; dx: number; dy: number; r: number; hit: number; show: (g: Game) => boolean }
/** §2.3 の表（セーフエリア右下の角から、ボタン中心の dx, dy。s=1 の値） */
export const BTNS: BtnDef[] = [
  { id: 'jump', ch: '跳', act: 'jump', dx: 64, dy: 60, r: 38, hit: 50, show: () => true },
  { id: 'attack', ch: '針', act: 'attack', dx: 150, dy: 48, r: 32, hit: 42, show: () => true },
  { id: 'dash', ch: '疾', act: 'dash', dx: 84, dy: 140, r: 30, hit: 40, show: (g) => g.st.has('A02') },
  { id: 'hook', ch: '鉤', act: 'hook', dx: 166, dy: 120, r: 28, hit: 38, show: (g) => g.st.has('A06') },
  // 染: A07 取得後。加えて仕立て場の染め台（A07 未所持でも戦闘中だけ染め替えられる）でも出す（IMPL_NOTES 参照）
  { id: 'dye', ch: '染', act: 'dye', dx: 236, dy: 40, r: 24, hit: 34, show: (g) => g.canDye() },
  { id: 'heal', ch: '縫', act: 'heal', dx: 60, dy: 214, r: 24, hit: 32, show: () => true },
];
export const BTN_BY_ID = Object.fromEntries(BTNS.map((b) => [b.id, b])) as Record<BtnId, BtnDef>;
export type CornerId = 'pause' | 'map';
export const CORNERS: { id: CornerId; ch: string; act: Action; dx: number; dy: number; r: number; hit: number }[] = [
  { id: 'pause', ch: '止', act: 'pause', dx: 28, dy: 26, r: 18, hit: 24 },
  { id: 'map', ch: '図', act: 'map', dx: 78, dy: 26, r: 18, hit: 24 },
];

type Dir = 'left' | 'right' | 'up' | 'down';
interface Finger { id: number; kind: 'stick' | 'btn' | 'corner' | 'menu' | 'none'; btn: BtnId | null; jump: boolean; corner: CornerId | null; x: number; y: number; t0: number }

/** 操作部の拡大率 s（§1.4）。設定のサイズ倍率込み */
export function uiScale(): number { return Math.max(0.9, Math.min(1.25, view.H / 375)) * touchCfg.size; }
/** 左上の短冊の幅（論理px。HUD と同じ式） */
export function hudStripW(g: Game): number { return Math.ceil(Math.max(g.st.maxHp * 12 + 6, g.st.maxEnergy * 1.3 + 22) + 10); }

export function btnPos(b: BtnDef, layout: Record<string, [number, number]> = touchCfg.layout): { x: number; y: number; r: number; hit: number } {
  const s = uiScale(), [dx, dy] = layout[b.id] ?? [b.dx, b.dy];
  const x = touchCfg.mirror ? view.safeL + dx * s : view.W - view.safeR - dx * s;
  return { x, y: view.H - view.safeB - dy * s, r: b.r * s, hit: b.hit * s };
}
export function cornerPos(c: typeof CORNERS[number], g: Game): { x: number; y: number; r: number; hit: number } {
  const s = uiScale(), r = c.r * s, hit = c.hit * s, y = view.safeT + c.dy * s;
  if (!touchCfg.mirror) return { x: view.W - view.safeR - c.dx * s, y, r, hit };
  // 左右反転: 止・図 は左上、HUD の短冊の右隣（短冊は反転しない。重ねない）
  const hudR = view.x + (4 + hudStripW(g)) * view.css;
  const x0 = Math.max(view.safeL + 8 + r, hudR + 10 + r);
  return { x: c.id === 'map' ? x0 : x0 + 50 * s, y, r, hit };
}
export function stickHome(): { x: number; y: number; R: number; knob: number } {
  const s = uiScale();
  return { x: touchCfg.mirror ? view.W - view.safeR - 100 * s : view.safeL + 100 * s, y: view.H - view.safeB - 100 * s, R: 56 * s, knob: 26 * s };
}

export interface TouchStats { misses: number; slides: number; downFlicker: number; stickDownMs: number; taps: number; buttons: Record<string, { presses: number }> }

export class Controls {
  fingers = new Map<number, Finger>();
  /** スティック: 中心・指の位置・方向の状態 */
  stick = { active: false, id: -1, cx: 0, cy: 0, fx: 0, fy: 0, dirs: { left: false, right: false, up: false, down: false } as Record<Dir, boolean>, downAt: 0 };
  /** 押下中のボタン（見た目用）: id → 押している指の数 */
  held = new Map<string, number>();
  /** 操作レイヤーの表示（入力源が touch の間）。fade は 0..1（キー入力で 0.3 秒で消える） */
  shown = false; fade = 0;
  suppressUntil = 0;
  stats: TouchStats = { misses: 0, slides: 0, downFlicker: 0, stickDownMs: 0, taps: 0, buttons: Object.fromEntries([...BTNS.map((b) => b.id), 'pause', 'map'].map((k) => [k, { presses: 0 }])) };
  /** 取得時の演出（§2.4）: id → 開始時刻（秒）。known = 既に見えていたボタン */
  appearAt = new Map<string, number>();
  private known = new Set<string>();
  private knownInit = false;
  /** 初回の手ほどき（§2.9）で使った操作 */
  tut = { walk: false, jump: false, attack: false };
  /** 非プレイ画面（メニュー）でのタッチの受け口 */
  menu: { down(f: { id: number; x: number; y: number }): boolean; move(f: { id: number; x: number; y: number }): void; up(f: { id: number; x: number; y: number }, cancel: boolean): void } | null = null;
  /** タッチの「文脈」: 'play' ならスティック・ボタン、'menu' ならメニュー、'block' なら何もしない */
  context: () => 'play' | 'menu' | 'block' = () => 'play';
  /** プレイ中に操作より先にタッチを受ける物（iOS の札: 札の矩形の中だけ。true なら消費） */
  playIntercept: ((f: { id: number; x: number; y: number }) => boolean) | null = null;
  /** 導入演出のロック中のタップ（CSS px）。'pass' なら通常のタッチとして扱う */
  opTap: ((x: number, y: number, stick: boolean, btn: boolean) => 'skip' | 'advance' | 'pass') | null = null;
  dirty = true;

  constructor(private g: Game, private input: Input) {}

  /** 1 本目のタッチ: 入力源をタッチへ */
  private toTouch(): boolean {
    const was = this.input.source === 'touch' && this.shown;
    this.input.setSource('touch');
    return was;
  }

  pointerDown(id: number, x: number, y: number) {
    const now = performance.now();
    const f: Finger = { id, kind: 'none', btn: null, jump: false, corner: null, x, y, t0: now };
    this.fingers.set(id, f);
    this.stats.taps++;
    const cx = this.context();
    if (cx === 'block') return;
    if (cx === 'menu') { this.toTouch(); if (this.menu && this.menu.down(f)) f.kind = 'menu'; return; }
    // 導入演出のロック中（OPENING W2）: 画面のどこをタップしても台詞送り、「飛ばす ▸▸」の札で飛ばす（止・図はそのまま通す）
    // TEXT §2.2: スティックの範囲と各ボタンの当たりは送りにしない（跳ボタンは跳として送る）
    if (this.opTap && this.opTap(x, y, this.inStickZone(x, y) && !this.stick.active, !!this.btnAt(x, y)) !== 'pass') { this.toTouch(); return; }
    if (this.playIntercept && this.playIntercept(f)) { this.toTouch(); return; }
    // 操作レイヤーが隠れていた（キーボード/ゲームパッドで遊んでいた）: 再表示し、このタッチは捨てる（§4）
    if (!this.toTouch()) return;
    if (now < this.suppressUntil) return; // メニューを閉じた直後 0.2 秒（§2.7）
    // 画面端（セーフエリア外周 8pt 以内）で始まったタッチは無視（§2.7）
    if (x < view.safeL + 8 || x > view.W - view.safeR - 8 || y < view.safeT + 8 || y > view.H - view.safeB - 8) return;
    // 右上の 止・図（そこで始まったタッチだけ）
    for (const c of CORNERS) {
      const p = cornerPos(c, this.g);
      if (Math.hypot(x - p.x, y - p.y) <= p.hit) {
        f.kind = 'corner'; f.corner = c.id; this.stats.buttons[c.id].presses++;
        this.input.vPress(c.act, `t${id}:${c.act}`); this.setHeld(c.id, 1); this.buzz();
        return;
      }
    }
    // 左のスティック
    if (!this.stick.active && this.inStickZone(x, y)) {
      f.kind = 'stick';
      const h = stickHome(), st = this.stick;
      st.active = true; st.id = id;
      if (touchCfg.stick === 'fixed') { st.cx = h.x; st.cy = h.y; } else { st.cx = x; st.cy = y; }
      st.fx = x; st.fy = y;
      this.updateStick();
      this.dirty = true;
      return;
    }
    // 右のボタン（未取得は当たりも無し）
    f.kind = 'btn';
    const b = this.btnAt(x, y);
    if (b) this.enterBtn(f, b);
    else if (touchCfg.mirror ? x < view.W / 2 : x > view.W / 2) { this.stats.misses++; this.g.tele.emit('touchMiss', { x: Math.round(x), y: Math.round(y) }); }
  }

  pointerMove(id: number, x: number, y: number) {
    const f = this.fingers.get(id); if (!f) return;
    f.x = x; f.y = y;
    if (f.kind === 'menu') { this.menu?.move(f); return; }
    if (f.kind === 'stick') { this.stick.fx = x; this.stick.fy = y; this.updateStick(); this.dirty = true; return; }
    if (f.kind === 'btn') {
      const b = this.btnAt(x, y);
      if ((b?.id ?? null) === f.btn) return;
      // スライド（§2.5-2）: 元のボタンは離す。ただし跳はその指が離れるまで押しっぱなし（§2.5-3）
      if (f.btn && f.btn !== 'jump') this.leaveBtn(f);
      else if (f.btn === 'jump') { f.btn = null; }
      if (b) { this.stats.slides++; this.enterBtn(f, b); }
      this.dirty = true;
    }
  }

  pointerUp(id: number, cancel = false) {
    const f = this.fingers.get(id); if (!f) return;
    this.fingers.delete(id);
    if (f.kind === 'menu') { this.menu?.up(f, cancel); return; }
    this.releaseFinger(f);
  }

  private releaseFinger(f: Finger) {
    if (f.kind === 'stick') this.endStick();
    if (f.kind === 'btn') {
      if (f.btn && f.btn !== 'jump') this.leaveBtn(f);
      if (f.jump) { this.input.vRelease('jump', `t${f.id}:jump`); f.jump = false; this.setHeld('jump', -1); }
      f.btn = null;
    }
    if (f.kind === 'corner' && f.corner) { this.input.vRelease(f.corner === 'pause' ? 'pause' : 'map', `t${f.id}:${f.corner}`); this.setHeld(f.corner, -1); }
    f.kind = 'none';
    this.dirty = true;
  }
  /** 全タッチを離した扱い（pointercancel 以外の blur・visibilitychange・メニューへの切替） */
  releaseAll() {
    for (const f of this.fingers.values()) if (f.kind !== 'menu') this.releaseFinger(f);
    this.input.releaseTagged('t'); this.input.releaseTagged('stick:');
    this.held.clear(); this.dirty = true;
  }
  /** 指を全部忘れる（pointercancel が来ない環境での取りこぼし対策: blur 等） */
  forgetAll() { this.releaseAll(); this.fingers.clear(); this.menu?.up({ id: -1, x: 0, y: 0 }, true); }

  private enterBtn(f: Finger, b: BtnDef) {
    f.btn = b.id;
    if (b.id === 'jump') {
      if (f.jump) return; // スライドで跳に戻っても押し直しにはならない
      f.jump = true;
    }
    this.input.vPress(b.act, `t${f.id}:${b.act}`);
    this.stats.buttons[b.id].presses++;
    this.setHeld(b.id, 1);
    if (b.id === 'jump') this.tut.jump = true;
    if (b.id === 'attack') this.tut.attack = true;
    this.buzz();
  }
  private leaveBtn(f: Finger) {
    const b = f.btn ? BTN_BY_ID[f.btn] : null; if (!b) return;
    this.input.vRelease(b.act, `t${f.id}:${b.act}`);
    this.setHeld(b.id, -1);
    f.btn = null;
  }
  private setHeld(id: string, d: number) {
    const n = Math.max(0, (this.held.get(id) ?? 0) + d);
    if (n) this.held.set(id, n); else this.held.delete(id);
    this.dirty = true;
  }
  private buzz() { if (touchCfg.vibrate && typeof navigator.vibrate === 'function') { try { navigator.vibrate(8); } catch { /* 無し */ } } }

  /** ボタンの当たり（ボロノイ: hit 円に入るもののうち中心が最も近い方） */
  btnAt(x: number, y: number): BtnDef | null {
    let best: BtnDef | null = null, bd = 1e9;
    for (const b of BTNS) {
      if (!b.show(this.g)) continue;
      const p = btnPos(b), d = Math.hypot(x - p.x, y - p.y);
      if (d <= p.hit && d < bd) { bd = d; best = b; }
    }
    return best;
  }
  inStickZone(x: number, y: number): boolean {
    if (touchCfg.stick === 'fixed') { const h = stickHome(); return Math.hypot(x - h.x, y - h.y) <= h.R * 1.8; }
    const sw = view.W - view.safeL - view.safeR;
    if (y < 0.25 * view.H) return false;
    return touchCfg.mirror ? x > view.W - view.safeR - 0.45 * sw : x < view.safeL + 0.45 * sw;
  }

  private swimming(): boolean {
    const g = this.g, p = g.player, b = p.b;
    if (!g.room || !g.st.has('A05')) return false;
    return g.room.overlapsChar(b.x, b.y + 6, b.w, b.h - 6, '~');
  }
  /** §2.2.2 方向への変換（ヒステリシス付き）。泳ぎの間だけ ↑↓ を ←→ と同じ条件に（§2.2.3） */
  private updateStick() {
    const st = this.stick, R = stickHome().R;
    let dx = st.fx - st.cx, dy = st.fy - st.cy;
    const d = Math.hypot(dx, dy);
    if (d > R && touchCfg.stick === 'float') { // 中心が指の方向へ追従
      st.cx = st.fx - dx / d * R; st.cy = st.fy - dy / d * R;
      dx = st.fx - st.cx; dy = st.fy - st.cy;
    }
    let nx = dx / R, ny = dy / R;
    const len = Math.hypot(nx, ny);
    if (len > 1) { nx /= len; ny /= len; }
    const L = Math.min(1, len), o = st.dirs, swim = this.swimming();
    const next: Record<Dir, boolean> = { left: false, right: false, up: false, down: false };
    if (L >= 0.30) {
      next.left = o.left ? nx < -0.30 : nx <= -0.40;
      next.right = o.right ? nx > 0.30 : nx >= 0.40;
      if (swim) {
        next.up = o.up ? ny < -0.30 : ny <= -0.40;
        next.down = o.down ? ny > 0.30 : ny >= 0.40;
      } else {
        next.up = o.up ? ny <= -0.65 : (ny <= -0.80 && L >= 0.60);
        // ↓ は角度だけで方向を絞る（Mobile-2 §2.2.2）: ON = 真下から 37° 以内（ny/長さ ≥ 0.80）かつ長さ ≥ 0.50、
        // OFF = 46° を超えた（ny/長さ < 0.70）か長さ < 0.40。天上糸の溜め（held('down')）は OFF になるまで切れない
        const c = d > 0 ? dy / d : 0; // 変位の向きの余弦（倒す深さに依らない）
        next.down = o.down ? (c >= 0.70 && L >= 0.40) : (c >= 0.80 && L >= 0.50);
      }
    }
    this.applyDirs(next);
  }
  private applyDirs(next: Record<Dir, boolean>) {
    const st = this.stick;
    for (const k of ['left', 'right', 'up', 'down'] as Dir[]) {
      if (next[k] === st.dirs[k]) continue;
      st.dirs[k] = next[k];
      if (next[k]) {
        this.input.vPress(k, `stick:${k}`);
        if (k === 'down') st.downAt = performance.now();
        if (k === 'left' || k === 'right') this.tut.walk = true;
      } else {
        this.input.vRelease(k, `stick:${k}`);
        if (k === 'down') { const ms = performance.now() - st.downAt; this.stats.stickDownMs += ms; if (ms < 100) this.stats.downFlicker++; }
      }
    }
  }
  private endStick() {
    this.applyDirs({ left: false, right: false, up: false, down: false });
    this.stick.active = false; this.stick.id = -1;
    this.dirty = true;
  }

  /** 毎フレーム: 表示の状態・HUD の位置・演出の時計 */
  frame(time: number, dt: number) {
    const g = this.g;
    const want = this.input.source === 'touch';
    if (want !== this.shown) { this.shown = want; this.dirty = true; if (!want) this.releaseAll(); }
    const f0 = this.fade;
    this.fade = want ? 1 : Math.max(0, this.fade - dt / 0.3);
    if (f0 !== this.fade) this.dirty = true;
    // メニュー・地図へ移ったら押しっぱなしを残さない
    if (g.mode !== 'play' && g.mode !== 'dying' && (this.held.size || this.stick.active)) this.releaseAll();
    // 泳ぎの出入りで ↑↓ の閾値が変わるので毎フレーム評価し直す
    if (this.stick.active) this.updateStick();
    // HUD の配置（§2.3・§3.2）
    hudTouch.on = want;
    if (want && !touchCfg.mirror) {
      const band = (view.W - view.safeR) - (view.x + 480 * view.css);
      hudTouch.roomShift = Math.max(0, (110 * uiScale() - band) / view.css);
    } else hudTouch.roomShift = 0;
    // 取得時の演出の開始（帯が閉じた直後。初回だけ）
    if (g.mode === 'play' || g.mode === 'dying') {
      if (!this.knownInit) { for (const b of BTNS) if (b.show(g)) this.known.add(b.id); this.knownInit = true; }
      for (const b of BTNS) {
        if (this.known.has(b.id) || !b.show(g)) continue;
        if (g.banner || g.freezeT > 0) continue;
        this.known.add(b.id); this.appearAt.set(b.id, time);
      }
    }
    // 手ほどき（§2.9）
    if (!touchCfg.tutorialDone && this.tut.walk && this.tut.jump && this.tut.attack) { touchCfg.tutorialDone = true; saveTouchCfg(); this.dirty = true; }
  }
  /** 新しい周回（はじめから・つづきから）で「見えていたボタン」を取り直す */
  resetKnown() { this.known.clear(); this.knownInit = false; this.appearAt.clear(); }
  tutorialActive(): boolean { return !touchCfg.tutorialDone && this.shown && this.g.mode === 'play' && this.g.room?.def.id === START_ROOM; }

  /** 溜めの進み（0..1）。throwK: 投げ針、healK: 縫い直し、skyK: 天上糸 */
  charges() {
    const g = this.g, p = g.player, st = g.st;
    const throwK = st.has('W03') && this.input.held('attack') && p.holdX >= 0.15 && !p.thrown ? Math.min(1, p.holdX / PHYS.throwHold) : 0;
    const healK = p.healT > 0 ? Math.min(1, p.healT / st.healTime) : 0;
    const skyK = st.has('A09') && p.b.onGround && this.stick.dirs.down ? Math.min(1, p.downHold / PHYS.skyCharge) : 0;
    return { throwK, healK, skyK };
  }
}
