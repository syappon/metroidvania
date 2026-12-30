// 導入演出の詞書（ART_BIBLE §11.7）: a 語り・b 台詞の短冊・c ほどく者の声、送り待ちの印、「↑」の印、飛ばすの札・案内
// 画面座標。帯と文字は文言ごとに 1 回だけ焼き、字を出す表示（25 字/秒）は焼いた文字を行ごとのクリップ幅で見せる
import { VIEW_H, VIEW_W } from '../constants';
import { Baked, P, bake, fontM, hashStr, opBake, put, putPart, rgba, rng, scaleOf, textM } from './core';
import { kotobaBand, paperBand } from './ui';
import { GuardWho, MEM_H, MEM_W, MemK, SceneId, bakeMemory, bakeSato4, drawGuardEmblem, drawMemory, drawScene } from './tale';

// ST-1 §12.6: guard＝d 守り手の声（金泥の字＋墨の縁、左に白描の印、消えるとき縦の帯に分かれて昇る）、memory＝e 結び目の記憶（小窓＋語り 2 行）
export type CaptionKind = 'narr' | 'say' | 'voice' | 'guard' | 'memory';
export interface CaptionView {
  kind: CaptionKind; lines: string[];        // 1 回 2 行まで（OPENING §5.1）
  chars: number;                             // 出し終えた字数（行をまたいで数える。Infinity で全部）
  inT: number; outK: number;                 // 出てからの秒 / 消えていく進み 0..1
  speaker?: string;                          // say の話者名（小札）
  anchor?: { x: number; y: number };         // say: 話者の頭頂の画面座標（画面外でもそのまま渡す。描画側で端に寄せる）
  wait?: boolean;                            // 送り待ちの印 ▼ を出す（TEXT §2.4: 全文＋0.5 秒から。送り待ち・話しかけた吹き出し）
  waitT?: number;                            // 印が出てからの秒（1 秒周期の上下）
  next?: string;                             // 「次へ」の札（印から 2.5 秒。α0.7・明朝 8px）
  picMem?: MemK;                             // 2 回目以降: 記憶の文を出さず、この帯（守り手・声）の左に記憶の小窓の絵だけ（TEXT §8）
  // ---- 物語（ST-1 §12.6）。無ければ変更前と同じ
  emblem?: GuardWho;                         // guard: 左の印（B2〜B7、エンディング一の終わりは 'loom'）
  memory?: MemK;                             // memory: 何個目の結び目の記憶か（小窓の絵と料紙）。lines が空なら絵だけ（2 回目以降の周回）
  voiceStage?: 1 | 2 | 3 | 4;                // voice: ほどく者の声の段（k1〜2: 1 / k3〜4: 2 / k5〜6: 3 / k7・B8: 4）。省略は 1（既存の絵）
  // ---- ST-2（STORY §15.3）。あれば kind によらず、語り a の帯の左に 120×48 の小窓（記憶 e と同じ枠・同じ繰り開き 0.4 秒）を付けてその絵を描く。
  //      lines が空なら小窓だけ。無ければ変更前と同じ
  scene?: SceneId;                           // 'sato4': 里の小窓（夕の広場・ヨリの杖だけ・東へ引かれる干し布・おびえる群衆・要から芯への紅の細糸）
}
type Rect = { x: number; y: number; w: number; h: number; btn?: boolean; lay?: 'v' | 'h' };
const KURO = '#0c070c';
const SIZE: Record<CaptionKind, number> = { narr: 11, say: 10.5, voice: 11, guard: 11, memory: 11 };

