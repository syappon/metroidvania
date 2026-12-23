// 導入演出（OPENING.md OP-1）: スクリプト演出の実行器（W1）・入力ロックと送り/飛ばす（W2）・演出カメラ（W3）・詞書のキュー（W4）・
// NPC と演出用アクター（W5）・フラグと「一度見た」（W6）・目的の短冊（W7）・導きの糸（W8）・計測（W9）。
// 状態はここに持ち、描画には毎フレーム view()（art の OpView と同じ形）を渡すだけ。物理・ゲート・アイテム配置・進行には触れない
import { TILE, VIEW_H, VIEW_W } from './constants';
import type { Game } from './game';
import type { EntityDef, RoomDef } from './rooms/types';
import { ROOMS } from './rooms';
import { BOSSES } from './items';
import { fillKeys, hintText } from './hints';
import { Input } from './input';
import { sfx, type Sfx } from './audio';
import { writeSave } from './save';
import type { OpView, NpcView, ActorView, KanameState, RiftStage } from './art/opening';
import type { CaptionView } from './art/caption';
import type { HamiPose } from './art/foes';

// ================================================================ 文言（OPENING §5.2・§5.3）
export const LINES: Record<string, string[]> = {
  s0: ['大織布の端、端切れの里。', '糸巻き人形ツムギは、ここで紡がれた。'],
  s1: ['外の風が妙じゃ。見ておいで'],
  s2a: ['芯にて、ほどく者 糸を引く。'],
  s2b: ['要の結び目を、大鼠が！', '盗まれると、里がほどける'],
  s2c: ['おまえの糸も、あれから紡いだ。', '取り返しておいで'],
  s2d: ['東じゃ。林の先の巣へ'],
  s3a: ['櫓の上から、芯が見える'],
  s3b: ['あれが綻びの芯。', '糸の行き着く、大織布の真ん中。'],
  s4: ['渡し機は無事だ。糸で結んでおけ'],
  s6: ['巣は林の先。ここで巻き直していけ'],
  s8: ['巣はこの先。結び目の匂いがする'],
  s10: ['要の結び目、縫い留む。', 'されど結び目は、あと六つ。'],
  s11a: ['よう戻した。', 'じゃが、空はまだ裂けとる'],
  s11b: ['西の水路か、東の崖か。', '結び目は七つじゃ'],
};
/** ほどく者の声（ボスごと: OPENING §12 の決定） */
export const VOICE: Record<string, string> = {
  B1: '……ひとつ、締まったか', B2: '水の結び目まで、縫うか', B3: '針の子よ。なぜ縫う', B4: '繭はほどけて、糸に還るもの',
  B5: '朱も藍も、もとは一本の糸', B6: '風は、止められぬ', B7: '来るがいい。芯ですべてを糸に還す',
};
/** ロック中の台詞の表示時間（OPENING §4.1）: T = max(1.5, 字数÷8) 秒、0.1 秒単位で切り上げ。字数は改行・空白を除く全字 */
export function sayDur(lines: string[]): number {
  const n = lines.join('').replace(/\s/g, '').length;
  return Math.max(1.5, Math.ceil((n * 10) / 8 - 1e-9) / 10);
}
/** 送り ②（次の台詞へ）を受け付けるまでの時間（1 字目から） */
export const SAY_MIN = 0.6;
const SPEAKER: Record<string, string> = { yori: 'ヨリ', hoshite: '干し手', mihari: '見張り', itoguruma: '糸車番', monban: '門番' };
/** 足元から頭頂までの高さ（art/npc の headTop と同じ値。art を読み込まないよう写す） */
const headTop = (who: string) => (who === 'yori' ? 31 : 17);
const KANAME_X = 46.5 * TILE, FLOOR_02 = 15 * TILE;
const NEST = { x: 27.5 * TILE, y: 6.3 * TILE };

// ================================================================ 「一度見た」（W6: セーブとは別キー。はじめからでも消さない）
export const SEEN_KEY = 'tsumugi_seen_v1';
function storage(): Storage | null { try { return window.localStorage; } catch { return null; } }
function loadSeen(): Set<string> {
  try { const d = JSON.parse(storage()?.getItem(SEEN_KEY) ?? 'null') as { op?: string[] } | null; return new Set(d?.op ?? []); } catch { return new Set(); }
}

// ================================================================ スクリプト（W1）
type Cond = { flags?: string[]; notFlags?: string[]; bosses?: string[]; notBosses?: string[] };
type Num2 = [number, number];
export type Step =
  | { t: 'lock' } | { t: 'unlock' }
  | { t: 'wait'; s: number }
  | { t: 'cam'; x: number; y: number; s: number }          // 画面の中心（ワールド px）へ ease-in-out。部屋の範囲にクランプ
  | { t: 'camBack'; s: number }                             // 追従の位置へ戻して追従に返す
  | { t: 'shake'; s: number }
  | { t: 'say'; who: string; id: string; s: number; lead?: number } // 話者（NPC id）の頭上の短冊。ロック中は §4.1 の T で自動（s は使わない）。lead: 消える何秒前に次のステップへ進むか（短冊は残す）
  | { t: 'caption'; kind: 'narr' | 'voice'; id: string; lines?: string[]; s: number } // 上端の帯（止めない）
  | { t: 'actor'; id: string; who: 'hami' | 'knot'; pose?: HamiPose; x?: number; y?: number; toX?: number; toY?: number; arc?: number; s?: number; u?: Num2; facing?: 1 | -1; knot?: boolean; layer?: 'fg' | 'bg'; size?: 18 | 24; state?: 'whole' | 'gnawed' | 'unravel'; to?: { x: number; y: number } }
  | { t: 'actorOff'; id: string }
  | { t: 'npc'; id: string; x?: number; toX?: number; s?: number; pose?: string; facing?: 1 | -1; stay?: boolean } // stay: 演出の後もその位置に立つ（飛ばしても同じ）
  | { t: 'tween'; key: string; from?: number; to: number; s: number }
  | { t: 'set'; key: string; v: unknown }
  | { t: 'spawn' } | { t: 'flag'; name: string } | { t: 'objective' } | { t: 'sfx'; name: Sfx }
  | { t: 'parallel'; steps: Step[] }
  | { t: 'fn'; f: (s: Story) => void };

/** スクリプトが一時的に上書きする見た目（終わると消える。消えた後は flags から決まる常設の見た目に戻る） */
interface SV {
  rift?: { open?: number; shadow?: number; pull?: number; village?: number; near?: number };
  kaname?: KanameState; folkPull?: 'still' | 'pulled' | 'limp'; fallen?: number; omen?: number;
  guide?: { on?: number; tension?: number; rewind?: number };
  tsumugi?: { nod?: number; tug?: number; raise?: number };
  crowd?: string; hideBoss?: number;
}
interface Tween { set: (v: number) => void; from: number; to: number; t: number; dur: number; ease?: boolean }
interface ActorRT { id: string; who: 'hami' | 'knot'; pose: HamiPose; x: number; y: number; facing: 1 | -1; knot?: boolean; layer: 'fg' | 'bg'; u: number; size: 18 | 24; state: 'whole' | 'gnawed' | 'unravel'; to?: { x: number; y: number };
  mv?: { x0: number; y0: number; x1: number; y1: number; arc: number; t: number; dur: number }; uw?: { a: number; b: number; t: number; dur: number } }
interface Cap { id: string; scene?: string; kind: 'narr' | 'say' | 'voice'; lines: string[]; who?: string; t: number; dur: number; full: boolean; locked: boolean; done: boolean; lead?: number }

