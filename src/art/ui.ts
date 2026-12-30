// UI の画面（§8）: タイトル（右から開く絵巻）・一時停止・確認・地図（絵図）・エンディング（奥書と朱の方印）と、詞書の帯の共通部品
// 描画だけ。メニューの項目・順序・入力はすべて main.ts / map.ts のまま（ここは受け取った値を描くだけ）
import { VIEW_H, VIEW_W } from '../constants';
import { AREAS, ROOM_LIST } from '../rooms';
import type { Game } from '../game';
import { Baked, P, bake, fontM, hashStr, mix, put, putPart, rgba, rng, scaleOf, sunago, textM, textV, wrapM } from './core';
import { knot } from './props';
import { hintText } from '../hints';
import { drawFolk, drawYori } from './npc';
import { OP_DEMO, drawKanameKnot } from './opening';
import { cardRectAt, drawNextCard, drawWaitMark, markRectAt, placeCard, type CapLayout } from './caption';
/** エンディングの 3 枚の文（TEXT §2.6）: chars 本文の出した字数・vchars end1v の字数・wait 送り待ちの印が出てからの秒（-1 は出ていない）・next 「次へ」の札 */
export interface EndText { chars: number; vchars: number; wait: number; next: string | null }
type R4 = { x: number; y: number; w: number; h: number };
let endProbe: CanvasRenderingContext2D | null = null;
/** エンディングの 3 枚の帯・字・印・札の矩形（TEXT §TX-2.3: 位置は今のまま。end1v の札だけ字に重なるので字の下へ） */
export function endingLayout(i: number, lines: string[], voice: string[] | null, tx: EndText): CapLayout {
  const W = VIEW_W, x = endProbe ??= bake(1, 1, 1).x;
  const tbox = (ls: string[], cx: number, y0: number, lh: number, size: number): R4 => {
    x.font = fontM(size); let l = 1e9, r = -1e9, t = 1e9, b = -1e9;
    ls.forEach((ln, j) => { const m = x.measureText(ln), y = y0 + j * lh; l = Math.min(l, cx - m.width / 2); r = Math.max(r, cx + m.width / 2); t = Math.min(t, y - (m.actualBoundingBoxAscent || size * 0.88)); b = Math.max(b, y + (m.actualBoundingBoxDescent || size * 0.12)); });
    return { x: l - 0.5, y: t - 0.5, w: r - l + 1, h: b - t + 1 };
  };
  if (voice) { // ほどく者の最後の一言（帯なし）
    const cy = VIEW_H / 2 + 24, tr = tbox(voice, W / 2, cy + 46, 14, 10), mx = W / 2 + (tr.w - 1) / 2 + 4, my = cy + 46 + (voice.length - 1) * 14 + 2;
    const mk = markRectAt(mx + 10, my + 2);
    return { rect: tr, textRect: tr, box: tr, markRect: tx.wait >= 0 ? mk : null, nextRect: tx.wait >= 0 && tx.next ? cardRectAt(tx.next, mk.x + mk.w, my + 3 + 8) : null };
  }
  const village = i >= 2, msg = village ? [lines.join('')] : lines;
  const bw = village ? 176 : 220, bh = village ? 22 : 12 + lines.length * 15, rect = { x: Math.round(W / 2 - bw / 2), y: 6, w: bw, h: bh };
  const tr = tbox(msg, W / 2, village ? 21 : 22, 15, 11), rx = Math.round(W / 2 + bw / 2);
  // 札は帯の外（下 3px・右寄せ）。旧来の位置（印の左・帯の中）は二行目・里の朝の一行と重なっていた（TEXT §TX-2.3 の T20）
  return { rect, textRect: tr, box: rect, markRect: tx.wait >= 0 ? markRectAt(rx, 6 + bh) : null, nextRect: tx.wait >= 0 && tx.next ? placeCard(tx.next, rect, []) : null };
}
/** 焼いた帯の文字を字数まで（行ごと）。帯の上の文字は中央揃え */
function endLines(ctx: CanvasRenderingContext2D, lines: string[], chars: number, cx: number, y0: number, lh: number, color: string, size: number) {
  let left = chars;
  lines.forEach((ln, j) => { if (left <= 0) return; const n = Math.min(ln.length, Math.floor(left)); left -= ln.length;
    if (n >= ln.length) { textM(ctx, ln, cx, y0 + j * lh, color, 'center', size); return; }
    ctx.save(); ctx.font = fontM(size); const fw = ctx.measureText(ln).width, pw = ctx.measureText(ln.slice(0, n)).width; ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(cx - fw / 2 - 2, y0 + j * lh - size - 2, pw + 2, size + 6); ctx.clip(); textM(ctx, ln, cx, y0 + j * lh, color, 'center', size); ctx.restore(); });
}

// ---------------------------------------------------------------- 焼き込みのキャッシュ
const cache = new Map<string, Baked>();
export function cachedUI(key: string, w: number, h: number, s: number, draw: (x: CanvasRenderingContext2D) => void): Baked {
  const k = key + ':' + w + 'x' + h + '@' + s;
  let b = cache.get(k);
  if (!b) { b = bake(w, h, s); draw(b.x); cache.set(k, b); if (cache.size > 120) cache.delete(cache.keys().next().value as string); }
  return b;
}