let probe: CanvasRenderingContext2D | null = null;
const P0 = () => (probe ??= bake(1, 1, 1).x);
/** 行ごとの字の右端の位置（文言ごとに 1 回だけ測る） */
const metricCache = new Map<string, number[][]>();
function metrics(kind: CaptionKind, lines: string[]): number[][] {
  const k = kind + '|' + lines.join('\n'); let m = metricCache.get(k);
  if (!m) {
    const x = P0(); x.font = fontM(SIZE[kind]);
    m = lines.map((ln) => { const o: number[] = []; let s = ''; for (const ch of ln) { s += ch; o.push(x.measureText(s).width); } return o; });
    metricCache.set(k, m); if (metricCache.size > 60) metricCache.delete(metricCache.keys().next().value as string);
  }
  return m;
}
function textW(kind: CaptionKind, lines: string[]): number { return Math.max(0, ...metrics(kind, lines).map((r) => r[r.length - 1] ?? 0)); }
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** 帯の矩形（画面座標）。avoid は HUD の短冊・色紙形・タッチのボタンなど重ねてはいけない矩形 */
export function captionRect(v: CaptionView, avoid: Rect[]): Rect {
  const n = Math.max(1, Math.min(2, v.lines.length)), tw = textW(v.kind, v.lines.slice(0, 2));
  if (v.kind === 'say') {
    const w = Math.min(200, Math.ceil(tw + 20)), h = n === 2 ? 32 : 20;
    const ax = v.anchor?.x ?? VIEW_W / 2, ay = v.anchor?.y ?? VIEW_H / 2;
    let x = Math.round(ax - w / 2), y = Math.round(ay - 6 - h);
    x = Math.max(8, Math.min(VIEW_W - 8 - w, x)); y = Math.max(8 + 7, Math.min(VIEW_H - 8 - h, y)); // 画面外の話者は画面端 8px に寄せる（小札の 7px を含めて）
    let r = { x, y, w, h };
    for (let i = 0; i < 6; i++) { // HUD の矩形は下へ、タッチのボタンは横（画面の中央の側）へ逃げる
      const o = avoid.find((a) => hit({ x: r.x, y: r.y - 7, w: r.w, h: r.h + 7 }, a)); if (!o) break;
      r = o.btn ? { ...r, x: Math.max(8, o.x + o.w / 2 > VIEW_W / 2 ? Math.floor(o.x - 4 - r.w) : Math.ceil(o.x + o.w + 4)) } : { ...r, y: o.y + o.h + 3 + 7 };
    }
    return r;
  }
  if (v.scene) { // 小窓の右に語り（横組み 120+6+帯 × 48）。入らなければ小窓の下 4px に語り（縦組み）
    const bw = Math.max(110, Math.min(200, Math.ceil(textW('narr', v.lines.slice(0, 2)) + 26))), bh = n === 2 ? 34 : 22;
    if (!v.lines.length) return topRow(MEM_W, MEM_H, avoid);
    const hr = fitRow(MEM_W + 6 + bw, MEM_H, avoid, true); if (hr) return { ...hr, lay: 'h' };
    const vr = fitRow(Math.max(MEM_W, bw), MEM_H + 4 + bh, avoid, false); if (vr) return { ...vr, lay: 'v' };
    return { ...topRow(MEM_W + 6 + bw, MEM_H, avoid), lay: 'h' };
  }
  if (v.picMem) { // 2 回目以降: 守り手・声の帯の左に記憶の小窓（120×48）を添える（TEXT §8）
    const sub = bandSize(v, tw), w = MEM_W + 6 + sub.w;
    return { ...(fitRow(w, MEM_H, avoid) ?? topRow(w, MEM_H, avoid)), lay: 'h' };
  }
  if (v.kind === 'guard') return topRow(Math.min(230, Math.ceil(14 + tw + 28)), 22, avoid);
  if (v.kind === 'memory') { // 小窓 120×48 の下 4px に語り（幅 120〜200）。最小画面で重なるなら、語りを小窓の右に並べる横組み（120+6+150 × 48）
    const lines = v.lines.length > 0, bw = Math.max(120, Math.min(200, Math.ceil(tw + 26))), bh = n === 2 ? 34 : 22;
    if (!lines) return topRow(MEM_W, MEM_H, avoid);
    const vr = fitRow(bw, MEM_H + 4 + bh, avoid, true); if (vr) return { ...vr, lay: 'v' };
    const hr = fitRow(MEM_W + 6 + Math.max(150, bw), MEM_H, avoid, false); if (hr) return { ...hr, lay: 'h' };
    return { ...topRow(bw, MEM_H + 4 + bh, avoid), lay: 'v' };
  }
  return topRow(Math.min(230, Math.ceil(tw + 26)), n === 2 ? 34 : 22, avoid);
}
/** 帯だけの大きさ（守り手・声・語り） */
function bandSize(v: CaptionView, tw: number): { w: number; h: number } {
  const n = Math.max(1, Math.min(2, v.lines.length));
  if (v.kind === 'guard') return { w: Math.min(230, Math.ceil(14 + tw + 28)), h: 22 };
  return { w: Math.min(230, Math.ceil(tw + 26)), h: n === 2 ? 34 : 22 };
}
/** 記憶の小窓を添えた帯の、帯の部分の矩形 */
function picMemBand(v: CaptionView, r: Rect): Rect { const b = bandSize(v, textW(v.kind, v.lines.slice(0, 2))); return { x: r.x + MEM_W + 6, y: r.y + Math.round((MEM_H - b.h) / 2), w: b.w, h: b.h }; }
/** 上端 y=6、左右の空きの中央。重なるなら色紙形の下 y=30 へ（左の短冊も避ける）
 *（それでも重なるなら、画面の上半分にある矩形の下端の段を順に試す。タッチのボタンの段より下へは行かない）。first: y=6 と 30 だけ試す */
function fitRow(w: number, h: number, avoid: Rect[], first = false): Rect | null {
  const ys = [6, 30, ...avoid.filter((a) => a.y + a.h < VIEW_H / 2).map((a) => Math.ceil(a.y + a.h + 3))].filter((y, i, A) => A.indexOf(y) === i && (i < 2 || y > 30)).sort((p, q) => p - q);
  for (const y of first ? ys.slice(0, 2) : ys) {
    const row = avoid.filter((a) => a.y < y + h && y < a.y + a.h);
    let L = 4, Rr = VIEW_W - 4;
    for (const a of row) { if (a.x + a.w / 2 < VIEW_W / 2) L = Math.max(L, a.x + a.w + 4); else Rr = Math.min(Rr, a.x - 4); }
    if (Rr - L >= w) return { x: Math.round(L + (Rr - L - w) / 2), y, w, h };
  }
  return null;
}
function topRow(w: number, h: number, avoid: Rect[]): Rect {
  const r = fitRow(w, h, avoid); if (r) return r;
  const y = Math.max(30, ...avoid.filter((a) => a.y + a.h < VIEW_H / 2).map((a) => a.y + a.h)) + 3;
  return { x: Math.round(VIEW_W / 2 - w / 2), y, w, h };
}

