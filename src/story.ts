// 導入演出（OPENING.md OP-1）: スクリプト演出の実行器（W1）・入力ロックと送り/飛ばす（W2）・演出カメラ（W3）・詞書のキュー（W4）・
// NPC と演出用アクター（W5）・フラグと「一度見た」（W6）・目的の短冊（W7）・導きの糸（W8）・計測（W9）。
// 状態はここに持ち、描画には毎フレーム view()（art の OpView と同じ形）を渡すだけ。物理・ゲート・アイテム配置・進行には触れない
import { TILE, VIEW_H, VIEW_W } from './constants';
import type { Game } from './game';
import type { EntityDef, RoomDef } from './rooms/types';
import { ROOMS } from './rooms';
import { BOSSES, ITEM_BY_ID } from './items';
import { fillKeys, hintText, itemDesc } from './hints';
import { Input } from './input';
import { sfx, type Sfx } from './audio';
import { writeSave, STORY_EVENTS } from './save';
import { charCount, type TItem } from './textq';
import type { LogEntry } from './state';
export { STORY_EVENTS };
import type { OpView, NpcView, ActorView, KanameState, RiftStage, SkyStage, TaleActor } from './art/opening';
import type { GuardWho, MemK } from './art/tale';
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
// ---------------------------------------------------------------- 物語の背骨（STORY.md ST-1 §5）
Object.assign(LINES, {
  // §5.2 撃破後の三段: d 守り手の声（P0 は a の帯に「」で）・e 結び目の記憶（k の順）・c ほどく者の声（k ごと）・k4 の語り
  guardB2: ['「水は、また里へ流れる」'], guardB3: ['「機を……織り手様の機を」'], guardB4: ['「繭の子らを、頼みます」'],
  guardB5: ['「朱も藍も、もとは一本の糸」'], guardB6: ['「風よ、里へ吹け」'], guardB7: ['「門は開く。行け、針の子」'],
  memory2: ['はじめに、ひとりの織り手。', '布はみな、その手から。'],
  memory3: ['布地ごとに、守り手を置き', '結び目で、布を留めさせた。'],
  memory4: ['やがて織り手は、布をほどく。', '昔の針の子が、糸口を断った。'],
  memory5: ['針の子は、糸口を里へ運び', '柱に結んで、老いていった。'],
  memory6: ['老いた手は、糸口の糸で', '次の針の子を、紡いだ。'],
  memory7: ['擦り切れた布を、織り手は', '織り直したかったのだ。'],
  voice1: ['……ひとつ、締まったか'], voice2: ['端の布が、まだ逆らうか'], voice3: ['針の子よ。なぜ縫う'], voice4: ['その糸口、返してもらう'],
  voice5: ['おまえの糸も、我が糸'], voice6: ['擦り切れた布を、なぜ繕う'], voice7: ['来るがいい。', '芯ですべてを、糸に還す'],
  turn4: ['里の要が、また鳴る。', '長老の姿が、ない。'], turn4s: ['長老の姿が、ない。'], // ST-2 §15.2: 里の小窓付き（2 回目以降は 2 行目だけ）
  // §5.4 ★イベントの台詞
  a2s: ['引かれる……逃げな'], a2a: ['ほどけた糸は、芯へ流れた。'],
  a3a: ['また一人、名がほどけた'], a3b1: ['女工はみな、芯へ引かれた'], a3b2: ['名を縫えば、忘れずにすむ'],
  a5a: ['消えた者を、朱と藍で', '縫い直した、影法師。'],
  a6a: ['針の子よ、還っておいで'],
  y7a: ['わしも昔、針の子じゃった'], y7b: ['糸口を断ったのは、わしじゃ'], y7c: ['おまえは、その糸口の糸'],
  y7d1: ['引かれても、縫い留めよ'], y7d2: ['帰りの糸は、わしが持つ'],
  b8a: ['糸口よ、還れ。', '布を、はじめから織る'],
  // §5.5・§4.2 里の台詞（k 別）
  yk2a: ['ふたつ目か。ようやった'], yk2b: ['じゃが、芯の渦が太る'],
  yk3a: ['守り手どもも、もとは善い者'], yk3b: ['……わしは、知っとる'],
  m4a: ['長老が、東へ発った'], m4b: ['門で待つ、と言うた'],
  wa1: ['水が、里へ戻ってきた'], wa2: ['古井戸の底が光っとった'], wa4: ['長老を、東の道で見た'], // wa4: k≥4 は wa1 の代わり（§15.4-1）
  oh1: ['名を縫えば、忘れずにすむ'], oh2: ['長老の蔵の鍵は、工房に'], oh5: ['長老は、門で待つと'],
  ko1: ['ここの綿は、まだ生きとる'], ko2: ['つるつるの崖は、天の糸で'],
  it7a: ['要が、芯へ引かれとる'], it7b: ['急げ、針の子'],
  // §8 エンディングの 3 枚
  end1: ['織り直さず、繕う。', '針の子は、芯を縫い留めた。'], end1v: ['……継ぎはぎも、よいものか'],
  end2: ['消えた者たちの糸が、', '布へ還ってきた。'], end3: ['布は閉じ、里に朝が来た。'],
} as Record<string, string[]>);
/** ほどく者の声（k ごと: STORY §5.2。OPENING §5.3 のボスごとの表を置き換える） */
export const VOICE_K: Record<number, string[]> = { 1: LINES.voice1, 2: LINES.voice2, 3: LINES.voice3, 4: LINES.voice4, 5: LINES.voice5, 6: LINES.voice6, 7: LINES.voice7 };
/** 互換: B1 の声（S10） */
export const VOICE: Record<string, string> = { B1: LINES.voice1[0] };
/** 撃破後の三段の尺（STORY §5.2）。TEXT §9.2 で三段は送り待ちの場面になり、尺は使わない（互換のため残す） */
export const POST_DUR = { guard: 2.0, memory: 3.5, voice: 2.5, turn: 3.0, turnShort: 1.5 };
/** 緊張の段（STORY §2.2）。k と B8 で決める */
export function stageOf(k: number, b8: boolean): string { return b8 ? 'ketsu' : k <= 0 ? 'jo' : k <= 2 ? 'ha1' : k === 3 ? 'ha2' : k === 4 ? 'ten' : k <= 6 ? 'kyu' : 'ketsuzen'; }
/** エンディングの 3 枚（STORY §8）: dur は絵の動きの尺（初回／2 回目以降。TEXT §2.6）。文は送り待ち */
export const ENDING_SHEETS: { id: string; dur: [number, number] }[] = [{ id: 'end1', dur: [3.0, 0.7] }, { id: 'end2', dur: [2.5, 0.6] }, { id: 'end3', dur: [2.5, 0.7] }];
/** 互換: OPENING §4.1 のロック中の台詞の尺（TEXT §2 で廃止。ロック中の文は送り待ち） */
export function sayDur(lines: string[]): number {
  const n = lines.join('').replace(/\s/g, '').length;
  return Math.max(1.5, Math.ceil((n * 10) / 8 - 1e-9) / 10);
}
/** 字送りの速さ（毎秒の字数。TEXT §6） */
export const CHAR_RATE = 25;
/** 送り ②（次へ）を受け付けるまでの時間（全文が出てから。TEXT §2.3） */
export const ADV_GUARD = 0.5;
/** 送り ①（全文を出す）を受け付けるまでの時間（1 字目から） */
export const ADV_FIRST = 0.2;
/** 送り待ちの印が出てから「次へ」の札を出すまで（TEXT §2.4） */
export const NEXT_CARD = 2.5;
/** 動いて始まる場面の 1 枚目（TEXT §TX-2.2）: 全文から 1.0 秒たった後の押下、かつその直前 0.6 秒に送りの押下が無い */
export const ADV_GUARD_FIRST = 1.0;
export const ADV_QUIET = 0.6;
/** 報酬が無い撃破から三段を始めるまで（TEXT §TX-2.1。まだボス部屋にいれば） */
export const POST_NOREWARD = 1.0;
/** 取得帯を 1 枚目にした三段・S10 の取得帯のデータ（Game.banner と同じ形） */
export type BannerData = { title: string; desc: string; id: string; t: number; hold: number; tutorial?: string; tutT: number; low?: boolean; wait?: { waitT: number; next: string | null } | null };
/** 詞書の帳の件数（TEXT §7） */
export const LOG_MAX = 80;
export { SPEAKER };
/** 動いている最中に始まる場面（TEXT §TX-2.2）: 撃破後の三段・S10・S3b・★すべて・b8a（エンディングは stepEnding で） */
const MOVING = /^(s3|s10|post\w+|a2|a3|a5|a6|y7|b8pre)$/;
const SPEAKER: Record<string, string> = { yori: 'ヨリ', hoshite: '干し手', mihari: '見張り', itoguruma: '糸車番', monban: '門番', suimonban: '水門番', watashimori: '渡し守', ohari: 'お針', kokean: '苔庵の主' };
/** 足元から頭頂までの高さ（art/npc の headTop と同じ値。art を読み込まないよう写す） */
const headTop = (who: string) => (who === 'yori' ? 31 : who === 'ohari' ? 15 : who === 'kokean' ? 12 : 17);
const KANAME_X = 46.5 * TILE, FLOOR_02 = 15 * TILE;
/** A3_03 の名札の布（タイル。ART_BIBLE §12.8）・A2_02 の抜け殻の種（drawUnravel の終わりの抜け殻と同じ種: hashStr('unravelsuimonban')） */
const CLOTH = { x: 7.2, y: 7.2 };
/** A2_02 の水門番の立ち位置（タイル。部屋データの npc と同じ。§15.4-3 で 46 → 42） */
const SUIMON_X = 42;
let HUSK_SEED = 1;
export function setHuskSeed(s: number) { HUSK_SEED = s; }
const NEST = { x: 27.5 * TILE, y: 6.3 * TILE };

// ================================================================ 「一度見た」（W6: セーブとは別キー。はじめからでも消さない）
export const SEEN_KEY = 'tsumugi_seen_v1';
function storage(): Storage | null { try { return window.localStorage; } catch { return null; } }
function loadSeen(): Set<string> {
  try { const d = JSON.parse(storage()?.getItem(SEEN_KEY) ?? 'null') as { op?: string[] } | null; return new Set(d?.op ?? []); } catch { return new Set(); }
}

// ================================================================ スクリプト（W1）
/** knots: 縫い留めた結び目の数 k（表示上の値 = 撃破〜語りの間は撃破前）の範囲 [min, max]（STORY §9 SW2） */
type Cond = { flags?: string[]; notFlags?: string[]; bosses?: string[]; notBosses?: string[]; knots?: [number, number] };
/** 物語の拍（SW6）。k: その拍が属する結び目の数（撃破後の三段は撃破後の数） */
type Beat = { id: string; kind: 'guard' | 'memory' | 'voice' | 'turn'; k?: number };
type Num2 = [number, number];
export type Step =
  | { t: 'lock' } | { t: 'unlock' }
  | { t: 'wait'; s: number }
  | { t: 'cam'; x: number; y: number; s: number }          // 画面の中心（ワールド px）へ ease-in-out。部屋の範囲にクランプ
  | { t: 'camBack'; s: number }                             // 追従の位置へ戻して追従に返す
  | { t: 'shake'; s: number }
  | { t: 'say'; who: string; id: string; s: number } // 話者（NPC id）の頭上の短冊。送り待ち（TEXT §2: 送りの入力でだけ消える。s は使わない）
  | { t: 'caption'; kind: CapKind; id: string; lines?: string[]; s: number; beat?: Beat; emblem?: GuardWho; mem?: MemK; vs?: VoiceStage; pic?: 'sato4'; picMem?: MemK; onShow?: { sfx?: Sfx; shake?: number } } // 上端の帯。送り待ち。beat: 出た時に storyBeat を送る。pic: 帯の左の小窓（CaptionView.scene）。picMem: 帯の左に記憶の小窓（2 回目以降: TEXT §8）。onShow: 帯が出る瞬間の音・揺れ
  | { t: 'await' }                                           // まだ送られていない文があれば送りを待つ（文・unlock・終わりの前は自動で待つ。所作の前に明示: TEXT §2.1-4）
  | { t: 'waitCap'; id: string; s: number }                // その帯が出て s 秒たつまで待つ（帯が待たされても順序を守る）
  | { t: 'actor'; id: string; who: 'hami' | 'knot'; pose?: HamiPose; x?: number; y?: number; toX?: number; toY?: number; arc?: number; s?: number; u?: Num2; facing?: 1 | -1; knot?: boolean; layer?: 'fg' | 'bg'; size?: 18 | 24; state?: 'whole' | 'gnawed' | 'unravel'; to?: { x: number; y: number } }
  | { t: 'actorOff'; id: string }
  | { t: 'npc'; id: string; x?: number; toX?: number; s?: number; pose?: string; facing?: 1 | -1; stay?: boolean; gone?: boolean; u?: Num2 } // stay: 演出の後もその位置に立つ（飛ばしても同じ）。gone: 演出の残りの間は描かない
  | { t: 'tween'; key: string; from?: number; to: number; s: number }
  | { t: 'set'; key: string; v: unknown }
  | { t: 'spawn' } | { t: 'flag'; name: string } | { t: 'objective' } | { t: 'sfx'; name: Sfx }
  | { t: 'parallel'; steps: Step[] }
  | { t: 'banner'; data: BannerData; hasTut: boolean }        // 取得帯を場面の 1 枚目の送り待ちに（TEXT §TX-2.1。描画は HUD の取得帯）
  | { t: 'fn'; f: (s: Story) => void };