// ---------------------------------------------------------------- 料紙の部品
function fibers(x: CanvasRenderingContext2D, R: () => number, w: number, h: number, per = 60, a = 0.12) {
  x.lineWidth = 0.4;
  for (let i = 0; i < w * h / per; i++) { const px = R() * w, py = R() * h; x.strokeStyle = rgba(R() < 0.5 ? '#ffffff' : '#7a6440', a); x.beginPath(); x.moveTo(px, py); x.lineTo(px + 2 + R() * 4, py + (R() - 0.5) * 2); x.stroke(); }
}
/** 料紙の帯（鳥の子 α、墨の枠、両端に金砂子） */
export function paperBand(x: CanvasRenderingContext2D, w: number, h: number, alpha: number, seed: number, frame = true) {
  const R = rng(seed);
  x.globalAlpha = alpha; x.fillStyle = P.torinoko; x.fillRect(0.5, 0.5, w - 1, h - 1); x.globalAlpha = 1;
  fibers(x, R, w, h);
  const ew = Math.min(18, w * 0.18);
  sunago(x, R, 1, 1, ew, h - 2, 6, 0.95); sunago(x, R, w - ew - 1, 1, ew, h - 2, 6, 0.95);
  if (frame) { x.strokeStyle = P.sumi; x.lineWidth = 1; x.strokeRect(0.5, 0.5, w - 1, h - 1); }
}
/** 詞書の帯: 左右をちぎった料紙（無地の矩形にしない）。両端に金砂子、天地に金泥の界線、ちぎれ目に沿う墨の細線 */
export function kotobaBand(x: CanvasRenderingContext2D, w: number, h: number, seed: number, alpha = 0.94, rules = true) {
  const R = rng(seed);
  const path = new Path2D();
  path.moveTo(3, 0.6);
  for (let xx = 3; xx <= w - 3; xx += 6) path.lineTo(xx, 0.6 + R() * 0.5);
  for (let yy = 0.6; yy <= h - 0.6; yy += 2.2) path.lineTo(w - 0.6 - R() * 2.4, yy);
  for (let xx = w - 3; xx >= 3; xx -= 6) path.lineTo(xx, h - 0.6 - R() * 0.5);
  for (let yy = h - 0.6; yy >= 0.6; yy -= 2.2) path.lineTo(0.6 + R() * 2.4, yy);
  path.closePath();
  x.save(); x.clip(path);
  x.globalAlpha = alpha; x.fillStyle = P.torinoko; x.fillRect(0, 0, w, h); x.globalAlpha = 1;
  // 雲母引きの淡い横のむら
  for (let i = 0; i < 3; i++) { x.fillStyle = rgba('#ffffff', 0.08 + R() * 0.06); x.fillRect(0, R() * h, w, 1 + R() * 3); }
  fibers(x, R, w, h);
  const ew = Math.min(22, w * 0.16);
  sunago(x, R, 0, 0, ew, h, 5, 0.95); sunago(x, R, w - ew, 0, ew, h, 5, 0.95);
  x.restore();
  if (rules && h >= 15) {
    x.strokeStyle = P.kindei; x.lineWidth = 0.7; x.beginPath();
    x.moveTo(ew * 0.7, 2.6); x.lineTo(w - ew * 0.7, 2.6); x.moveTo(ew * 0.7, h - 2.6); x.lineTo(w - ew * 0.7, h - 2.6); x.stroke();
  }
  x.strokeStyle = rgba(P.sumi, 0.85); x.lineWidth = 0.7; x.stroke(path);
}
/** 朱の方印（白文: 朱の地に字を白く抜く）。字はオリジナルの「紡」 */
function seal(x: CanvasRenderingContext2D, cx: number, cy: number, size: number, seed: number) {
  const R = rng(seed), hs = size / 2;
  x.fillStyle = P.shu; x.beginPath();
  x.moveTo(cx - hs + R(), cy - hs + R()); x.lineTo(cx + hs - R(), cy - hs + R()); x.lineTo(cx + hs - R(), cy + hs - R()); x.lineTo(cx - hs + R(), cy + hs - R()); x.closePath(); x.fill();
  x.strokeStyle = P.gofun; x.lineWidth = Math.max(0.6, size * 0.05); x.strokeRect(cx - hs + size * 0.12, cy - hs + size * 0.12, size * 0.76, size * 0.76);
  x.font = fontM(Math.round(size * 0.62), true); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = P.gofun; x.fillText('紡', cx, cy + size * 0.04);
  x.textBaseline = 'alphabetic';
  // 印肉のかすれ（朱の上に地の色の点）
  for (let i = 0; i < size * 1.5; i++) { x.fillStyle = rgba(P.torinoko, 0.5 + R() * 0.4); x.fillRect(cx - hs + R() * size, cy - hs + R() * size, 0.6 + R() * 0.8, 0.6); }
}
/** 色紙形の角の金泥 */
function goldCorners(x: CanvasRenderingContext2D, w: number, h: number, len = 5, lw = 1.2) {
  x.strokeStyle = P.kindei; x.lineWidth = lw;
  for (const [cx, cy, dx, dy] of [[1.5, 1.5, 1, 1], [w - 1.5, 1.5, -1, 1], [1.5, h - 1.5, 1, -1], [w - 1.5, h - 1.5, -1, -1]]) { x.beginPath(); x.moveTo(cx + dx * len, cy); x.lineTo(cx, cy); x.lineTo(cx, cy + dy * len); x.stroke(); }
}
/** 机（暗い漆の地に木目）。タイトルとエンディングの台 */
function desk(x: CanvasRenderingContext2D, w: number, h: number) {
  const R = rng(77);
  x.fillStyle = '#1a1411'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    const y0 = R() * h; x.strokeStyle = rgba(R() < 0.6 ? '#3a2a1e' : '#0c0907', 0.5); x.lineWidth = 0.5 + R();
    x.beginPath(); x.moveTo(0, y0); for (let xx = 0; xx <= w; xx += 24) x.lineTo(xx, y0 + Math.sin(xx * 0.01 + i) * 2 + (R() - 0.5)); x.stroke();
  }
  const gr = x.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.62);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)');
  x.fillStyle = gr; x.fillRect(0, 0, w, h);
}
const sel = (ctx: CanvasRenderingContext2D, x: number, y: number) => knot(ctx, x, y, 1.05, P.shu, false);

