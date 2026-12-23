// 導入演出の詞書（ART_BIBLE §11.7）: a 語り・b 台詞の短冊・c ほどく者の声、送り待ちの印、「↑」の印、飛ばすの札・案内
// 画面座標。帯と文字は文言ごとに 1 回だけ焼き、字を出す表示（25 字/秒）は焼いた文字を行ごとのクリップ幅で見せる
import { VIEW_H, VIEW_W } from '../constants';
import { Baked, P, bake, fontM, hashStr, opBake, put, putPart, rgba, rng, scaleOf, textM } from './core';
import { kotobaBand, paperBand } from './ui';

export type CaptionKind = 'narr' | 'say' | 'voice';
export interface CaptionView {
  kind: CaptionKind; lines: string[];        // 1 回 2 行まで（OPENING §5.1）
  chars: number;                             // 出し終えた字数（行をまたいで数える。Infinity で全部）
  inT: number; outK: number;                 // 出てからの秒 / 消えていく進み 0..1
  speaker?: string;                          // say の話者名（小札）
  anchor?: { x: number; y: number };         // say: 話者の頭頂の画面座標（画面外でもそのまま渡す。描画側で端に寄せる）
  wait?: boolean;                            // 送り待ちの印を出す（ロック中）
}
type Rect = { x: number; y: number; w: number; h: number; btn?: boolean };
const KURO = '#0c070c';
const SIZE: Record<CaptionKind, number> = { narr: 11, say: 10.5, voice: 11 };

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
  const w = Math.min(230, Math.ceil(tw + 26)), h = n === 2 ? 34 : 22;
  // 上端 y=6、左右の空きの中央。重なるなら色紙形の下 y=30 へ（左の短冊も避ける）
  //（それでも重なるなら、画面の上半分にある矩形の下端の段を順に試す。タッチのボタンの段より下へは行かない）
  const ys = [6, 30, ...avoid.filter((a) => a.y + a.h < VIEW_H / 2).map((a) => Math.ceil(a.y + a.h + 3))].filter((y, i, A) => A.indexOf(y) === i && (i < 2 || y > 30)).sort((p, q) => p - q);
  for (const y of ys) {
    const row = avoid.filter((a) => a.y < y + h && y < a.y + a.h);
    let L = 4, Rr = VIEW_W - 4;
    for (const a of row) { if (a.x + a.w / 2 < VIEW_W / 2) L = Math.max(L, a.x + a.w + 4); else Rr = Math.min(Rr, a.x - 4); }
    if (Rr - L >= w) return { x: Math.round(L + (Rr - L - w) / 2), y, w, h };
  }
  const y = Math.max(30, ...avoid.filter((a) => a.y + a.h < VIEW_H / 2).map((a) => a.y + a.h)) + 3;
  return { x: Math.round(VIEW_W / 2 - w / 2), y, w, h };
}