// ---------------------------------------------------------------- 送り待ちの印・「次へ」の札の位置（TEXT §TX-2.3）
/** 帯・吹き出しの矩形（rect）・字の外接矩形（textRect）・印（markRect）・札（nextRect）・全体（box: 小窓を含む） */
export interface CapLayout { rect: Rect; textRect: Rect | null; markRect: Rect | null; nextRect: Rect | null; box: Rect }
/** 札の大きさ（料紙の下地ごと: 文字の外に 2px。w は札の文字幅＋4、h = 12。text-3 §3-3） */
export function cardSize(label: string): { w: number; h: number } { const x = P0(); x.font = fontM(8); return { w: Math.ceil(x.measureText(label).width) + 4, h: 12 }; }
/** 印 ▼ の矩形（帯の右下の内側。rx, by は帯の右端・下端。1 秒周期の上下 2px を含む） */
export function markRectAt(rx: number, by: number): Rect { return { x: rx - 10, y: by - 11, w: 7, h: 9 }; }
/** 札を置く（TEXT §TX-2.3）: 既定は右端を帯の右端 − 2、上端を帯の下端 + drop。side 'L' は左端を帯の左端 + 2。
 *  画面の下端 − 4 を越える・avoid と重なる → 帯の上端 − above。それも重なる → 帯の左端 + 2 にそろえて下 */
export function placeCard(label: string, band: Rect, avoid: Rect[], opt: { drop?: number; above?: number; side?: 'L' | 'R' } = {}): Rect {
  const { w, h } = cardSize(label), drop = opt.drop ?? 3, above = (opt.above ?? 13) + h - 10; // above は札の下端と帯の上端の間を保つ
  const cx = (x: number) => Math.max(2, Math.min(VIEW_W - 2 - w, Math.round(x)));
  const xR = band.x + band.w - 2 - w, xL = band.x + 2, x0 = opt.side === 'L' ? xL : xR;
  const bad = (c: Rect) => c.y + c.h > VIEW_H - 4 || c.y < 2 || avoid.some((a) => hit(c, a));
  const cands: Rect[] = [{ x: cx(x0), y: band.y + band.h + drop, w, h }, { x: cx(x0), y: band.y - above, w, h }, { x: cx(xL), y: band.y + band.h + drop, w, h }];
  return cands.find((c) => !bad(c)) ?? cands[0];
}
/** 字の外接矩形（焼き込みと同じ位置: 行の基線と測った字幅） */
function textRectOf(kind: CaptionKind, lines: string[], r: Rect): Rect | null {
  const ls = lines.slice(0, 2), n = ls.length; if (!n) return null;
  const size = SIZE[kind], w0 = textW(kind, ls), x0 = textX0(kind, r, w0), x = P0(); x.font = fontM(size);
  const lineY = (i: number) => (n === 2 ? (kind === 'say' ? 13.5 : 14.5) + i * (size + 3.5) : r.h / 2 + size * 0.36);
  let top = 1e9, bot = -1e9;
  ls.forEach((l, i) => { const m = x.measureText(l), y = lineY(i); top = Math.min(top, y - (m.actualBoundingBoxAscent || size * 0.88)); bot = Math.max(bot, y + (m.actualBoundingBoxDescent || size * 0.12)); });
  if (kind === 'guard') { top -= 0.7; bot += 0.7; } // 墨の縁 1.4px
  return { x: r.x + x0, y: r.y + top - 0.5, w: w0, h: bot - top + 1 }; // 横は字送りの幅（印は帯の右端 − 10 で、字の右端はそれより左）
}
/** 詞書の配置（描画と同じ規則）。next の札は v.next があるときだけ */
export function captionLayout(v: CaptionView, avoid: Rect[]): CapLayout {
  const r = captionRect(v, avoid), lab = v.next;
  if (v.kind === 'memory' || v.scene) {
    const hz = r.lay === 'h', wx = hz ? r.x : Math.round(r.x + (r.w - MEM_W) / 2), win: Rect = { x: wx, y: r.y, w: MEM_W, h: MEM_H };
    if (!v.lines.length) return { rect: win, textRect: null, markRect: v.wait ? markRectAt(win.x + win.w, win.y + win.h) : null, nextRect: v.wait && lab ? placeCard(lab, win, avoid) : null, box: r };
    const n = Math.min(2, v.lines.length), bh = n === 2 ? 34 : 22, bw = hz ? r.w - MEM_W - 6 : r.w;
    const pr: Rect = { x: hz ? r.x + MEM_W + 6 : r.x, y: hz ? r.y + Math.round((MEM_H - bh) / 2) : r.y + MEM_H + 4, w: bw, h: bh };
    return { rect: pr, textRect: textRectOf('narr', v.lines, pr), markRect: v.wait ? markRectAt(pr.x + pr.w, pr.y + pr.h) : null, nextRect: v.wait && lab ? placeCard(lab, pr, [...avoid, win]) : null, box: r };
  }
  const band = v.picMem ? picMemBand(v, r) : r;
  const lay: CapLayout = { rect: band, textRect: textRectOf(v.kind, v.lines, band), markRect: v.wait ? markRectAt(band.x + band.w, band.y + band.h) : null, nextRect: null, box: r };
  if (v.wait && lab) {
    if (v.kind === 'say') { // 吹き出し: 下 3px、横は話者へ垂らす糸と反対の側。入らなければ小札の上
      const ax = v.anchor?.x ?? band.x + band.w / 2, sx = Math.max(band.x + 6, Math.min(band.x + band.w - 6, ax));
      lay.nextRect = placeCard(lab, band, avoid, { side: sx > band.x + band.w / 2 ? 'L' : 'R', above: 7 + 13 });
    } else lay.nextRect = placeCard(lab, band, v.picMem ? [...avoid, { x: r.x, y: r.y, w: MEM_W, h: MEM_H }] : avoid, { drop: v.kind === 'guard' ? 8 : 3 }); // 守り手の帯は下に経糸のほつれが 7px 垂れる
  }
  return lay;
}