// ---------------------------------------------------------------- タイトル: 絵巻が右から左へ開く
// 巻物の寸法（論理）: 左端 X0、上端 Y0。右から 表紙（錦）→ 見返し（金砂子）→ 本紙
const X0 = 16, Y0 = 20, SW = 448, SH = 214, COVER = 30, MIKAESHI = 116;
const PAPER_W = SW - COVER - MIKAESHI;
function bakeScroll(x: CanvasRenderingContext2D) {
  const R = rng(1203);
  // 本紙（鳥の子）
  x.fillStyle = P.torinoko; x.fillRect(0, 0, PAPER_W, SH);
  fibers(x, R, PAPER_W, SH, 40, 0.14);
  // 料紙の継ぎ目
  x.fillStyle = rgba('#7a6440', 0.12); x.fillRect(196, 0, 1.2, SH);
  // すやり霞（胡粉の長い帯＋縁に金砂子）
  for (const [y, x0, x1, hh] of [[16, -10, 200, 13], [176, 60, PAPER_W + 10, 15], [150, -10, 90, 11]] as const) {
    x.fillStyle = rgba(P.gofun, 0.55); x.beginPath(); x.roundRect(x0, y, x1 - x0, hh, hh / 2); x.fill();
    sunago(x, R, x0 + 6, y - 1, x1 - x0 - 12, 3, 9, 0.7); sunago(x, R, x0 + 6, y + hh - 2, x1 - x0 - 12, 3, 9, 0.7);
  }
  // 白描の糸車（薄墨）と、そこから右へ流れて綻ぶ藍の糸
  const wx = 58, wy = 104, wr = 30;
  x.strokeStyle = rgba(P.sumi, 0.42); x.lineWidth = 0.9;
  x.beginPath(); x.arc(wx, wy, wr, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 0.6; x.beginPath(); x.arc(wx, wy, wr - 3, 0, Math.PI * 2); x.stroke();
  x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2; x.moveTo(wx + Math.cos(a) * 3, wy + Math.sin(a) * 3); x.lineTo(wx + Math.cos(a) * (wr - 3), wy + Math.sin(a) * (wr - 3)); } x.stroke();
  x.beginPath(); x.arc(wx, wy, 3, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 1.1; x.beginPath(); x.moveTo(wx - 4, wy + 2); x.lineTo(wx - 20, wy + 50); x.moveTo(wx + 4, wy + 2); x.lineTo(wx + 20, wy + 50); x.moveTo(wx - 30, wy + 50); x.lineTo(wx + 34, wy + 50); x.stroke();
  // 糸（藍）: 車の縁から本紙を横切り、詞書の手前でほどける
  x.strokeStyle = rgba(P.ai, 0.75); x.lineWidth = 0.9;
  x.beginPath(); x.moveTo(wx + wr * 0.6, wy - wr * 0.8);
  x.bezierCurveTo(120, 52, 170, 92, 214, 70); x.stroke();
  x.lineWidth = 0.45;
  for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(214, 70); x.quadraticCurveTo(228 + i * 3, 62 + i * 5, 238 + i * 6 + R() * 4, 66 + i * 7 + R() * 3); x.stroke(); }
  // 天地の端（料紙の縁）
  x.fillStyle = rgba('#7a6440', 0.18); x.fillRect(0, 0, PAPER_W, 1.5); x.fillRect(0, SH - 1.5, PAPER_W, 1.5);
  // 詞書の 2 行（縦書き、右から読む）
  textV(x, 'ほどけていく布の世界を、', PAPER_W - 12, 22, rgba(P.sumi, 0.78), 9, 1.12);
  textV(x, '糸の力で縫い直す', PAPER_W - 25, 22, rgba(P.sumi, 0.78), 9, 1.12);

  // 見返し（金砂子・切箔・野毛）
  const mx = PAPER_W;
  x.fillStyle = mix(P.torinoko, P.kinpaku, 0.22); x.fillRect(mx, 0, MIKAESHI, SH);
  sunago(x, R, mx, 0, MIKAESHI, SH, 2.6, 1);
  for (let i = 0; i < 46; i++) { x.globalAlpha = 0.55 + R() * 0.35; x.fillStyle = R() < 0.6 ? P.kinpaku : P.kindei; const s = 2 + R() * 4; x.save(); x.translate(mx + R() * MIKAESHI, R() * SH); x.rotate(R()); x.fillRect(-s / 2, -s / 2, s, s); x.restore(); }
  x.globalAlpha = 1;
  // 題簽（縦の短冊）
  const tw = 36, th = 178, tx = mx + MIKAESHI / 2 - tw / 2, ty = 18;
  x.fillStyle = rgba('#000000', 0.12); x.fillRect(tx + 1.5, ty + 1.5, tw, th);
  x.fillStyle = '#efe5cc'; x.fillRect(tx, ty, tw, th);
  const R2 = rng(91); x.strokeStyle = rgba(P.kinpaku, 0.35); x.lineWidth = 0.5; // 雲母の地紋（唐草の点描）
  for (let i = 0; i < 40; i++) { const px = tx + 3 + R2() * (tw - 6), py = ty + 3 + R2() * (th - 6); x.beginPath(); x.arc(px, py, 1.2 + R2() * 1.5, R2() * 6, R2() * 6 + 2.5); x.stroke(); }
  x.strokeStyle = P.kindei; x.lineWidth = 1; x.strokeRect(tx + 0.5, ty + 0.5, tw - 1, th - 1);
  x.strokeStyle = rgba(P.sumi, 0.7); x.lineWidth = 0.5; x.strokeRect(tx + 2.5, ty + 2.5, tw - 5, th - 5);
  textV(x, '綻び織りのツムギ', tx + tw / 2, ty + 9, P.sumi, 19, 1.04, true);

  // 表紙（錦）: 紺地に金の花菱、右端に八双
  const cx0 = mx + MIKAESHI;
  x.fillStyle = '#1d2747'; x.fillRect(cx0, 0, COVER, SH);
  x.strokeStyle = rgba(P.kindei, 0.65); x.lineWidth = 0.5;
  for (let yy = 6; yy < SH; yy += 10) for (let xx = cx0 + 6 + ((yy / 10) % 2) * 5; xx < cx0 + COVER - 3; xx += 10) {
    x.beginPath(); x.moveTo(xx, yy - 2.6); x.lineTo(xx + 2.6, yy); x.lineTo(xx, yy + 2.6); x.lineTo(xx - 2.6, yy); x.closePath(); x.stroke();
    x.fillStyle = rgba(P.kinpaku, 0.6); x.fillRect(xx - 0.5, yy - 0.5, 1, 1);
  }
  x.fillStyle = P.kindei; x.fillRect(cx0, 0, 0.8, SH);
  x.fillStyle = P.hiwada; x.fillRect(cx0 + COVER - 4, 0, 4, SH);
  x.fillStyle = rgba(P.kinpaku, 0.8); x.fillRect(cx0 + COVER - 4, 0, 4, 1.2); x.fillRect(cx0 + COVER - 4, SH - 1.2, 4, 1.2);
  x.strokeStyle = P.sumi; x.lineWidth = 0.6; x.strokeRect(cx0 + COVER - 3.7, 0.3, 3.4, SH - 0.6);
  // 天地の墨の細線（巻物の外形）
  x.strokeStyle = rgba(P.sumi, 0.55); x.lineWidth = 0.6; x.beginPath(); x.moveTo(0, 0.3); x.lineTo(SW, 0.3); x.moveTo(0, SH - 0.3); x.lineTo(SW, SH - 0.3); x.stroke();
}
/** 巻いた部分（軸）: 紙の層の線、両端に軸首 */
function bakeRoll(x: CanvasRenderingContext2D, w: number, h: number) {
  const gr = x.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, '#9c8a66'); gr.addColorStop(0.35, '#eadbb6'); gr.addColorStop(0.7, '#d0bd92'); gr.addColorStop(1, '#7c6a4a');
  x.fillStyle = gr; x.fillRect(0, 5, w, h - 10);
  x.strokeStyle = rgba('#5a4a30', 0.35); x.lineWidth = 0.4;
  for (let i = 2; i < w; i += 1.6) { x.beginPath(); x.moveTo(i, 5); x.lineTo(i, h - 5); x.stroke(); }
  x.strokeStyle = P.sumi; x.lineWidth = 0.7; x.strokeRect(0.35, 5, w - 0.7, h - 10);
  for (const y of [0, h - 5]) { // 軸首（黒漆に金の口金）
    x.fillStyle = '#231a14'; x.beginPath(); x.roundRect(w / 2 - 3, y, 6, 5, 1.5); x.fill();
    x.fillStyle = P.kindei; x.fillRect(w / 2 - 3, y === 0 ? 4 : h - 5, 6, 1);
  }
}
const titleOpen = { at: -1, last: -1 };
export interface TitleView { options: string[]; sel: number; confirm: boolean; confirmSel: number; clear: { time: string; collected: number; deaths: number; now: number; total: number } | null; artNote: string; keys: string }
export function drawTitleArt(ctx: CanvasRenderingContext2D, time: number, v: TitleView) {
  const s = scaleOf(ctx);
  if (titleOpen.at < 0 || time - titleOpen.last > 0.4 || time < titleOpen.at) titleOpen.at = time;
  titleOpen.last = time;
  const k = Math.max(0, Math.min(1, (time - titleOpen.at - 0.2) / 1.5)), e = 1 - (1 - k) ** 3;
  put(ctx, cachedUI('desk', VIEW_W, VIEW_H, s, (x) => desk(x, VIEW_W, VIEW_H)), 0, 0);
  const scroll = cachedUI('scroll', SW, SH, s, bakeScroll);
  // 右から開く: 表紙だけの状態 → 左端の軸が左へ動いて本紙が現れる
  const rw = COVER + (SW - COVER) * e, lx = X0 + SW - rw;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(lx + 2, Y0 + 3, rw, SH); // 影（ぼかさない）
  putPart(ctx, scroll, SW - rw, 0, rw, SH, lx, Y0);
  // 巻いた紙の太さ（開くほど細る）。0.5px 刻みに丸めて焼く（キャッシュの鍵と焼く幅を同じ値に: review/art-1 軽-1。開く間に焼くのは最大 9 枚）
  const RW = Math.round((10 + 4 * (1 - e)) * 2) / 2;
  put(ctx, cachedUI('roll', RW, SH + 10, s, (x) => bakeRoll(x, RW, SH + 10)), lx - RW + 1, Y0 - 5);

  // 本紙の上の文字（開き終わる頃に現れる）
  const a = Math.max(0, Math.min(1, (k - 0.7) / 0.3));
  if (a > 0) {
    ctx.save(); ctx.globalAlpha = a;
    const mx = X0 + 132, my = Y0 + 116;
    v.options.forEach((o, i) => {
      const y = my + i * 22, on = i === v.sel;
      textM(ctx, o, mx, y, on ? P.sumi : P.usuzumi, 'left', 13, on);
      if (on && !v.confirm) { sel(ctx, mx - 11, y - 5.5); ctx.fillStyle = rgba(P.shu, 0.75); ctx.fillRect(mx, y + 4, ctx.measureText(o).width, 0.8); }
    });
    if (v.clear) { // クリアの印: 朱の方印＋奥書ふうの記録
      const c = v.clear, sx = X0 + 22, sy = Y0 + SH - 30;
      put(ctx, cachedUI('titleSeal', 20, 20, s, (x) => seal(x, 10, 10, 18, 5)), sx - 10, sy - 10);
      textM(ctx, '縫い留め済み', sx + 16, sy - 2, P.sumi, 'left', 9);
      textM(ctx, `初回 ${c.time}　収集 ${c.collected}/${c.total}　死亡 ${c.deaths}（いま ${c.now}/${c.total}）`, sx + 16, sy + 9, P.usuzumi, 'left', 8);
    }
    if (v.confirm) {
      ctx.fillStyle = rgba(P.gofun, 0.45); ctx.fillRect(X0, Y0, SW, SH);
      const pw = 210, ph = 62, px = VIEW_W / 2 - pw / 2 - 40, py = my - 30;
      put(ctx, cachedUI('confirm', pw, ph, s, (x) => { kotobaBand(x, pw, ph, 404, 1); textM(x, 'セーブを上書きしますか？', pw / 2, 24, P.sumi, 'center', 11); }), px, py);
      ['はい', 'いいえ'].forEach((o, i) => {
        const xx = px + pw / 2 + (i === 0 ? -38 : 38), on = v.confirmSel === i;
        textM(ctx, o, xx, py + 47, on ? P.sumi : P.usuzumi, 'center', 11, on);
        if (on) sel(ctx, xx - ctx.measureText(o).width / 2 - 9, py + 42);
      });
    }
    ctx.restore();
  }
  ctx.save(); ctx.globalAlpha = 0.75;
  textM(ctx, v.artNote, VIEW_W / 2, VIEW_H - 22, mix(P.torinoko, '#1a1411', 0.3), 'center', 8);
  textM(ctx, v.keys, VIEW_W / 2, VIEW_H - 9, mix(P.torinoko, '#1a1411', 0.3), 'center', 8);
  ctx.restore();
}