class Runner {
  pc = 0; left = 0; cap: Cap | null = null; kids: Runner[] | null = null;
  constructor(readonly steps: Step[], readonly sc: Scene) {}
  /** 進める。終わったら true。instant は「最後まで一気に」（待たない・帯を出さない・補間は終わりの値） */
  update(dt: number, instant: boolean, leave = false): boolean {
    const S = this.sc.story;
    for (;;) {
      if (this.kids) { const all = this.kids.map((k) => k.update(dt, instant, leave)).every(Boolean); if (!all) return false; this.kids = null; }
      if (this.cap) { if (!instant && !this.cap.done && this.cap.t < this.cap.dur - (this.cap.lead ?? 0)) return false; if (instant) S.dropCap(this.cap); this.cap = null; }
      if (this.left > 0 && !instant) { this.left -= dt; if (this.left > 0) return false; dt = -this.left; this.left = 0; }
      this.left = 0;
      if (this.pc >= this.steps.length) return true;
      const st = this.steps[this.pc++];
      const r = S.exec(st, this.sc, instant, leave);
      if (st.t === 'wait') this.left = st.s;
      else if (r === 'say') this.cap = S.lastCap;
      else if (st.t === 'parallel') this.kids = st.steps.map((x) => new Runner([x], this.sc));
    }
  }
}
interface Scene { id: string; story: Story; runner: Runner; t: number; first: boolean; locked: boolean; skipped: boolean; room: string; tweens: Tween[]; auto: boolean }

// ================================================================ NPC（W5: 部屋データの entity kind 'npc'）
type Phase = 'pre' | 'chase' | 'after';
interface NpcRT { id: string; who: string; x: number; feet: number; lines: string[]; once?: string; auto?: string; cond?: Cond;
  act: string | Partial<Record<Phase, string>>; n: number; facing: 1 | -1; flinchT: number; ov?: { x?: number; pose?: string; facing?: 1 | -1; mv?: { x0: number; x1: number; t: number; dur: number } } }

// ================================================================ 導きの糸の向き（W8 の表。自動探索にしない）
const GUIDE_DIR: Record<string, 'R' | 'L' | 'U' | 'D' | 'nest'> = {
  A1_01: 'R', A1_02: 'R', A1_03: 'R', A1_04: 'R', A1_05: 'R', A1_06: 'U', A1_07: 'R', A1_08: 'R', A1_09: 'R',
  A1_10: 'D', A1_11: 'D', A1_12: 'R', A1_13: 'L', A1_14: 'D', A1_15: 'R', A1_16: 'R', A1_17: 'nest',
};
const GUIDE_EXIT: Record<string, string> = { A1_06: 'A1_04', A1_10: 'A1_07', A1_11: 'A1_04', A1_14: 'A1_12' };

export interface OpState { scene: string | null; locked: boolean; t: number; auto: boolean; flags: string[]; seen: string[]; objective: string | null; captions: { id: string; kind: string; lines: string[] }[]; npcs: { id: string; who: string; x: number }[]; rift: number; endingPre: { t: number; dur: number } | null; skipArmed: boolean }

export class Story {
  /** ボット・テスト用: 演出を即座に終わりの状態へ進める（ロックしない・一度見たを記録しない）。__mv.newGame() の既定 */
  auto = false;
  scene: Scene | null = null;
  sv: SV = {};
  actors = new Map<string, ActorRT>();
  caps: Cap[] = [];
  private qTop: Cap[] = []; private qSay: Cap[] = [];
  lastCap: Cap | null = null;
  npcs: NpcRT[] = [];
  /** A1_02 の敵など props.after のフラグ待ちで出していない敵 */
  deferred: { room: string; e: EntityDef }[] = [];
  seenSet = loadSeen();
  /** この周回で済ませたもの（部屋ごとの一言・小さな出来事・導きの糸の初出） */
  private runOnce = new Set<string>();
  private fresh = false;
  private zoneT = 0;
  camOv: { x: number; y: number } | null = null;
  private camTw: { x0: number; y0: number; x1: number; y1: number; t: number; dur: number; back: boolean } | null = null;
  postUnlockT = 0;
  skipArm = 0;           // 中断を 1 回押してからの残り（2 秒）
  private advance = false;
  /** 目的・空の裂け目の表示を止める（ボス撃破〜声の後まで。OPENING §4 S10・§5.3） */
  hold: { knots: number; b1: boolean } | null = null;
  pendingPost: { boss: string; reward: string | null; room: string } | null = null;
  shownObj: { id: string; text: string; icon: 'chase' | 'knot' | 'gate' } | null = null;
  objHiT = 0;
  near = 0;
  guideT = 0;
  endingPre: { t: number; dur: number } | null = null;
  readonly nullInput = new Input();
  /** 演出の開始時に絵を焼いておく口（main が art の opPrewarm をつなぐ） */
  prewarm: ((v: OpView, stages: RiftStage[]) => void) | null = null;
  /** タッチの左スティックの輪（既定の位置・半径。論理 px の画面座標）。main が mobile の stickHome をつなぐ（OPENING §14-5） */
  stickRing: (() => { x: number; y: number; R: number } | null) | null = null;

  constructor(readonly g: Game) {}

  // ---------------------------------------------------------------- 状態
  get flags() { return this.g.st.flags; }
  has(f: string) { return this.flags.has(f); }
  get locked() { return !!this.scene?.locked; }
  seen(id: string) { return this.seenSet.has(id); }
  markSeen(id: string) {
    if (this.auto || this.seenSet.has(id)) return;
    this.seenSet.add(id);
    try { storage()?.setItem(SEEN_KEY, JSON.stringify({ op: [...this.seenSet] })); } catch { /* quota */ }
  }
  resetSeen() { this.seenSet.clear(); try { storage()?.removeItem(SEEN_KEY); } catch { /* 無し */ } }
  setFlag(f: string, on = true) {
    if (on === this.flags.has(f)) return;
    if (on) this.flags.add(f); else this.flags.delete(f);
    writeSave(this.g.st); // 進行フラグの即時保存（アイテム取得・ボス撃破と同じ）
    if (on && f === 'op.tear') this.releaseDeferred();
  }
  cond(c?: Cond): boolean {
    if (!c) return true;
    const st = this.g.st;
    return (c.flags ?? []).every((f) => st.flags.has(f)) && !(c.notFlags ?? []).some((f) => st.flags.has(f))
      && (c.bosses ?? []).every((b) => st.bosses.has(b)) && !(c.notBosses ?? []).some((b) => st.bosses.has(b));
  }
  /** 表示上の進み（撃破〜声の間は撃破前の値のまま） */
  shown() { const st = this.g.st; return this.hold ?? { knots: this.g.knotCount(), b1: st.bosses.has('B1') }; }
  phase(): Phase { const s = this.shown(); return !this.has('op.tear') ? 'pre' : !s.b1 ? 'chase' : 'after'; }
  /** 周回の始め（はじめから: fresh、つづきから: fresh なし） */
  reset(fresh: boolean, auto: boolean) {
    this.auto = auto; this.fresh = fresh;
    this.scene = null; this.sv = {}; this.actors.clear(); this.caps = []; this.qTop = []; this.qSay = [];
    this.runOnce.clear(); this.camOv = null; this.camTw = null; this.postUnlockT = 0; this.skipArm = 0; this.advance = false;
    this.hold = null; this.pendingPost = null; this.shownObj = this.objectiveNow(); this.objHiT = 0; this.endingPre = null; this.deferred = [];
  }

  // ---------------------------------------------------------------- 目的（W7）
  objectiveNow(): { id: string; text: string; icon: 'chase' | 'knot' | 'gate' } | null {
    if (!this.has('op.tear')) return null;
    const s = this.shown(), st = this.g.st;
    if (!s.b1) return { id: 'chase', text: '大鼠ハミカジリを追え ― 東へ', icon: 'chase' };
    if (st.bosses.has('B8') && !this.hold) return null;
    if (s.knots >= 7) return { id: 'gate', text: '芯の門へ ― 結び目 7/7', icon: 'gate' };
    return { id: 'knots', text: `芯へ ― 結び目 ${s.knots}/7`, icon: 'knot' };
  }
  private syncObjective() {
    const o = this.objectiveNow();
    if ((o?.text ?? null) === (this.shownObj?.text ?? null)) return;
    this.shownObj = o;
    if (o) { this.objHiT = 3; this.g.tele.emit('objective', { id: o.id, text: o.text }); }
  }
  riftStage(): RiftStage {
    if (!this.has('op.tear')) return 0;
    const st = this.g.st;
    if (st.bosses.has('B8') && !this.hold) return 5;
    const k = this.shown().knots;
    return k <= 0 ? 1 : k <= 2 ? 2 : k <= 5 ? 3 : 4;
  }