// ---------------------------------------------------------------- 焼き込み（帯・文字を別々に。文言ごとに 1 回）
const bakeCache = new Map<string, { band: Baked; text: Baked; whole?: Baked; halo?: Baked }>();
function baked(v: CaptionView, r: Rect, s: number) {
  const vs = v.kind === 'voice' ? v.voiceStage ?? 1 : 1;
  const key = v.kind + '|' + v.lines.join('\n') + '|' + (v.speaker ?? '') + '|' + r.w + 'x' + r.h + '@' + s + (vs > 1 ? '|vs' + vs : '') + (v.kind === 'guard' ? '|' + (v.emblem ?? '') : '');
  let b = bakeCache.get(key);
  if (b) return b;
  opBake.hit = true;
  const seed = hashStr(key), size = SIZE[v.kind], n = Math.min(2, v.lines.length);
  const band = bake(r.w, r.h + (v.kind === 'guard' ? 7 : 0), s), text = bake(r.w, r.h, s);
  const lineY = (i: number) => (n === 2 ? (v.kind === 'say' ? 13.5 : 14.5) + i * (size + 3.5) : r.h / 2 + size * 0.36);
  if (v.kind === 'narr') kotobaBand(band.x, r.w, r.h, seed, 0.93, true);
  else if (v.kind === 'say') paperBand(band.x, r.w, r.h, 0.92, seed, true);
  else if (v.kind === 'guard') guardBand(band.x, r.w, r.h, seed, v.emblem);
  else { // c ほどく者の声: 黒紙 α0.9、縁を深くちぎる（4〜6px の欠け）、ちぎれ目に紅 0.7px。金砂子なし
    const R = rng(seed), x = band.x, path = new Path2D();
    // ST-1 §12.6 の段: 2 は欠け 6〜8px、4 は欠けが帯の高さの 1/3 まで（段 1 は既存の値のまま）
    const dk = vs >= 4 ? Math.max(1.6, r.h / 3 / 6) : vs >= 2 ? 1.4 : 1, side = vs >= 4 ? Math.max(1.4, r.h / 3 / 5.5) : dk;
    path.moveTo(4, 1 + R() * 2);
    for (let xx = 4; xx <= r.w - 4; xx += 5 + R() * 6) path.lineTo(xx, 0.8 + (R() < 0.3 ? (2 + R() * 3) * dk : R() * 1.2));
    for (let yy = 1; yy <= r.h - 1; yy += 2 + R() * 2.5) path.lineTo(r.w - 0.8 - R() * 5.5 * side, yy);
    for (let xx = r.w - 4; xx >= 4; xx -= 5 + R() * 6) path.lineTo(xx, r.h - 0.8 - (R() < 0.3 ? (2 + R() * 3) * dk : R() * 1.2));
    for (let yy = r.h - 1; yy >= 1; yy -= 2 + R() * 2.5) path.lineTo(0.8 + R() * 5.5 * side, yy);
    path.closePath();
    x.globalAlpha = 0.9; x.fillStyle = KURO; x.fill(path); x.globalAlpha = 1;
    if (vs >= 2) { // 帯の内側の縁 3px に裏の絹の糸目（紫 0.5px α0.4）が覗く
      x.save(); x.clip(path); x.strokeStyle = rgba(P.murasaki, 0.4); x.lineWidth = 0.5; x.beginPath();
      const e = 3 + (dk - 1) * 4;
      for (let xx = 2; xx < r.w - 2; xx += 2) { x.moveTo(xx, 0); x.lineTo(xx, e + 1); x.moveTo(xx, r.h - e - 1); x.lineTo(xx, r.h); }
      for (let yy = 1; yy < r.h; yy += 2) { x.moveTo(0, yy); x.lineTo(e * side + 3, yy); x.moveTo(r.w - e * side - 3, yy); x.lineTo(r.w, yy); }
      x.stroke(); x.restore();
    }
    x.strokeStyle = P.beni; x.lineWidth = 0.7; x.stroke(path);
  }
  const ink = v.kind === 'voice' ? P.beni : P.sumi, w0 = textW(v.kind, v.lines.slice(0, 2));
  const x0 = textX0(v.kind, r, w0);
  if (v.kind === 'guard') { // 金泥の塗り＋下に墨 0.7px の縁（縁を先に描いて塗りを重ねる）
    const t = text.x; t.font = fontM(size); t.textAlign = 'left'; t.textBaseline = 'alphabetic'; t.lineJoin = 'round';
    t.strokeStyle = P.sumi; t.lineWidth = 1.4; t.strokeText(v.lines[0], x0, lineY(0));
    t.fillStyle = P.kindei; t.fillText(v.lines[0], x0, lineY(0));
  } else for (let i = 0; i < n; i++) textM(text.x, v.lines[i], x0, lineY(i), ink, 'left', size);
  b = { band, text };
  if (v.kind === 'say' && v.speaker) { // 話者名の小札は帯の外（左肩）に描くので別に焼く
    const x = P0(); x.font = fontM(8); const nw = Math.ceil(x.measureText(v.speaker).width + 8);
    const tag = bake(nw, 11, s); tag.x.globalAlpha = 0.96; tag.x.fillStyle = P.kinu; tag.x.fillRect(0.5, 0.5, nw - 1, 10); tag.x.globalAlpha = 1;
    tag.x.strokeStyle = P.sumi; tag.x.lineWidth = 0.6; tag.x.strokeRect(0.5, 0.5, nw - 1, 10); textM(tag.x, v.speaker, nw / 2, 8.3, P.sumi, 'center', 8);
    b.halo = tag;
  }
  if (v.kind === 'guard') { const whole = bake(r.w, r.h + 7, s); put(whole.x, band, 0, 0); put(whole.x, text, 0, 0); b.whole = whole; }
  if (v.kind === 'voice') { // 滲み（字を 4 方向に 0.5px ずらして紅 α0.3 で重ねる。ぼかしは使わない）と、ほどける時の 1 枚
    const halo = bake(r.w, r.h, s);
    for (const [ox, oy] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) { halo.x.globalAlpha = 0.3; halo.x.drawImage(text.c, 0, 0, text.c.width, text.c.height, ox, oy, r.w, r.h); }
    halo.x.globalAlpha = 1;
    const whole = bake(r.w, r.h, s); put(whole.x, band, 0, 0); put(whole.x, halo, 0, 0); put(whole.x, text, 0, 0);
    b.halo = halo; b.whole = whole;
  }
  bakeCache.set(key, b); if (bakeCache.size > 40) bakeCache.delete(bakeCache.keys().next().value as string);
  return b;
}