// ---------------------------------------------------------------- 一時停止: 胡粉の霞（α0.6）＋中央に料紙の短冊
export interface PauseView { options: string[]; sel: number; stats: string }
export function drawPauseArt(ctx: CanvasRenderingContext2D, v: PauseView) {
  const s = scaleOf(ctx);
  ctx.fillStyle = rgba(P.gofun, 0.6); ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const pw = 204, ph = 150, px = VIEW_W / 2 - pw / 2, py = 58;
  put(ctx, cachedUI('pause', pw, ph, s, (x) => {
    paperBand(x, pw, ph, 0.97, 212); goldCorners(x, pw, ph, 7);
    textM(x, '中　断', pw / 2, 26, P.sumi, 'center', 14, true);
    x.strokeStyle = P.kindei; x.lineWidth = 0.8; x.beginPath(); x.moveTo(30, 34); x.lineTo(pw - 30, 34); x.moveTo(30, ph - 26); x.lineTo(pw - 30, ph - 26); x.stroke();
  }), px, py);
  v.options.forEach((o, i) => {
    const y = py + 56 + i * (v.options.length > 5 ? 13 : v.options.length > 4 ? 15 : 18), on = i === v.sel, tx = px + 66; // 5 項目（タッチ端末の「操作の設定」）は詰める
    textM(ctx, o, tx, y, on ? P.sumi : P.usuzumi, 'left', 11, on);
    if (on) sel(ctx, tx - 10, y - 5);
  });
  textM(ctx, v.stats, px + pw / 2, py + ph - 11, P.usuzumi, 'center', 8);
}