  // ---------------------------------------------------------------- 部屋
  /** 部屋を出る直前（enterRoom の頭）: ロックなしの演出は終わりの状態へ。撃破後の声は今出す */
  onLeaveRoom() {
    // ロック中は出口を通れないので、ここに来るのはデバッグのワープ・復活だけ。どちらも終わりの状態へ進めて止める
    if (this.scene) this.finish(true, 'leave');
    this.deferred = [];
    if (this.pendingPost) {
      const pp = this.pendingPost; this.pendingPost = null;
      if (pp.boss === 'B1') this.start('s10', this.s10(false), false, true); // 取得帯が出なかった: 1・2 を省き 3・4 だけ（即座に）
      else this.start('voice' + pp.boss, this.voiceScript(pp.boss), false);
    }
    for (const a of [...this.actors.values()]) if (a.who === 'knot' || a.layer === 'fg') this.actors.delete(a.id);
  }
  onEnterRoom(def: RoomDef, first: boolean) {
    void first;
    this.npcs = [];
    for (const e of def.entities) if (e.kind === 'npc') {
      const p = e.props ?? {};
      this.npcs.push({ id: p.id ?? 'npc', who: p.who ?? 'hoshite', x: e.x * TILE + 8, feet: (e.y + 1) * TILE, lines: p.lines ?? [], once: p.once, auto: p.auto, cond: p.cond,
        act: p.act ?? 'idle', n: p.n ?? 4, facing: p.facing ?? 1, flinchT: 0 });
    }
    this.zoneT = 0;
    this.near = def.id === 'A1_03' && this.has('op.view') && this.onTop() ? 1 : 0;
  }
  /** props.after のフラグが無い敵は出さずに覚えておく（ボット・テストの auto では出す） */
  deferSpawn(room: string, e: EntityDef): boolean {
    const f = e.props?.after as string | undefined;
    if (!f || this.has(f) || this.auto) return false;
    this.deferred.push({ room, e });
    return true;
  }
  private releaseDeferred() {
    const g = this.g, room = g.room?.def.id;
    const now = this.deferred.filter((d) => d.room === room);
    this.deferred = this.deferred.filter((d) => d.room !== room);
    for (const d of now) { g.spawnDeferred(d.e, true); g.burst(d.e.x * TILE + 8, d.e.y * TILE + 8, '#c0b090', 8); }
  }
  visibleNpcs(): NpcRT[] { return this.npcs.filter((n) => this.cond(n.cond) || !!n.ov); }

  // ---------------------------------------------------------------- 起点（W1: 部屋ごとのデータ）
  private triggers() {
    const g = this.g, r = g.room.def.id, p = g.player, st = g.st;
    if (r === 'A1_01' && this.fresh && !this.once('s0')) { if (!this.seen('s0')) this.start('s0', this.s0(), true); return; }
    if (r === 'A1_02' && !this.has('op.tear') && p.cx >= 16 * TILE && p.b.onGround) { const first = !this.seen('s2'); this.start('s2', first ? this.s2() : this.s2short(), first); return; }
    if (r === 'A1_03' && this.has('op.tear') && !this.has('op.view')) {
      if (this.onTop() && p.b.onGround) { this.zoneT += 1 / 60; if (this.zoneT >= 0.5) { const first = !this.seen('s3'); this.start('s3', this.s3(first), first); return; } } else this.zoneT = 0;
    }
    if (r === 'A1_04' && this.has('op.tear') && !this.has('op.plaza') && !st.bosses.has('B1')) { this.start('s4', this.s4(), true); return; }
    if (r === 'A1_07' && this.has('op.tear') && !st.bosses.has('B1') && !this.once('s5')) { this.start('s5', this.s5(), true); return; }
    if (r === 'A1_17' && !st.bosses.has('B1') && !this.has('op.nest') && g.boss && !g.bossActive) { const first = !this.seen('s9'); this.start('s9', this.s9(first), first); return; }
    // 部屋に入って最初の一言（話しかけ不要、2.5 秒。周回に 1 回）
    if (this.phase() === 'chase') for (const n of this.visibleNpcs()) if (n.auto && !this.once('auto:' + r + ':' + n.id)) { this.say(n.id, n.auto, 2.5, false); this.g.tele.emit('npcTalk', { id: n.id, room: r, auto: true }); }
  }
  /** 周回に 1 回の印（初回は false を返して印を付ける） */
  private once(k: string): boolean { if (this.runOnce.has(k)) return true; this.runOnce.add(k); return false; }
  private onTop(): boolean { const p = this.g.player; return this.g.room?.def.id === 'A1_03' && Math.abs(p.feet - 9 * TILE) < 2 && p.cx > 9 * TILE && p.cx < 22 * TILE; }