/** 帯を先に焼いておく（演出の開始時に呼ぶと、再生中のフレームで焼かない。焼き込みは文言と大きさで決まり、位置によらない） */
export function prebakeCaption(v: CaptionView, s: number) {
  if (v.scene) { // 里の小窓と語りの帯（選ばれる組みの幅で）
    bakeSato4(s);
    if (v.lines.length) { // 横組みと縦組みの両方の幅で（HUD・ボタンの避け方でどちらにもなる）
      const n = Math.min(2, v.lines.length), bh = n === 2 ? 34 : 22, pv: CaptionView = { kind: 'narr', lines: v.lines.slice(0, 2), chars: Infinity, inT: 1, outK: 0 };
      const bw = Math.max(110, Math.min(200, Math.ceil(textW('narr', pv.lines) + 26)));
      for (const w of new Set([bw, Math.max(MEM_W, bw)])) baked(pv, { x: 0, y: 0, w, h: bh }, s);
    }
    return;
  }
  if (v.kind === 'memory') { // 小窓と語りの帯（縦組みの幅で。横組みも同じ文言・同じ高さなら焼き込みを共有しない＝両方焼く）
    bakeMemory(v.memory ?? 1, s);
    if (v.lines.length) { const n = Math.min(2, v.lines.length), pv: CaptionView = { kind: 'narr', lines: v.lines.slice(0, 2), chars: Infinity, inT: 1, outK: 0 }, r = captionRect(v, []); baked(pv, { x: 0, y: 0, w: r.w, h: n === 2 ? 34 : 22 }, s); }
    return;
  }
  if (v.lines.length) baked(v, captionRect(v, []), s);
}