// ---------------------------------------------------------------- 地図: 絵図
/** 絵図の部屋の色（岩絵具の淡彩。朱は現在地と選択だけに取っておく） */
const MAP_TINT: Record<string, string> = { A1: '#b8986a', A2: '#5873b0', A3: '#a06048', A4: '#558a5c', A5: '#76707e', A6: '#b8902e', A7: '#93b2c4', A8: '#6e4a8a' };
export interface MapLayout { ox: number; oy: number; CW: number; CH: number; top: number; availH: number }
function bakeMapPaper(x: CanvasRenderingContext2D) {
  const R = rng(616);
  x.fillStyle = P.torinoko; x.fillRect(0, 0, VIEW_W, VIEW_H);
  fibers(x, R, VIEW_W, VIEW_H, 30, 0.13);
  // 縁の金砂子と金泥の二重の界線
  sunago(x, R, 0, 0, VIEW_W, 7, 5, 0.9); sunago(x, R, 0, VIEW_H - 7, VIEW_W, 7, 5, 0.9);
  sunago(x, R, 0, 0, 7, VIEW_H, 5, 0.9); sunago(x, R, VIEW_W - 7, 0, 7, VIEW_H, 5, 0.9);
  x.strokeStyle = P.kindei; x.lineWidth = 1; x.strokeRect(7.5, 7.5, VIEW_W - 15, VIEW_H - 15);
  x.lineWidth = 0.5; x.strokeRect(9.5, 9.5, VIEW_W - 19, VIEW_H - 19);
}
function wheelIcon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
  const d = r * 0.7; ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d); ctx.moveTo(x - d, y + d); ctx.lineTo(x + d, y - d);
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.6; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 0.8; ctx.stroke();
}
function spinIcon(ctx: CanvasRenderingContext2D, x: number, y: number) { // 糸車: 胡粉の輪に墨の芯
  ctx.beginPath(); ctx.arc(x, y, 1.9, 0, Math.PI * 2); ctx.fillStyle = P.gofun; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.stroke();
  ctx.fillStyle = P.sumi; ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
}
function goldDot(ctx: CanvasRenderingContext2D, x: number, y: number, col: string) {
  ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.stroke();
}
export function drawMapArt(ctx: CanvasRenderingContext2D, g: Game, time: number, L: MapLayout, total: number, timeStr: string) {
  const st = g.st, cur = g.room.def, s = scaleOf(ctx);
  const { ox, oy, CW, CH, top, availH } = L;
  put(ctx, cachedUI('mapPaper', VIEW_W, VIEW_H, s, bakeMapPaper), 0, 0);
  // 題簽（左上）
  put(ctx, cachedUI('mapTitle', 46, 17, s, (x) => { paperBand(x, 46, 17, 0.95, 61); goldCorners(x, 46, 17, 4, 1); textM(x, '地図', 23, 12.5, P.sumi, 'center', 11, true); }), 14, 6);
  // 凡例（右上）
  {
    let lx = VIEW_W - 16; const ly = 15;
    const items: [string, (x: number) => void][] = [
      ['見かけた品', (x) => goldDot(ctx, x, ly - 3, P.kinpaku)],
      ['結び目', (x) => knot(ctx, x, ly - 4, 0.55, P.suou, false)],
      ['渡し機', (x) => wheelIcon(ctx, x, ly - 3, 2.6, P.kindei)],
      ['糸車', (x) => spinIcon(ctx, x, ly - 3)],
      ['現在地', (x) => { ctx.beginPath(); ctx.arc(x, ly - 3, 2, 0, Math.PI * 2); ctx.fillStyle = P.shu; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke(); }],
    ];
    ctx.font = fontM(8);
    for (const [label, icon] of items) {
      const w = ctx.measureText(label).width;
      textM(ctx, label, lx, ly, P.usuzumi, 'right', 8); icon(lx - w - 5); lx -= w + 16;
    }
  }
  const warpSel = g.mapWarp ? g.warpList()[g.mapSel] : undefined;
  ctx.save(); ctx.beginPath(); ctx.rect(11, top - 4, VIEW_W - 22, availH + 8); ctx.clip();
  // 1) 色紙形（部屋）
  for (const r of ROOM_LIST) {
    const visited = st.visited.has(r.id), mapped = st.hasMap(r.area);
    if (!visited && !mapped) continue;
    const x = ox + r.gx * CW, y = oy + r.gy * CH, w = r.w * CW, h = r.h * CH;
    if (visited) {
      ctx.fillStyle = mix(MAP_TINT[r.area] ?? '#a09070', P.torinoko, 0.12); ctx.fillRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.fillStyle = rgba('#ffffff', 0.14); ctx.fillRect(x + 1, y + 1, w - 2, Math.min(1.4, h / 4)); // 色紙の天の明るみ
      ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    } else {
      ctx.save(); ctx.setLineDash([1.6, 1.2]); ctx.strokeStyle = rgba(P.usuzumi, 0.75); ctx.lineWidth = 0.6; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); ctx.restore();
    }
  }
  // 2) 出入口（色紙の縁を料紙の色で切る）
  ctx.fillStyle = P.torinoko;
  for (const r of ROOM_LIST) {
    if (!st.visited.has(r.id)) continue;
    const x = ox + r.gx * CW, y = oy + r.gy * CH, w = r.w * CW, h = r.h * CH;
    for (const e of r.exits) {
      if (e.side === 'L') ctx.fillRect(x - 0.5, y + (e.at + 0.5) / 17 * CH, 1.6, Math.max(1, 3 / 17 * CH));
      if (e.side === 'R') ctx.fillRect(x + w - 1.1, y + (e.at + 0.5) / 17 * CH, 1.6, Math.max(1, 3 / 17 * CH));
      if (e.side === 'U') ctx.fillRect(x + (e.at + 0.5) / 30 * CW, y - 0.5, Math.max(1, 3 / 30 * CW), 1.6);
      if (e.side === 'D') ctx.fillRect(x + (e.at + 0.5) / 30 * CW, y + h - 1.1, Math.max(1, 3 / 30 * CW), 1.6);
    }
  }
  // 3) 印（糸車・渡し機・結び目・金砂子の点）
  let selBox: number[] | null = null;
  for (const r of ROOM_LIST) {
    const visited = st.visited.has(r.id), mapped = st.hasMap(r.area);
    if (!visited && !mapped) continue;
    const x = ox + r.gx * CW, y = oy + r.gy * CH, w = r.w * CW, h = r.h * CH;
    for (const e of r.entities) {
      const ex = x + e.x / 30 * CW, ey = y + e.y / 17 * CH;
      if (e.kind === 'save' && visited) spinIcon(ctx, ex, ey);
      if (e.kind === 'warp') {
        wheelIcon(ctx, ex, ey, 2.6, st.warps.has(r.area) ? P.kindei : P.gindei);
        if (warpSel && warpSel.room === r.id) selBox = [x, y, w, h];
      }
      if (e.kind === 'boss' && !st.bosses.has(e.props?.id)) { // 目的が「大鼠」の間は B1 の印を目的の色（朱）に（OPENING W7）
        const goal = e.props?.id === 'B1' && g.story?.objective()?.id === 'chase';
        knot(ctx, ex, ey - 1, goal ? 0.75 : 0.55, goal ? P.shu : P.suou, false);
      }
      if (e.kind === 'item' && !st.has(e.props?.id)) {
        const seen = st.seenItems.has(e.props?.id);
        if (seen || (st.has('P05') && mapped)) goldDot(ctx, ex, ey, seen ? P.kinpaku : P.gindei);
      }
    }
  }
  // 4) 渡し機の選択: 金泥の枠＋左上に朱の結び（点滅させない）
  if (selBox) {
    const [x, y, w, h] = selBox;
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 2.4; ctx.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
    ctx.strokeStyle = P.kinpaku; ctx.lineWidth = 1.2; ctx.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
    sel(ctx, x - 5, y - 4);
  }
  // 5) 現在地: 朱の点の点滅（墨の輪で地図の色から離す）
  if (Math.floor(time * 3) % 2 === 0) {
    const p = g.player, x = ox + cur.gx * CW + p.cx / 480 * CW, y = oy + cur.gy * CH + p.cy / 272 * CH;
    ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fillStyle = P.shu; ctx.fill(); ctx.strokeStyle = P.gofun; ctx.lineWidth = 0.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 2.9, 0, Math.PI * 2); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.stroke();
  }
  ctx.restore();
  // 右下: 収集率・時間を落款風の朱枠に
  {
    const bw = 104, bh = 28, bx = VIEW_W - bw - 14, by = VIEW_H - bh - 12;
    ctx.fillStyle = rgba(P.gofun, 0.5); ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = P.shu; ctx.lineWidth = 1.2; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.lineWidth = 0.5; ctx.strokeRect(bx + 2.5, by + 2.5, bw - 5, bh - 5);
    textM(ctx, '収集', bx + 8, by + 12, P.usuzumi, 'left', 8); textM(ctx, `${st.collected} / ${total}`, bx + bw - 8, by + 12, P.sumi, 'right', 10);
    textM(ctx, '時間', bx + 8, by + 23, P.usuzumi, 'left', 8); textM(ctx, timeStr, bx + bw - 8, by + 23, P.sumi, 'right', 10);
  }
  // 左下: 操作（渡し機を選んでいる時は行き先の名を群青で）
  if (g.mapWarp) {
    const list = g.warpList(), w = list[g.mapSel];
    if (w) {
      const nm = AREAS[w.area as keyof typeof AREAS].name;
      textM(ctx, '渡し機', 16, VIEW_H - 16, P.usuzumi, 'left', 9);
      textM(ctx, nm, 48, VIEW_H - 16, P.gunjo, 'left', 11, true);
      ctx.font = fontM(11, true); const nx = 48 + ctx.measureText(nm).width + 8;
      textM(ctx, hintText('warpOps', g.input), nx, VIEW_H - 16, P.usuzumi, 'left', 9);
    } else textM(ctx, '渡し機がまだない', 16, VIEW_H - 16, P.usuzumi, 'left', 9);
  } else textM(ctx, hintText('mapClose', g.input), 16, VIEW_H - 16, P.usuzumi, 'left', 9);
}