/** スクリプトが一時的に上書きする見た目（終わると消える。消えた後は flags から決まる常設の見た目に戻る） */
interface SV {
  rift?: { open?: number; shadow?: number; pull?: number; village?: number; near?: number };
  kaname?: KanameState; folkPull?: 'still' | 'pulled' | 'limp'; fallen?: number; omen?: number;
  guide?: { on?: number; tension?: number; rewind?: number; dir?: number }; // dir: 1 = 東・高く（芯の方角。A6_15 の引き）
  tsumugi?: { nod?: number; tug?: number; raise?: number };
  crowd?: string; hideBoss?: number;
  // ST-1 の物語の絵（ART_BIBLE §12.4・§12.8）: 演出の間だけの進み 0..1
  unravel?: number; tag?: number; hand?: { open?: number; grip?: number };
}
interface Tween { set: (v: number) => void; from: number; to: number; t: number; dur: number; ease?: boolean }
interface ActorRT { id: string; who: 'hami' | 'knot'; pose: HamiPose; x: number; y: number; facing: 1 | -1; knot?: boolean; layer: 'fg' | 'bg'; u: number; size: 18 | 24; state: 'whole' | 'gnawed' | 'unravel'; to?: { x: number; y: number };
  mv?: { x0: number; y0: number; x1: number; y1: number; arc: number; t: number; dur: number }; uw?: { a: number; b: number; t: number; dur: number } }
type CapKind = 'narr' | 'voice' | 'guard' | 'memory';
type VoiceStage = 1 | 2 | 3 | 4;
/** ほどく者の声の帯 c の段（ART_BIBLE §12.6: k1〜2: 1 / k3〜4: 2 / k5〜6: 3 / k7・B8: 4） */
export const voiceStageOf = (k: number): VoiceStage => (k <= 2 ? 1 : k <= 4 ? 2 : k <= 6 ? 3 : 4);
/** A1 の空の時刻（§12.2）・芯の倍率（§12.1） */
export const skyOf = (k: number): SkyStage => (k <= 1 ? 0 : k <= 3 ? 1 : k === 4 ? 2 : k <= 6 ? 3 : 4);
export const coreOf = (k: number): { scale: 1 | 1.3 | 1.6; quiver: number } => ({ scale: k >= 7 ? 1.6 : k >= 5 ? 1.3 : 1, quiver: k >= 7 ? 1 : 0 });
/** 画面の文（TEXT §1）: wait＝送り待ち（ロック中の物語の文。送りでだけ消える）／timed＝住人の入室の一言（キューの H で消える）／talk＝話しかけた吹き出し（↑ で送る・離れたら閉じる） */
interface Cap { id: string; scene?: string; kind: 'say' | 'banner' | CapKind; emblem?: GuardWho;
  /** 動いて始まる場面の 1 枚目（TEXT §TX-2.2: 全文＋1.0 秒・直前 0.6 秒は押下なし） */
  first?: boolean;
  /** 1 枚目の印 ▼ が出た時（文の時計。TEXT §TX-2.2: 全文＋1.0 秒と直前の送りの押下＋0.6 秒の遅い方） */
  markAt?: number;
  /** 「次へ」の札を出した（nextCardShown を 1 回だけ） */
  cardShown?: boolean;
  /** 取得帯（kind 'banner'） */
  banner?: { data: BannerData; hasTut: boolean; done?: boolean }; mem?: MemK; vs?: VoiceStage; lines: string[]; who?: string;
  /** 出てからの秒・字送りを始めるまで（記憶・里の小窓が開く 0.4 秒） */
  t: number; delay: number;
  full: boolean; fullT: number; wait?: boolean; timed?: TItem; talk?: boolean;
  /** 送った・閉じた後の薄れ（秒）。-1 は出ている */
  gone: number; beat?: Beat; shown?: boolean; pic?: 'sato4'; picMem?: MemK; onShow?: { sfx?: Sfx; shake?: number }; locked: boolean }

class Runner {
  pc = 0; left = 0; kids: Runner[] | null = null; until: { id: string; s: number } | null = null;
  /** 送り待ちで止まっている（TEXT §2.1-4）。blockT はいまの送り待ちの秒 */
  blocked = false; blockT = 0;
  constructor(readonly steps: Step[], readonly sc: Scene, readonly top = true) {}
  /** 進める。終わったら true。instant は「最後まで一気に」（待たない・帯を出さない・補間は終わりの値）。
   *  絵の時刻表は文が出ている間も進み、次の文・unlock・await・終わりに来た時にまだ送られていない文があれば止まる */
  update(dt: number, instant: boolean, leave = false): boolean {
    const S = this.sc.story;
    for (;;) {
      if (this.kids) { const all = this.kids.map((k) => k.update(dt, instant, leave)).every(Boolean); if (!all) return false; this.kids = null; }
      if (this.until) { if (!instant && !S.capPassed(this.until.id, this.until.s, this.sc.id)) return false; this.until = null; }
      if (this.left > 0 && !instant) { this.left -= dt; if (this.left > 0) return false; dt = -this.left; this.left = 0; }
      this.left = 0;
      const end = this.pc >= this.steps.length, nx = end ? null : this.steps[this.pc];
      if (this.top && !instant && (end || nx!.t === 'say' || nx!.t === 'caption' || nx!.t === 'banner' || nx!.t === 'unlock' || nx!.t === 'await') && S.pending(this.sc)) {
        if (!this.blocked) { this.blocked = true; this.blockT = 0; }
        return false;
      }
      this.blocked = false;
      if (end) return true;
      const st = this.steps[this.pc++];
      S.exec(st, this.sc, instant, leave);
      if (st.t === 'wait') this.left = st.s;
      else if (st.t === 'waitCap') this.until = { id: st.id, s: st.s };
      else if (st.t === 'parallel') this.kids = st.steps.map((x) => new Runner([x], this.sc, false));
    }
  }
}
/** waitT: 送り待ちの合計秒（TEXT §9.1: 演出の尺 = lock − wait） */
interface Scene { id: string; story: Story; runner: Runner; t: number; first: boolean; locked: boolean; skipped: boolean; room: string; tweens: Tween[]; auto: boolean; lockT: number; waitT: number;
  /** 動いて始まる場面（TEXT §TX-2.2: 1 枚目だけ全文＋1.0 秒・直前 0.6 秒は押下なし）・出した送り待ちの文の数・札をその場で出す理由（TX-2.4） */
  moving: boolean; nWait: number; cardNow: 'attack' | null }

// ================================================================ NPC（W5: 部屋データの entity kind 'npc'）
type Phase = 'pre' | 'chase' | 'after';
interface NpcRT { id: string; who: string; x: number; feet: number; lines: string[]; once?: string; auto?: string; cond?: Cond;
  /** name: 短冊の話者名（絵は who の流用: STORY P0）。autoAfter: 追跡の後も入室の一言を出す（段ごとに周回 1 回） */
  name?: string; autoAfter?: boolean; actIf?: [string, string]; area?: string;
  act: string | Partial<Record<Phase, string>>; n: number; facing: 1 | -1; flinchT: number; ov?: { x?: number; pose?: string; facing?: 1 | -1; gone?: boolean; mv?: { x0: number; x1: number; t: number; dur: number }; u?: number; uw?: { a: number; b: number; t: number; dur: number } } }

// ================================================================ 導きの糸の向き（W8 の表。自動探索にしない）
const GUIDE_DIR: Record<string, 'R' | 'L' | 'U' | 'D' | 'nest'> = {
  A1_01: 'R', A1_02: 'R', A1_03: 'R', A1_04: 'R', A1_05: 'R', A1_06: 'U', A1_07: 'R', A1_08: 'R', A1_09: 'R',
  A1_10: 'D', A1_11: 'D', A1_12: 'R', A1_13: 'L', A1_14: 'D', A1_15: 'R', A1_16: 'R', A1_17: 'nest',
};
const GUIDE_EXIT: Record<string, string> = { A1_06: 'A1_04', A1_10: 'A1_07', A1_11: 'A1_04', A1_14: 'A1_12' };

export interface OpState { scene: string | null; locked: boolean; t: number; auto: boolean; flags: string[]; seen: string[]; objective: string | null; captions: { id: string; kind: string; lines: string[] }[]; npcs: { id: string; who: string; x: number }[]; rift: number; endingPre: { t: number; dur: number; sheet: number; sheetT: number; sheets: number[] } | null; skipArmed: boolean;
  /** STORY SW6: 縫い留めた結び目の数（表示上）と緊張の段・キューに残る帯 */
  k: number; stage: string; queued: string[];
  /** TEXT §11: スクリプトが送り待ちで止まっている・いまの送り待ちの秒・話しかけた吹き出しが開いている */
  waiting: boolean; waitT: number; talk: string | null }