/** 詞書を描く（画面座標） */
export function drawCaption(ctx: CanvasRenderingContext2D, v: CaptionView, time: number, avoid: Rect[]) {
  if (v.next && (v.lines.length || v.kind === 'memory' || v.scene)) { // 「次へ」の札は帯・吹き出しの外（TEXT §TX-2.3）
    const L = captionLayout(v, avoid), inA = v.kind === 'say' ? Math.min(1, v.inT / 0.2) : 1;
    if (L.nextRect) { ctx.save(); ctx.globalAlpha *= inA * (1 - Math.min(1, v.outK)); drawNextCard(ctx, L.nextRect, v.next, v.kind === 'voice' ? P.beni : P.sumi); ctx.restore(); }
  }
  if (v.kind === 'memory' || v.scene) { drawMemoryCaption(ctx, v, time, avoid); return; }
  if (!v.lines.length) return;
  let r = captionRect(v, avoid);
  if (v.picMem) { // 記憶の小窓（繰り開き 0.4 秒）→ 帯は開き終えてから
    const open = Math.min(1, v.inT / 0.4);
    ctx.save(); ctx.globalAlpha = 1 - Math.min(1, v.outK); drawMemory(ctx, v.picMem, r.x, r.y, open); ctx.restore();
    if (open < 1) return;
    r = picMemBand(v, r); v = { ...v, inT: v.inT - 0.4 };
  }
  const s = scaleOf(ctx), b = baked(v, r, s);
  if (v.kind === 'guard') { drawGuard(ctx, v, r, b, m0(v), time); return; }
  const m = metrics(v.kind, v.lines.slice(0, 2)), size = SIZE[v.kind];
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 出入り
  let a = 1, dy = 0;
  if (v.kind === 'narr') { const k = Math.min(1, v.inT / 0.25); a = k * (1 - Math.min(1, v.outK)); dy = -2 * (1 - k); }
  else if (v.kind === 'say') { const k = Math.min(1, v.inT / 0.2); a = k * (1 - Math.min(1, v.outK)); dy = -4 * (1 - k); }
  const X = r.x, Y = r.y + dy;
  const vs = v.kind === 'voice' ? v.voiceStage ?? 1 : 1;
  if (vs >= 3) { // ST-1 §12.6 c の段 3・4: 帯全体が右へ 1.5° 傾く（段 4 は 0.5px・8Hz で震える。字も一緒に）
    const qy = vs >= 4 ? Math.sin(time * Math.PI * 2 * 8) * 0.5 : 0;
    ctx.translate(X + r.w / 2, Y + r.h / 2 + qy); ctx.rotate(1.5 * Math.PI / 180); ctx.translate(-(X + r.w / 2), -(Y + r.h / 2));
  }
  if (v.kind === 'voice' && v.outK > 0) {
    // ほどけて消える 0.4 秒: 焼いた帯を高さ 1px の横の帯に分け、各帯を左右へ（種固定の乱数で）0〜24px ずらしながら α→0
    const k = Math.min(1, v.outK), R = rng(hashStr(v.lines.join('')));
    ctx.globalAlpha = 1 - k;
    for (let yy = 0; yy < r.h; yy++) { const off = (R() - 0.5) * 2 * 24 * k * (0.4 + R() * 0.6); putPart(ctx, b.whole!, 0, yy, r.w, 1, X + off, Y + yy); }
    ctx.restore(); return;
  }
  if (v.kind === 'voice') { // 滲み出る 0.3 秒: 帯の α 0→0.9、にじみが先に、本体が後から
    const k = Math.min(1, v.inT / 0.3);
    ctx.globalAlpha = k; put(ctx, b.band, X, Y);
    ctx.globalAlpha = Math.min(1, k * 2); revealed(ctx, b.halo!, m, v.chars, X, Y, r, v.kind);
    ctx.globalAlpha = Math.max(0, k * 2 - 1); revealed(ctx, b.text, m, v.chars, X, Y, r, v.kind);
    ctx.globalAlpha = k; markOf(ctx, v, X + r.w, Y + r.h, time, P.beni);
    if (vs >= 3) { // 帯の右端（芯の側）から紅の糸 2〜3 本が右へ引かれて伸びる（0.6px、8〜14px、まっすぐ。1.5 秒周期で 1px 伸び縮み）
      ctx.globalAlpha = k; ctx.strokeStyle = P.beni; ctx.lineWidth = 0.6; ctx.lineCap = 'butt';
      const st = Math.sin(time * Math.PI * 2 / 1.5) * 0.5 + 0.5, R = rng(hashStr(v.lines.join('') + 'pull'));
      ctx.beginPath();
      for (let i = 0; i < (vs >= 4 ? 3 : 2); i++) { const y0 = Y + r.h * (0.3 + i * 0.22) + (R() - 0.5) * 2, L = 8 + R() * 6 + st, a = (R() - 0.5) * 0.25; ctx.moveTo(X + r.w - 2, y0); ctx.lineTo(X + r.w - 2 + Math.cos(a) * L, y0 + Math.sin(a) * L); }
      ctx.stroke();
    }
    ctx.restore(); return;
  }
  ctx.globalAlpha = a;
  if (v.kind === 'say') { // 墨 0.6 の糸を話者の頭へ垂らし、先に 2px の結び玉（吹き出しの三角は使わない）
    const ax = v.anchor?.x ?? X + r.w / 2, ay = v.anchor?.y ?? Y + r.h + 6;
    const sx = Math.max(X + 6, Math.min(X + r.w - 6, ax)), sy = Y + r.h;
    const off = ax < 0 || ax > VIEW_W || ay < 0 || ay > VIEW_H;
    const ex = off ? sx + Math.sign(ax - sx) * Math.min(14, Math.abs(ax - sx)) : ax, ey = off ? Math.min(VIEW_H - 4, sy + 10) : Math.max(sy + 2, ay - 1);
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo((sx + ex) / 2 + 1, (sy + ey) / 2, ex, ey); ctx.stroke();
    ctx.fillStyle = P.sumi; ctx.beginPath(); ctx.arc(ex, ey, 1, 0, Math.PI * 2); ctx.fill();
  }
  put(ctx, b.band, X, Y);
  if (v.kind === 'say' && b.halo) put(ctx, b.halo, X - 3, Y - 7);
  revealed(ctx, b.text, m, v.chars, X, Y, r, v.kind);
  markOf(ctx, v, X + r.w, Y + r.h, time);
  ctx.restore();
  void size;
}
/** 文字の左端（guard は印の右）。焼き込みと字送りのクリップで同じ値を使う */
function textX0(kind: CaptionKind, r: Rect, w0: number): number { return kind === 'guard' ? 26 : Math.round((r.w - w0) / 2); }
const m0 = (v: CaptionView) => metrics(v.kind, v.lines.slice(0, 2));
/** ST-1 §12.6 d の帯: 鳥の子 α0.93 の料紙（金砂子・天地の界線なし）、左右の端が経糸にほつれる（金泥 0.5px の縦の糸 3〜4 本が 4〜6px 垂れる）、左に白描の印 */
function guardBand(x: CanvasRenderingContext2D, w: number, h: number, seed: number, who?: GuardWho) {
  const R = rng(seed), path = new Path2D();
  path.moveTo(4, 0.8);
  for (let xx = 4; xx <= w - 4; xx += 6) path.lineTo(xx, 0.6 + R() * 0.5);
  for (let yy = 0.8; yy <= h - 0.8; yy += 1.8) path.lineTo(w - 0.6 - R() * 3, yy);
  for (let xx = w - 4; xx >= 4; xx -= 6) path.lineTo(xx, h - 0.6 - R() * 0.5);
  for (let yy = h - 0.8; yy >= 0.8; yy -= 1.8) path.lineTo(0.6 + R() * 3, yy);
  path.closePath();
  x.save(); x.clip(path); x.globalAlpha = 0.93; x.fillStyle = P.torinoko; x.fillRect(0, 0, w, h); x.globalAlpha = 1;
  for (let i = 0; i < 3; i++) { x.fillStyle = rgba('#ffffff', 0.08 + R() * 0.06); x.fillRect(0, R() * h, w, 1 + R() * 3); }
  x.restore();
  x.strokeStyle = rgba(P.sumi, 0.5); x.lineWidth = 0.4; x.stroke(path);
  // 経糸のほつれ（両端）
  x.strokeStyle = P.kindei; x.lineWidth = 0.5; x.beginPath();
  for (const side of [0, 1]) { const n = 3 + Math.floor(R() * 2); for (let i = 0; i < n; i++) { const px = side ? w - 3 - i * 1.6 - R() * 0.6 : 3 + i * 1.6 + R() * 0.6, L = 4 + R() * 2; x.moveTo(px, h - 3); x.quadraticCurveTo(px + (R() - 0.5) * 1.5, h + L * 0.5, px + (R() - 0.5) * 2, h - 1 + L); } }
  x.stroke();
  if (who) drawGuardEmblem(x, who, 8, (h - 12) / 2);
}
/** d を描く: 入り 0.25 秒（a と同じ）、消える 0.5 秒＝焼いた帯を幅 1px の縦の帯に分け、各帯が上へ 6〜10px 昇りながら α→0 */
function drawGuard(ctx: CanvasRenderingContext2D, v: CaptionView, r: Rect, b: { band: Baked; text: Baked; whole?: Baked }, m: number[][], time: number) {
  ctx.save();
  if (v.outK > 0) {
    const k = Math.min(1, v.outK), R = rng(hashStr(v.lines.join('') + 'rise'));
    ctx.globalAlpha = 1 - k;
    for (let xx = 0; xx < r.w; xx++) { const up = (6 + R() * 4) * k; putPart(ctx, b.whole!, xx, 0, 1, r.h + 7, r.x + xx, r.y - up); }
    ctx.restore(); return;
  }
  const k = Math.min(1, v.inT / 0.25); ctx.globalAlpha = k; const Y = r.y - 2 * (1 - k);
  put(ctx, b.band, r.x, Y); revealed(ctx, b.text, m, v.chars, r.x, Y, r, 'guard');
  markOf(ctx, v, r.x + r.w, Y + r.h, time);
  ctx.restore();
}
/** e を描く: 小窓を右から左へ繰り開く 0.4 秒 → 語りは a と同じ字送り（開き終えてから）→ 消えるとき 0.3 秒で α→0 */
function drawMemoryCaption(ctx: CanvasRenderingContext2D, v: CaptionView, time: number, avoid: Rect[]) {
  const r = captionRect(v, avoid), k = (v.memory ?? 1) as MemK, open = Math.min(1, v.inT / 0.4), s = scaleOf(ctx);
  ctx.save(); ctx.globalAlpha = 1 - Math.min(1, v.outK);
  const hz = r.lay === 'h', wx = hz ? r.x : Math.round(r.x + (r.w - MEM_W) / 2);
  if (v.scene) drawScene(ctx, v.scene, wx, r.y, open); else drawMemory(ctx, k, wx, r.y, open);
  if (!v.lines.length && open >= 1) markOf(ctx, v, wx + MEM_W, r.y + MEM_H, time);
  if (v.lines.length && open >= 1) {
    const n = Math.min(2, v.lines.length), bh = n === 2 ? 34 : 22, bw = hz ? r.w - MEM_W - 6 : r.w;
    const pv: CaptionView = { kind: 'narr', lines: v.lines.slice(0, 2), chars: v.chars, inT: 1, outK: 0 }, pr: Rect = { x: hz ? r.x + MEM_W + 6 : r.x, y: hz ? r.y + Math.round((MEM_H - bh) / 2) : r.y + MEM_H + 4, w: bw, h: bh };
    const b = baked(pv, pr, s);
    put(ctx, b.band, pr.x, pr.y); revealed(ctx, b.text, m0(pv), v.chars, pr.x, pr.y, pr, 'narr');
    markOf(ctx, v, pr.x + pr.w, pr.y + pr.h, time);
  }
  ctx.restore();
}
/** 焼いた文字を、出し終えた字数まで行ごとのクリップ幅で見せる */
function revealed(ctx: CanvasRenderingContext2D, t: Baked, m: number[][], chars: number, X: number, Y: number, r: Rect, kind: CaptionKind) {
  const n = m.length, w0 = Math.max(0, ...m.map((l) => l[l.length - 1] ?? 0)), x0 = textX0(kind, r, w0), size = SIZE[kind];
  let left = chars;
  for (let i = 0; i < n; i++) {
    if (left <= 0) break;
    const row = m[i], c = Math.min(row.length, Math.floor(left)); left -= row.length;
    const wv = c >= row.length ? r.w : x0 + (c > 0 ? row[c - 1] : 0) + 0.5;
    const yTop = n === 2 ? (i === 0 ? 0 : Math.round(r.h / 2) - 1) : 0, hh = n === 2 ? (i === 0 ? Math.round(r.h / 2) - 1 : r.h - yTop) : r.h;
    putPart(ctx, t, 0, yTop, wv, hh, X, Y + yTop);
  }
  void size;
}
/** 帯の右下（rx, by は帯の右端・下端）に送り待ちの印（TEXT §2.4。札は drawNextCard で帯の外に: §TX-2.3） */
function markOf(ctx: CanvasRenderingContext2D, v: CaptionView, rx: number, by: number, time: number, ink: string = P.sumi) {
  if (!v.wait) return;
  drawWaitMark(ctx, rx - 10, by - 2, v.waitT ?? time, ink);
}
/** 「次へ」の札（TEXT §2.4・§TX-2.3）: 鳥の子の料紙の下地（α0.85・角丸 2px・文字の外に 2px）に明朝 8px。r は下地の矩形（右寄せで描く）。
 *  下地は背景（★y7 の柱・k4 の幟・声の濃紺地）に埋もれないため（text-3 §3-3） */