  // ---------------------------------------------------------------- 場面（OPENING §4）
  private s0(): Step[] {
    return [{ t: 'caption', kind: 'narr', id: 's0', s: 4 }, { t: 'wait', s: 2.5 }, { t: 'sfx', name: 'rumble' }, { t: 'tween', key: 'omen', from: 0, to: 1, s: 1.5 }, { t: 'wait', s: 1.5 }, { t: 'set', key: 'omen', v: 0 }];
  }
  /** S2 空、裂ける（初回 9.4 秒。OPENING §4 S2 の OP-2 の時刻表）: 絵の部分 3.6 秒 → ヨリの s2b・s2c（各 §4.1 の T）→ うなずき 0.4 秒 */
  private s2(): Step[] {
    const kx = KANAME_X, fl = FLOOR_02;
    return [
      { t: 'lock' }, { t: 'shake', s: 0.4 }, { t: 'sfx', name: 'rumble' }, { t: 'set', key: 'folkPull', v: 'pulled' }, { t: 'set', key: 'crowd', v: 'cower' },
      { t: 'set', key: 'rift.open', v: 0 }, { t: 'set', key: 'rift.shadow', v: 0 }, { t: 'set', key: 'rift.pull', v: 0 }, { t: 'set', key: 'guide.on', v: 0 },
      { t: 'wait', s: 0.5 },
      { t: 'cam', x: 720, y: 136, s: 0.7 }, { t: 'sfx', name: 'rip' }, { t: 'tween', key: 'rift.open', from: 0, to: 1, s: 0.7 },
      { t: 'wait', s: 0.7 }, // 1.2
      { t: 'caption', kind: 'narr', id: 's2a', s: 2.4 }, { t: 'sfx', name: 'string' },
      { t: 'tween', key: 'rift.shadow', from: 0, to: 1, s: 0.2 }, { t: 'tween', key: 'rift.pull', from: 0, to: 1, s: 1.6 }, { t: 'tween', key: 'rift.village', from: 0, to: 1, s: 0.4 },
      { t: 'wait', s: 1.1 }, // 2.3
      { t: 'tween', key: 'rift.shadow', from: 1, to: 0, s: 0.2 },
      { t: 'actor', id: 'hami', who: 'hami', pose: 'run', x: kx + 110, y: fl, toX: kx + 14, s: 0.4, facing: -1, layer: 'fg' },
      { t: 'wait', s: 0.4 }, // 2.7
      { t: 'actor', id: 'hami', who: 'hami', pose: 'bite', u: [0, 1], s: 0.3 }, { t: 'sfx', name: 'hit' },
      { t: 'wait', s: 0.15 }, { t: 'set', key: 'kaname', v: 'cut' }, { t: 'tween', key: 'rift.village', from: 1, to: 0, s: 0.4 },
      { t: 'wait', s: 0.15 }, // 3.0
      { t: 'actor', id: 'hami', who: 'hami', pose: 'run', knot: true, facing: 1, toX: 1010, s: 0.6 }, { t: 'spawn' },
      { t: 'wait', s: 0.3 }, // 3.3
      { t: 'set', key: 'guide.on', v: 1 }, { t: 'set', key: 'guide.tension', v: 1 }, { t: 'tween', key: 'tsumugi.tug', from: 0, to: 1, s: 0.3 }, { t: 'sfx', name: 'string' },
      { t: 'wait', s: 0.2 }, { t: 'tween', key: 'guide.tension', from: 1, to: 0, s: 0.2 },
      { t: 'wait', s: 0.1 }, // 3.6
      { t: 'actorOff', id: 'hami' }, { t: 'set', key: 'tsumugi.tug', v: 0 }, { t: 'camBack', s: 0.6 },
      { t: 'npc', id: 'yori', x: -12, toX: this.yoriStopS2(), s: 1.2, facing: 1, stay: true },
      { t: 'say', who: 'yori', id: 's2b', s: 0 },           // 23 字 → 2.9 秒（→ 6.5）
      { t: 'say', who: 'yori', id: 's2c', s: 0, lead: 0.4 }, // 23 字 → 2.9 秒（→ 9.4）。消える 0.4 秒前（9.0）にうなずきへ
      { t: 'set', key: 'tsumugi.raise', v: 1 }, { t: 'tween', key: 'tsumugi.nod', from: 0, to: 1, s: 0.4 }, { t: 'sfx', name: 'knot' },
      { t: 'wait', s: 0.4 }, // 9.4
      { t: 'flag', name: 'op.tear' }, { t: 'objective' }, { t: 'unlock' },
    ];
  }
  /** S2 でヨリが止まる位置（ワールド px。OPENING §14-5）: 既定は 13.5 タイル。タッチでは、カメラが戻った後の画面で
   *  ヨリの体と頭上の短冊（幅 200 まで、ヨリの中心に揃う）が左スティックの輪（既定の位置・半径）にかからない所まで右へ。
   *  ツムギとは 22px 空ける。演出の始めに 1 度だけ決め、見ても飛ばしても終わりの位置は同じ（stay） */
  private yoriStopS2(): number {
    const base = 13 * TILE + 8, g = this.g;
    if (g.input.source !== 'touch' || !this.stickRing) return base;
    const ring = this.stickRing(); if (!ring || ring.x > VIEW_W / 2) return base; // 左右反転の配置ではスティックは右
    const camX = this.followCam().x, minScreen = ring.x + ring.R + 4 + 100;
    return Math.max(base, Math.min(g.player.cx - 22, Math.ceil(camX + minScreen)));
  }
  /** S2 の 2 回目以降（2.5 秒）: カメラを動かさず、裂け目 → 大鼠が走り抜ける → 目的。台詞なし */
  private s2short(): Step[] {
    const c = this.g.cam, fl = FLOOR_02;
    return [
      { t: 'lock' }, { t: 'shake', s: 0.4 }, { t: 'sfx', name: 'rumble' }, { t: 'set', key: 'folkPull', v: 'pulled' }, { t: 'set', key: 'guide.on', v: 0 },
      { t: 'set', key: 'rift.open', v: 0 }, { t: 'tween', key: 'rift.open', from: 0, to: 1, s: 0.8 }, { t: 'sfx', name: 'rip' },
      { t: 'wait', s: 0.6 },
      { t: 'set', key: 'kaname', v: 'cut' },
      { t: 'actor', id: 'hami', who: 'hami', pose: 'run', knot: true, x: c.x - 40, y: fl, toX: c.x + VIEW_W + 40, s: 1.2, facing: 1, layer: 'fg' },
      { t: 'wait', s: 0.6 }, { t: 'spawn' },
      { t: 'wait', s: 0.6 }, { t: 'set', key: 'guide.on', v: 1 }, { t: 'set', key: 'guide.tension', v: 1 }, { t: 'tween', key: 'tsumugi.tug', from: 0, to: 1, s: 0.3 },
      { t: 'wait', s: 0.3 }, { t: 'tween', key: 'guide.tension', from: 1, to: 0, s: 0.2 }, { t: 'set', key: 'tsumugi.tug', v: 0 },
      { t: 'wait', s: 0.4 }, // 2.5
      { t: 'actorOff', id: 'hami' }, { t: 'flag', name: 'op.tear' }, { t: 'objective' }, { t: 'unlock' },
    ];
  }
  /** S3 見張りの眺め（頂上）: 近い芯へのクロスフェードは常設（op.view と立ち位置で決める） */
  private s3(first: boolean): Step[] {
    return [{ t: 'flag', name: 'op.view' }, ...(first ? [{ t: 'caption', kind: 'narr', id: 's3b', s: 3.4 } as Step, { t: 'wait', s: 3.4 } as Step] : [{ t: 'wait', s: 0.6 } as Step])];
  }
  /** S4 広場の騒ぎ: 大鼠の影が横切り、木箱・樽が倒れ、群衆がおびえる */
  private s4(): Step[] {
    const c = this.g.cam;
    return [
      { t: 'set', key: 'crowd', v: 'cower' },
      { t: 'actor', id: 'shadow', who: 'hami', pose: 'shadow', x: c.x * 0.3 - 60, y: 200, toX: c.x * 0.3 + VIEW_W + 60, s: 1.5, facing: 1, layer: 'bg' },
      { t: 'wait', s: 0.6 }, { t: 'tween', key: 'fallen', from: 0, to: 1, s: 0.2 }, { t: 'sfx', name: 'break' },
      { t: 'wait', s: 0.9 }, { t: 'actorOff', id: 'shadow' }, { t: 'flag', name: 'op.plaza' },
      { t: 'wait', s: 1.0 },
    ];
  }
  /** S5 段々畑: 上段の向こうを反物の尾が右へ滑って消える */
  private s5(): Step[] {
    const c = this.g.cam;
    return [{ t: 'actor', id: 'tail', who: 'hami', pose: 'tail', x: c.x * 0.3 + 120, y: 96, toX: c.x * 0.3 + 380, s: 1.0, facing: 1, layer: 'bg' }, { t: 'wait', s: 1.0 }, { t: 'actorOff', id: 'tail' }];
  }
  /** S9 巣の主（初回 2.5 秒 / 2 回目以降 0.8 秒） */
  private s9(first: boolean): Step[] {
    const b = this.g.boss!, x = b.cx, y = b.b.y + b.b.h;
    if (!first) return [
      { t: 'lock' }, { t: 'set', key: 'hideBoss', v: 1 },
      { t: 'actor', id: 'hami', who: 'hami', pose: 'turn', x, y, u: [0, 1], s: 0.3, facing: -1, layer: 'fg' },
      { t: 'actor', id: 'nest', who: 'knot', x: NEST.x, y: NEST.y, size: 18, state: 'gnawed' },
      { t: 'shake', s: 0.3 }, { t: 'sfx', name: 'rumble' }, { t: 'wait', s: 0.8 },
      { t: 'flag', name: 'op.nest' }, { t: 'actorOff', id: 'hami' }, { t: 'actorOff', id: 'nest' }, { t: 'set', key: 'hideBoss', v: 0 }, { t: 'unlock' },
    ];
    return [
      { t: 'lock' }, { t: 'set', key: 'hideBoss', v: 1 },
      { t: 'actor', id: 'hami', who: 'hami', pose: 'gnaw', x, y, u: [0, 1], s: 1.0, facing: 1, layer: 'fg' },
      { t: 'wait', s: 1.0 },
      { t: 'actor', id: 'hami', who: 'hami', pose: 'turn', u: [0, 1], s: 0.3, facing: -1 }, { t: 'wait', s: 0.3 },
      { t: 'actor', id: 'hami', who: 'hami', pose: 'windup', u: [0, 1], s: 0.7 }, { t: 'shake', s: 0.3 }, { t: 'sfx', name: 'rumble' },
      { t: 'wait', s: 0.7 }, // 2.0
      { t: 'actor', id: 'hami', who: 'hami', pose: 'throw', u: [0, 1], s: 0.3 },
      { t: 'actor', id: 'nest', who: 'knot', x: x - 14, y: y - 30, toX: NEST.x, toY: NEST.y, arc: 30, s: 0.5, size: 18, state: 'gnawed' },
      { t: 'wait', s: 0.5 }, // 2.5
      { t: 'flag', name: 'op.nest' }, { t: 'actorOff', id: 'hami' }, { t: 'actorOff', id: 'nest' }, { t: 'set', key: 'hideBoss', v: 0 }, { t: 'unlock' },
    ];
  }
  /** S10 縫い留め（ロックなし）: 語り 2 行 → ほどく者の声 → 導きの糸が巻き戻る → 目的「芯へ ― 結び目 1/7」 */
  private s10(full: boolean): Step[] {
    const head: Step[] = full ? [{ t: 'caption', kind: 'narr', id: 's10', s: 3 }, { t: 'wait', s: 3 }] : [];
    return [
      { t: 'set', key: 'guide.on', v: 1 }, { t: 'set', key: 'guide.rewind', v: 0 }, ...head,
      { t: 'caption', kind: 'voice', id: 'voiceB1', lines: [VOICE.B1], s: 2.5 }, { t: 'wait', s: 2.5 },
      { t: 'tween', key: 'guide.rewind', from: 0, to: 1, s: 0.5 }, { t: 'sfx', name: 'knot' }, { t: 'wait', s: 0.5 }, { t: 'set', key: 'guide.on', v: 0 },
      { t: 'flag', name: 'op.knot1' }, { t: 'objective' },
    ];
  }
  private voiceScript(boss: string): Step[] {
    return [{ t: 'caption', kind: 'voice', id: 'voice' + boss, lines: [VOICE[boss]], s: 2.5 }, { t: 'wait', s: 1.2 }, { t: 'objective' }, { t: 'wait', s: 1.3 }];
  }