export class Story {
  /** ボット・テスト用: 演出を即座に終わりの状態へ進める（ロックしない・一度見たを記録しない）。__mv.newGame() の既定 */
  auto = false;
  scene: Scene | null = null;
  sv: SV = {};
  actors = new Map<string, ActorRT>();
  caps: Cap[] = [];
  /** いまの送り待ちの文（場面に 1 つまで） */
  waitCap: Cap | null = null;
  /** 話しかけた吹き出し（TEXT §5.1）: 住人・文の id の列・いまの行 */
  talkB: { npc: string; ids: string[]; i: number; cap: Cap; cardNow?: 'jump' | 'attack' } | null = null;
  /** ロックの開始時に押されていた送りの入力（離すまで数えない: TEXT §2.3） */
  private heldAtLock = new Set<string>();
  /** テスト用: 送り待ちを自動で進める（送れるようになってから s 秒後。null で人間と同じ） */
  autoAdv: number | null = null;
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
  /** 撃破後の三段・S10 の待ち（TEXT §TX-2.1）: 報酬ありは拾った時に、報酬なしは撃破から 1.0 秒（t）でボス部屋の中で始める。始めずに部屋を出たら帳へ */
  pendingPost: { boss: string; reward: string | null; room: string; t: number } | null = null;
  /** 送りの入力（跳・↑・ok・タップ）の最後の押下の時刻（tele.rt）と、このフレームより前の最後の押下（TEXT §TX-2.2 の直前 0.6 秒。ロックの前から数える） */
  lastAdvPress = -1e9;
  private advPrev = -1e9;
  shownObj: { id: string; text: string; icon: 'chase' | 'knot' | 'gate' } | null = null;
  objHiT = 0;
  near = 0;
  guideT = 0;
  /** エンディングの 3 枚（STORY §8）: t は通しの秒、st はいまの枚の秒 */
  /** sub: 一枚目の end1v を足した（1）。ct: 文の時計（負は出し始めまでの待ち）。full/fullT: 全文が出た時。waitT: 送り待ちの合計 */
  endingPre: { t: number; dur: number; sheet: number; st: number; sheets: number[]; first: boolean; sub: number; ct: number; full: boolean; fullT: number; waitT: number; markAt: number;
    /** held: 始まりに押されていた送りの入力（離すまで数えない）。cardNow: 攻撃を押した（札を印と同時に）。cardShown: いまの文の札を出した */
    held: Set<'jump' | 'up' | 'ok'>; cardNow: 'attack' | null; cardShown: boolean } | null = null;
  /** 最後に worldStage を送った k（SW6） */
  private lastK = -1;
  readonly nullInput = new Input();
  /** 演出の開始時に絵を焼いておく口（main が art の opPrewarm をつなぐ） */
  prewarm: ((v: OpView, stages: RiftStage[]) => void) | null = null;
  /** 名札の布の小札の位置（art の nameTagAt。main が渡す。無ければ布の左上） */
  tagAt: ((x: number, y: number, n: number) => { x: number; y: number }) | null = null;
  /** 芯へ引かれる（A6〜A8・k≥5、ART_BIBLE §12.9: 25 秒に 1 回 0.3 秒） */
  private tugT = 0; private tugU = -1;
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
      && (c.bosses ?? []).every((b) => st.bosses.has(b)) && !(c.notBosses ?? []).some((b) => st.bosses.has(b))
      && (!c.knots || (this.shown().knots >= c.knots[0] && this.shown().knots <= c.knots[1]));
  }
  /** 緊張の段（STORY §2.2）と、それを決める表示上の k */
  stage(): string { return stageOf(this.shown().knots, this.g.st.bosses.has('B8') && !this.hold); }
  /** 表示上の進み（撃破〜声の間は撃破前の値のまま） */
  shown() { const st = this.g.st; return this.hold ?? { knots: this.g.knotCount(), b1: st.bosses.has('B1') }; }
  phase(): Phase { const s = this.shown(); return !this.has('op.tear') ? 'pre' : !s.b1 ? 'chase' : 'after'; }
  /** 周回の始め（はじめから: fresh、つづきから: fresh なし）。帳は GameState（はじめからで空・つづきからはセーブから） */
  reset(fresh: boolean, auto: boolean) {
    this.auto = auto; this.fresh = fresh;
    this.scene = null; this.sv = {}; this.actors.clear(); this.caps = []; this.waitCap = null; this.talkB = null;
    this.runOnce.clear(); this.camOv = null; this.camTw = null; this.postUnlockT = 0; this.skipArm = 0; this.advance = false;
    this.hold = null; this.pendingPost = null; this.lastAdvPress = -1e9; this.advPrev = -1e9; this.shownObj = this.objectiveNow(); this.objHiT = 0; this.endingPre = null; this.deferred = [];
    this.lastK = this.shown().knots;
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
    this.closeTalk();
    this.deferred = [];
    // 撃破後の三段（TEXT §TX-2.1）: 始めずにボス部屋を出たら流さない。文は帳に「読まずに出た」で入れ、目的の短冊を更新する
    if (this.pendingPost) this.postLeft(this.pendingPost);
    for (const a of [...this.actors.values()]) if (a.who === 'knot' || a.layer === 'fg') this.actors.delete(a.id);
  }
  onEnterRoom(def: RoomDef, first: boolean) {
    void first;
    this.npcs = [];
    for (const e of def.entities) if (e.kind === 'npc') {
      const p = e.props ?? {};
      this.npcs.push({ id: p.id ?? 'npc', who: p.who ?? 'hoshite', x: e.x * TILE + 8, feet: (e.y + 1) * TILE, lines: p.lines ?? [], once: p.once, auto: p.auto, cond: p.cond,
        name: p.name, autoAfter: p.autoAfter, actIf: p.actIf, area: def.area, act: p.act ?? 'idle', n: p.n ?? 4, facing: p.facing ?? 1, flinchT: 0 });
    }
    // 2 回目以降の周回で「終わりの状態で入る」★（STORY §6.1: A2_02 は 0 秒＝ほどけた後の橋）
    if (def.id === STORY_EVENTS.a2.room && !this.has('st.a2') && this.seen('a2') && !this.auto) { this.setFlag('st.a2'); this.beat('a2', 'event'); }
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
  visibleNpcs(): NpcRT[] { return this.npcs.filter((n) => (this.cond(n.cond) || !!n.ov) && !n.ov?.gone); }

  // ---------------------------------------------------------------- 起点（W1: 部屋ごとのデータ）
  private triggers() {
    const g = this.g, r = g.room.def.id, p = g.player, st = g.st;
    if (r === 'A1_01' && this.fresh && !this.once('s0')) { if (!this.seen('s0')) this.start('s0', this.s0(), true); else this.logSeen(['s0'], 'narr'); return; }
    if (r === 'A1_02' && !this.has('op.tear') && p.cx >= 16 * TILE && p.b.onGround) { const first = !this.seen('s2'); this.start('s2', first ? this.s2() : this.s2short(), first); return; }
    if (r === 'A1_03' && this.has('op.tear') && !this.has('op.view')) {
      if (this.onTop() && p.b.onGround) { this.zoneT += 1 / 60; if (this.zoneT >= 0.5) { const first = !this.seen('s3'); this.start('s3', this.s3(first), first); return; } } else this.zoneT = 0;
    }
    if (r === 'A1_04' && this.has('op.tear') && !this.has('op.plaza') && !st.bosses.has('B1')) { this.start('s4', this.s4(), true); return; }
    if (r === 'A1_07' && this.has('op.tear') && !st.bosses.has('B1') && !this.once('s5')) { this.start('s5', this.s5(), true); return; }
    if (r === 'A1_17' && !st.bosses.has('B1') && !this.has('op.nest') && g.boss && !g.bossActive) { const first = !this.seen('s9'); this.start('s9', this.s9(first), first); return; }
    // ★主軸イベント（STORY §6）
    if (this.storyTriggers()) return;
    // 部屋に入って最初の一言（話しかけ不要。時間で消える文のキューへ: TEXT §3。周回に 1 回。追跡の後は autoAfter の住人だけ、緊張の段ごとに 1 回）
    const ph = this.phase();
    for (const n of this.visibleNpcs()) {
      if (!n.auto || !(ph === 'chase' || (ph === 'after' && n.autoAfter))) continue;
      const key = 'auto:' + r + ':' + n.id + (ph === 'after' ? ':' + this.stage() : '');
      if (this.once(key)) continue;
      this.autoLine(n, n.auto, key);
    }
  }
  /** ★の起点（STORY §6.1）。始めたら true */
  private storyTriggers(): boolean {
    const g = this.g, r = g.room.def.id, p = g.player, st = g.st, E = STORY_EVENTS;
    const go = (id: keyof typeof STORY_EVENTS) => { const first = !this.seen(id); this.start(id, this.eventScript(id, first), first); return true; };
    if (r === E.a2.room && !this.has(E.a2.flag) && p.b.onGround) {
      const n = this.npcs.find((q) => q.id === 'suimon');
      if (n && n.x > g.cam.x + 32 && n.x < g.cam.x + VIEW_W - 32) return go('a2'); // 橋の向こうの水門番が画面に入ったら
    }
    if (r === E.a3.room && !this.has(E.a3.flag)) return go('a3');
    if (r === E.a5.room && !this.has(E.a5.flag)) return go('a5');
    if (r === E.a6.room && !this.has(E.a6.flag) && p.b.onGround) return go('a6');
    if (r === E.y7.room && !this.has(E.y7.flag) && p.b.onGround) return go('y7');
    if (r === E.b8pre.room && !this.has(E.b8pre.flag) && !st.bosses.has('B8') && g.boss && !g.bossActive) return go('b8pre');
    return false;
  }
  /** 周回に 1 回の印（初回は false を返して印を付ける） */
  private once(k: string): boolean { if (this.runOnce.has(k)) return true; this.runOnce.add(k); return false; }
  private onTop(): boolean { const p = this.g.player; return this.g.room?.def.id === 'A1_03' && Math.abs(p.feet - 9 * TILE) < 2 && p.cx > 9 * TILE && p.cx < 22 * TILE; }

  // ---------------------------------------------------------------- 場面（OPENING §4）
  /** S0（TEXT §9: 語りは送り待ち。送ったら解除して、前ぶれ（rumble・omen）はロックなしで） */
  private s0(): Step[] {
    return [{ t: 'lock' }, { t: 'caption', kind: 'narr', id: 's0', s: 4 }, { t: 'unlock' }, { t: 'wait', s: 0.3 }, { t: 'sfx', name: 'rumble' }, { t: 'tween', key: 'omen', from: 0, to: 1, s: 1.5 }, { t: 'wait', s: 1.5 }, { t: 'set', key: 'omen', v: 0 }];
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
      { t: 'say', who: 'yori', id: 's2b', s: 0 },           // 送り待ち（s2a が送られていなければここで待つ）
      { t: 'say', who: 'yori', id: 's2c', s: 0 },
      { t: 'await' },                                         // s2c の ② の後にうなずき 0.4 秒 → 解除（TEXT §2.1-3）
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
      { t: 'fn', f: (s) => s.logSeen(['s2a', 's2b', 's2c'], 'narr') }, // 短縮で省いた文は帳へ（TEXT §7）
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
    // TEXT §9.3: 初回は芯の絵のクロスフェード 0.6 → 語りを送り待ち（ロック）。2 回目以降はロックなし
    if (first) return [{ t: 'lock' }, { t: 'flag', name: 'op.view' }, { t: 'wait', s: 0.6 }, { t: 'caption', kind: 'narr', id: 's3b', s: 3.4 }, { t: 'unlock' }];
    return [{ t: 'fn', f: (s) => s.logSeen(['s3b'], 'narr') }, { t: 'flag', name: 'op.view' }, { t: 'wait', s: 0.6 }];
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
  /** S10 縫い留め（TEXT §9.2: 送り待ちの場面）: 語り 2 行（記憶の小窓）→ ほどく者の声 → 導きの糸が巻き戻る → 目的「芯へ ― 結び目 1/7」→ 解除。
   *  2 回目以降は記憶の文を出さず、記憶の小窓の絵を声の帯の左に添える（TEXT §8） */
  private s10(full: boolean, ban?: Step): Step[] {
    const head: Step[] = full ? [{ t: 'caption', kind: 'memory', mem: 1, id: 's10', s: 3, beat: { id: 'memory1', kind: 'memory', k: 1 } }]
      : [{ t: 'fn', f: (s) => s.logSeen(['s10'], 'memory', 1) }];
    return [
      { t: 'lock' }, ...(ban ? [ban] : []), { t: 'set', key: 'guide.on', v: 1 }, { t: 'set', key: 'guide.rewind', v: 0 }, ...head,
      { t: 'caption', kind: 'voice', id: 'voiceB1', lines: [VOICE.B1], s: 2.5, beat: { id: 'voice1', kind: 'voice', k: 1 }, ...(full ? {} : { picMem: 1 as MemK }) }, { t: 'await' },
      { t: 'tween', key: 'guide.rewind', from: 0, to: 1, s: 0.5 }, { t: 'sfx', name: 'knot' }, { t: 'wait', s: 0.5 }, { t: 'set', key: 'guide.on', v: 0 },
      { t: 'flag', name: 'op.knot1' }, { t: 'objective' }, { t: 'unlock' },
    ];
  }
  /** 撃破後の三段（STORY §5.2・SW1。TEXT §9.2 で送り待ちの場面: ロックする）: d 守り手の声 → e 結び目の記憶（k の順）→ c ほどく者の声（k ごと）→（k4）a 語り
   *  → 目的の短冊の更新 → 解除。各文は送り待ち。2 回目以降は記憶の文を出さず、記憶の小窓の絵を守り手の帯の左に添える（TEXT §8） */
  postScript(boss: string, k: number, ban?: Step): Step[] {
    const out: Step[] = [{ t: 'lock' }, ...(ban ? [ban] : [])]; // 報酬を拾って始めた時は取得帯が 1 枚目（TEXT §TX-2.1）
    const memId = 'memory' + k, mk = Math.max(1, Math.min(7, k)) as MemK, memNew = !!LINES[memId] && !this.seen(memId);
    if (LINES['guard' + boss]) out.push({ t: 'caption', kind: 'guard', emblem: boss as GuardWho, id: 'guard' + boss, s: POST_DUR.guard, beat: { id: 'guard' + boss, kind: 'guard', k }, ...(LINES[memId] && !memNew ? { picMem: mk } : {}) });
    // 同じ k の記憶は 2 回目以降の周回では文を出さない（帳には「前に見た」で入る。P0 は絵が無いので出さない: §5.3）
    if (memNew) { out.push({ t: 'caption', kind: 'memory', mem: mk, id: memId, s: POST_DUR.memory, beat: { id: memId, kind: 'memory', k } }); this.markSeen(memId); }
    else if (LINES[memId]) out.push({ t: 'fn', f: (s) => s.logSeen([memId], 'memory', mk) });
    if (VOICE_K[k]) out.push({ t: 'caption', kind: 'voice', id: 'voice' + k, s: POST_DUR.voice, beat: { id: 'voice' + k, kind: 'voice', k } });
    if (k === 4) { // ST-2 §15.2: 里の小窓付きの語り 2 行。2 回目以降の周回は 2 行目だけ（id turn4s）。送り待ち・目的は変えない
      const again = this.seen('turn4'), id = again ? 'turn4s' : 'turn4';
      out.push({ t: 'caption', kind: 'narr', id, s: again ? POST_DUR.turnShort : POST_DUR.turn, pic: 'sato4', onShow: { sfx: 'rumble', shake: 0.2 }, beat: { id: 'turn4', kind: 'turn', k } });
      this.markSeen('turn4');
    }
    out.push({ t: 'await' }, { t: 'objective' }, { t: 'unlock' });
    return out;
  }

  // ---------------------------------------------------------------- ★主軸イベント（STORY §6.2）
  /** 部屋の NPC の位置（ワールド px） */
  private npcAt(id: string): { x: number; y: number } { const n = this.npcs.find((q) => q.id === id); return n ? { x: n.x, y: n.feet } : { x: this.g.player.cx, y: this.g.player.feet }; }
  /** 糸がほどけて芯の方角（東・上）へ流れる粒（当たり判定なし。g.particles に足すだけ） */
  private threads(x: number, y: number, n: number, color: string, up = false) {
    const ps = this.g.particles;
    for (let i = 0; i < n; i++) ps.push({ x: x + (Math.random() - 0.5) * 10, y: y - Math.random() * 16, vx: up ? Math.random() * 30 : 50 + Math.random() * 70, vy: up ? -140 - Math.random() * 60 : -90 - Math.random() * 50, t: 0, life: 0.7 + Math.random() * 0.5, color });
  }
  eventScript(id: string, first: boolean): Step[] {
    const g = this.g, fl = (a: string): Step => ({ t: 'flag', name: STORY_EVENTS[a].flag });
    switch (id) {
      case 'a2': { // 糸に還る（2.0 秒 / 2 回目以降は入室時に終わりの状態: onEnterRoom）。ART §12.4 の drawUnravel（u 0〜0.2 で紅の細糸が降りる → ほどけ → 抜け殻）
        const k = this.npcAt('suimon');
        return [
          { t: 'lock' }, { t: 'cam', x: k.x, y: k.y - 70, s: 0.4 }, { t: 'npc', id: 'suimon', pose: 'reach', facing: -1 },
          { t: 'say', who: 'suimon', id: 'a2s', s: 0 }, // 手を伸ばす 0.4 秒に一言。送り待ち（ほどける絵は出ている間も進み、a2a のステップで送りを待つ: TEXT §2.1-5）
          { t: 'wait', s: 0.4 }, { t: 'sfx', name: 'string' }, { t: 'npc', id: 'suimon', gone: true }, // 0.4 こちらへ手を伸ばしたまま、紅の細糸が掛かる
          { t: 'set', key: 'unravel', v: 0 }, { t: 'tween', key: 'unravel', from: 0, to: 1, s: 1.2 },
          { t: 'wait', s: 0.7 }, { t: 'fn', f: (s) => s.threads(k.x + 6, k.y - 10, 8, '#3a4a78', true) }, { t: 'sfx', name: 'knot' }, // 1.1 糸が真上〜右上の空へ昇る（§15.4-3）
          { t: 'wait', s: 0.5 }, fl('a2'), { t: 'camBack', s: 0.4 }, // 1.6 抜け殻が落ちた・カメラが戻る
          { t: 'wait', s: 0.4 },
          { t: 'caption', kind: 'narr', id: 'a2a', s: 2.5 }, { t: 'unlock' }, // 語りは解除の前に送り待ち（TEXT §12）
        ];
      }
      case 'a3': { // 名がほどける（2.5 秒 / 0.8 秒）。ART §12.8 の名札の布と drawTagUnravel（★の 0.3〜1.0 秒）
        if (!first) return [{ t: 'fn', f: (s) => s.logSeen(['a3a'], 'say', undefined, 'ohari') }, { t: 'lock' }, { t: 'set', key: 'tag', v: 0 }, { t: 'tween', key: 'tag', from: 0, to: 1, s: 0.7 }, { t: 'sfx', name: 'string' }, { t: 'wait', s: 0.8 }, fl('a3'), { t: 'unlock' }];
        return [
          { t: 'lock' }, { t: 'npc', id: 'ohari', pose: 'sew', facing: -1 },
          { t: 'wait', s: 0.3 }, { t: 'set', key: 'tag', v: 0 }, { t: 'tween', key: 'tag', from: 0, to: 1, s: 0.7 }, // 0.3 1 枚が震える → ほどけて昇る
          { t: 'wait', s: 0.3 }, { t: 'sfx', name: 'string' },
          { t: 'wait', s: 0.4 }, { t: 'npc', id: 'ohari', pose: 'lookUp', facing: -1 }, // 1.0 お針が顔を上げる
          { t: 'say', who: 'ohari', id: 'a3a', s: 0 }, // 送り待ち
          fl('a3'), { t: 'unlock' },
        ];
      }
      case 'a5': { // 縫い直された者たち（2.0 秒 / 0.8 秒）: 舞台をなめる → 語り（ロック中に出し、解除後も自分の時間で消える）
        const y = 9 * TILE, c = g.cam.x + VIEW_W / 2;
        if (!first) return [{ t: 'fn', f: (s) => s.logSeen(['a5a'], 'narr') }, { t: 'lock' }, { t: 'cam', x: c + 120, y, s: 0.4 }, { t: 'wait', s: 0.4 }, { t: 'camBack', s: 0.4 }, { t: 'wait', s: 0.4 }, fl('a5'), { t: 'unlock' }];
        return [
          { t: 'lock' }, { t: 'caption', kind: 'narr', id: 'a5a', s: 3.2 },
          { t: 'cam', x: 30 * TILE, y, s: 0.6 }, { t: 'wait', s: 0.6 }, { t: 'cam', x: 60 * TILE, y, s: 0.6 }, { t: 'wait', s: 0.6 }, // 1.2
          { t: 'wait', s: 0.3 }, { t: 'camBack', s: 0.5 }, { t: 'wait', s: 0.5 }, // 2.0
          fl('a5'), { t: 'unlock' },
        ];
      }
      case 'a6': { // 引かれる針の子（2.0 秒 / 1.0 秒）: ART §12.8 のほどく者の手（窓の外。出る 0.2・握る 0.6〜1.6・消える 0.2）と取られた糸
        const tugOn: Step[] = [{ t: 'tween', key: 'tsumugi.tug', from: 0, to: 1, s: 0.3 }, { t: 'sfx', name: 'string' }];
        if (!first) return [
          { t: 'fn', f: (s) => s.logSeen(['a6a'], 'voice') },
          { t: 'lock' }, { t: 'shake', s: 0.3 }, { t: 'sfx', name: 'rumble' }, { t: 'tween', key: 'hand.open', from: 0, to: 1, s: 0.15 }, ...tugOn,
          { t: 'wait', s: 0.2 }, { t: 'tween', key: 'hand.grip', from: 0, to: 1, s: 0.4 }, { t: 'wait', s: 0.5 },
          { t: 'tween', key: 'hand.open', from: 1, to: 0, s: 0.2 }, { t: 'set', key: 'tsumugi.tug', v: 0 }, { t: 'wait', s: 0.3 }, fl('a6'), { t: 'unlock' }];
        return [
          { t: 'lock' }, { t: 'shake', s: 0.3 }, { t: 'sfx', name: 'rumble' }, { t: 'tween', key: 'hand.open', from: 0, to: 1, s: 0.2 }, // 0 破れが開き、手が入る
          { t: 'wait', s: 0.2 }, ...tugOn,
          { t: 'wait', s: 0.4 }, { t: 'caption', kind: 'voice', id: 'a6a', s: 2.0 }, { t: 'tween', key: 'hand.grip', from: 0, to: 1, s: 1.0 }, // 0.6 握る・声
          { t: 'wait', s: 1.0 }, { t: 'set', key: 'tsumugi.tug', v: 0 }, { t: 'tween', key: 'hand.open', from: 1, to: 0, s: 0.2 }, // 1.6 糸が切れて戻る・破れが閉じる
          { t: 'wait', s: 0.4 }, fl('a6'), { t: 'unlock' },
        ];
      }
      case 'y7': { // 門の前のヨリ（6.0 秒以下 / 2.0 秒）: ART §12.9 の frozenSit → rise（霜が落ちる）→ tie（帰りの糸を結ぶ）
        if (!first) return [{ t: 'fn', f: (s) => s.logSeen(['y7a', 'y7c'], 'say', undefined, 'yori') }, { t: 'lock' }, { t: 'npc', id: 'yori7', pose: 'tie', facing: -1, u: [0, 1], s: 0.8 }, { t: 'say', who: 'yori7', id: 'y7b', s: 0 }, { t: 'wait', s: 0.3 }, fl('y7'), { t: 'unlock' }];
        return [
          { t: 'lock' }, { t: 'npc', id: 'yori7', pose: 'rise', facing: -1, u: [0, 1], s: 0.5 },
          { t: 'wait', s: 0.6 }, { t: 'npc', id: 'yori7', pose: 'lookUp' },
          { t: 'say', who: 'yori7', id: 'y7a', s: 0 },            // 送り待ち
          { t: 'say', who: 'yori7', id: 'y7b', s: 0 },
          { t: 'await' }, { t: 'npc', id: 'yori7', pose: 'tie', u: [0, 1], s: 0.8 }, { t: 'sfx', name: 'knot' },
          { t: 'say', who: 'yori7', id: 'y7c', s: 0 }, { t: 'await' }, // 結んで、y7c の ② の後にうなずき
          fl('y7'), { t: 'set', key: 'tsumugi.raise', v: 1 }, { t: 'tween', key: 'tsumugi.nod', from: 0, to: 1, s: 0.4 },
          { t: 'wait', s: 0.4 }, { t: 'unlock' },
        ];
      }
      case 'b8pre': { // 芯の主（3.0 秒 / 1.0 秒）: 既存の B8 の絵のまま、破れ穴へカメラを寄せて声
        const b = g.boss!, bx = b.cx, by = b.cy;
        if (!first) return [{ t: 'fn', f: (s) => s.logSeen(['b8a'], 'voice') }, { t: 'lock' }, { t: 'shake', s: 0.3 }, { t: 'sfx', name: 'rumble' }, { t: 'wait', s: 1.0 }, fl('b8pre'), { t: 'unlock' }];
        return [
          { t: 'lock' }, { t: 'cam', x: bx, y: by, s: 0.8 }, { t: 'shake', s: 0.3 }, { t: 'sfx', name: 'rumble' },
          { t: 'wait', s: 0.8 }, { t: 'caption', kind: 'voice', vs: 4, id: 'b8a', s: 2.0 }, // 送り待ち（送ったらカメラが戻る）
          { t: 'await' }, { t: 'camBack', s: 0.6 }, { t: 'wait', s: 0.6 },
          fl('b8pre'), { t: 'unlock' },
        ];
      }
    }
    return [];
  }

  // ---------------------------------------------------------------- 出来事の受け口
  /** ボス撃破（TEXT §TX-2.1）: 三段・S10 は報酬を拾った瞬間にボス部屋の中で始める（取得帯が 1 枚目）。報酬が無ければ 1.0 秒後（まだボス部屋にいれば） */
  onBossKilled(id: string) {
    if (!/^B[1-7]$/.test(id)) return;
    const reward = BOSSES[id]?.reward ?? null;
    this.hold = { knots: this.g.knotCount() - 1, b1: id === 'B1' ? false : this.g.st.bosses.has('B1') };
    const item = reward && !this.g.st.has(reward) ? this.g.ents.find((e) => e.kind === 'item' && e.id === reward) : undefined;
    this.pendingPost = { boss: id, reward: item ? reward : null, room: this.g.room.def.id, t: 0 };
    if (id === 'B1') { // 巣の奥の要の結び目がほどけ、金の糸になって A01 の出現位置へ
      const to = item ? { x: item.x + 8, y: item.y + 8 } : { x: NEST.x, y: NEST.y + 40 };
      this.actors.set('nest', { id: 'nest', who: 'knot', pose: 'run', x: NEST.x, y: NEST.y, facing: 1, layer: 'fg', u: 0, size: 18, state: 'unravel', to, uw: { a: 0, b: 1, t: 0, dur: 0.8 } });
    }
  }
  /** 報酬を拾った（Game.collectItem から）: 撃破した部屋で、その報酬なら取得帯を 1 枚目の送り待ちにして今のフレームで場面を始める。始めたら true */
  startPostAt(itemId: string, data: BannerData, hasTut: boolean): boolean {
    const pp = this.pendingPost;
    if (!pp || pp.reward !== itemId || pp.room !== this.g.room?.def.id) return false;
    if (this.auto) { this.postNow(pp); return false; } // ボット: 今までどおり（取得帯はキューへ、場面は即座に終わりの状態）
    const ban: Step = { t: 'banner', data, hasTut };
    if (pp.boss === 'B1') { const first = !this.seen('s10'); this.start('s10', this.s10(first, ban), first); }
    else this.start('post' + pp.boss, this.postScript(pp.boss, this.g.knotCount(), ban), false);
    const sc = this.scene; if (sc && !sc.auto) sc.runner.update(0, false); // ロックと取得帯を拾ったフレームで
    return true;
  }
  private postNow(pp: { boss: string }) {
    this.pendingPost = null;
    if (pp.boss === 'B1') { const first = !this.seen('s10'); this.start('s10', this.s10(first), first); }
    else this.start('post' + pp.boss, this.postScript(pp.boss, this.g.knotCount()), false);
  }
  /** 三段を始めずにボス部屋を出た（TEXT §TX-2.1）: 文は帳へ「（読まずに出た）」。記憶・転は一度見たにしない。hold を外して目的を更新 */
  private postLeft(pp: { boss: string }) {
    this.pendingPost = null;
    if (!this.auto) {
      const k = this.g.knotCount(), mk = Math.max(1, Math.min(7, k));
      if (pp.boss === 'B1') { this.logAdd({ id: 's10', kind: 'memory', mark: 'left', pic: 1 }); this.logAdd({ id: 'voiceB1', kind: 'voice', mark: 'left' }); this.setFlag('op.knot1'); }
      else {
        if (LINES['guard' + pp.boss]) this.logAdd({ id: 'guard' + pp.boss, kind: 'guard', mark: 'left' });
        if (LINES['memory' + k]) this.logAdd({ id: 'memory' + k, kind: 'memory', mark: 'left', pic: mk });
        if (VOICE_K[k]) this.logAdd({ id: 'voice' + k, kind: 'voice', mark: 'left' });
        if (k === 4) this.logAdd({ id: this.seen('turn4') ? 'turn4s' : 'turn4', kind: 'narr', mark: 'left', pic: 'sato4' });
      }
      this.g.tele.emit('postLeft', { boss: pp.boss, room: this.g.room?.def.id ?? null });
    }
    this.hold = null; this.syncObjective();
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
  /** 話しかけた吹き出しが開いているか（TEXT §5.1） */
  talkOpen(): boolean { return !!this.talkB; }
  /** ↑ で話しかける（TEXT §5.1）: 1 文ずつ出し、↑ で次の文、最後の文の ↑ で閉じる。時間では消えない。ロックはしない */
  talk(n: NpcRT) {
    const ids = this.talkLines(n);
    if (this.talkB || !ids.length) return;
    this.g.textQ.suspend((it) => it.kind === 'auto' || it.kind === 'voice'); // 出ていた住人の一言は中断（取得帯・ボス名・トーストは出したまま）
    this.talkB = { npc: n.id, ids, i: 0, cap: this.talkCap(n, ids[0]) };
    if (n.once) this.setFlag(n.once);
    this.g.tele.emit('npcTalk', { id: n.id, room: this.g.room.def.id, line: ids[0] });
  }
  private talkCap(n: NpcRT, id: string): Cap {
    const c: Cap = { id, kind: 'say', lines: this.fill(LINES[id] ?? []), who: n.id, t: 0, delay: 0, full: false, fullT: 0, talk: true, gone: -1, locked: false };
    this.caps = this.caps.filter((x) => !x.talk); this.caps.push(c);
    this.g.tele.emit('captionShown', { id }); this.logAdd({ id, kind: 'say', who: this.speakerOf(n.id) });
    return c;
  }
  /** 話しかけた吹き出しの送り（↑・吹き出しのタップ）。受付は §2.3 と同じ */
  talkAdvance(input: 'up' | 'tap') {
    const b = this.talkB; if (!b) return;
    const c = b.cap;
    if (!c.full) { if (c.t >= ADV_FIRST) { c.full = true; c.fullT = c.t; } return; }
    if (c.t - c.fullT < this.guardOf(c)) return;
    this.g.tele.emit('captionAdvance', { id: c.id, input, tFull: +c.fullT.toFixed(2), tPress: +c.t.toFixed(2), talk: true });
    c.gone = 0;
    b.i++;
    const n = this.npcs.find((q) => q.id === b.npc);
    if (b.i < b.ids.length && n) b.cap = this.talkCap(n, b.ids[b.i]); // cardNow はその会話の残りにも（TEXT §TX-2.5）
    else this.talkB = null;
  }
  /** 吹き出しを閉じる（離れた・部屋を出た・ロックが始まった）。残りの文は帳に入る */
  closeTalk() {
    const b = this.talkB; if (!b) return;
    this.talkB = null; b.cap.gone = 0;
    for (let i = b.i + 1; i < b.ids.length; i++) this.logAdd({ id: b.ids[i], kind: 'say', who: this.speakerOf(b.npc) });
  }
  /** 住人の入室の一言（時間で消える文のキュー: TEXT §3。出なかった一言は「言った」に数えない） */
  private autoLine(n: NpcRT, id: string, onceKey: string) {
    const g = this.g, room = g.room.def.id;
    const c: Cap = { id, kind: 'say', lines: this.fill(LINES[id] ?? []), who: n.id, t: 0, delay: 0, full: false, fullT: 0, gone: -1, locked: false };
    const it: TItem = { kind: 'auto', key: 'auto:' + n.id + ':' + id, def: 2.5, hold: 2.5, t: 0, carry: false,
      count: () => charCount(c.lines.join('')),
      type: (dt, resumed) => { if (resumed) { c.full = true; return true; } c.t += dt; if (!c.full && (c.t - c.delay) * CHAR_RATE >= c.lines.join('').length) { c.full = true; c.fullT = c.t; } return c.full; },
      onShow: (x) => {
        c.lines = this.fill(LINES[id] ?? []); c.t = 0; c.gone = -1; c.full = !!x.resumed; c.fullT = 0; c.timed = x;
        this.caps = this.caps.filter((q) => q !== c); this.caps.push(c);
        if (!c.shown) { c.shown = true; g.tele.emit('captionShown', { id }); g.tele.emit('npcTalk', { id: n.id, room, auto: true }); this.logAdd({ id, kind: 'say', who: this.speakerOf(n.id) }); }
      },
      onHide: (_x, why) => { if (why === 'end') this.caps = this.caps.filter((q) => q !== c); else { c.timed = undefined; this.caps = this.caps.filter((q) => q !== c); } },
      onDrop: () => { this.runOnce.delete(onceKey); },
    };
    g.textQ.push(it);
  }
  private speakerOf(npcId: string): string | undefined { const n = this.npcs.find((q) => q.id === npcId); return n?.name ?? SPEAKER[n?.who ?? npcId] ?? undefined; }
  /** 台詞の中の操作名を今の表記で埋める（出した時の表記で数える: TEXT §1） */
  private fill(lines: string[]): string[] { return lines.map((l) => fillKeys(l, this.g.input)); }
  /** タッチの 1 タップ。ロック中: 飛ばすの札なら飛ばす、それ以外は送り（スティック・ボタンの当たりは呼ぶ側が除く）。
   *  ロックなし: 話しかけた吹き出しの上（±8 論理 px）なら送り（TEXT §5.1）。'pass' は通常のタッチへ */
  touchTap(lx: number, ly: number, tag: { x: number; y: number; w: number; h: number } | null, talkRect?: { x: number; y: number; w: number; h: number } | null): 'skip' | 'advance' | 'pass' {
    if (!this.locked) {
      const r = talkRect;
      if (this.talkB && r && lx >= r.x - 8 && lx <= r.x + r.w + 8 && ly >= r.y - 8 - 7 && ly <= r.y + r.h + 8) { this.talkAdvance('tap'); return 'advance'; }
      return 'pass';
    }
    if (tag && lx >= tag.x - 6 && lx <= tag.x + tag.w + 6 && ly >= tag.y - 6 && ly <= tag.y + tag.h + 6) { this.skip(); return 'skip'; }
    this.advance = true; return 'advance';
  }

  // ---------------------------------------------------------------- 実行
  start(id: string, steps: Step[], first: boolean, instant = false) {
    if (this.scene) this.finish(true);
    const sc: Scene = { id, story: this, runner: null as unknown as Runner, t: 0, first, locked: false, skipped: false, room: this.g.room?.def.id ?? '', tweens: [], auto: this.auto || instant, lockT: 0, waitT: 0,
      moving: MOVING.test(id), nWait: 0, cardNow: null };
    sc.runner = new Runner(steps, sc);
    this.scene = sc;
    this.g.tele.emit('cutsceneStart', { id, first, room: sc.room, auto: sc.auto || undefined });
    if (STORY_EVENTS[id]) this.beat(id, 'event');
    if (!sc.auto) {
      this.markSeen(id);
      if (this.prewarm) this.prewarm(this.prewarmView(steps), [this.riftStage() || 1]);
    }
    if (sc.auto) this.finish(true);
  }
  private prewarmView(steps: Step[]): OpView {
    const caps: CaptionView[] = [];
    const walk = (ss: Step[]) => { for (const s of ss) { if (s.t === 'parallel') walk(s.steps); if (s.t === 'say' || s.t === 'caption') caps.push(this.capView({ id: s.id, kind: s.t === 'say' ? 'say' : s.kind, lines: (s.t === 'caption' && s.lines) || LINES[s.id] || [], who: s.t === 'say' ? s.who : undefined, t: 1, delay: 0, full: true, fullT: 0, gone: -1, locked: false,
      ...(s.t === 'caption' ? { emblem: s.emblem, mem: s.mem, pic: s.pic, picMem: s.picMem, vs: s.vs ?? (s.kind === 'voice' ? voiceStageOf(s.beat?.k ?? this.g.knotCount()) : undefined) } : {}) })); } };
    walk(steps);
    const v: OpView = { rift: { stage: this.riftStage() || 1, open: 1, near: 0, shadow: 0, pull: 0 }, captions: caps };
    const cur = this.view(); // 空の段・芯の倍率（いまの部屋の焼き込みを先に済ませる。ART story-1 §4）
    if (cur?.sky) v.sky = cur.sky; if (cur?.core) v.core = cur.core;
    return v;
  }
  /** 飛ばす（W2・§6.1）: 終わりの状態へ一気に進める */
  skip() { if (this.scene) this.finish(true); }
  /** 演出を終える。instant なら残りのステップを待たずに実行（フラグ・敵・目的は最後まで見た場合と同じになる） */
  finish(instant: boolean, why: 'skip' | 'leave' = 'skip') {
    const sc = this.scene; if (!sc) return;
    const leave = instant && why === 'leave' && !sc.auto;
    if (instant) {
      const pending = sc.runner.pc < sc.runner.steps.length || (!!this.waitCap && this.waitCap.scene === sc.id);
      sc.skipped = why === 'skip' && !sc.auto && pending;
      sc.runner.update(0, true, leave); // 残りの文は出さずに帳へ（飛ばした: TEXT §2.5）
      for (const tw of sc.tweens) tw.set(tw.to);
    }
    this.scene = null;
    // 送り待ちの文は場面と一緒に消える（最後まで見た時は送り済みなので、薄れている文だけ残る）
    if (this.waitCap && this.waitCap.scene === sc.id) this.waitCap = null;
    for (const c of this.caps) if (c.scene === sc.id && c.banner) { this.bannerDone(c); if (instant || c.gone < 0) { if (this.g.banner === c.banner.data) this.g.banner = null; } }
    this.caps = this.caps.filter((c) => c.scene !== sc.id || (!instant && c.gone >= 0));
    const wasLocked = sc.locked;
    sc.locked = false;
    this.hideBoss(false);
    this.sv = {}; this.camOv = null; this.camTw = null; this.skipArm = 0;
    for (const n of this.npcs) n.ov = undefined;
    for (const id of ['hami', 'shadow', 'tail']) this.actors.delete(id);
    if (sc.id === 's9') this.actors.delete('nest');
    if (wasLocked) { this.g.input.clearAll(); this.postUnlockT = 0.2; }
    this.g.tele.emit('cutsceneEnd', { id: sc.id, skipped: sc.skipped, dur: Math.round(sc.t * 100) / 100, lock: Math.round(sc.lockT * 100) / 100, wait: Math.round(sc.waitT * 100) / 100, auto: sc.auto || undefined, left: (instant && why === 'leave') || undefined });
    this.syncObjective();
  }
  /** ステップ 1 つを実行 */
  exec(st: Step, sc: Scene, instant: boolean, leave = false): void {
    const g = this.g;
    void leave;
    switch (st.t) {
      case 'lock': if (!instant && !sc.locked) this.lockOn(sc); break;
      case 'unlock': if (sc.locked) { sc.locked = false; g.input.clearAll(); this.postUnlockT = 0.2; } break;
      case 'wait': break;
      case 'cam': if (!instant) { const to = this.clampCam(st.x - VIEW_W / 2, st.y - VIEW_H / 2); this.camTw = { x0: g.cam.x, y0: g.cam.y, x1: to.x, y1: to.y, t: 0, dur: st.s, back: false }; this.camOv = { x: g.cam.x, y: g.cam.y }; } break;
      case 'camBack': if (!instant && this.camOv) this.camTw = { x0: this.camOv.x, y0: this.camOv.y, x1: 0, y1: 0, t: 0, dur: st.s, back: true }; break;
      case 'shake': if (!instant) g.shake(st.s); break;
      case 'sfx': if (!instant) sfx(st.name); break;
      case 'say': // 送り待ち（TEXT §2）。飛ばした・ボットは出さずに帳へ
        if (instant) { if (!sc.auto) this.logAdd({ id: st.id, kind: 'say', who: this.speakerOf(st.who), mark: 'skip' }); break; }
        if (!sc.locked) this.lockOn(sc);
        this.showWait({ id: st.id, scene: sc.id, kind: 'say', lines: this.fill(LINES[st.id] ?? []), who: st.who, t: 0, delay: 0, full: false, fullT: 0, wait: true, gone: -1, locked: true });
        break;
      case 'caption': {
        const kind = st.kind, mk = kind === 'memory' ? st.mem : st.picMem;
        if (instant) { if (!sc.auto) this.logAdd({ id: st.id, kind, mark: 'skip', pic: st.pic ?? (kind === 'memory' ? st.mem : undefined) }); break; }
        if (!sc.locked) this.lockOn(sc);
        const c: Cap = { id: st.id, scene: sc.id, kind, lines: this.fill(st.lines ?? LINES[st.id] ?? []), t: 0, delay: kind === 'memory' || st.pic || mk ? 0.4 : 0, full: false, fullT: 0, wait: true, gone: -1, locked: true,
          beat: st.beat, emblem: st.emblem, mem: st.mem, vs: st.vs, pic: st.pic, picMem: st.picMem, onShow: st.onShow };
        if (kind === 'voice' && !c.vs) c.vs = voiceStageOf(st.beat?.k ?? this.g.knotCount());
        void mk;
        this.showWait(c);
        break;
      }
      case 'banner': { // 取得帯を 1 枚目の送り待ちに（TEXT §TX-2.1）: 拾ったフレームが全文表示。停止の 0.8 秒も送り待ちに数える
        const d = st.data, id = 'item:' + d.id;
        if (instant) { if (!sc.auto) { this.logAdd({ id, kind: 'item' }); if (st.hasTut) g.addLesson('tut:' + d.id); } break; }
        if (!sc.locked) this.lockOn(sc);
        const c: Cap = { id, scene: sc.id, kind: 'banner', lines: [d.title, d.desc], t: 0, delay: 0, full: true, fullT: 0, wait: true, gone: -1, locked: true, banner: { data: d, hasTut: st.hasTut } };
        d.hold = 0;
        Object.defineProperty(d, 't', { get: () => (c.gone >= 0 ? c.gone : 0), configurable: true }); // 送り待ちの間は薄れない。送ったら 0.3 秒で薄れる
        Object.defineProperty(d, 'wait', { get: () => this.capMark(c), configurable: true });
        this.showWait(c); g.banner = d;
        break;
      }
      case 'await': case 'waitCap': break;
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
        if (st.gone) { n.ov = { ...(n.ov ?? {}), gone: true }; break; }
        n.ov = { ...(n.ov ?? {}), pose: st.pose ?? n.ov?.pose, facing: st.facing ?? n.ov?.facing };
        const x0 = st.x ?? n.ov.x ?? n.x;
        n.ov.x = x0;
        if (st.toX !== undefined) n.ov.mv = { x0, x1: st.toX, t: 0, dur: st.s ?? 1 };
        n.ov.uw = undefined; n.ov.u = undefined;
        if (st.u) { n.ov.u = st.u[0]; n.ov.uw = { a: st.u[0], b: st.u[1], t: 0, dur: st.s ?? 0.5 }; }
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

  // ---------------------------------------------------------------- 詞書（W4・TEXT §2）
  /** ロックを始める: 出ている時間で消える文は中断、話しかけた吹き出しは閉じる、押されていた送りの入力は離すまで数えない */
  private lockOn(sc: Scene) {
    sc.locked = true;
    const inp = this.g.input;
    this.heldAtLock = new Set(['jump', 'up', 'ok'].filter((a) => inp.held(a as 'jump')));
    this.g.textQ.suspend();
    this.closeTalk();
  }
  /** 送り待ちの文を出す（場面に 1 つ。前の文は送り済み） */
  private showWait(c: Cap) {
    const sc = this.scene;
    if (sc && c.scene === sc.id) { c.first = sc.moving && sc.nWait === 0; sc.nWait++; }
    this.waitCap = c;
    this.caps = this.caps.filter((x) => !(x.wait && x.gone < 0));
    this.showCap(c);
  }
  /** その場面にまだ送られていない文があるか */
  pending(sc: Scene): boolean { return !!this.waitCap && this.waitCap.scene === sc.id; }
  /** その場面の帯 id が出て s 秒たったか（もう画面に無ければ true） */
  capPassed(id: string, s: number, scene: string): boolean {
    const c = this.caps.find((x) => x.id === id && x.scene === scene && x.gone < 0);
    return c ? c.t >= s : true;
  }
  /** 物語の拍の計測（STORY SW6・§11.1） */
  beat(id: string, kind: string, k = this.shown().knots, extra?: Record<string, unknown>) { this.g.tele.emit('storyBeat', { id, kind, k, room: this.g.room?.def.id ?? null, ...extra }); }
  private showCap(c: Cap) {
    this.caps.push(c); c.shown = true; this.g.tele.emit('captionShown', { id: c.id });
    if (c.beat) this.beat(c.beat.id, c.beat.kind, c.beat.k, c.pic ? { scene: c.pic } : undefined);
    if (c.onShow) { if (c.onShow.sfx) sfx(c.onShow.sfx); if (c.onShow.shake) this.g.shake(c.onShow.shake); }
    this.logAdd({ id: c.id, kind: c.kind === 'banner' ? 'item' : c.kind, who: c.who ? this.speakerOf(c.who) : undefined, pic: c.pic ?? (c.kind === 'memory' ? c.mem : c.picMem) });
  }
  /** 取得帯を送った・場面が終わった: 主要能力の手ほどきの短冊は取得帯を送った時に（TEXT §TX-2.1） */
  private bannerDone(c: Cap) {
    const b = c.banner; if (!b || b.done) return;
    b.done = true;
    if (b.hasTut) this.g.addLesson('tut:' + b.data.id);
  }
  /** 1 枚目の規則（TEXT §TX-2.2）なら 1.0 秒、ほかは 0.5 秒 */
  private guardOf(c: Cap): number { return c.first ? ADV_GUARD_FIRST : ADV_GUARD; }
  /** 送り待ちの印と「次へ」の札（TEXT §2.4・§TX-2.4・§TX-2.5）: 印は全文＋受付（0.5／1 枚目 1.0）から。札は印から 2.5 秒、攻撃（話しかけは跳・攻撃）を押した後は印と同時に */
  capMark(c: Cap): { waitT: number; next: string | null; why: 'wait' | 'attack' | 'jump' | null } | null {
    if (!(c.wait || c.talk) || c.gone >= 0 || !c.full) return null;
    const gd = this.guardOf(c); if (c.t - c.fullT < gd) return null;
    if (c.first && c.markAt === undefined) return null;
    const waitT = c.first ? c.t - c.markAt! : c.t - c.fullT - gd;
    const now = c.talk ? (this.talkB?.cap === c ? this.talkB.cardNow ?? null : null) : (this.scene && this.scene.id === c.scene ? this.scene.cardNow : null);
    const why = waitT >= NEXT_CARD ? (c.cardShown && now ? now : 'wait') : now;
    return { waitT, next: why ? hintText(c.talk ? 'talkCard' : 'nextCard', this.g.input) : null, why };
  }
  dropCap(c: Cap) { this.caps = this.caps.filter((x) => x !== c); }
  /** 送り待ち・話しかけの文の字送りと、送った文の薄れ（時間で消える文はキューが進める） */
  private updateCaps(dt: number) {
    for (const c of this.caps) {
      if (c.timed) continue;
      if (c.gone >= 0) { c.gone += dt; continue; }
      c.t += dt;
      if (!c.full && (c.t - c.delay) * CHAR_RATE >= c.lines.join('').length) { c.full = true; c.fullT = c.t; }
      // 1 枚目の印は「今押せば進む」時から（TEXT §TX-2.2: 全文＋1.0 秒、かつ直前の送りの押下から 0.6 秒）
      if (c.first && c.full && c.markAt === undefined && c.t - c.fullT >= ADV_GUARD_FIRST && this.quietNow()) c.markAt = c.t;
    }
    for (const c of this.caps) { // 「次へ」の札が出た（TEXT §TX-2.4: nextCardShown）
      if (c.cardShown || c.gone >= 0 || !(c.wait || c.talk)) continue;
      const m = this.capMark(c); if (m?.next) { c.cardShown = true; this.g.tele.emit('nextCardShown', { id: c.id, why: m.why }); }
    }
    for (const c of this.caps) if (c.banner && c.gone >= 0.3 && this.g.banner === c.banner.data) this.g.banner = null;
    this.caps = this.caps.filter((c) => c.gone < 0 || c.gone < (c.kind === 'voice' ? 0.4 : 0.3));
    // 話しかけた吹き出し: 話者から 3 タイル以上離れたら閉じる（TEXT §5.1）
    const b = this.talkB;
    if (b) {
      const n = this.npcs.find((q) => q.id === b.npc), p = this.g.player;
      if (!n || Math.abs(p.cx - (n.ov?.x ?? n.x)) >= 48 || Math.abs(p.feet - n.feet) >= 48) this.closeTalk();
    }
  }
  /** ロック中の送り（TEXT §2.2・§2.3。跳・↑・Enter（ok）・タップ。攻撃は送りにしない）:
   *  ① 1 字目から 0.2 秒たった後の押下で全文を出す。② 全文が出てから 0.5 秒たった後の押下で次へ（① の押下は ② に数えない） */
  private doAdvance(input: string) {
    const c = this.waitCap;
    if (!c || c.gone >= 0) return;
    if (!c.full) { if (c.t - c.delay >= ADV_FIRST) { c.full = true; c.fullT = c.t; } return; }
    if (c.t - c.fullT < this.guardOf(c)) return;
    // 1 枚目（TEXT §TX-2.2）: 直前 0.6 秒に送りの押下があれば受け付けない（窓だけ延びる）
    const quiet = this.g.tele.rt - this.advPrev;
    if (c.first && input !== 'auto' && quiet < ADV_QUIET - 1e-6) return;
    this.g.tele.emit('captionAdvance', { id: c.id, input, tFull: +c.fullT.toFixed(2), tPress: +c.t.toFixed(2), first: c.first || undefined, quiet: c.first ? +Math.min(99, quiet).toFixed(2) : undefined });
    c.gone = 0; this.waitCap = null;
    if (c.banner) this.bannerDone(c);
  }
  /** 直前 0.6 秒に送りの押下が無い（いま押せば 1 枚目も受け付ける: TEXT §TX-2.2） */
  private quietNow(): boolean { return this.g.tele.rt - this.lastAdvPress >= ADV_QUIET - 1e-6; }
  /** 毎ステップの頭（Game.step）: 送りの入力の押下の時刻を記録する（ロックの前から。TEXT §TX-2.2） */
  notePress(inp: Input) {
    this.advPrev = this.lastAdvPress;
    if (inp.pressed('jump') || inp.pressed('up') || inp.pressed('ok') || this.advance) this.lastAdvPress = this.g.tele.rt;
  }

  // ---------------------------------------------------------------- 毎ステップ（Game.step から）
  /** ロック中の入力（中断を開かず飛ばすに使う）。true なら Game.step はこのステップの通常の入力処理をしない */
  lockedInput(inp: Input): void {
    if (inp.pressed('pause')) {
      if (this.skipArm > 0) { this.skip(); return; }
      this.skipArm = 2;
    }
    // ロックの開始時に押されていた入力は、一度離すまで数えない
    for (const a of [...this.heldAtLock]) if (!inp.held(a as 'jump')) this.heldAtLock.delete(a);
    const src = (['jump', 'up', 'ok'] as const).find((a) => inp.pressed(a) && !this.heldAtLock.has(a));
    if (src || this.advance) this.doAdvance(src ?? 'tap');
    this.advance = false;
    // 攻撃は送りにしない（§2.2）が、送り待ちの文の札をその場で出す（TEXT §TX-2.4。Enter は ok なので除く）
    const sc = this.scene;
    if (sc && this.waitCap && this.waitCap.scene === sc.id && inp.pressed('attack') && !inp.pressed('ok') && !sc.cardNow) sc.cardNow = 'attack';
    inp.consume('pause'); inp.consume('map');
  }
  update(dt: number) {
    const g = this.g;
    if (this.skipArm > 0) this.skipArm = Math.max(0, this.skipArm - dt);
    // 話しかけた吹き出しが出ている間に跳・攻撃・Enter を押した（ツムギは跳ぶ・斬る）: 札をその場で、その会話の残りは印と同時に（TEXT §TX-2.5）
    if (this.talkB && !this.locked && !this.talkB.cardNow) { const inp = g.input; const w = inp.pressed('jump') ? 'jump' : inp.pressed('attack') || inp.pressed('ok') ? 'attack' : null; if (w) this.talkB.cardNow = w; }
    if (this.postUnlockT > 0) { this.postUnlockT -= dt; g.input.consume('jump'); g.input.consume('attack'); }
    if (this.objHiT > 0) this.objHiT = Math.max(0, this.objHiT - dt);
    this.guideT += dt;
    if (this.tugU >= 0) { this.tugU += dt / 0.3; if (this.tugU >= 1) this.tugU = -1; }
    if (this.coreTugOn() && !this.locked && g.mode === 'play') { this.tugT += dt; if (this.tugT >= 25) { this.tugT = 0; this.tugU = 0; } } else this.tugT = Math.min(this.tugT, 20);
    // 起点（1 フレームに 1 本まで。ボス戦・死亡・フェード中は見ない）
    // 報酬が無い撃破の三段（TEXT §TX-2.1）: 撃破から 1.0 秒、まだボス部屋にいれば（ボットは次のフレームで）
    const pp = this.pendingPost;
    if (pp && !pp.reward && g.mode === 'play') { pp.t += dt; if (pp.t >= (this.auto ? 0 : POST_NOREWARD) && !this.scene && g.room?.def.id === pp.room && g.fadeT <= 0.1) this.postNow(pp); }
    if (!this.scene && g.mode === 'play' && !g.bossActive && g.fadeT <= 0.1 && g.freezeT <= 0) this.triggers();
    const sc = this.scene;
    if (sc) {
      sc.t += dt; if (sc.locked) sc.lockT += dt;
      // 送り待ち（字送りの間を含む。記憶・里の小窓が開く 0.4 秒は演出の尺）: TEXT §9.1
      const w = this.waitCap;
      if (sc.runner.blocked) { sc.runner.blockT += dt; if (w && w.t >= w.delay) sc.waitT += dt; }
      // テスト用の自動送り（__mv.op.autoAdvance）
      if (this.autoAdv !== null && w && w.full && w.t - w.fullT >= this.guardOf(w) + this.autoAdv) this.doAdvance('auto');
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
      const uw = n.ov?.uw; if (uw && n.ov) { uw.t += dt; const k = Math.min(1, uw.t / uw.dur); n.ov.u = uw.a + (uw.b - uw.a) * k; if (k >= 1) n.ov.uw = undefined; }
      const x = n.ov?.x ?? n.x; n.facing = n.ov?.facing ?? (g.player.cx < x ? -1 : 1);
    }
    // A1_03 頂上の近い芯（op.view の後は立ち位置で 0.6 秒のクロスフェード）
    const nt = g.room?.def.id === 'A1_03' && this.has('op.view') && this.onTop() ? 1 : 0;
    this.near += Math.sign(nt - this.near) * Math.min(Math.abs(nt - this.near), dt / 0.6);
    this.updateCaps(dt);
    if (!this.locked) this.syncObjective();
    // 世界の段（SW6）: 表示上の k が変わった時
    const k = this.shown().knots;
    if (k !== this.lastK) { this.lastK = k; g.tele.emit('worldStage', { k, stage: this.stage() }); }
    if (this.guideVisible() && !this.once('guide:' + g.room.def.id)) g.tele.emit('guideShown', { room: g.room.def.id });
  }
  private followCam() { const p = this.g.player; return this.clampCam(p.cx - VIEW_W / 2, p.cy - VIEW_H / 2 - 16); }

  // ---------------------------------------------------------------- エンディングの 3 枚（STORY §8。OPENING §5.5 の一段を置き換える）
  beginEnding(): boolean {
    if (this.auto) return false;
    const first = !this.seen('end');
    const sheets = ENDING_SHEETS.map((e) => e.dur[first ? 0 : 1]);
    const inp = this.g.input;
    this.endingPre = { t: 0, dur: sheets.reduce((a, b) => a + b, 0), sheet: 0, st: 0, sheets, first, sub: 0, ct: -(first ? 0.45 : 0.2), full: false, fullT: 0, waitT: 0, markAt: -1,
      held: new Set((['jump', 'up', 'ok'] as const).filter((a) => inp.held(a))), cardNow: null, cardShown: false };
    this.skipArm = 0;
    this.markSeen('end');
    this.g.tele.emit('cutsceneStart', { id: 'end', first, room: this.g.room?.def.id ?? null });
    this.beat(ENDING_SHEETS[0].id, 'ending');
    this.logAdd({ id: 'end1', kind: 'narr' });
    if (!first) this.logSeen(['end1v'], 'voice');
    return true;
  }
  /** エンディングのいまの文が 1 枚目の規則か（TEXT §TX-2.2・§TX-2.6: B8 を斬った直後に始まる一枚目の本文） */
  private endFirst(): boolean { const e = this.endingPre; return !!e && e.sheet === 0 && e.sub === 0; }
  /** いまの枚の文（main の描画用。TEXT §2.6）: chars は本文の出した字数、voice は end1v（一枚目の 2 つ目の送りの後）、
   *  wait は送り待ちの印（全文＋0.5 秒、一枚目の本文は 1.0 秒から。値は印が出てからの秒）、next は「次へ」の札（印から 2.5 秒。攻撃の後は印と同時: TX-2.4）、
   *  skip は中断 1 回目の札「もう一度 {pause} で飛ばす」の進み（0..1。null は出さない: TX-2.6） */
  endingLines(): { lines: string[]; voice: string[] | null; id: string; chars: number; vchars: number; wait: number; next: string | null; skip: number | null; skipText: string; skipTag: boolean } | null {
    const e = this.endingPre; if (!e) return null;
    const id = ENDING_SHEETS[e.sheet].id, n = Math.max(0, Math.floor(e.ct * CHAR_RATE));
    const voice = id === 'end1' && e.sub >= 1 ? LINES.end1v.map((l) => fillKeys(l, this.g.input)) : null;
    const gd = this.endFirst() ? ADV_GUARD_FIRST : ADV_GUARD;
    const wait = !e.full || e.ct - e.fullT < gd ? -1 : this.endFirst() ? (e.markAt >= 0 ? e.ct - e.markAt : -1) : e.ct - e.fullT - gd;
    return { id, lines: LINES[id] ?? [], voice, chars: e.sub >= 1 ? Infinity : e.full ? Infinity : n, vchars: e.sub >= 1 ? (e.full ? Infinity : n) : 0, wait,
      next: wait >= 0 && (wait >= NEXT_CARD || e.cardNow) ? hintText('nextCard', this.g.input) : null,
      skip: this.skipArm > 0 ? 1 - this.skipArm / 2 : null, skipText: hintText('skipAgain', this.g.input), skipTag: this.g.input.source === 'touch' };
  }
  /** タッチの「飛ばす ▸▸」の札をエンディングでタップした（TEXT §TX-2.6: ロック中と同じく 1 タップで飛ばす） */
  skipEnding(inp: Input): boolean { return this.endingPre ? this.endEnding(inp, true) : true; }
  /** エンディングを進める（TEXT §2.6・§TX-2.6）。3 枚とも送り待ち: 跳・↑・Enter（ok）・タップで ①/②。中断（Esc・P・Start）は 1 回目で札、2 秒以内の 2 回目で飛ばす。終わったら（飛ばしたら）true */
  stepEnding(dt: number, inp: Input): boolean {
    const e = this.endingPre; if (!e) return true;
    e.t += dt; e.st = Math.min(e.st + dt, Math.max(e.st, e.sheets[e.sheet])); e.ct += dt;
    if (this.skipArm > 0) this.skipArm = Math.max(0, this.skipArm - dt);
    const el = this.endingLines()!, n = (e.sub >= 1 ? el.voice ?? [] : el.lines).join('').length;
    if (!e.full && e.ct * CHAR_RATE >= n) { e.full = true; e.fullT = e.ct; }
    if (e.full) e.waitT += dt;
    if (this.endFirst() && e.full && e.markAt < 0 && e.ct - e.fullT >= ADV_GUARD_FIRST && this.quietNow()) e.markAt = e.ct; // TX-2.2 の印
    if (inp.pressed('pause')) { if (this.skipArm > 0) return this.endEnding(inp, true); this.skipArm = 2; inp.consume('pause'); }
    // 攻撃は送りにしない。札をその場で（残りの枚は印と同時に: TX-2.4）
    if (inp.pressed('attack') && !inp.pressed('ok') && !e.cardNow) e.cardNow = 'attack';
    const elNow = this.endingLines()!;
    if (elNow.next && !e.cardShown) { e.cardShown = true; this.g.tele.emit('nextCardShown', { id: e.sub >= 1 ? 'end1v' : el.id, why: elNow.wait >= NEXT_CARD ? 'wait' : e.cardNow ?? 'wait' }); }
    // ロック開始（エンディングの始まり）に押されていた入力は、一度離すまで数えない（TX-2.2）
    for (const a of [...e.held]) if (!inp.held(a)) e.held.delete(a);
    const press = (['jump', 'up', 'ok'] as const).find((a) => inp.pressed(a) && !e.held.has(a)) ?? (this.advance ? 'tap' : null);
    this.advance = false;
    let go = !!press;
    const first = this.endFirst(), gd = first ? ADV_GUARD_FIRST : ADV_GUARD;
    if (!go && this.autoAdv !== null && e.full && e.ct - e.fullT >= gd + this.autoAdv) go = true;
    if (!go) return false;
    if (!e.full) { if (e.ct >= ADV_FIRST) { e.full = true; e.fullT = e.ct; } return false; }
    if (e.ct - e.fullT < gd) return false;
    const quiet = this.g.tele.rt - this.advPrev;
    if (first && press && quiet < ADV_QUIET - 1e-6) return false;
    this.g.tele.emit('captionAdvance', { id: e.sub >= 1 ? 'end1v' : el.id, input: press ?? 'auto', tFull: +e.fullT.toFixed(2), tPress: +e.ct.toFixed(2), first: first || undefined, quiet: first ? +Math.min(99, quiet).toFixed(2) : undefined });
    inp.clearAll();
    e.cardShown = false;
    if (el.id === 'end1' && e.sub === 0 && e.first) { e.sub = 1; e.ct = 0; e.full = false; e.fullT = 0; e.markAt = -1; this.logAdd({ id: 'end1v', kind: 'voice' }); return false; }
    if (e.sheet < e.sheets.length - 1) {
      e.sheet++; e.st = 0; e.sub = 0; e.ct = -(e.first ? 0.45 : 0.2); e.full = false; e.fullT = 0; e.markAt = -1;
      this.beat(ENDING_SHEETS[e.sheet].id, 'ending'); this.logAdd({ id: ENDING_SHEETS[e.sheet].id, kind: 'narr' });
      return false;
    }
    return this.endEnding(inp, false);
  }
  private endEnding(inp: Input, skipped: boolean): boolean {
    const e = this.endingPre!;
    if (skipped) { // まだ出ていない枚の文と、初回でまだ足していない end1v を帳へ「（飛ばした）」（TX-2.6）
      if (e.first && e.sheet === 0 && e.sub === 0) this.logAdd({ id: 'end1v', kind: 'voice', mark: 'skip' });
      for (let i = e.sheet + 1; i < ENDING_SHEETS.length; i++) this.logAdd({ id: ENDING_SHEETS[i].id, kind: 'narr', mark: 'skip' });
    }
    this.g.tele.emit('cutsceneEnd', { id: 'end', skipped, dur: Math.round(e.t * 100) / 100, wait: Math.round(e.waitT * 100) / 100, sheet: e.sheet });
    this.endingPre = null; this.skipArm = 0; inp.clearAll(); return true;
  }

  // ---------------------------------------------------------------- 詞書の帳（TEXT §7）
  /** 帳に入れる（新しい順。同じ id が既にあれば先頭へ移す。80 件まで） */
  logAdd(e: { id: string; kind: string; who?: string; mark?: 'skip' | 'seen' | 'left'; pic?: number | 'sato4' }) {
    if (this.auto && this.scene?.auto) return;
    const log = this.g.st.log;
    const i = log.findIndex((x) => x.id === e.id); if (i >= 0) log.splice(i, 1);
    const ent: LogEntry = { id: e.id, kind: e.kind, k: this.g.knotCount() };
    if (e.who) ent.who = e.who; if (e.mark) ent.mark = e.mark; if (e.pic !== undefined) ent.pic = e.pic;
    log.unshift(ent);
    if (log.length > LOG_MAX) log.length = LOG_MAX;
  }
  /** 2 回目以降の周回で省いた文（印「前に見た」） */
  logSeen(ids: string[], kind: string, pic?: number, who?: string) {
    for (const id of ids) this.logAdd({ id, kind, mark: 'seen', pic, who: who ? SPEAKER[who] : undefined });
  }
  /** 帳の文（今の表記で埋める）: 取得は名＋説明、手ほどきは短冊の文、撃破は「結び目「X」を縫い留めた」 */
  logText(e: LogEntry): string[] {
    const inp = this.g.input;
    if (e.id.startsWith('item:')) { const id = e.id.slice(5), it = ITEM_BY_ID[id]; return [it?.name ?? id, itemDesc(id, inp)]; }
    if (e.id.startsWith('lesson:')) return [this.g.lessonText(e.id.slice(7))];
    if (e.id.startsWith('kill:')) { const b = BOSSES[e.id.slice(5)]?.name ?? e.id.slice(5); return [`結び目「${b}」を縫い留めた`]; }
    const l = e.id === 'voiceB1' ? [VOICE.B1] : e.id.startsWith('voice') && VOICE_K[+e.id.slice(5)] ? VOICE_K[+e.id.slice(5)] : LINES[e.id];
    return (l ?? [e.id]).map((x) => fillKeys(x, inp));
  }

  // ---------------------------------------------------------------- 描画に渡す（OpView）
  private guideVisible(): boolean {
    const g = this.g, id = g.room?.def.id ?? '';
    if (this.sv.guide && this.sv.guide.on !== undefined) return this.sv.guide.on > 0;
    return this.has('op.tear') && !this.shown().b1 && g.room?.def.area === 'A1' && !!GUIDE_DIR[id];
  }
  private guideTarget(): { x: number; y: number } {
    const g = this.g, p = g.player, r = g.room, id = r.def.id, d = GUIDE_DIR[id] ?? 'R';
    if (this.sv.guide?.dir) return { x: p.cx + 400, y: p.feet - 260 }; // 芯の方角（東・高く）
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
    const stage = this.riftStage(), k = this.shown().knots, turned = ph === 'after' && k >= 4 && stage < 5; // 転（STORY §4.1: k≥4 で里の要が再び引かれる）
    if (a1 && (stage > 0 || sv.rift)) v.rift = { stage: (stage || 1) as RiftStage, open: sv.rift?.open ?? 1, near: Math.max(this.near, sv.rift?.near ?? 0), shadow: sv.rift?.shadow ?? 0, pull: sv.rift?.pull ?? (turned ? 0.3 : 0), village: sv.rift?.village };
    if (id === 'A1_02') v.kaname = { x: KANAME_X, yFloor: FLOOR_02, state: sv.kaname ?? (ph === 'pre' ? 'tied' : ph === 'chase' ? 'bare' : 'restored'), u: 0 };
    if (a1) {
      const fp = sv.folkPull ?? (ph === 'chase' || turned ? 'pulled' : ph === 'after' ? 'limp' : undefined);
      if (fp) v.folkPull = fp;
      if (id === 'A1_04') { const f = sv.fallen ?? (this.has('op.plaza') && ph === 'chase' ? 1 : 0); if (f > 0) v.fallen = f >= 1 ? true : (f as unknown as boolean); }
    }
    if (sv.omen) { v.omen = sv.omen; if (id === 'A1_01') v.omenRoom = { x0: 9 * TILE, x1: 18 * TILE, yCeil: 8 * TILE, yFloor: 15 * TILE }; }
    // NPC と「↑」の印
    const tg = this.locked || this.talkB ? null : g.upTarget(), mark = this.talkMark(); // 頭上の印は ↑ が実際に働く相手だけ（TEXT §5.2）
    const npcs: NpcView[] = [], near = tg?.npc ? { n: tg.npc } : null;
    for (const n of this.visibleNpcs()) {
      const x = n.ov?.x ?? n.x, moving = !!n.ov?.mv, talking = this.caps.some((c) => c.kind === 'say' && c.who === n.id && !c.full && c.gone < 0);
      let pose = n.flinchT > 0 ? 'flinch' : moving ? (n.who === 'yori' ? 'hurry' : 'idle') : n.ov?.pose ?? (talking ? 'talk' : this.actOf(n, ph));
      if (n.who === 'crowd' && sv.crowd) pose = sv.crowd;
      const nv: NpcView = { who: n.who as NpcView['who'], x: n.who === 'crowd' ? x - 8 : x, yFeet: n.feet, pose, u: n.flinchT > 0 ? 1 - n.flinchT / 0.25 : n.ov?.u ?? 0, facing: n.facing, n: n.n, seed: n.x, mark: near?.n === n && g.mode === 'play' ? mark : undefined };
      if (n.area && n.area !== 'A1') nv.area = n.area; // ST-1 §12.0-6: エリアの版
      if (pose === 'tie') nv.tieTo = { x: g.player.cx - g.player.facing, y: g.player.feet - 25 };
      npcs.push(nv);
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
    this.taleView(v, k, ph);
    // 導きの糸
    if (this.guideVisible()) {
      const t = this.guideTarget(), pulse = (this.guideT % 4) < 0.15 ? 1 : 0;
      v.guide = { tx: t.x, ty: t.y, tension: Math.max(sv.guide?.tension ?? 0, pulse), rewind: sv.guide?.rewind ?? 0 };
    }
    if (sv.tsumugi) v.tsumugi = { nod: sv.tsumugi.nod, tug: sv.tsumugi.tug, raise: !!sv.tsumugi.raise };
    // 画面座標（HUD）
    if (this.shownObj && g.mode !== 'map') v.objective = { text: this.shownObj.text, icon: this.shownObj.icon, hi: this.objHiT / 3 };
    const caps = this.caps.filter((c) => c.kind !== 'banner').map((c) => this.capView(c)); // 取得帯は HUD の取得帯で描く
    if (caps.length) v.captions = caps;
    if (this.locked && g.input.source === 'touch') v.skipTag = true;
    if (this.skipArm > 0 && this.locked) { v.skipHint = 1 - this.skipArm / 2; v.skipText = hintText('skipAgain', g.input); }
    // キーボード・パッドの飛ばし方の札（§14-3）: ロックの間ずっと右下に α0.6（「もう一度で飛ばす」と同じ位置・描き方。skipHint 0.4 = α0.6）
    else if (this.locked && g.input.source !== 'touch') { v.skipHint = 0.4; v.skipText = hintText('skipCard', g.input); }
    return Object.keys(v).length ? v : null;
  }
  private coreTugOn(): boolean { const a = this.g.room?.def.area; return (a === 'A6' || a === 'A7' || a === 'A8') && this.shown().knots >= 5 && !this.g.st.bosses.has('B8'); }
  /** 物語の段（ART_BIBLE §12.1）の絵: 空・芯・要の pulled・deco・抜け殻・ほどける住人・名札・手・帰りの糸・芯へ引かれる糸 */
  private taleView(v: OpView, k: number, ph: Phase) {
    const g = this.g, id = g.room.def.id, area = g.room.def.area, sv = this.sv, b8 = g.st.bosses.has('B8') && !this.hold;
    if (area === 'A1' && !b8 && this.has('op.tear')) {
      const sk = skyOf(k); if (sk) v.sky = sk;
      const co = coreOf(k); if (co.scale > 1 || co.quiver) v.core = co;
    }
    if (id === 'A1_02' && ph === 'after' && k >= 4 && !b8 && !sv.kaname && v.kaname) { v.kaname.state = 'pulled'; v.kanamePull = Math.min(7, k); }
    const deco: NonNullable<OpView['deco']> = [], tale: TaleActor[] = [];
    if (id === 'A1_04' && k >= 4 && !b8) deco.push({ k: 'yoriStaff', x: 2, y: 14 }); // ヨリが立っていた所に杖（§12.3）
    if (id === 'A1_09' && k >= 5 && !b8) deco.push({ k: 'lamp', x: 15, y: 14 });   // 避難者の灯
    if (id === 'A2_14' && k >= 4 && !b8) deco.push({ k: 'husk', x: 37, y: 14, shape: 'lie', area: 'A2' } as NonNullable<OpView['deco']>[number]);
    if (id === 'A7_08' && k >= 7 && !b8) deco.push({ k: 'husk', x: 20, y: 14, shape: 'frozen', area: 'A7' } as NonNullable<OpView['deco']>[number]);
    if (id === 'A5_19') deco.push({ k: 'seats', x: 3, y: 14, n: 6 });               // 色影の舞台の空席
    if (id === 'A2_02') {
      const n = this.npcs.find((q) => q.id === 'suimon'), x = n ? n.x : SUIMON_X * TILE + 8, feet = n ? n.feet : 15 * TILE;
      if (sv.unravel !== undefined) tale.push({ who: 'unravel', kind: 'suimonban', area: 'A2', x, yFeet: feet, u: sv.unravel, facing: -1 });
      else if (this.has('st.a2')) {
        tale.push({ who: 'husk', x, yFeet: feet, shape: 'reach', area: 'A2', facing: -1, seed: HUSK_SEED });
        if (g.st.bosses.has('B2')) deco.push({ k: 'offering', x: SUIMON_X + 1.2, y: 14, area: 'A2' } as NonNullable<OpView['deco']>[number]);
      }
    }
    if (id === 'A3_03') {
      const base = 9 - (k >= 4 ? 2 : 0), gone = this.has('st.a3') || sv.tag !== undefined, n = base - (gone ? 1 : 0);
      deco.push({ k: 'nameCloth', x: CLOTH.x, y: CLOTH.y, n });
      if (sv.tag !== undefined) { const t = this.tagAt ? this.tagAt(CLOTH.x * TILE, CLOTH.y * TILE, base) : { x: CLOTH.x * TILE + 8, y: CLOTH.y * TILE + 6 }; tale.push({ who: 'tag', x: t.x, y: t.y, u: sv.tag }); }
    }
    if (sv.hand && (sv.hand.open ?? 0) > 0) { // ほどく者の手（窓の外の層。手は画面座標、取られた糸の先はワールド）
      const hx = VIEW_W - 150, hy = 64;
      tale.push({ who: 'hand', x: hx, y: hy, open: sv.hand.open ?? 0, grip: sv.hand.grip ?? 0, tx: g.cam.x + hx, ty: g.cam.y + hy });
    }
    if ((area === 'A7' || area === 'A8') && this.has('st.y7') && !b8) v.ret = { tension: 0 }; // 帰りの糸（A7_13 以降）
    if (this.tugU >= 0 && this.tugU < 1) v.coreTug = { u: this.tugU, dir: -0.6 };
    if (deco.length) v.deco = deco;
    if (tale.length) v.tale = tale;
  }
  private actOf(n: NpcRT, ph: Phase): string { if (n.actIf && this.has(n.actIf[0])) return n.actIf[1]; return typeof n.act === 'string' ? n.act : n.act[ph] ?? n.act.chase ?? 'idle'; }
  capView(c: Cap): CaptionView {
    const g = this.g, inp = g.input;
    const lines = c.lines; // 出した時に今の表記で埋めた（DESIGN §3.1.4・TEXT §1）
    const it = c.timed;
    const out = c.gone >= 0 ? c.gone / (c.kind === 'voice' ? 0.4 : 0.3) : it && it.full && it.t > it.hold ? (it.t - it.hold) / (c.kind === 'voice' ? 0.4 : 0.3) : 0;
    const cv: CaptionView = { kind: c.kind as CaptionView['kind'], lines, chars: c.full ? Infinity : Math.max(0, Math.floor((c.t - c.delay) * CHAR_RATE)), inT: c.t, outK: Math.min(1, out) };
    if (c.emblem) cv.emblem = c.emblem; if (c.mem) cv.memory = c.mem; if (c.pic) cv.scene = c.pic; if (c.vs && c.vs > 1) cv.voiceStage = c.vs;
    if (c.picMem) cv.picMem = c.picMem;
    if (c.kind === 'say') {
      const n = this.npcs.find((q) => q.id === c.who);
      cv.speaker = SPEAKER[n?.who ?? c.who ?? ''] ?? undefined;
      if (n?.name) cv.speaker = n.name;
      if (n) cv.anchor = { x: (n.ov?.x ?? n.x) - g.cam.x, y: n.feet - headTop(n.who) - g.cam.y };
    }
    // 送り待ちの印（TEXT §2.4・§TX-2.2）: 全文＋0.5 秒（1 枚目は 1.0 秒）から（送り待ち・話しかけた吹き出し）。印から 2.5 秒（攻撃の後は印と同時）で「次へ」の札
    const m = this.capMark(c);
    if (m) { cv.wait = true; cv.waitT = m.waitT; if (m.next) cv.next = m.next; }
    void inp;
    return cv;
  }
  /** 話しかけた吹き出しの画面の矩形（タッチの送り用。描画側の captionRect で作る: main から渡す） */
  talkCapView(): CaptionView | null { const b = this.talkB; return b ? this.capView(b.cap) : null; }
  /** テスト・プレイテスター用の状態（__mv.op.state） */
  state(): OpState {
    const q = this.g.textQ;
    return { scene: this.scene?.id ?? null, locked: this.locked, t: Math.round((this.scene?.t ?? 0) * 100) / 100, auto: this.auto, flags: [...this.flags], seen: [...this.seenSet],
      objective: this.shownObj?.text ?? null, captions: this.caps.filter((c) => c.gone < 0 && c.kind !== 'banner').map((c) => ({ id: c.id, kind: c.kind, lines: c.lines })),
      npcs: this.visibleNpcs().map((n) => ({ id: n.id, who: n.who, x: Math.round(n.ov?.x ?? n.x) })), rift: this.riftStage(),
      endingPre: this.endingPre && { t: this.endingPre.t, dur: this.endingPre.dur, sheet: this.endingPre.sheet, sheetT: this.endingPre.st, sheets: [...this.endingPre.sheets] }, skipArmed: this.skipArm > 0,
      k: this.shown().knots, stage: this.stage(), queued: q.q.map((x) => x.key),
      waiting: !!this.scene?.runner.blocked || (!!this.endingPre), waitT: Math.round((this.scene?.runner.blocked ? this.scene.runner.blockT : 0) * 100) / 100,
      talk: this.talkB ? this.talkB.cap.id : null };
  }
}
export function roomHasNpc(id: string): boolean { return !!ROOMS[id]?.entities.some((e) => e.kind === 'npc'); }