export function drawNextCard(ctx: CanvasRenderingContext2D, r: Rect, label: string, ink: string = P.sumi) {
  ctx.save();
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * 0.85; ctx.fillStyle = P.torinoko; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 2); ctx.fill();
  ctx.globalAlpha = a0 * 0.9; textM(ctx, label, r.x + r.w - 2, r.y + 9, ink, 'right', 8);
  ctx.restore();
}
/** 札の矩形（ラベルの右端 x・基線 y から。エンディングの今の位置: drawWaitMark の旧来の札と同じ所） */
export function cardRectAt(label: string, xRight: number, yBase: number): Rect { const { w, h } = cardSize(label); return { x: Math.round(xRight + 3 - w), y: yBase - 9, w, h }; }
/** 送り待ちの印 ▼（7×7 論理 px、墨、1 秒周期で 2px 上下）。x は印の左端、y は印の下端。label があれば印の左に札（α0.7・明朝 8px） */
export function drawWaitMark(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, ink: string = P.sumi, label?: string) {
  const yy = y - 1 - Math.sin(t * Math.PI * 2); // 下端が y-2〜y の間を 1 秒周期で上下
  ctx.save();
  ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(x, yy - 7); ctx.lineTo(x + 7, yy - 7); ctx.lineTo(x + 3.5, yy); ctx.closePath(); ctx.fill();
  ctx.restore();
  if (label) drawNextCard(ctx, cardRectAt(label, x - 3, y), label, ink); // 互換（エンディングの今の位置）
}
/** 「↑」の印（NPC の頭上 4px。x,y は印の下端の中央）: 鳥の子の丸札（直径 10、墨 0.6 の縁）に墨の明朝 8px。2 字以上は横長の角丸 */
export function drawTalkMark(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, time: number) {
  const yy = y - 4 + Math.sin(time * Math.PI * 2 / 1.2) * 0.5;
  ctx.save(); ctx.font = fontM(8);
  const n = [...label].length, w = n >= 2 ? Math.ceil(ctx.measureText(label).width + 6) : 10, h = 10;
  ctx.beginPath();
  if (n >= 2) { const x0 = x - w / 2, y0 = yy - h, rr = 4; ctx.moveTo(x0 + rr, y0); ctx.arcTo(x0 + w, y0, x0 + w, y0 + h, rr); ctx.arcTo(x0 + w, y0 + h, x0, y0 + h, rr); ctx.arcTo(x0, y0 + h, x0, y0, rr); ctx.arcTo(x0, y0, x0 + w, y0, rr); ctx.closePath(); }
  else ctx.arc(x, yy - 5, 5, 0, Math.PI * 2);
  ctx.fillStyle = P.torinoko; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke();
  textM(ctx, label, x, yy - 2.2, P.sumi, 'center', 8);
  ctx.restore();
}
/** タッチの「飛ばす ▸▸」の札（x,y は左上。高さ 16） */
export function skipTagRect(x: number, y: number): Rect { const p = P0(); p.font = fontM(9); return { x, y, w: Math.ceil(p.measureText('飛ばす').width + 26), h: 16 }; }
export function drawSkipTag(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const r = skipTagRect(x, y), s = scaleOf(ctx);
  const key = 'skip:' + r.w + '@' + s; let b = bakeCache.get(key);
  if (!b) { const band = bake(r.w, r.h, s); paperBand(band.x, r.w, r.h, 0.85, 77, true); textM(band.x, '飛ばす', 6, 11.5, P.sumi, 'left', 9); const tx = r.w - 14; band.x.fillStyle = P.sumi; for (const o of [0, 4.5]) { band.x.beginPath(); band.x.moveTo(tx + o, 5); band.x.lineTo(tx + o + 3.6, 8); band.x.lineTo(tx + o, 11); band.x.closePath(); band.x.fill(); } b = { band, text: band }; bakeCache.set(key, b); }
  put(ctx, b.band, r.x, r.y);
}
/** 「もう一度で飛ばす」（キー・パッド）: 右下、下端から 10px。文字だけ（鳥の子の 1px のふち取り）。k は 0..1（2 秒で α→0） */
export function drawSkipHint(ctx: CanvasRenderingContext2D, k: number, label = 'もう一度で飛ばす') {
  if (k >= 1) return;
  ctx.save(); ctx.globalAlpha = 1 - Math.max(0, k);
  const t = label, x = VIEW_W - 10, y = VIEW_H - 10;
  for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) textM(ctx, t, x + ox, y + oy, P.torinoko, 'right', 8);
  textM(ctx, t, x, y, P.sumi, 'right', 8);
  ctx.restore();
}
/** 帯の色の確認用（AD）: 黒紙の上の紅の ΔL など */
export const CAPTION_INK = { voiceBg: KURO, voiceInk: P.beni, alpha: rgba(KURO, 0.9) };

/** 「飛ばす ▸▸」札の画面上の位置（ロジカル座標。描画・タッチの当たり・テストで同じ値を使う: 色紙形の下、止・図を避ける） */
export function skipTagAt(roomShift: number) { const r = skipTagRect(0, 0); return { x: VIEW_W - r.w - 6 - roomShift, y: 5 + 17 + 4, w: r.w, h: r.h }; }