// ---------------------------------------------------------------- エンディング: 布が閉じる → 縫い目に結び目 → 絵巻が巻き取られ、奥書と朱の方印
function bakeCloth(x: CanvasRenderingContext2D, w: number, h: number, side: number) {
  const R = rng(side < 0 ? 31 : 37);
  x.fillStyle = P.kinu; x.fillRect(0, 0, w, h);
  x.lineWidth = 0.4;
  // 絹目（規則的な格子に見えないよう、太さと濃さを揺らす）
  for (let i = 0; i < w; i += 1.5) { x.strokeStyle = rgba(R() < 0.5 ? '#ffffff' : '#8a7650', 0.03 + R() * 0.05); x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
  for (let j = 0; j < h; j += 3 + R() * 6) { x.strokeStyle = rgba('#8a7650', 0.04 + R() * 0.06); x.lineWidth = 0.3 + R() * 0.6; x.beginPath(); x.moveTo(0, j); x.lineTo(w, j + (R() - 0.5)); x.stroke(); }
  x.lineWidth = 0.4;
  // 刺繍の雲（金糸）
  x.strokeStyle = rgba(P.kindei, 0.5); x.lineWidth = 0.7;
  for (let i = 0; i < 7; i++) { // 瑞雲: 三つの頭と、尾を引く底の線
    const cx = R() * w, cy = R() * h, r = 5 + R() * 6;
    x.beginPath(); x.moveTo(cx - r * 1.9, cy + r * 0.3);
    x.arc(cx - r * 1.1, cy + r * 0.3, r * 0.75, Math.PI, Math.PI * 1.9); x.arc(cx, cy, r, Math.PI * 1.15, Math.PI * 1.9); x.arc(cx + r * 1.2, cy + r * 0.35, r * 0.65, Math.PI * 1.2, 0);
    x.moveTo(cx - r * 1.9, cy + r * 0.3); x.lineTo(cx + r * 1.85, cy + r * 0.35); x.quadraticCurveTo(cx + r * 3, cy + r * 0.6, cx + r * 3.6, cy - r * 0.1);
    x.stroke();
  }
  // 合わせ目のほつれ（内側の縁）
  const ex = side < 0 ? w : 0, dir = side < 0 ? -1 : 1;
  x.strokeStyle = rgba(P.usuzumi, 0.7); x.lineWidth = 0.4;
  for (let y = 2; y < h; y += 3 + R() * 3) { x.beginPath(); x.moveTo(ex + dir * 1, y); x.quadraticCurveTo(ex - dir * (2 + R() * 3), y + R() * 2, ex - dir * (3 + R() * 4), y + (R() - 0.5) * 4); x.stroke(); }
  x.fillStyle = rgba(P.sumi, 0.5); x.fillRect(side < 0 ? w - 0.8 : 0, 0, 0.8, h);
}
function bakeOkugaki(x: CanvasRenderingContext2D, w: number, h: number, lines: string[]) {
  kotobaBand(x, w, h, 808, 0.98);
  textM(x, '綻びは縫い留められ、布は閉じた', w / 2, 32, P.sumi, 'center', 14, true);
  textM(x, '― 綻び織りのツムギ　おしまい ―', w / 2, 50, P.taisha, 'center', 10);
  x.strokeStyle = P.kindei; x.lineWidth = 0.7; x.beginPath(); x.moveTo(40, 60); x.lineTo(w - 40, 60); x.stroke();
  textM(x, '奥書', 30, 84, P.usuzumi, 'left', 9);
  lines.forEach((ln, i) => {
    const [k, v] = ln.split('\t');
    textM(x, k, 70, 84 + i * 20, P.usuzumi, 'left', 10);
    textM(x, v, w - 76, 84 + i * 20, P.sumi, 'right', 12);
    x.strokeStyle = rgba(P.usuzumi, 0.35); x.lineWidth = 0.4; x.setLineDash([1.5, 2]); x.beginPath(); x.moveTo(70, 88 + i * 20); x.lineTo(w - 76, 88 + i * 20); x.stroke(); x.setLineDash([]);
  });
  seal(x, w - 40, h - 36, 28, 9);
}
export interface EndingView { t: number; stats: string[]; prompt: string }
export function drawEndingArt(ctx: CanvasRenderingContext2D, v: EndingView) {
  const t = v.t, W = VIEW_W, H = VIEW_H, s = scaleOf(ctx);
  if (t < 1.5) { ctx.fillStyle = rgba(P.gofun, Math.min(1, t / 1.2)); ctx.fillRect(0, 0, W, H); return; }
  const roll0 = 6.0, roll1 = 6.9;
  const rk = Math.max(0, Math.min(1, (t - roll0) / (roll1 - roll0))), re = rk * rk * (3 - 2 * rk);
  // 下地: 巻き取りが始まるまでは霞んだ世界、始まったら机と奥書
  if (rk <= 0) { ctx.fillStyle = mix(P.gofun, P.torinoko, Math.min(1, (t - 1.5) / 3)); ctx.fillRect(0, 0, W, H); }
  else {
    put(ctx, cachedUI('desk', W, H, s, (x) => desk(x, W, H)), 0, 0);
    const ow = 300, oh = 170;
    put(ctx, cachedUI('okugaki:' + v.stats.join('|'), ow, oh, s, (x) => bakeOkugaki(x, ow, oh, v.stats)), W / 2 - ow / 2, 42);
    if (t > 7) { ctx.save(); ctx.globalAlpha = Math.min(1, (t - 7) / 0.4) * 0.8; textM(ctx, v.prompt, W / 2, H - 30, mix(P.torinoko, '#1a1411', 0.25), 'center', 8); ctx.restore(); }
  }
  const k = Math.min(1, (t - 1.5) / 3), e = 1 - (1 - k) * (1 - k), half = Math.round(W / 2 * e);
  const L = cachedUI('clothL', W / 2, H, s, (x) => bakeCloth(x, W / 2, H, -1)), Rr = cachedUI('clothR', W / 2, H, s, (x) => bakeCloth(x, W / 2, H, 1));
  const rollX = W * re; // 巻き取り: 左から右へ、軸が布を巻いていく
  ctx.save(); ctx.beginPath(); ctx.rect(rollX, 0, W - rollX, H); ctx.clip();
  if (half > 0) { putPart(ctx, L, W / 2 - half, 0, half, H, 0, 0); putPart(ctx, Rr, 0, 0, half, H, W - half, 0); }
  // 縫い目（金糸の千鳥がけ）と結び目 8 つ（最後のひとつが朱＝最後の結び目）
  if (k >= 1) {
    const sk = Math.min(1, (t - 4.5) / 1.2);
    ctx.beginPath();
    for (let y = 0; y < H * sk; y += 8) { ctx.moveTo(W / 2 - 4, y); ctx.lineTo(W / 2 + 4, y + 8); }
    ctx.strokeStyle = P.sumi; ctx.lineWidth = 2; ctx.stroke(); ctx.strokeStyle = P.kinpaku; ctx.lineWidth = 1; ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const y = 20 + i * (H - 40) / 7; if (y > H * sk) break;
      knot(ctx, W / 2, y - 1, 1.1, i === 7 ? P.shu : P.kinpaku, false);
    }
  }
  ctx.restore();
  if (rk > 0 && rk < 1) { // 軸（巻いた布の太さが増す）
    const rw = 8 + 10 * re;
    put(ctx, cachedUI('endRoll:' + Math.round(rw), Math.round(rw), H + 10, s, (x) => bakeRoll(x, Math.round(rw), H + 10)), rollX - Math.round(rw) / 2, -5);
  }
}