  // ---------------------------------------------------------------- 出来事の受け口
  onBossKilled(id: string) {
    if (id === 'B8' || !VOICE[id]) return;
    const reward = BOSSES[id]?.reward ?? null;
    this.hold = { knots: this.g.knotCount() - 1, b1: id === 'B1' ? false : this.g.st.bosses.has('B1') };
    const item = reward && !this.g.st.has(reward) ? this.g.ents.find((e) => e.kind === 'item' && e.id === reward) : undefined;
    this.pendingPost = { boss: id, reward: item ? reward : null, room: this.g.room.def.id };
    if (id === 'B1') { // 巣の奥の要の結び目がほどけ、金の糸になって A01 の出現位置へ
      const to = item ? { x: item.x + 8, y: item.y + 8 } : { x: NEST.x, y: NEST.y + 40 };
      this.actors.set('nest', { id: 'nest', who: 'knot', pose: 'run', x: NEST.x, y: NEST.y, facing: 1, layer: 'fg', u: 0, size: 18, state: 'unravel', to, uw: { a: 0, b: 1, t: 0, dur: 0.8 } });
    }
    if (!item) this.postNow();
  }
  /** 取得の帯が消えた（OPENING S10: 帯の t > 3.2 で消えた次のフレーム） */
  onBannerGone(itemId: string | undefined) {
    const pp = this.pendingPost;
    if (pp && pp.reward && pp.reward === itemId) this.postNow();
  }
  private postNow() {
    const pp = this.pendingPost; if (!pp) return;
    this.pendingPost = null;
    if (pp.boss === 'B1') { const first = !this.seen('s10'); this.start('s10', this.s10(first), first); }
    else this.start('voice' + pp.boss, this.voiceScript(pp.boss), false);
  }
  /** 攻撃の判定が NPC に触れた: 小さく身をすくめる（当たり判定なし） */
  onAttackBox(box: { x: number; y: number; w: number; h: number }) {
    for (const n of this.visibleNpcs()) {
      const h = headTop(n.who);
      if (box.x < n.x + 6 && n.x - 6 < box.x + box.w && box.y < n.feet && n.feet - h < box.y + box.h && n.flinchT <= 0) n.flinchT = 0.25;
    }
  }
  /** ↑ で話せる最寄りの NPC（調べるの最寄り選択と同じ範囲） */
  nearestNpc(): { n: NpcRT; dx: number } | null {
    const p = this.g.player; let best: { n: NpcRT; dx: number } | null = null;
    for (const n of this.visibleNpcs()) {
      if (!this.talkLines(n).length) continue;
      const dx = Math.abs(p.cx - n.x), dy = Math.abs(p.feet - n.feet);
      if (dx < 20 && dy < 20 && (!best || dx < best.dx)) best = { n, dx };
    }
    return best;
  }
  private talkLines(n: NpcRT): string[] { return n.once && this.has(n.once) ? n.lines.slice(-1) : n.lines; }
  talk(n: NpcRT) {
    const ids = this.talkLines(n);
    if (this.qSay.length || this.caps.some((c) => c.kind === 'say' && c.who === n.id && !c.done)) return; // 話している間は重ねない
    ids.forEach((id) => this.say(n.id, id, 2.5, false));
    if (n.once) this.setFlag(n.once);
    this.g.tele.emit('npcTalk', { id: n.id, room: this.g.room.def.id, line: ids[0] });
  }
  /** タッチの 1 タップ（ロック中だけ）: 飛ばすの札なら飛ばす、それ以外は送り。'pass' は通常のタッチへ */
  touchTap(lx: number, ly: number, tag: { x: number; y: number; w: number; h: number } | null): 'skip' | 'advance' | 'pass' {
    if (!this.locked) return 'pass';
    if (tag && lx >= tag.x - 6 && lx <= tag.x + tag.w + 6 && ly >= tag.y - 6 && ly <= tag.y + tag.h + 6) { this.skip(); return 'skip'; }
    this.advance = true; return 'advance';
  }