// ---------------------------------------------------------------- 焼き込み（帯・文字を別々に。文言ごとに 1 回）
const bakeCache = new Map<string, { band: Baked; text: Baked; whole?: Baked; halo?: Baked }>();
function baked(v: CaptionView, r: Rect, s: number) {
  const key = v.kind + '|' + v.lines.join('\n') + '|' + (v.speaker ?? '') + '|' + r.w + 'x' + r.h + '@' + s;
  let b = bakeCache.get(key);
  if (b) return b;
  opBake.hit = true;
  const seed = hashStr(key), size = SIZE[v.kind], n = Math.min(2, v.lines.length);
  const band = bake(r.w, r.h, s), text = bake(r.w, r.h, s);
  const lineY = (i: number) => (n === 2 ? (v.kind === 'say' ? 13.5 : 14.5) + i * (size + 3.5) : r.h / 2 + size * 0.36);
  if (v.kind === 'narr') kotobaBand(band.x, r.w, r.h, seed, 0.93, true);
  else if (v.kind === 'say') paperBand(band.x, r.w, r.h, 0.92, seed, true);
  else { // c ほどく者の声: 黒紙 α0.9、縁を深くちぎる（4〜6px の欠け）、ちぎれ目に紅 0.7px。金砂子なし
    const R = rng(seed), x = band.x, path = new Path2D();
    path.moveTo(4, 1 + R() * 2);
    for (let xx = 4; xx <= r.w - 4; xx += 5 + R() * 6) path.lineTo(xx, 0.8 + (R() < 0.3 ? 2 + R() * 3 : R() * 1.2));
    for (let yy = 1; yy <= r.h - 1; yy += 2 + R() * 2.5) path.lineTo(r.w - 0.8 - R() * 5.5, yy);
    for (let xx = r.w - 4; xx >= 4; xx -= 5 + R() * 6) path.lineTo(xx, r.h - 0.8 - (R() < 0.3 ? 2 + R() * 3 : R() * 1.2));
    for (let yy = r.h - 1; yy >= 1; yy -= 2 + R() * 2.5) path.lineTo(0.8 + R() * 5.5, yy);
    path.closePath();
    x.globalAlpha = 0.9; x.fillStyle = KURO; x.fill(path); x.globalAlpha = 1;
    x.strokeStyle = P.beni; x.lineWidth = 0.7; x.stroke(path);
  }
  const ink = v.kind === 'voice' ? P.beni : P.sumi, w0 = textW(v.kind, v.lines.slice(0, 2));
  const x0 = Math.round((r.w - w0) / 2);
  for (let i = 0; i < n; i++) textM(text.x, v.lines[i], x0, lineY(i), ink, 'left', size);
  b = { band, text };
  if (v.kind === 'say' && v.speaker) { // 話者名の小札は帯の外（左肩）に描くので別に焼く
    const x = P0(); x.font = fontM(8); const nw = Math.ceil(x.measureText(v.speaker).width + 8);
    const tag = bake(nw, 11, s); tag.x.globalAlpha = 0.96; tag.x.fillStyle = P.kinu; tag.x.fillRect(0.5, 0.5, nw - 1, 10); tag.x.globalAlpha = 1;
    tag.x.strokeStyle = P.sumi; tag.x.lineWidth = 0.6; tag.x.strokeRect(0.5, 0.5, nw - 1, 10); textM(tag.x, v.speaker, nw / 2, 8.3, P.sumi, 'center', 8);
    b.halo = tag;
  }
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
export function prebakeCaption(v: CaptionView, s: number) { if (v.lines.length) baked(v, captionRect(v, []), s); }

/** 詞書を描く（画面座標） */
export function drawCaption(ctx: CanvasRenderingContext2D, v: CaptionView, time: number, avoid: Rect[]) {
  if (!v.lines.length) return;
  const s = scaleOf(ctx), r = captionRect(v, avoid), b = baked(v, r, s);
  const m = metrics(v.kind, v.lines.slice(0, 2)), size = SIZE[v.kind];
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 出入り
  let a = 1, dy = 0;
  if (v.kind === 'narr') { const k = Math.min(1, v.inT / 0.25); a = k * (1 - Math.min(1, v.outK)); dy = -2 * (1 - k); }
  else if (v.kind === 'say') { const k = Math.min(1, v.inT / 0.2); a = k * (1 - Math.min(1, v.outK)); dy = -4 * (1 - k); }
  const X = r.x, Y = r.y + dy;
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
  if (v.wait && v.chars >= m.reduce((n, l) => n + l.length, 0)) drawWaitMark(ctx, X + r.w - 6, Y + r.h - 5, time);
  ctx.restore();
  void size;
}
/** 焼いた文字を、出し終えた字数まで行ごとのクリップ幅で見せる */
function revealed(ctx: CanvasRenderingContext2D, t: Baked, m: number[][], chars: number, X: number, Y: number, r: Rect, kind: CaptionKind) {
  const n = m.length, w0 = Math.max(0, ...m.map((l) => l[l.length - 1] ?? 0)), x0 = Math.round((r.w - w0) / 2), size = SIZE[kind];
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
/** 送り待ちの印: 墨の小さな結び玉 3px が 1.2 秒周期で 1px 上下（またたかない） */
export function drawWaitMark(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
  const yy = y + Math.sin(time * Math.PI * 2 / 1.2) * 0.5;
  ctx.fillStyle = P.sumi; ctx.beginPath(); ctx.arc(x, yy, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(x - 0.6, yy + 1.2); ctx.lineTo(x - 1.4, yy + 2.6); ctx.moveTo(x + 0.6, yy + 1.2); ctx.lineTo(x + 1.4, yy + 2.6); ctx.stroke();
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