// ---------------------------------------------------------------- 文字の幅に合わせて折り返す詞書の帯（案内文・トースト）
/** 画面の内に収まる幅で、必要なら 2 行に（釣り合うように）折り返した詞書の帯を焼く（文言ごとに 1 回だけ）。返り値の w/h で中央に置く */
const toastCache = new Map<string, Baked>();
let probeX: CanvasRenderingContext2D | null = null;
export function kotobaToast(s: number, key: string, msg: string, size: number, minW: number): Baked {
  const ck = key + ':' + msg + '@' + s + ':' + size + ':' + minW;
  const hit = toastCache.get(ck); if (hit) return hit;
  const probe = probeX ??= bake(1, 1, 1).x;
  const maxW = VIEW_W - 16, pad = 26;
  probe.font = fontM(size);
  const one = probe.measureText(msg).width;
  let lines = [msg];
  if (one + pad > maxW) {
    lines = wrapM(probe, msg, Math.ceil(one / 2 + size * 1.5), size);
    if (lines.length > 2) lines = wrapM(probe, msg, maxW - pad, size);
  }
  probe.font = fontM(size);
  let lw = 0; for (const ln of lines) lw = Math.max(lw, probe.measureText(ln).width);
  const w = Math.min(maxW, Math.max(minW, Math.ceil(lw + pad))), lh = size + 4, h = Math.ceil(lines.length * lh + 9);
  const b = bake(w, h, s);
  kotobaBand(b.x, w, h, hashStr(msg), 0.93, h >= 15);
  lines.forEach((ln, i) => textM(b.x, ln, w / 2, 5 + size + i * lh - 0.5, P.sumi, 'center', size));
  toastCache.set(ck, b); if (toastCache.size > 40) toastCache.delete(toastCache.keys().next().value as string);
  return b;
}