  // ---------------------------------------------------------------- 実行
  start(id: string, steps: Step[], first: boolean, instant = false) {
    if (this.scene) this.finish(true);
    const sc: Scene = { id, story: this, runner: null as unknown as Runner, t: 0, first, locked: false, skipped: false, room: this.g.room?.def.id ?? '', tweens: [], auto: this.auto || instant };
    sc.runner = new Runner(steps, sc);
    this.scene = sc;
    this.g.tele.emit('cutsceneStart', { id, first, room: sc.room, auto: sc.auto || undefined });
    if (!sc.auto) {
      this.markSeen(id);
      if (this.prewarm) this.prewarm(this.prewarmView(steps), [this.riftStage() || 1]);
    }
    if (sc.auto) this.finish(true);
  }
  private prewarmView(steps: Step[]): OpView {
    const caps: CaptionView[] = [];
    const walk = (ss: Step[]) => { for (const s of ss) { if (s.t === 'parallel') walk(s.steps); if (s.t === 'say' || s.t === 'caption') caps.push(this.capView({ id: s.id, kind: s.t === 'say' ? 'say' : s.kind, lines: (s.t === 'caption' && s.lines) || LINES[s.id] || [], who: s.t === 'say' ? s.who : undefined, t: 1, dur: 2, full: true, locked: false, done: false })); } };
    walk(steps);
    return { rift: { stage: this.riftStage() || 1, open: 1, near: 0, shadow: 0, pull: 0 }, captions: caps };
  }
  /** 飛ばす（W2・§6.1）: 終わりの状態へ一気に進める */
  skip() { if (this.scene) this.finish(true); }
  /** 演出を終える。instant なら残りのステップを待たずに実行（フラグ・敵・目的は最後まで見た場合と同じになる） */
  finish(instant: boolean, why: 'skip' | 'leave' = 'skip') {
    const sc = this.scene; if (!sc) return;
    const leave = instant && why === 'leave' && !sc.auto;
    if (instant) {
      sc.skipped = why === 'skip' && !sc.auto && sc.runner.pc < sc.runner.steps.length;
      sc.runner.update(0, true, leave); // 部屋を出た: 語り・声（W4 の a・c）はキューに積んで次の部屋で出す（§14-1）
      for (const tw of sc.tweens) tw.set(tw.to);
    }
    this.scene = null;
    // 飛ばしたらその場面の帯も消す。部屋を出て終えた・最後まで見たときは、出ている語り・声の帯は自分の時間で消える。
    // 部屋を出たときは、まだ出ていない語り・声もキューに残して次の部屋で続ける（OPENING §14-1）
    this.caps = this.caps.filter((c) => c.scene !== sc.id || ((!instant || why === 'leave') && c.kind !== 'say'));
    this.qTop = this.qTop.filter((c) => c.scene !== sc.id || (why === 'leave' && instant)); this.qSay = this.qSay.filter((c) => c.scene !== sc.id);
    const wasLocked = sc.locked;
    sc.locked = false;
    this.hideBoss(false);
    this.sv = {}; this.camOv = null; this.camTw = null; this.skipArm = 0;
    for (const n of this.npcs) n.ov = undefined;
    for (const id of ['hami', 'shadow', 'tail']) this.actors.delete(id);
    if (sc.id === 's9') this.actors.delete('nest');
    if (wasLocked) { this.g.input.clearAll(); this.postUnlockT = 0.2; }
    this.g.tele.emit('cutsceneEnd', { id: sc.id, skipped: sc.skipped, dur: Math.round(sc.t * 100) / 100, auto: sc.auto || undefined, left: (instant && why === 'leave') || undefined });
    this.syncObjective();
  }
  /** ステップ 1 つを実行。'say' を返したら送り待ち */
  exec(st: Step, sc: Scene, instant: boolean, leave = false): 'say' | void {
    const g = this.g;
    switch (st.t) {
      case 'lock': if (!instant) sc.locked = true; break;
      case 'unlock': if (sc.locked) { sc.locked = false; g.input.clearAll(); this.postUnlockT = 0.2; } break;
      case 'wait': break;
      case 'cam': if (!instant) { const to = this.clampCam(st.x - VIEW_W / 2, st.y - VIEW_H / 2); this.camTw = { x0: g.cam.x, y0: g.cam.y, x1: to.x, y1: to.y, t: 0, dur: st.s, back: false }; this.camOv = { x: g.cam.x, y: g.cam.y }; } break;
      case 'camBack': if (!instant && this.camOv) this.camTw = { x0: this.camOv.x, y0: this.camOv.y, x1: 0, y1: 0, t: 0, dur: st.s, back: true }; break;
      case 'shake': if (!instant) g.shake(st.s); break;
      case 'sfx': if (!instant) sfx(st.name); break;
      case 'say': if (instant) break; this.say(st.who, st.id, sc.locked ? sayDur(LINES[st.id] ?? []) : st.s, sc.locked, sc.id, st.lead); return 'say';
      case 'caption': if (instant && !leave) break; this.caption(st.kind, st.id, st.lines ?? LINES[st.id] ?? [], st.s, sc.id); break;
      case 'actor': {
        let a = this.actors.get(st.id);
        if (!a) { a = { id: st.id, who: st.who, pose: st.pose ?? 'run', x: st.x ?? 0, y: st.y ?? 0, facing: st.facing ?? 1, layer: st.layer ?? 'fg', u: 0, size: st.size ?? 18, state: st.state ?? 'whole' }; this.actors.set(st.id, a); }
        if (st.pose) a.pose = st.pose; if (st.x !== undefined) a.x = st.x; if (st.y !== undefined) a.y = st.y; if (st.facing) a.facing = st.facing;
        if (st.knot !== undefined) a.knot = st.knot; if (st.layer) a.layer = st.layer; if (st.state) a.state = st.state; if (st.to) a.to = st.to;
        a.knot = st.knot ?? (st.pose ? false : a.knot);
        a.mv = undefined; a.uw = undefined; a.u = st.u ? st.u[0] : 0;
        if (st.toX !== undefined || st.toY !== undefined) a.mv = { x0: a.x, y0: a.y, x1: st.toX ?? a.x, y1: st.toY ?? a.y, arc: st.arc ?? 0, t: 0, dur: st.s ?? 0.5 };
        if (st.u) a.uw = { a: st.u[0], b: st.u[1], t: 0, dur: st.s ?? 0.4 };
        if (instant) { if (a.mv) { a.x = a.mv.x1; a.y = a.mv.y1; a.mv = undefined; } if (a.uw) { a.u = a.uw.b; a.uw = undefined; } }
        break;
      }
      case 'actorOff': this.actors.delete(st.id); break;
      case 'npc': {
        const n = this.npcs.find((q) => q.id === st.id); if (!n) break;
        if (st.stay && st.toX !== undefined) n.x = st.toX; // 演出の後に立つ位置（見ても飛ばしても同じ）
        if (instant) break;
        n.ov = { ...(n.ov ?? {}), pose: st.pose ?? n.ov?.pose, facing: st.facing ?? n.ov?.facing };
        const x0 = st.x ?? n.ov.x ?? n.x;
        n.ov.x = x0;
        if (st.toX !== undefined) n.ov.mv = { x0, x1: st.toX, t: 0, dur: st.s ?? 1 };
        break;
      }
      case 'tween': {
        const from = st.from ?? (this.getPath(st.key) ?? 0);
        const tw: Tween = { set: (v) => this.setPath(st.key, v), from, to: st.to, t: 0, dur: st.s };
        sc.tweens = sc.tweens.filter((x) => (x as Tween & { key?: string }).key !== st.key);
        (tw as Tween & { key?: string }).key = st.key;
        tw.set(instant ? st.to : from);
        if (!instant) sc.tweens.push(tw);
        break;
      }
      case 'set': this.setPath(st.key, st.v); break;
      case 'spawn': this.releaseDeferred(); break;
      case 'flag': this.setFlag(st.name); break;
      case 'objective': this.hold = null; this.syncObjective(); break;
      case 'parallel': break;
      case 'fn': st.f(this); break;
    }
  }
  private getPath(k: string): number | undefined { const [a, b] = k.split('.'); const o = (this.sv as Record<string, unknown>)[a]; return (b ? (o as Record<string, number> | undefined)?.[b] : o) as number | undefined; }
  private setPath(k: string, v: unknown) {
    if (k === 'hideBoss') { this.hideBoss(!!v); return; }
    const [a, b] = k.split('.'); const sv = this.sv as Record<string, unknown>;
    if (!b) { sv[a] = v; return; }
    const o = (sv[a] ?? (sv[a] = {})) as Record<string, unknown>; o[b] = v;
  }
  /** S9 の間はボス本体を描かない（同じ位置に演出用の大鼠を描く）。敵の一覧から外して戻すだけ */
  private hidden: Game['enemies'][number] | null = null;
  private hideBoss(on: boolean) {
    const g = this.g;
    if (on && !this.hidden && g.boss) { this.hidden = g.boss; g.enemies = g.enemies.filter((e) => e !== g.boss); }
    else if (!on && this.hidden) { if (g.boss === this.hidden && !g.enemies.includes(this.hidden)) g.enemies.push(this.hidden); this.hidden = null; }
  }
  private clampCam(x: number, y: number) { const r = this.g.room; return { x: Math.max(0, Math.min(r.pw - VIEW_W, x)), y: Math.max(0, Math.min(r.ph - VIEW_H, y)) }; }

