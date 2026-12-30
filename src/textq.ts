// 操作中に時間で消える文の 1 本のキュー（TEXT.md TX-1 §3）: 取得帯・ボス名・反応のトースト・B8 の段階の声・住人の入室の一言。
// 画面に出すのは常に 1 本だけ。全文表示から H = max(既定, 0.8 + 字数 ÷ 3) 秒で薄れ始める（薄れは H に含めない）。
// 優先（1 取得帯 > 2 ボス名 > 3 トースト > 4 B8 の声 > 5 入室の一言）、1〜3 は割り込む（出ていた文は中断してキューの先頭へ。
// 再開時は全文で出し H を数え直す）。同じ文は積まない。時計は「プレイ中・ロックなし・フェード中でない」間だけ進む（呼ぶ側が決める）
export type TKind = 'banner' | 'boss' | 'toast' | 'voice' | 'auto';
export const T_PRIO: Record<TKind, number> = { banner: 1, boss: 2, toast: 3, voice: 4, auto: 5 };
export const T_FADE: Record<TKind, number> = { banner: 0.3, boss: 0.3, toast: 0.3, voice: 0.4, auto: 0.3 };
/** 字数 n（空白・改行を除く全字）。sayDur と同じ数え方 */
export const charCount = (s: string) => s.replace(/\s/g, '').length;
/** 時間で消える文の表示時間 H = max(既定, 0.8 + n ÷ 3)。0.1 秒単位で切り上げ */
export function holdDur(n: number, def: number): number { return Math.max(def, Math.ceil((0.8 + n / 3) * 10 - 1e-9) / 10); }

export interface TItem {
  kind: TKind;
  /** 同じ文を積まないための鍵 */
  key: string;
  /** 既定の秒（今の値） */
  def: number;
  /** 表示時間 H（出した時の字数で決める） */
  hold: number;
  /** 全文表示からの秒（字送り中は 0） */
  t: number;
  /** 中断から再開した（全文で出す） */
  resumed?: boolean;
  /** 出した時の字数（今の表記で埋めた後） */
  count(): number;
  /** 字送りの途中なら dt 進めて、全文が出ていれば true（字送りしない種は無し） */
  type?(dt: number, resumed: boolean): boolean;
  onShow(it: TItem): void;
  /** why: end 薄れ終えた / suspend 中断 / drop 捨てた（部屋を出た・死亡） */
  onHide(it: TItem, why: 'end' | 'suspend' | 'drop'): void;
  /** 一度も出ずに捨てられた */
  onDrop?(it: TItem): void;
  /** 部屋を出ても持ち越すか（住人の一言は捨てる） */
  carry: boolean;
  /** 字送りが終わったか（type の結果） */
  full?: boolean;
  shown?: boolean;
}

export class TextQueue {
  cur: TItem | null = null;
  q: TItem[] = [];
  /** 中断のテレメトリ（captionSuspend） */
  onSuspend: ((it: TItem) => void) | null = null;
  constructor(private canShow: (it: TItem) => boolean) {}

  has(key: string) { return this.cur?.key === key || this.q.some((x) => x.key === key); }
  push(it: TItem) {
    if (this.has(it.key)) return;
    it.t = 0; it.full = !it.type;
    const c = this.cur;
    if (c && T_PRIO[it.kind] <= 3 && T_PRIO[it.kind] < T_PRIO[c.kind] && this.canShow(it)) { this.suspend(); this.show(it); return; }
    this.insert(it, false);
    this.pump();
  }
  /** 優先順に差し込む（front: 同じ順位の先頭へ＝中断した文） */
  private insert(it: TItem, front: boolean) {
    const p = T_PRIO[it.kind];
    let i = front ? this.q.findIndex((x) => T_PRIO[x.kind] >= p) : this.q.findIndex((x) => T_PRIO[x.kind] > p);
    if (i < 0) i = this.q.length;
    this.q.splice(i, 0, it);
  }
  private show(it: TItem) {
    this.cur = it; it.shown = true;
    if (it.resumed) { it.full = true; it.t = 0; }
    it.hold = holdDur(it.count(), it.def);
    it.onShow(it);
    it.hold = holdDur(it.count(), it.def); // 出した時の表記で数え直す（onShow で文を埋める種のため）
  }
  /** 出ている文を中断してキューへ戻す（ロック開始・割り込み・話しかけ） */
  suspend(filter?: (it: TItem) => boolean) {
    const c = this.cur; if (!c || (filter && !filter(c))) return;
    this.cur = null; c.resumed = true; c.t = 0;
    c.onHide(c, 'suspend');
    if (this.onSuspend) this.onSuspend(c);
    this.insert(c, true);
  }
  /** 出せるなら次の 1 本を出す */
  pump(filter?: (it: TItem) => boolean) {
    if (this.cur) return;
    const i = this.q.findIndex((x) => this.canShow(x) && (!filter || filter(x)));
    if (i < 0) return;
    const [it] = this.q.splice(i, 1);
    this.show(it);
  }
  /** 時計を進める（呼ぶ側が「進めてよい」時だけ呼ぶ） */
  tick(dt: number) {
    const c = this.cur; if (!c) return;
    if (!c.full) { c.full = c.type ? c.type(dt, !!c.resumed) : true; if (!c.full) return; c.t = 0; return; }
    c.t += dt;
    if (c.t >= c.hold + T_FADE[c.kind]) { this.cur = null; c.onHide(c, 'end'); }
  }
  /** 部屋を出た: 持ち越さない文（住人の一言）を捨てる */
  leaveRoom() {
    if (this.cur && !this.cur.carry) { const c = this.cur; this.cur = null; c.onHide(c, 'drop'); }
    const drop = this.q.filter((x) => !x.carry); this.q = this.q.filter((x) => x.carry);
    for (const d of drop) { if (d.shown) d.onHide(d, 'drop'); else if (d.onDrop) d.onDrop(d); }
  }
  /** 死亡・はじめから: 全部捨てる */
  clear() {
    const all = [...(this.cur ? [this.cur] : []), ...this.q]; this.cur = null; this.q = [];
    for (const d of all) { if (d.shown) d.onHide(d, 'drop'); else if (d.onDrop) d.onDrop(d); }
  }
  /** 鍵で取り除く（出ていても） */
  remove(key: string) {
    if (this.cur?.key === key) { const c = this.cur; this.cur = null; c.onHide(c, 'drop'); }
    this.q = this.q.filter((x) => x.key !== key);
  }
}