// ---------------------------------------------------------------- エンディングの一段（ART_BIBLE §11.9 A-12、P2）
/** 背景（A1_02 の右画面の構図: 裂け目＝段階 5、要の柱 restored、干し布 still、朝のすやり霞）を焼く関数。index.ts が入れる（循環 import を避ける） */
let villageScene: ((x: CanvasRenderingContext2D, s: number) => void) | null = null;
export function setVillageScene(fn: (x: CanvasRenderingContext2D, s: number) => void) { villageScene = fn; }
/** 既存の drawEndingArt の前に呼ぶ一段（t は秒、dur は 2.5 か 1.0）。1 枚に焼いて（480×272、1 回だけ）、人物だけ毎フレーム */
export function drawEndingVillage(ctx: CanvasRenderingContext2D, t: number, dur: number, time: number, tx?: EndText, lines?: string[]) {
  const W = VIEW_W, H = VIEW_H, s = scaleOf(ctx);
  put(ctx, cachedUI('endVillage', W, H, s, (x) => { if (villageScene) villageScene(x, s); else { x.fillStyle = P.gofun; x.fillRect(0, 0, W, H); } }), 0, 0);
  // ヨリ（lookUp）と端切れ衆 4〜5 体（wave 2 体・idle）が東を向いて見上げる
  const fl = OP_DEMO.floor - OP_DEMO.camY, kx = OP_DEMO.kanameX - OP_DEMO.camX;
  ctx.save(); ctx.translate(0, 0);
  drawFolk(ctx, kx - 70, fl, 'mihari', 'idle', 1, time, 3);
  drawFolk(ctx, kx - 52, fl, 'hoshite', 'wave', 1, time + 0.3, 5);
  drawYori(ctx, kx - 32, fl, 'lookUp', 0, 1, time);
  drawFolk(ctx, kx - 14, fl, 'itoguruma', 'wave', 1, time + 0.7, 8);
  drawFolk(ctx, kx + 18, fl, 'monban', 'idle', 1, time + 1.1, 11);
  ctx.restore();
  // 語りの詞書（§11.7 a）
  const msg = (lines ?? ['布は閉じ、里に朝が来た。']).join(''), bw = 176, bh = 22;
  if (tx ? tx.chars > 0 : t > 0.4) { // 文は送り待ち（TEXT §2.6）: 字送り → 印 ▼
    const b = cachedUI('endVillageBand', bw, bh, s, (x) => { kotobaBand(x, bw, bh, hashStr(msg), 0.93, true); });
    ctx.save(); ctx.globalAlpha = tx ? 1 : Math.min(1, (t - 0.4) / 0.25); put(ctx, b, Math.round(W / 2 - bw / 2), 6);
    endLines(ctx, [msg], tx ? tx.chars : Infinity, W / 2, 21, 15, P.sumi, 11);
    if (tx && tx.wait >= 0) { drawWaitMark(ctx, Math.round(W / 2 + bw / 2) - 10, 6 + bh - 2, tx.wait, P.sumi); const L = endingLayout(2, lines ?? [msg], null, tx); if (L.nextRect && tx.next) drawNextCard(ctx, L.nextRect, tx.next); }
    ctx.restore();
  }
  // 0〜0.4 秒で胡粉から溶け出す（絵の終わりは最後の形で止まる: TEXT §2.6。送られるまで胡粉のフェードはしない）
  const a = t < 0.4 ? 1 - t / 0.4 : !tx && t > dur - 0.4 ? Math.min(1, (t - (dur - 0.4)) / 0.4) : 0;
  if (a > 0) { ctx.fillStyle = rgba(P.gofun, a); ctx.fillRect(0, 0, W, H); }
}

// ---------------------------------------------------------------- エンディングの 3 枚の一・二（STORY §8。P0: 本番の絵 ST-A18 までの代用）
/** 墨の地に要の結び目（既存の drawKanameKnot）を置き、語りの帯（kotobaBand）を重ねるだけ。i=0 縫い留め（結び目が締まる）、i=1 糸が還る（結び目から金の糸が四方へ） */
export function drawEndingSheet(ctx: CanvasRenderingContext2D, i: number, t: number, dur: number, lines: string[], voice: string[] | null, time: number, tx?: EndText) {
  const W = VIEW_W, H = VIEW_H, s = scaleOf(ctx), cx = W / 2, cy = H / 2 + 24;
  ctx.fillStyle = P.sumi; ctx.fillRect(0, 0, W, H);
  if (i === 1) { // 金の糸が四方の布地へ流れ出る
    const k = Math.min(1, t / Math.max(0.3, dur * 0.7));
    ctx.save(); ctx.strokeStyle = P.kinpaku; ctx.lineWidth = 0.8; ctx.globalAlpha = 0.85;
    for (let a = 0; a < 12; a++) { const th = (a / 12) * Math.PI * 2 + 0.2, r = 26 + k * 230; ctx.beginPath(); ctx.moveTo(cx + Math.cos(th) * 12, cy + Math.sin(th) * 12); ctx.quadraticCurveTo(cx + Math.cos(th + 0.3) * r * 0.5, cy + Math.sin(th + 0.3) * r * 0.5, cx + Math.cos(th) * r, cy + Math.sin(th) * r); ctx.stroke(); }
    ctx.restore();
  }
  const kk = i === 0 ? Math.min(1, t / Math.max(0.3, dur * 0.6)) : 1; // 一: 輪が 1 つずつ結ばれて締まる（ほどける動きの逆回し）
  drawKanameKnot(ctx, cx, cy, 24, kk < 1 ? 'unravel' : 'whole', kk < 1 ? 0.7 * (1 - kk) : 0, time);
  const bw = 220, bh = 12 + lines.length * 15;
  if ((tx ? tx.chars > 0 : t > 0.2) && lines.length) { // 文は送り待ち（TEXT §2.6）
    const msg = lines.join('/');
    const b = cachedUI('endSheetBand:' + msg, bw, bh, s, (x) => { kotobaBand(x, bw, bh, hashStr(msg), 0.93, true); });
    ctx.save(); ctx.globalAlpha = tx ? 1 : Math.min(1, (t - 0.2) / 0.25); put(ctx, b, Math.round(W / 2 - bw / 2), 6);
    endLines(ctx, lines, tx ? tx.chars : Infinity, W / 2, 22, 15, P.sumi, 11);
    if (tx && tx.wait >= 0 && !voice) { drawWaitMark(ctx, Math.round(W / 2 + bw / 2) - 10, 6 + bh - 2, tx.wait, P.sumi); const L = endingLayout(i, lines, null, tx); if (L.nextRect && tx.next) drawNextCard(ctx, L.nextRect, tx.next); }
    ctx.restore();
  }
  // ほどく者の最後の一言（d の色＝金泥の文字）。一枚目の 2 つ目の送りで本文の下に足す（TEXT §2.6）
  if (voice && (tx ? tx.vchars > 0 : t > dur * 0.5)) {
    ctx.save(); ctx.globalAlpha = tx ? 1 : Math.min(1, (t - dur * 0.5) / 0.3); endLines(ctx, voice, tx ? tx.vchars : Infinity, cx, cy + 46, 14, P.kindei, 10);
    if (tx && tx.wait >= 0) { // 印は字の右、札は字に重ならないよう印の下（TEXT §TX-2.3）
      const L = endingLayout(i, lines, voice, tx); drawWaitMark(ctx, L.markRect!.x, L.markRect!.y + 9, tx.wait, P.kindei);
      if (L.nextRect && tx.next) drawNextCard(ctx, L.nextRect, tx.next, P.kindei);
    }
    ctx.restore();
  }
  const a = t < 0.25 ? 1 - t / 0.25 : 0;
  if (a > 0) { ctx.fillStyle = rgba(P.sumi, a); ctx.fillRect(0, 0, W, H); }
}