  // ---------------------------------------------------------------- 詞書（W4）
  say(who: string, id: string, dur: number, locked: boolean, scene?: string, lead?: number) {
    const c: Cap = { id, scene, kind: 'say', lines: LINES[id] ?? [], who, t: 0, dur, full: false, locked, done: false, lead };
    this.lastCap = c;
    if (locked) { this.caps = this.caps.filter((x) => x.kind !== 'say'); this.caps.push(c); this.g.tele.emit('captionShown', { id }); }
    else this.qSay.push(c);
  }
  caption(kind: 'narr' | 'voice', id: string, lines: string[], dur: number, scene?: string) {
    this.qTop.push({ id, scene, kind, lines, t: 0, dur, full: false, locked: false, done: false });
  }
  dropCap(c: Cap) { this.caps = this.caps.filter((x) => x !== c); }
  /** 取得帯・ボス名帯・刺繍文・地図が出ている間は新しい帯を出さない（キューで待つ） */
  private capBlocked(): boolean { const g = this.g; return !!g.banner || g.bossBannerT > 0 || g.mode !== 'play' || g.freezeT > 0; }
  private updateCaps(dt: number) {
    for (const c of this.caps) {
      c.t += dt;
      const n = c.lines.join('').length;
      if (!c.full && c.t * 25 >= n) c.full = true;
      if (!c.locked && c.t >= c.dur + (c.kind === 'voice' ? 0.4 : 0.3)) c.done = true;
      if (c.locked && c.t >= c.dur) c.done = true;
    }
    this.caps = this.caps.filter((c) => !c.done || (c.locked && c === this.lastCap && this.scene?.runner.cap === c));
    if (this.capBlocked() && !this.locked) return;
    if (this.qTop.length && !this.caps.some((c) => c.kind !== 'say')) { const c = this.qTop.shift()!; this.caps.push(c); this.g.tele.emit('captionShown', { id: c.id }); }
    if (this.qSay.length && !this.caps.some((c) => c.kind === 'say')) { const c = this.qSay.shift()!; this.caps.push(c); this.g.tele.emit('captionShown', { id: c.id }); }
  }
  /** ロック中の送り（新しく押した入力だけ。OPENING §4.1）: ① 字が出きっていなければ全部出す。② 出きっていて 1 字目から 0.6 秒たっていれば次へ
   *  （最後の台詞は lead の分だけ短冊を残し、その間にうなずき → 解除） */
  private doAdvance() {
    const c = this.scene?.runner.cap ?? null;
    if (!c) return;
    if (!c.full) { c.full = true; return; }
    if (c.t >= SAY_MIN) c.dur = Math.min(c.dur, c.t + (c.lead ?? 0));
  }

  // ---------------------------------------------------------------- 毎ステップ（Game.step から）
  /** ロック中の入力（中断を開かず飛ばすに使う）。true なら Game.step はこのステップの通常の入力処理をしない */
  lockedInput(inp: Input): void {
    if (inp.pressed('pause')) {
      if (this.skipArm > 0) { this.skip(); return; }
      this.skipArm = 2;
    }
    if (inp.pressed('jump') || inp.pressed('attack') || inp.pressed('up') || this.advance) this.doAdvance();
    this.advance = false;
    inp.consume('pause'); inp.consume('map');
  }
  update(dt: number) {
    const g = this.g;
    if (this.skipArm > 0) this.skipArm = Math.max(0, this.skipArm - dt);
    if (this.postUnlockT > 0) { this.postUnlockT -= dt; g.input.consume('jump'); g.input.consume('attack'); }
    if (this.objHiT > 0) this.objHiT = Math.max(0, this.objHiT - dt);
    this.guideT += dt;
    // 起点（1 フレームに 1 本まで。ボス戦・死亡・フェード中は見ない）
    if (!this.scene && g.mode === 'play' && !g.bossActive && g.fadeT <= 0.1 && g.freezeT <= 0) this.triggers();
    const sc = this.scene;
    if (sc) {
      sc.t += dt;
      for (const tw of sc.tweens) { tw.t += dt; const k = Math.min(1, tw.t / tw.dur); tw.set(tw.from + (tw.to - tw.from) * k); }
      sc.tweens = sc.tweens.filter((tw) => tw.t < tw.dur);
      if (sc.runner.update(dt, false)) this.finish(false);
    }
    // カメラ（W3）
    if (this.camTw && this.camOv) {
      const c = this.camTw; c.t += dt; const k = Math.min(1, c.t / c.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const to = c.back ? this.followCam() : { x: c.x1, y: c.y1 };
      this.camOv.x = c.x0 + (to.x - c.x0) * e; this.camOv.y = c.y0 + (to.y - c.y0) * e;
      if (k >= 1) { this.camTw = null; if (c.back) this.camOv = null; }
    }
    // アクター
    for (const a of this.actors.values()) {
      if (a.mv) { a.mv.t += dt; const k = Math.min(1, a.mv.t / a.mv.dur); a.x = a.mv.x0 + (a.mv.x1 - a.mv.x0) * k; a.y = a.mv.y0 + (a.mv.y1 - a.mv.y0) * k - a.mv.arc * 4 * k * (1 - k); if (k >= 1) a.mv = undefined; }
      if (a.uw) { a.uw.t += dt; const k = Math.min(1, a.uw.t / a.uw.dur); a.u = a.uw.a + (a.uw.b - a.uw.a) * k; if (k >= 1) { a.uw = undefined; if (a.state === 'unravel') this.actors.delete(a.id); } }
    }
    // NPC
    for (const n of this.npcs) {
      if (n.flinchT > 0) n.flinchT -= dt;
      const m = n.ov?.mv;
      if (m && n.ov) { m.t += dt; const k = Math.min(1, m.t / m.dur); n.ov.x = m.x0 + (m.x1 - m.x0) * k; if (k >= 1) n.ov.mv = undefined; }
      const x = n.ov?.x ?? n.x; n.facing = n.ov?.facing ?? (g.player.cx < x ? -1 : 1);
    }
    // A1_03 頂上の近い芯（op.view の後は立ち位置で 0.6 秒のクロスフェード）
    const nt = g.room?.def.id === 'A1_03' && this.has('op.view') && this.onTop() ? 1 : 0;
    this.near += Math.sign(nt - this.near) * Math.min(Math.abs(nt - this.near), dt / 0.6);
    this.updateCaps(dt);
    if (!this.locked) this.syncObjective();
    if (this.guideVisible() && !this.once('guide:' + g.room.def.id)) g.tele.emit('guideShown', { room: g.room.def.id });
  }
  private followCam() { const p = this.g.player; return this.clampCam(p.cx - VIEW_W / 2, p.cy - VIEW_H / 2 - 16); }

  // ---------------------------------------------------------------- エンディングの一段（§5.5）
  beginEnding(): boolean {
    if (this.auto) return false;
    const first = !this.seen('end');
    this.endingPre = { t: 0, dur: first ? 2.5 : 1.0 };
    this.markSeen('end');
    this.g.tele.emit('cutsceneStart', { id: 'end', first });
    return true;
  }
  /** エンディングの一段を進める。終わったら（飛ばしたら）true */
  stepEnding(dt: number, inp: Input): boolean {
    const e = this.endingPre; if (!e) return true;
    e.t += dt;
    const skip = inp.pressed('jump') || inp.pressed('attack') || inp.pressed('pause');
    if (e.t >= e.dur || skip) {
      this.g.tele.emit('cutsceneEnd', { id: 'end', skipped: skip && e.t < e.dur, dur: Math.round(e.t * 100) / 100 });
      this.endingPre = null; inp.clearAll(); return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- 描画に渡す（OpView）
  private guideVisible(): boolean {
    const g = this.g, id = g.room?.def.id ?? '';
    if (this.sv.guide && this.sv.guide.on !== undefined) return this.sv.guide.on > 0;
    return this.has('op.tear') && !this.shown().b1 && g.room?.def.area === 'A1' && !!GUIDE_DIR[id];
  }
  private guideTarget(): { x: number; y: number } {
    const g = this.g, p = g.player, r = g.room, id = r.def.id, d = GUIDE_DIR[id] ?? 'R';
    if (d === 'nest') return { x: NEST.x, y: NEST.y };
    if (d === 'R') return { x: p.cx + 400, y: id === 'A1_03' ? 29 * TILE : p.feet - 140 };
    if (d === 'L') return { x: p.cx - 400, y: p.feet - 140 };
    const ex = g.exits.find((e) => e.to === GUIDE_EXIT[id] && e.side === d);
    const hx = ex ? ((ex.from + ex.to2) / 2) * TILE + 8 : p.cx;
    return d === 'U' ? { x: hx, y: -200 } : { x: hx, y: r.ph + 200 };
  }
  /** 入力源で変える NPC の頭上の印（§8.3: ↑ / W / 上 / 十字上） */
  talkMark(): string { return hintText('talkMark', this.g.input); }
  objective() { return this.shownObj; }
  view(): OpView | null {
    const g = this.g; if (g.mode === 'title' || !g.room) return null;
    const v: OpView = {}, id = g.room.def.id, a1 = g.room.def.area === 'A1', ph = this.phase(), sv = this.sv;
    // 空の裂け目（A1 の屋外。どの部屋に出すかは描画側の hasSky）
    const stage = this.riftStage();
    if (a1 && (stage > 0 || sv.rift)) v.rift = { stage: (stage || 1) as RiftStage, open: sv.rift?.open ?? 1, near: Math.max(this.near, sv.rift?.near ?? 0), shadow: sv.rift?.shadow ?? 0, pull: sv.rift?.pull ?? 0, village: sv.rift?.village };
    if (id === 'A1_02') v.kaname = { x: KANAME_X, yFloor: FLOOR_02, state: sv.kaname ?? (ph === 'pre' ? 'tied' : ph === 'chase' ? 'bare' : 'restored'), u: 0 };
    if (a1) {
      const fp = sv.folkPull ?? (ph === 'chase' ? 'pulled' : ph === 'after' ? 'limp' : undefined);
      if (fp) v.folkPull = fp;
      if (id === 'A1_04') { const f = sv.fallen ?? (this.has('op.plaza') && ph === 'chase' ? 1 : 0); if (f > 0) v.fallen = f >= 1 ? true : (f as unknown as boolean); }
    }
    if (sv.omen) { v.omen = sv.omen; if (id === 'A1_01') v.omenRoom = { x0: 9 * TILE, x1: 18 * TILE, yCeil: 8 * TILE, yFloor: 15 * TILE }; }
    // NPC と「↑」の印
    const npcs: NpcView[] = [], near = this.locked ? null : this.nearestNpc(), mark = this.talkMark();
    for (const n of this.visibleNpcs()) {
      const x = n.ov?.x ?? n.x, moving = !!n.ov?.mv, talking = this.caps.some((c) => c.kind === 'say' && c.who === n.id && !c.full);
      let pose = n.flinchT > 0 ? 'flinch' : moving ? (n.who === 'yori' ? 'hurry' : 'idle') : n.ov?.pose ?? (talking ? 'talk' : this.actOf(n, ph));
      if (n.who === 'crowd' && sv.crowd) pose = sv.crowd;
      npcs.push({ who: n.who as NpcView['who'], x: n.who === 'crowd' ? x - 8 : x, yFeet: n.feet, pose, u: n.flinchT > 0 ? 1 - n.flinchT / 0.25 : 0, facing: n.facing, n: n.n, seed: n.x, mark: near?.n === n && g.mode === 'play' ? mark : undefined });
    }
    if (npcs.length) v.npcs = npcs;
    // 演出用アクター（巣の奥の結び目は撃破まで常設）
    const acts: ActorView[] = [];
    for (const a of this.actors.values()) {
      if (a.who === 'hami') acts.push({ who: 'hami', x: a.x, yFeet: a.y, pose: a.pose, u: a.u, facing: a.facing, knot: a.knot, layer: a.layer });
      else acts.push({ who: 'knot', x: a.x, y: a.y, size: a.size, state: a.state, u: a.u, to: a.to });
    }
    if (id === 'A1_17' && this.has('op.nest') && !g.st.bosses.has('B1') && !this.actors.has('nest')) acts.push({ who: 'knot', x: NEST.x, y: NEST.y, size: 18, state: 'gnawed', u: 0 });
    if (acts.length) v.actors = acts;
    // 導きの糸
    if (this.guideVisible()) {
      const t = this.guideTarget(), pulse = (this.guideT % 4) < 0.15 ? 1 : 0;
      v.guide = { tx: t.x, ty: t.y, tension: Math.max(sv.guide?.tension ?? 0, pulse), rewind: sv.guide?.rewind ?? 0 };
    }
    if (sv.tsumugi) v.tsumugi = { nod: sv.tsumugi.nod, tug: sv.tsumugi.tug, raise: !!sv.tsumugi.raise };
    // 画面座標（HUD）
    if (this.shownObj && g.mode !== 'map') v.objective = { text: this.shownObj.text, icon: this.shownObj.icon, hi: this.objHiT / 3 };
    const caps = this.caps.map((c) => this.capView(c));
    if (caps.length) v.captions = caps;
    if (this.locked && g.input.source === 'touch') v.skipTag = true;
    if (this.skipArm > 0 && this.locked) { v.skipHint = 1 - this.skipArm / 2; v.skipText = hintText('skipAgain', g.input); }
    // キーボード・パッドの飛ばし方の札（§14-3）: ロックの間ずっと右下に α0.6（「もう一度で飛ばす」と同じ位置・描き方。skipHint 0.4 = α0.6）
    else if (this.locked && g.input.source !== 'touch') { v.skipHint = 0.4; v.skipText = hintText('skipCard', g.input); }
    return Object.keys(v).length ? v : null;
  }
  private actOf(n: NpcRT, ph: Phase): string { return typeof n.act === 'string' ? n.act : n.act[ph] ?? n.act.chase ?? 'idle'; }
  capView(c: Cap): CaptionView {
    const g = this.g, inp = g.input;
    const lines = c.lines.map((l) => fillKeys(l, inp)); // 台詞の中の操作名も表記の差し込みに従う（DESIGN §3.1.4）
    const out = c.locked ? 0 : Math.max(0, (c.t - c.dur) / (c.kind === 'voice' ? 0.4 : 0.3));
    const cv: CaptionView = { kind: c.kind, lines, chars: c.full ? Infinity : Math.floor(c.t * 25), inT: c.t, outK: Math.min(1, out) };
    if (c.kind === 'say') {
      const n = this.npcs.find((q) => q.id === c.who);
      cv.speaker = SPEAKER[n?.who ?? c.who ?? ''] ?? undefined;
      if (n) cv.anchor = { x: (n.ov?.x ?? n.x) - g.cam.x, y: n.feet - headTop(n.who) - g.cam.y };
      cv.wait = c.locked;
    }
    return cv;
  }
  /** テスト・プレイテスター用の状態（__mv.op.state） */
  state(): OpState {
    return { scene: this.scene?.id ?? null, locked: this.locked, t: Math.round((this.scene?.t ?? 0) * 100) / 100, auto: this.auto, flags: [...this.flags], seen: [...this.seenSet],
      objective: this.shownObj?.text ?? null, captions: this.caps.map((c) => ({ id: c.id, kind: c.kind, lines: c.lines })),
      npcs: this.visibleNpcs().map((n) => ({ id: n.id, who: n.who, x: Math.round(n.ov?.x ?? n.x) })), rift: this.riftStage(), endingPre: this.endingPre, skipArmed: this.skipArm > 0 };
  }
}
export function roomHasNpc(id: string): boolean { return !!ROOMS[id]?.entities.some((e) => e.kind === 'npc'); }
