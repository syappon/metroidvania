// 物語（ART_BIBLE §12・STORY ST-1）の絵: 結び目の記憶の小窓、守り手の印、抜け殻、名札の布、ほどける大樹と背景の穴、ほどく者の手、
// 帰りの糸・芯へ引かれる糸、空席・灯・献花・ヨリの杖、遠景の芯、エンディング 3 枚、AD 確認用の storySheet。
// 描画関数は渡された値だけで絵を決める（ゲームの状態を書かない・Math.random を使わない。揺れは time と種から）
import { VIEW_H, VIEW_W } from '../constants';
import { AREA_ART, Baked, P, atL, bake, brush, harai, hashStr, hiso, inBand, mix, opBake, put, putPart, rgba, rng, scaleOf, skyBg, styleOf, sunago, toLab, withEdge } from './core';
import { SILK, drawKaname, drawKanamePull } from './opening';
import { drawCrowd, drawFolk, headTop, tailorOf, twisted, type FolkKind } from './npc';
import { decoAreaNow, drawDecoArt, setDecoArea } from './props';
import type { DecoDef } from '../rooms/types';

const TAU = Math.PI * 2;
const KURO = '#0c070c';
const D2R = Math.PI / 180;
type C = CanvasRenderingContext2D;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// ================================================================ 共通
/** エリアの線色（§12.0-2）: 暗い地の人物の外縁は銀泥（敵の金泥と分ける）。deco の線は表のとおり */
export const TALE_LINE: Record<string, string> = { A1: P.usuzumi, A2: P.gindei, A3: P.kinu, A4: P.byakuroku, A5: P.gindei, A6: P.usuzumi, A7: P.usuzumi, A8: P.gindei };
export { tailorOf };
/** 背景の帯の上端（§12.0-2 の表の deco の面）: 地 L + m に置いた色 */
function bandTop(c: string, area: string, lo: number, hi: number): string { const L = toLab(c)[0]; return inBand(atL(c, Math.max(lo, Math.min(hi, L))), area); }
const DECO_L: Record<string, [number, number]> = { A1: [64, 94], A2: [22, 30], A3: [22, 29], A4: [24, 32], A5: [18, 25], A6: [49, 79], A7: [70, 78], A8: [10, 17] };

/** すやり霞の小さな 1 本（記憶の小窓で顔の高さを切る）: 両端の丸い横長の帯、下辺がわずかに波打つ。グラデーションなし */
function kasumiBar(x: C, cx: number, cy: number, len: number, h: number, color: string, alpha: number) {
  const l = cx - len / 2, r = cx + len / 2, t = cy - h / 2, b = cy + h / 2, rad = h / 2;
  x.save(); x.globalAlpha = alpha; x.fillStyle = color; x.beginPath(); x.moveTo(l + rad, t);
  x.bezierCurveTo(l + len * 0.35, t - 0.8, l + len * 0.65, t + 0.8, r - rad, t);
  x.arc(r - rad, t + rad, rad, -Math.PI / 2, Math.PI / 2);
  const n = Math.max(2, Math.round(len / 14));
  for (let i = 1; i <= n; i++) { const px = r - rad - (len - 2 * rad) * (i / n); x.quadraticCurveTo(px + len / n / 2, b + (i % 2 ? 1.2 : -0.4), px, b); }
  x.arc(l + rad, t + rad, rad, Math.PI / 2, Math.PI * 1.5); x.closePath(); x.fill(); x.restore();
}
function line(x: C, pts: number[][], w: number, color: string = P.sumi) { x.strokeStyle = color; x.lineWidth = w; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); }
function poly(x: C, pts: number[][], fill: string | null, stroke: string | null, w = 0.7) {
  x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath();
  if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = w; x.stroke(); }
}

// ================================================================ 結び目の記憶の小窓 e（§12.6・§12.7）120×48
export type MemK = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const MEM_W = 120, MEM_H = 48;
/** 小窓の料紙（§12.1 の列）: k1〜3 鳥の子 L86 ／ k4〜6 古い鳥の子 L82 ／ k7 虫損のある生成り絹 L80 */
export function memPaper(k: number): string { return k >= 7 ? atL(P.kinu, 80) : k >= 4 ? atL(mix(P.torinoko, P.odo, 0.08), 82) : atL(P.torinoko, 86); }
/** 淡彩（§12.6: mix(色, 小窓の地, 0.65) の平塗り） */
const wash = (c: string, k: number) => mix(c, memPaper(k), 0.65);
const memCache = new Map<string, Baked>();
/** 小窓の 1 枚を焼く（k・scale ごとに 1 回）。枠の外のちぎれと界線の分だけ上下左右 3px の余白（置くときは -3,-3） */
export function bakeMemory(k: MemK, s: number): Baked {
  const key = k + '@' + s; const hit = memCache.get(key); if (hit) return hit;
  opBake.hit = true;
  const W = MEM_W, H = MEM_H, b = bake(W + 6, H + 6, s), x = b.x, R = rng(hashStr('memory' + k));
  x.translate(3, 3); x.lineJoin = 'round'; x.lineCap = 'round';
  // 料紙の縁を 2〜3px ちぎった形
  const edge = new Path2D(); edge.moveTo(1.5, 1 + R());
  for (let xx = 4; xx <= W - 2; xx += 3 + R() * 4) edge.lineTo(xx, 0.4 + R() * 1.6);
  for (let yy = 2; yy <= H - 2; yy += 2 + R() * 3) edge.lineTo(W - 0.4 - R() * 2.6, yy);
  for (let xx = W - 4; xx >= 2; xx -= 3 + R() * 4) edge.lineTo(xx, H - 0.4 - R() * 1.6);
  for (let yy = H - 2; yy >= 2; yy -= 2 + R() * 3) edge.lineTo(0.4 + R() * 2.6, yy);
  edge.closePath();
  const paper = memPaper(k);
  x.fillStyle = paper; x.fill(edge);
  x.save(); x.clip(edge);
  // 繊維（淡い）
  x.lineWidth = 0.4; for (let i = 0; i < 40; i++) { const px = R() * W, py = R() * H, a = R() * Math.PI, l = 2 + R() * 4; x.strokeStyle = rgba(R() < 0.5 ? '#fffaf0' : '#6a5030', 0.07); x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
  if (k >= 4 && k <= 6) { // 古い鳥の子: 縁に薄墨のしみ 2〜3 点
    for (let i = 0; i < 3; i++) { const sx = i === 1 ? W - 6 - R() * 6 : 4 + R() * 10, sy = i === 2 ? H - 5 - R() * 3 : 4 + R() * 6; x.fillStyle = rgba(P.usuzumi, 0.12); x.beginPath(); x.ellipse(sx, sy, 2 + R() * 2.5, 1.4 + R() * 1.6, R(), 0, TAU); x.fill(); }
  }
  MEM_ART[k](x, R, k);
  if (k === 7) { // 虫損の穴 2〜3（4〜7px）: 内側は裏の絹＋紅 0.5px α0.35 の糸目（記憶そのものがほどけかけている）
    for (const [hx, hy, hr] of [[9, 9, 2.6], [108, 38, 3.4], [62, 4, 2.0]] as const) {
      const p = new Path2D(); for (let i = 0; i <= 10; i++) { const a = i / 10 * TAU, rr = hr * (0.75 + R() * 0.4); i ? p.lineTo(hx + Math.cos(a) * rr, hy + Math.sin(a) * rr) : p.moveTo(hx + Math.cos(a) * rr, hy + Math.sin(a) * rr); } p.closePath();
      x.save(); x.clip(p); x.fillStyle = atL(SILK, 66); x.fillRect(hx - 5, hy - 5, 10, 10);
      x.strokeStyle = rgba(P.beni, 0.35); x.lineWidth = 0.5; x.beginPath(); for (let q = -4; q <= 4; q += 1.6) { x.moveTo(hx + q, hy - 5); x.lineTo(hx + q, hy + 5); x.moveTo(hx - 5, hy + q); x.lineTo(hx + 5, hy + q); } x.stroke(); x.restore();
      x.strokeStyle = rgba(P.usuzumi, 0.8); x.lineWidth = 0.4; x.stroke(p);
    }
  }
  x.restore();
  // 天地に金泥の界線 0.6（絵巻の一段の約束）、外に墨 0.5
  x.strokeStyle = P.kindei; x.lineWidth = 0.6; x.beginPath(); x.moveTo(3, 2.6); x.lineTo(W - 3, 2.4); x.moveTo(3, H - 2.5); x.lineTo(W - 3, H - 2.7); x.stroke();
  x.strokeStyle = P.sumi; x.lineWidth = 0.5; x.stroke(edge);
  memCache.set(key, b); if (memCache.size > 16) memCache.delete(memCache.keys().next().value as string);
  return b;
}
/** 小窓を描く（画面座標の左上 x,y、120×48）。open は繰り開き 0..1（右から左へ: クリップ幅を右端から左へ広げる） */
export function drawMemory(ctx: C, k: MemK, x: number, y: number, open = 1) {
  const b = bakeMemory(k, scaleOf(ctx)), o = clamp01(open);
  if (o <= 0) return;
  if (o >= 1) { put(ctx, b, x - 3, y - 3); return; }
  const w = (MEM_W + 6) * o; putPart(ctx, b, MEM_W + 6 - w, 0, w, MEM_H + 6, x - 3 + MEM_W + 6 - w, y - 3);
  // 繰る巻物の軸（墨 0.6 の縦の線と、巻かれた紙の厚み 1.5px）
  const ex = x - 3 + MEM_W + 6 - w; ctx.save(); ctx.fillStyle = memPaper(k); ctx.fillRect(ex - 1.6, y - 1, 1.6, MEM_H + 2); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.strokeRect(ex - 1.6, y - 1, 1.6, MEM_H + 2); ctx.restore();
}

// ================================================================ 里の小窓 sato4（STORY §15.3・ST-A19）120×48
// 記憶の小窓 e と同じ枠（ちぎった縁・天地の金泥の界線・外の墨）だが「いま」の絵: 料紙は語り a の鳥の子（両端に金砂子）、
// 絵は白描にせず、ゲームの里と同じ平塗り＋墨の描き起こし。夕の空（sky 2）・A1_04 の広場の地面・ヨリの杖だけ・東へ引かれる干し布・
// おびえる群衆・要の柱から芯の方角（右上）へ紅の細糸 1 本。描くのは既存の関数の組み合わせだけ（新しい人物・物はない）
export type SceneId = 'sato4';
const sceneCache = new Map<string, Baked>();
/** 里の小窓を焼く（scale ごとに 1 回）。bakeMemory と同じく上下左右 3px の余白（置くときは -3,-3） */
export function bakeSato4(s: number): Baked {
  const key = 'sato4@' + s; const hit = sceneCache.get(key); if (hit) return hit;
  opBake.hit = true;
  const W = MEM_W, H = MEM_H, b = bake(W + 6, H + 6, s), x = b.x, R = rng(hashStr('sato4'));
  x.translate(3, 3); x.lineJoin = 'round'; x.lineCap = 'round';
  const edge = new Path2D(); edge.moveTo(1.5, 1 + R());
  for (let xx = 4; xx <= W - 2; xx += 3 + R() * 4) edge.lineTo(xx, 0.4 + R() * 1.6);
  for (let yy = 2; yy <= H - 2; yy += 2 + R() * 3) edge.lineTo(W - 0.4 - R() * 2.6, yy);
  for (let xx = W - 4; xx >= 2; xx -= 3 + R() * 4) edge.lineTo(xx, H - 0.4 - R() * 1.6);
  for (let yy = H - 2; yy >= 2; yy -= 2 + R() * 3) edge.lineTo(0.4 + R() * 2.6, yy);
  edge.closePath();
  const AR = 'A1s2', sky = skyBg(2), T0 = 2.6, G = 40; // 天の界線・地面の上端
  x.fillStyle = P.torinoko; x.fill(edge); // 天地の余白＝語り a の料紙
  x.save(); x.clip(edge);
  // 空（夕 = 段 2 の地）と上端のすやり霞 2 枚（夕映え: 下の 1 枚の下縁に金泥 0.5）
  x.fillStyle = sky; x.fillRect(0, T0, W, H - 2 * T0);
  const kc = inBand(atL(mix(AREA_ART.A1.bg, P.ni, 0.30), 66), AR);
  kasumiBar(x, 34, 8, 54, 5, kc, 0.9);
  kasumiBar(x, 92, 15, 46, 4.5, kc, 0.9);
  x.strokeStyle = P.kindei; x.lineWidth = 0.5; x.beginPath(); x.moveTo(72, 17.4); x.quadraticCurveTo(92, 18.6, 113, 17.2); x.stroke();
  // 遠い山並み（代赭寄り、帯の中）
  x.fillStyle = inBand(atL(mix(P.usuzumi, P.taisha, 0.25), 67), AR); x.beginPath(); x.moveTo(0, G);
  for (let xx = 0; xx <= W; xx += 6) x.lineTo(xx, G - 4 - Math.abs(Math.sin(xx * 0.06 + 1.1)) * 5 - R() * 1.2);
  x.lineTo(W, G); x.closePath(); x.fill();
  // A1_04 の広場の地面の帯（上端は墨の筆線）
  x.fillStyle = inBand(atL(mix(sky, P.taisha, 0.35), 62), AR); x.fillRect(0, G, W, H - G);
  x.fillStyle = P.sumi; brush(x, [[0, G + 0.2], [W * 0.4, G - 0.2], [W, G + 0.3]], hiso(0.7));
  // 要の柱（遠く、縮めて左端に）: pulled の傾いた結び目。細糸は縮めずに別に引く
  const kx = 17, ks = 0.3, kf = G - 0.5;
  x.save(); x.translate(kx, kf); x.scale(ks, ks); drawKaname(x, 0, 0, 'pulled', 0, 0, 4, false); x.restore();
  // ヨリの杖だけ（ヨリはいない）
  drawYoriStaff(x, 31, G + 1.5, 0);
  // 干し布の綱（東へ引かれる）: A1 の版で描いて、いまの deco のエリアに戻す（小窓の焼き込みは部屋のエリアに依らない）
  const prev = decoAreaNow(), ls = 0.55; setDecoArea('A1');
  x.save(); x.translate(45, G + 1 - 16 * ls); x.scale(ls, ls); drawDecoArt(x, { k: 'laundry', x: 0, y: 0, w: 4.2, h: 2.6, state: 'pulled' } as unknown as DecoDef, 0, false); x.restore();
  setDecoArea(prev);
  // おびえる群衆（小さく）
  x.save(); x.translate(73, H - 3.2); x.scale(0.75, 0.75); drawCrowd(x, 0, 0, 30, 4, 'cower', 0, 4); x.restore();
  // 要の結び目から芯の方角（右上）へ紅の細糸 1 本（要の pulled の糸と同じ描き方: 0.6px・まっすぐ・先を α 3 段で消す）
  drawKanamePull(x, kx, kf - 78 * ks, 4, 0, { deg: 7, len: 104 });
  // 語り a の料紙の約束: 両端に金砂子
  sunago(x, R, 0, 0, 9, H, 3, 0.9); sunago(x, R, W - 9, 0, 9, H, 3, 0.9);
  x.restore();
  x.strokeStyle = P.kindei; x.lineWidth = 0.6; x.beginPath(); x.moveTo(3, 2.6); x.lineTo(W - 3, 2.4); x.moveTo(3, H - 2.5); x.lineTo(W - 3, H - 2.7); x.stroke();
  x.strokeStyle = P.sumi; x.lineWidth = 0.5; x.stroke(edge);
  sceneCache.set(key, b); if (sceneCache.size > 4) sceneCache.delete(sceneCache.keys().next().value as string);
  return b;
}
/** 里の小窓を描く（画面座標の左上 x,y、120×48）。open は繰り開き 0..1（記憶の小窓と同じ右から左へ） */
export function drawScene(ctx: C, id: SceneId, x: number, y: number, open = 1) {
  void id; const b = bakeSato4(scaleOf(ctx)), o = clamp01(open);
  if (o <= 0) return;
  if (o >= 1) { put(ctx, b, x - 3, y - 3); return; }
  const w = (MEM_W + 6) * o; putPart(ctx, b, MEM_W + 6 - w, 0, w, MEM_H + 6, x - 3 + MEM_W + 6 - w, y - 3);
  const ex = x - 3 + MEM_W + 6 - w; ctx.save(); ctx.fillStyle = P.torinoko; ctx.fillRect(ex - 1.6, y - 1, 1.6, MEM_H + 2); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.strokeRect(ex - 1.6, y - 1, 1.6, MEM_H + 2); ctx.restore();
}

/** 織り手の後ろ姿（k2・k7・エンディング一の破れ穴と同じ輪郭）: 高さ h、袿の重ねの裾が広がる大きな影。顔・手の指なし */
export function weaverPath(x0: number, yFeet: number, h = 36, hold = false): Path2D {
  const s = h / 36, p = new Path2D();
  const X = (v: number) => x0 + v * s, Y = (v: number) => yFeet - v * s;
  p.moveTo(X(-1.5), Y(36)); p.bezierCurveTo(X(-5.5), Y(36), X(-6), Y(30.5), X(-3.5), Y(29)); // 頭の後ろ（黒髪の丸み）
  p.bezierCurveTo(X(-8), Y(26), X(hold ? -9 : -8), Y(16), X(-12), Y(4));                      // 背と垂れ髪の外側
  p.quadraticCurveTo(X(-15), Y(0.5), X(-17), Y(0));                                               // 裾が後ろへ広がる
  p.lineTo(X(12), Y(0)); p.quadraticCurveTo(X(9), Y(6), X(7), Y(14));
  if (hold) { p.lineTo(X(11), Y(20)); p.lineTo(X(9), Y(23)); }                                    // 抱えた腕
  p.bezierCurveTo(X(5), Y(22), X(4), Y(27), X(2), Y(29));
  p.bezierCurveTo(X(4), Y(31), X(3), Y(36), X(-1.5), Y(36)); p.closePath();
  return p;
}
function weaver(x: C, x0: number, yFeet: number, k: number, hold = false) {
  const p = weaverPath(x0, yFeet, 36, hold);
  x.fillStyle = wash(P.usuzumi, k); x.fill(p);
  // 袿の重ねの色目（裾に 3 枚、生成り・鳥の子・薄墨の淡彩の帯）
  x.save(); x.clip(p);
  for (const [dy, c] of [[2.2, P.kinu], [4.2, P.torinoko], [6.2, P.usuzumi]] as const) { x.strokeStyle = wash(c, k); x.lineWidth = 1.6; x.beginPath(); x.moveTo(x0 - 18, yFeet - dy + 1); x.quadraticCurveTo(x0, yFeet - dy - 1.2, x0 + 13, yFeet - dy); x.stroke(); }
  x.fillStyle = mix(P.sumi, memPaper(k), 0.45); x.beginPath(); x.ellipse(x0 - 2, yFeet - 31.5, 4.2, 4.6, 0, 0, TAU); x.fill(); // 黒髪（後ろ姿の頭）
  x.strokeStyle = rgba(P.sumi, 0.5); x.lineWidth = 0.5; x.beginPath(); x.moveTo(x0 - 3, yFeet - 28); x.quadraticCurveTo(x0 - 6, yFeet - 16, x0 - 9, yFeet - 4); x.stroke(); // 垂れ髪
  x.restore();
  x.strokeStyle = P.sumi; x.lineWidth = 0.7; x.stroke(p);
  x.strokeStyle = rgba(P.sumi, 0.6); x.lineWidth = 0.5; x.beginPath(); x.moveTo(x0 + 1, yFeet - 22); x.quadraticCurveTo(x0 + 2, yFeet - 12, x0 + 0, yFeet - 1); x.moveTo(x0 - 5, yFeet - 18); x.quadraticCurveTo(x0 - 6, yFeet - 9, x0 - 8, yFeet - 1); x.stroke(); // 衣のひだ
}
/** 針の子（小さな糸巻き人形。高さ h≈15）: ツムギと同じ糸巻きの頭だが鍔は金泥にしない・衣の重ねは描かない */
function needleChild(x: C, cx: number, yFeet: number, k: number, opt: { bend?: number; hair?: string; raise?: boolean; h?: number } = {}) {
  const h = opt.h ?? 15, s = h / 15, bend = opt.bend ?? 0;
  x.save(); x.translate(cx, yFeet); x.scale(s, s);
  // 胴（衣）
  x.save(); x.rotate(bend * 0.6);
  poly(x, [[-3.4, 0], [3.2, 0], [2, -7.5], [-2.2, -7.5]], wash(P.kinu, k), P.sumi, 0.7 / s);
  // 頭: 糸巻き（軸は檜皮、巻かれた糸は opt.hair、鍔は檜皮）
  x.translate(0, -7.5); x.rotate(bend);
  x.fillStyle = wash(P.torinoko, k); x.beginPath(); x.ellipse(0.6, -2.2, 2.1, 2.0, 0, 0, TAU); x.fill(); x.strokeStyle = P.sumi; x.lineWidth = 0.6 / s; x.stroke(); // 顔の輪郭（顔は描かない＝後ろ・横向き）
  x.fillStyle = opt.hair ?? P.sumi; x.fillRect(-2.2, -7.4, 4.4, 2.8); x.strokeStyle = P.sumi; x.lineWidth = 0.5 / s; x.strokeRect(-2.2, -7.4, 4.4, 2.8);
  x.fillStyle = wash(P.hiwada, k); for (const yy of [-8.2, -4.8]) { x.fillRect(-2.9, yy, 5.8, 0.9); x.strokeRect(-2.9, yy, 5.8, 0.9); }
  x.restore();
  if (opt.raise) { // 針を掲げる腕（墨の線）と針（銀泥 0.5×4）
    line(x, [[1.5, -6], [4, -9], [5.2, -12]], 0.8 / s); line(x, [[5.2, -12], [6.6, -16]], 0.6 / s, P.gindei);
  }
  x.restore();
}
const MEM_ART: Record<number, (x: C, R: () => number, k: number) => void> = {
  // k1 大きな古い糸巻きの手が柱に結び目を結ぶ（柱 x70、手と袖だけが左から入る。結び目は §11.5 の縮小 直径 12、金泥）
  1: (x, R, k) => {
    poly(x, [[66, 50], [66, -2], [74, -2], [74, 50]], wash(P.hiwada, k), P.sumi, 0.8);
    line(x, [[68, 2], [68.4, 46]], 0.4, rgba(P.sumi, 0.45)); line(x, [[71.6, 0], [71.2, 46]], 0.4, rgba(P.sumi, 0.45));
    // 袖（鳥の子の大きな袖、檜皮の重ね）と手
    poly(x, [[-2, 16], [30, 14], [48, 18], [58, 22], [56, 30], [40, 34], [18, 38], [-2, 40]], wash(P.hiwada, k), P.sumi, 0.8);
    line(x, [[48, 19], [54, 29], [42, 33]], 1.3, wash(P.torinoko, k));
    line(x, [[10, 18], [12, 36]], 0.5, rgba(P.sumi, 0.5)); line(x, [[26, 16], [30, 35]], 0.5, rgba(P.sumi, 0.5));
    poly(x, [[56, 22], [62, 20.5], [65.5, 22.5], [64, 26.5], [58, 28]], wash(P.torinoko, k), P.sumi, 0.7); // 手（指を描かない塊）
    // 結び目（金泥の 8 輪）
    const kx = 70, ky = 20;
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU - Math.PI / 2, L = i % 2 ? 5 : 5.8; x.save(); x.translate(kx, ky); x.rotate(a); poly(x, [[1, -0.8], [L * 0.6, -2], [L, 0], [L * 0.6, 2], [1, 0.8]], P.kindei, P.sumi, 0.5); x.restore(); }
    x.beginPath(); x.arc(kx, ky, 1.4, 0, TAU); x.fillStyle = P.kindei; x.fill(); x.strokeStyle = P.sumi; x.lineWidth = 0.5; x.stroke();
    line(x, [[kx - 0.8, ky + 1.5], [kx - 1.6, ky + 9]], 0.9, P.kindei); line(x, [[kx + 0.8, ky + 1.5], [kx + 1.8, ky + 9]], 0.9, P.kindei);
    kasumiBar(x, 22, 9, 46, 6, P.gofun, 0.8); kasumiBar(x, 100, 40, 36, 5, P.gofun, 0.8);
  },
  // k2 大きな機と、織り手の後ろ姿（機は吹抜屋台の線描 x10〜70、織り手 x78〜100）。機の上に反物が流れ出て右端へ
  2: (x, R, k) => {
    const L = (pts: number[][], w = 0.7) => line(x, pts, w);
    L([[12, 46], [16, 8]]); L([[62, 46], [66, 8]]); L([[16, 8], [66, 8]]); L([[16, 8], [26, 3], [76, 3], [66, 8]], 0.5); L([[76, 3], [76, 40]], 0.5);
    L([[10, 30], [64, 30]]); L([[12, 38], [64, 38]], 0.5);
    x.strokeStyle = wash(P.kindei, k); x.lineWidth = 0.4; x.beginPath(); for (let q = 20; q < 62; q += 2.4) { x.moveTo(q, 9); x.lineTo(q - 1, 29.5); } x.stroke(); // 経糸（金泥の淡彩）
    poly(x, [[18, 30], [62, 30], [64, 34], [16, 34]], wash(P.kinu, k), P.sumi, 0.5);
    // 反物が流れ出て右端へ（緩い S 字）
    x.fillStyle = wash(P.kinu, k); x.beginPath(); x.moveTo(62, 31); x.bezierCurveTo(90, 26, 98, 40, 122, 36); x.lineTo(122, 41); x.bezierCurveTo(98, 45, 90, 31, 63, 35); x.closePath(); x.fill(); x.strokeStyle = P.sumi; x.lineWidth = 0.6; x.stroke();
    x.strokeStyle = P.kindei; x.lineWidth = 0.4; x.beginPath(); x.moveTo(64, 33); x.bezierCurveTo(90, 28.5, 98, 42.5, 122, 38.5); x.stroke();
    weaver(x, 90, 46, k);
    kasumiBar(x, 88, 13, 34, 5.5, P.gofun, 0.8); kasumiBar(x, 30, 44, 40, 5, P.gofun, 0.7);
  },
  // k3 七つの布地に七つの影が結び目を結ぶ（横に 7 つの色紙形、各 14×20。影は d の印と同じ形の薄墨の切り絵、金泥の小さな結び目）
  3: (x, R, k) => {
    const cols = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'].map((a) => wash(AREA_ART[a].body, k));
    const who: (GuardWho | 'kaname')[] = ['kaname', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7'];
    for (let i = 0; i < 7; i++) {
      const x0 = 5 + i * 16, y0 = 14 + (i % 2) * 2;
      poly(x, [[x0, y0 + 0.6], [x0 + 14, y0], [x0 + 14, y0 + 20], [x0, y0 + 20.4]], cols[i], P.sumi, 0.5);
      x.save(); x.translate(x0 + 1, y0 + 4); emblemShape(x, who[i], mix(P.usuzumi, memPaper(k), 0.15), null, 1); x.restore();
      const kx = x0 + 11, ky = y0 + 4; x.fillStyle = P.kindei; for (let j = 0; j < 4; j++) { const a = j / 4 * TAU + 0.4; x.beginPath(); x.ellipse(kx + Math.cos(a) * 1.4, ky + Math.sin(a) * 1.4, 1.1, 0.6, a, 0, TAU); x.fill(); }
      x.strokeStyle = P.sumi; x.lineWidth = 0.3; x.beginPath(); x.arc(kx, ky, 0.7, 0, TAU); x.stroke();
    }
    kasumiBar(x, 30, 8, 50, 5, P.gofun, 0.8); kasumiBar(x, 92, 42, 46, 5, P.gofun, 0.8);
  },
  // k4 芯で、針の子が針で糸を断つ（芯の渦 直径 20: 紅 0.6 の渦線＋紅の結び玉 3px、右上へ 1 本の太い墨の糸、切れ目に墨の払い 2 本と金泥の糸くず 3 本）
  4: (x, R, k) => {
    const cx = 64, cy = 26;
    x.beginPath(); x.arc(cx, cy, 10, 0, TAU); x.fillStyle = wash(P.murasaki, k); x.fill(); x.strokeStyle = rgba(P.sumi, 0.6); x.lineWidth = 0.5; x.stroke();
    x.strokeStyle = P.beni; x.lineWidth = 0.6; x.beginPath();
    for (let i = 0; i <= 84; i++) { const t = i / 84, a = t * 3 * TAU, rr = 1.6 + 7.6 * t; i ? x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.92) : x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.92); } x.stroke();
    x.beginPath(); x.arc(cx, cy, 1.5, 0, TAU); x.fillStyle = P.beni; x.fill();
    // 右上へ太い墨の糸（切れ目で途切れる）
    x.fillStyle = P.sumi; brush(x, [[cx + 8, cy - 5], [84, 14], [92, 10]], (t) => 1.6 - t * 0.2); brush(x, [[97, 7.6], [108, 3], [122, 0]], (t) => 1.4 + t * 0.2);
    brush(x, [[92, 14], [97, 4]], harai(1.0)); brush(x, [[95, 15], [100, 5.5]], harai(0.8)); // 墨の払い 2 本
    x.strokeStyle = P.kindei; x.lineWidth = 0.5; for (let i = 0; i < 3; i++) { const px = 90 + i * 3.5, py = 18 + i * 2.5; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 1.5, py + 1, px + 2.2, py + 2.6); x.stroke(); }
    needleChild(x, 30, 46, k, { raise: true, h: 16 });
    line(x, [[36.4, 25], [90, 11.5]], 0.4, rgba(P.sumi, 0.35)); // 針の向き（淡い線）
    kasumiBar(x, 26, 10, 40, 5, P.gofun, 0.8); kasumiBar(x, 100, 40, 40, 5, P.gofun, 0.8);
  },
  // k5 柱に結ぶ人形の糸巻きが白くなっていく（同じ柱と人形を 3 つ。異時同図法。右へ行くほど背が丸く、糸が 墨→薄墨→銀泥）
  5: (x, R, k) => {
    const hairs = [P.sumi, P.usuzumi, P.gindei];
    [20, 55, 90].forEach((px, i) => {
      poly(x, [[px + 7, 50], [px + 7, -2], [px + 12, -2], [px + 12, 50]], wash(P.hiwada, k), P.sumi, 0.7);
      x.strokeStyle = P.kindei; x.lineWidth = 0.6; x.beginPath(); x.arc(px + 9.5, 18, 2.2, 0, TAU); x.stroke(); // 結んだ結び目（小さく）
      needleChild(x, px, 46, k, { bend: 0.15 + i * 0.32, hair: hairs[i], h: 16 - i * 0.6 });
      line(x, [[px + 1.5, 36], [px + 7, 19]], 0.6, rgba(P.sumi, 0.7)); // 柱へ伸ばす腕
    });
    kasumiBar(x, 38, 6, 56, 5, P.gofun, 0.8); kasumiBar(x, 86, 44, 50, 5, P.gofun, 0.7);
  },
  // k6 糸車で小さな人形を紡ぐ老いた手（糸車は白描の淡彩で檜皮、老いた手と袖、銀泥の髪の垂れ 1 本、糸の先にツムギの形の人形＝ここだけ金泥の鍔と胡粉の衣）
  6: (x, R, k) => {
    const wx = 26, wy = 22;
    x.beginPath(); x.arc(wx, wy, 14, 0, TAU); x.strokeStyle = P.sumi; x.lineWidth = 0.7; x.stroke(); x.fillStyle = wash(P.hiwada, k); x.globalAlpha = 0.5; x.fill(); x.globalAlpha = 1;
    x.lineWidth = 0.5; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; x.moveTo(wx, wy); x.lineTo(wx + Math.cos(a) * 14, wy + Math.sin(a) * 14); } x.stroke();
    line(x, [[wx - 10, 48], [wx, wy], [wx + 10, 48]], 0.7); line(x, [[wx + 12, 44], [62, 44]], 0.6);
    // 老いた手と袖（右上から）、銀泥の髪の垂れ 1 本
    poly(x, [[70, -2], [92, -2], [84, 14], [70, 22], [58, 24], [56, 18], [64, 10]], wash(P.hiwada, k), P.sumi, 0.7);
    poly(x, [[56, 19], [52, 21], [50, 25], [55, 26.5], [59, 24]], wash(P.torinoko, k), P.sumi, 0.6);
    line(x, [[52, 22.5], [55, 23.5]], 0.4, rgba(P.sumi, 0.5)); line(x, [[51, 24], [54.5, 25]], 0.4, rgba(P.sumi, 0.5)); // 皺
    x.strokeStyle = P.gindei; x.lineWidth = 0.6; x.beginPath(); x.moveTo(84, -2); x.quadraticCurveTo(80, 12, 86, 26); x.stroke();
    // 糸（車→手→人形）
    line(x, [[wx + 14, wy - 2], [52, 23], [86, 34]], 0.5, P.sumi);
    tinyTsumugi(x, 96, 46);
    kasumiBar(x, 104, 10, 30, 5, P.gofun, 0.8);
  },
  // k7 穴だらけの布を抱く織り手の後ろ姿（k2 と同じ形・向き）。布は小窓の幅の 2/3、穴 5〜6、穴の縁が紅 0.5px
  7: (x, R, k) => {
    const cl = new Path2D(); cl.moveTo(6, 14); cl.bezierCurveTo(30, 8, 60, 16, 86, 12); cl.lineTo(88, 40); cl.bezierCurveTo(60, 44, 34, 38, 8, 44); cl.closePath();
    x.fillStyle = wash(P.kinu, k); x.fill(cl);
    x.save(); x.clip(cl); x.strokeStyle = rgba(P.kindei, 0.35); x.lineWidth = 0.35; x.beginPath(); for (let q = 6; q < 90; q += 3) { x.moveTo(q, 8); x.lineTo(q, 46); } x.stroke(); x.restore();
    x.strokeStyle = P.sumi; x.lineWidth = 0.7; x.stroke(cl);
    for (const [hx, hy, hr] of [[18, 24, 3.6], [34, 32, 2.6], [46, 20, 4.2], [62, 33, 3.0], [74, 22, 2.4], [26, 38, 1.8]] as const) {
      const p = new Path2D(); for (let i = 0; i <= 9; i++) { const a = i / 9 * TAU, rr = hr * (0.7 + R() * 0.45); i ? p.lineTo(hx + Math.cos(a) * rr, hy + Math.sin(a) * rr) : p.moveTo(hx + Math.cos(a) * rr, hy + Math.sin(a) * rr); } p.closePath();
      x.fillStyle = memPaper(k); x.fill(p); x.strokeStyle = P.beni; x.lineWidth = 0.5; x.stroke(p);
    }
    weaver(x, 98, 47, k, true);
    kasumiBar(x, 98, 13, 30, 5.5, P.gofun, 0.8);
  },
};
/** k6 の小さなツムギ（高さ 12px）: 金泥の鍔・胡粉の衣（ツムギ本人と読ませる） */
function tinyTsumugi(x: C, cx: number, yFeet: number) {
  x.save(); x.translate(cx, yFeet);
  poly(x, [[-3.6, 0], [3.4, 0], [1.8, -6], [-2, -6]], P.gofun, P.sumi, 0.6);
  line(x, [[-3.0, -2.4], [2.8, -2.6]], 0.5, P.kinu); // 衣の重ねの 1 本
  x.fillStyle = P.torinoko; x.beginPath(); x.ellipse(0.4, -7.6, 1.8, 1.7, 0, 0, TAU); x.fill(); x.strokeStyle = P.sumi; x.lineWidth = 0.5; x.stroke();
  x.fillStyle = P.sumi; x.fillRect(-1.8, -12, 3.6, 2.4);
  x.fillStyle = P.kindei; for (const yy of [-12.6, -9.8]) { x.fillRect(-2.5, yy, 5, 0.8); } x.strokeStyle = P.sumi; x.lineWidth = 0.3; x.strokeRect(-2.5, -12.6, 5, 0.8); x.strokeRect(-2.5, -9.8, 5, 0.8);
  x.restore();
}

// ================================================================ 守り手の印（§12.6 d の左の 12×12、白描＝墨 0.6 の線＋地へ寄せた淡彩）
export type GuardWho = 'B2' | 'B3' | 'B4' | 'B5' | 'B6' | 'B7' | 'loom';
export const GUARDS: GuardWho[] = ['B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'loom'];
const EMB_TINT: Record<string, string> = { B2: P.gunjo, B3: P.taisha, B4: P.byakuroku, B5: P.nibi, B6: P.odo, B7: P.byakugun, loom: P.hiwada, kaname: P.hiwada };
/** 守り手のもとの姿（穏やかな線、朱の目なし）。fill が null なら切り絵（stroke だけ / 塗りだけ）。sc は 12×12 の倍率 */
function emblemShape(x: C, who: GuardWho | 'kaname', fill: string | null, stroke: string | null, sc = 1) {
  x.save(); x.scale(sc, sc); x.lineJoin = 'round'; x.lineCap = 'round';
  const F = (p: Path2D) => { if (fill) { x.fillStyle = fill; x.fill(p); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = 0.6 / sc; x.stroke(p); } };
  const L = (pts: number[][]) => { if (!stroke) return; x.strokeStyle = stroke; x.lineWidth = 0.5 / sc; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); };
  const p = new Path2D();
  switch (who) {
    case 'B2': // 鯰: 丸い頭と長い髭、尾は穏やかに巻く
      p.moveTo(1, 6.5); p.bezierCurveTo(1, 3.6, 5, 3.4, 7.5, 5); p.bezierCurveTo(9.5, 6, 10.5, 4.5, 11.5, 3.5); p.lineTo(11, 7); p.bezierCurveTo(9.6, 7.6, 7, 9.6, 3.5, 9); p.bezierCurveTo(1.8, 8.6, 1, 7.6, 1, 6.5); F(p);
      L([[1.6, 7], [0, 9.5]]); L([[2, 6.4], [0.2, 4.2]]); if (stroke) { x.fillStyle = stroke; x.fillRect(2.6, 5.8, 0.6, 0.6); } break;
    case 'B3': // 杼: 舟形の杼に糸（横長の紡錘）
      p.moveTo(0.5, 7.5); p.quadraticCurveTo(6, 3.5, 11.5, 4.5); p.quadraticCurveTo(6, 8.5, 0.5, 7.5); F(p);
      L([[3, 6.5], [9, 5.4]]); L([[6, 6], [6.5, 11.5]]); break;
    case 'B4': // 繭: 二つ並んだ繭と糸
      p.ellipse(4, 6.5, 3, 2.2, -0.4, 0, TAU); p.moveTo(11, 5.5); p.ellipse(8.4, 5.5, 2.6, 2, 0.3, 0, TAU); F(p);
      L([[4, 8.6], [5, 11.5]]); L([[2.4, 5.6], [5.4, 7.6]]); break;
    case 'B5': // 鋏: 握り鋏（和鋏の U 字のバネ）
      p.moveTo(2, 11); p.quadraticCurveTo(0.5, 6, 3.5, 3); p.lineTo(10.5, 1); p.lineTo(5, 4.4); p.quadraticCurveTo(3.4, 7, 4, 11); p.closePath(); F(p);
      L([[3.5, 3], [11, 2.4]]); L([[2.4, 9.5], [3.6, 9.4]]); break;
    case 'B6': // 凧: 角凧と尾
      p.moveTo(6, 0.6); p.lineTo(10.6, 4.4); p.lineTo(6, 8.8); p.lineTo(1.4, 4.4); p.closePath(); F(p);
      L([[6, 0.6], [6, 8.8]]); L([[1.4, 4.4], [10.6, 4.4]]); L([[6, 8.8], [5, 10.4], [7, 11.6]]); break;
    case 'B7': // 鷺: 片脚で立つ首の長い鳥
      p.moveTo(3, 5.5); p.quadraticCurveTo(3.4, 2, 5.6, 1.4); p.quadraticCurveTo(6.6, 1.2, 6.2, 2.6); p.quadraticCurveTo(5, 4, 6.4, 5.6); p.bezierCurveTo(10, 6, 11.2, 8, 9.8, 8.6); p.bezierCurveTo(7, 9.6, 3.4, 9, 3, 5.5); F(p);
      L([[6.4, 1.8], [8.6, 2.2]]); L([[7, 9.2], [7, 11.8]]); break;
    case 'loom': // 機: 柱 2 本と梁、経糸
      L([[1.5, 11.5], [2.5, 1.5]]); L([[10.5, 11.5], [9.5, 1.5]]); L([[2.4, 2], [9.6, 2.2]]); L([[1, 8], [11, 8.4]]);
      p.rect(3, 4, 6, 3); F(p); L([[4, 2.2], [4, 8]]); L([[6, 2.2], [6, 8]]); L([[8, 2.2], [8, 8]]); break;
    case 'kaname': // 要の柱と結び目（記憶 k3 の 1 枚目）
      p.rect(4.6, 1, 2.8, 11); F(p); p.moveTo(9, 4); p.arc(6, 4, 2.4, 0, TAU); F(p); break;
  }
  x.restore();
}
/** 守り手の印（12×12、左上 x,y）: 白描（墨 0.6 の線＋地へ寄せた淡彩）。d の帯の左に置く */
export function drawGuardEmblem(ctx: C, who: GuardWho, x: number, y: number, paper: string = P.torinoko) {
  ctx.save(); ctx.translate(x, y); emblemShape(ctx, who, mix(EMB_TINT[who], paper, 0.62), P.sumi, 1); ctx.restore();
}

// ================================================================ 抜け殻（§12.5）
export type HuskShape = 'lie' | 'sit' | 'reach' | 'frozen';
/** 抜け殻（足元中央 x,yFeet。facing は伸ばした袖の向き）: 継ぎ布をそのエリアの色から地へ 45% 寄せ、背景の帯の上端に。継ぎ目は線色 0.5px の破線。
 *  暗く低彩度、金・円光・またたき・顔なし。幅 18px 以下（frozen 以外は高さ 8px 以下）、上辺は継ぎ目ごとに 1〜2px の段 */
export function drawHusk(ctx: C, x: number, yFeet: number, shape: HuskShape, area: string, facing: 1 | -1 = 1, seed = 1, flip = false) {
  const t = tailorOf(area), bg = (AREA_ART[area] ?? AREA_ART.A1).bg, [lo, hi] = DECO_L[area] ?? DECO_L.A1;
  const top = Math.min(hi, lo + (hi - lo) * 0.85);
  const cA = bandTop(atL(mix(t.a, bg, 0.45), top), area, lo, hi), cB = bandTop(atL(mix(t.b, bg, 0.45), top - 2), area, lo, hi), cD = bandTop(atL(mix(t.dark, bg, 0.45), top - 4), area, lo, hi);
  const ln = TALE_LINE[area] ?? P.usuzumi, R = rng(hashStr('husk' + shape) ^ seed);
  ctx.save(); ctx.translate(x, yFeet); ctx.scale(facing, 1); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (shape !== 'frozen') ctx.scale(0.92, 0.9); // 線の太さ込みで 幅 ≤ 18・高さ ≤ 8 に収める
  const patch = (pts: number[][], c: string) => { poly(ctx, pts, c, rgba(ln, 0.7), 0.5); };
  const seam = (pts: number[][]) => { ctx.setLineDash([1, 1]); line(ctx, pts, 0.5, ln); ctx.setLineDash([]); };
  if (shape === 'lie') { // 寝た形: 幅 17・高さ 3.5、継ぎ布 3 枚がずれて重なる。頭の包みはしぼんで端が 2 本。全体を 8° 傾ける
    ctx.rotate(-8 * D2R);
    patch([[-8.5, 0], [-2.5, 0], [-2.8, -2.6], [-8.2, -2.0]], cB);
    patch([[-3.2, 0], [3.6, 0], [3.2, -3.6], [-2.8, -2.6]], cA);
    patch([[3.0, 0], [8.0, 0], [7.4, -1.8], [3.4, -2.9]], cD);
    seam([[-2.8, -0.2], [-2.9, -2.4]]); seam([[3.3, -0.2], [3.3, -3.2]]);
    line(ctx, [[7.6, -1.6], [9.0, -3.0]], 0.6, ln); line(ctx, [[7.9, -0.8], [9.6, -1.4]], 0.6, ln); // しぼんだ包みの端 2 本
  } else if (shape === 'sit') { // 座った形: 幅 12・高さ 8、前へ崩れた衣。袖が床に垂れる
    patch([[-6, 0], [1, 0], [0, -6.5], [-3.4, -8], [-5.4, -5]], cA);
    patch([[0.6, 0], [6, 0], [5.2, -1.6], [2, -4.6], [0, -5.4]], cB);
    patch([[-3.6, -7.8], [-0.4, -6.6], [-1.6, -4.2], [-4.6, -5.2]], cD);
    seam([[0.4, -0.2], [0.2, -5.6]]); line(ctx, [[5.4, -1.2], [6.6, -0.2]], 0.5, ln);
  } else if (shape === 'reach') { // 手を伸ばした形: 幅 18・高さ 5、片袖だけが前（ツムギの来た側）へ伸びる
    patch([[-9, 0], [-1.5, 0], [-2, -4.2], [-7.8, -3.4]], cB);
    patch([[-2.2, 0], [3, 0], [2.6, -5], [-2, -4.2]], cA);
    patch([[2.4, -0.4], [9, -1.2], [8.8, -2.8], [2.8, -3.4]], cD);           // 伸びた袖
    seam([[-1.8, -0.2], [-2.0, -4.0]]); seam([[2.7, -0.6], [2.7, -3.4]]);
    line(ctx, [[-8.2, -3.2], [-9.4, -4.6]], 0.6, ln); line(ctx, [[-7.4, -3.4], [-8.0, -5.0]], 0.6, ln);
  } else { // 凍った形: 幅 12・高さ 14、立ったまま薄く平たい（厚み 2px の切り絵）。上側の輪郭に白群 0.5px の霜、胡粉 1px の点 ≤ 5
    if (flip) ctx.scale(-1, 1);
    const body = [[-4.5, 0], [3.5, 0], [3.0, -8.5], [6.2, -11.6], [5.4, -12.6], [1.6, -10.4], [1.6, -12], [-0.6, -14], [-2.8, -12.4], [-2.4, -9.6], [-5.4, -6]];
    poly(ctx, body.map(([a, b]) => [a + 1.4, b - 0.6]), cD, null);                    // 厚み 2px（切り絵の裏）
    poly(ctx, body, cA, rgba(ln, 0.8), 0.5);
    ctx.save(); ctx.beginPath(); body.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.clip();
    ctx.fillStyle = cB; ctx.fillRect(-6, -6.5, 12, 7); ctx.restore();
    seam([[-5.2, -6.2], [3.0, -6.6]]);
    line(ctx, [[-2.8, -12.4], [-0.6, -14], [1.6, -12], [1.6, -10.4], [5.4, -12.6], [6.2, -11.6]], 0.5, P.byakugun);
    ctx.fillStyle = P.gofun; for (const [px, py] of (flip ? [[-0.6, -13.4], [5.2, -12.0], [-2.2, -11.6]] : [[-0.6, -13.4], [5.2, -12.0], [-2.2, -11.6], [2.4, -9.8], [-4.6, -5.8]])) ctx.fillRect(px - 0.5, py - 0.5, 1, 1);
  }
  void R;
  ctx.restore();
}

// ================================================================ ほどける動き（§12.4）・降りる紅の細糸
/** 空から降りる紅の細糸（ロック中だけ。0.5px のまっすぐな線）: yTop から yEnd まで u（0..1）で伸びる */
export function drawRedLine(ctx: C, x: number, yTop: number, yEnd: number, u: number) {
  const k = clamp01(u); if (k <= 0) return;
  ctx.save(); ctx.strokeStyle = P.beni; ctx.lineWidth = 0.5; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(x, yTop); ctx.lineTo(x, yTop + (yEnd - yTop) * k); ctx.stroke(); ctx.restore();
}
/** 住人がほどける（★の 0.5〜1.5 秒を u 0..1 に）。足元中央 x,yFeet。yTop は紅の細糸の降り始め（画面の上端のワールド y。省略で 200px 上）。
 *  0〜0.2 reach＋紅の細糸が降りる / 0.2〜0.7 足もとから糸にほどけ、糸は右（芯の方角）へ水面を流れる / 0.7〜0.85 頭と伸ばした腕だけ、細糸が引き上げられる / 0.85〜1 抜け殻が落ちる */
export function drawUnravel(ctx: C, x: number, yFeet: number, kind: FolkKind, area: string, u: number, facing: 1 | -1, time: number, yTop = yFeet - 200) {
  const H = headTop(kind), headY = yFeet - H + 1.5, seed = hashStr('unravel' + kind);
  if (u >= 0.85) { const q = (u - 0.85) / 0.15, d = q < 0.6 ? -4 * (1 - (q / 0.6) ** 2) : -1 * Math.sin(Math.PI * (q - 0.6) / 0.4); drawHusk(ctx, x, yFeet + d, 'reach', area, facing, seed); }
  const rise = clamp01((u - 0.2) / 0.5), cl = yFeet - H * 0.85 * rise;
  if (u < 0.85) {
    // 本体（クリップ線より上だけ）と、伸ばした腕（最後まで残す）
    ctx.save(); ctx.beginPath(); ctx.rect(x - 40, yFeet - 60, 80, cl - (yFeet - 60)); ctx.clip();
    drawFolk(ctx, x, yFeet, kind, 'reach', facing, time, seed, area, 'no'); ctx.restore();
    drawFolk(ctx, x, yFeet, kind, 'reach', facing, time, seed, area, 'only');
  }
  // 糸（足もとから 6 本。継ぎ布の色を L60 以上へ寄せた色と墨を交互、墨には銀泥 0.3px の芯）
  if (u > 0.2) {
    const t = tailorOf(area), light = atL(t.a, Math.max(60, toLab(t.a)[0])), R = rng(seed ^ 7);
    for (let i = 0; i < 6; i++) {
      const fx = x - 3.6 + i * 1.45 + (R() - 0.5) * 0.4, L = 24 + R() * 24, w = 0.5 + R() * 0.3, delay = R() * 0.08;
      const flow = clamp01((u - 0.24 - delay) / 0.6), gone = clamp01((u - 0.7) / 0.3);
      const vy0 = Math.max(cl, yFeet - H * 0.85), ink = i % 2 === 0;
      const pts: number[][] = [];
      if (u < 0.85) for (let yy = vy0; yy <= yFeet - 0.5; yy += 2) pts.push([fx + Math.sin((yy - vy0) * 0.08 + i) * 0.4, yy]); // 縦の糸（クリップ線の下）
      const n = 10, ext = L * flow;
      for (let k = 1; k <= n; k++) { const s2 = k / n, px = fx + ext * s2, py = yFeet - 0.5 - Math.sin(Math.PI * s2) * (1.5 + i * 0.3) * flow + s2 * 0.6; pts.push([px, py]); }
      const al = 1 - gone;
      if (al <= 0) continue;
      const seg = (a: number, b: number, alpha: number) => { const q = pts.slice(Math.floor(a * (pts.length - 1)), Math.ceil(b * (pts.length - 1)) + 1); if (q.length < 2) return; ctx.globalAlpha = alpha * al; line(ctx, q, w, ink ? P.sumi : light); if (ink) line(ctx, q, 0.3, P.gindei); };
      ctx.save(); seg(0, 0.6, 1); seg(0.6, 0.8, 0.55); seg(0.8, 1, 0.25); ctx.restore();
    }
  }
  // 紅の細糸（0〜0.2 で降り、0.7〜0.85 で引き上げられて消える）
  if (u < 0.85) {
    const down = clamp01(u / 0.2), up = clamp01((u - 0.7) / 0.15);
    if (up <= 0) drawRedLine(ctx, x + 0.4 * facing, yTop, headY, down);
    else { ctx.save(); ctx.strokeStyle = P.beni; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(x + 0.4 * facing, yTop); ctx.lineTo(x + 0.4 * facing, headY - (headY - yTop) * up); ctx.stroke(); ctx.restore(); }
  }
}

// ================================================================ 名札の布（§12.8、A3_03 の壁）
const TAG_ORDER = [4, 7, 1, 8, 2, 6, 0, 5, 3];
const tagSlot = (i: number): [number, number] => [7 + (i % 3) * 11, 6 + Math.floor(i / 3) * 9.5];
/** 名札の布（x,y は横木の左端）: 檜皮 0.8px の横木（面を塗らない）から 40×30 の布（下辺は斜めに裂ける）。小札 n 枚（9 が初期）を 3 列に。
 *  抜けた所に縫い糸の端 2 本。金を使わない・近づいても光らない（刺繍文と分ける） */
export function drawNameCloth(ctx: C, x: number, y: number, n: number, seed = 1) {
  const area = 'A3', bg = AREA_ART.A3.bg, R = rng(hashStr('nameCloth') ^ seed);
  const face = inBand(atL(mix(tailorOf(area).b, bg, 0.5), 26), area);
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  line(ctx, [[-3, 0.6], [46, -0.8]], 0.8, rgba(P.hiwada, 1)); line(ctx, [[-3, 0.6], [46, -0.8]], 0.4, rgba(P.kinu, 0.35));
  const cloth = [[2, 0.4], [42, -0.6], [42.4, 22], [30, 26.5], [16, 28.5], [2.6, 31]];
  poly(ctx, cloth, face, rgba(P.kinu, 0.55), 0.5);
  line(ctx, [[8, 0.2], [8.6, 30]], 0.4, rgba(P.kinu, 0.2)); line(ctx, [[30, -0.3], [30.4, 26]], 0.4, rgba(P.kinu, 0.2)); // 布目
  const missing = new Set(TAG_ORDER.slice(0, Math.max(0, 9 - Math.round(n))));
  for (let i = 0; i < 9; i++) {
    const [tx, ty] = tagSlot(i);
    if (missing.has(i)) { line(ctx, [[tx + 1.4, ty + 0.4], [tx + 1.2, ty + 2.4]], 0.4, P.kinu); line(ctx, [[tx + 2.8, ty + 0.4], [tx + 3.2, ty + 2.3]], 0.4, P.kinu); continue; }
    nameTag(ctx, tx, ty, R);
  }
  ctx.restore();
}
function nameTag(ctx: C, tx: number, ty: number, R: () => number) {
  ctx.strokeStyle = P.kinu; ctx.lineWidth = 0.5; ctx.strokeRect(tx, ty, 4, 9);
  ctx.strokeStyle = rgba(P.sumi, 0.9); ctx.lineWidth = 0.4; ctx.beginPath();
  const n = 2 + Math.floor(R() * 2); for (let k = 0; k < n; k++) { const yy = ty + 1.8 + k * 2.4; ctx.moveTo(tx + 1 + R() * 0.6, yy); ctx.quadraticCurveTo(tx + 2, yy + 0.8, tx + 3.1, yy + 0.2 + R() * 0.8); } ctx.stroke();
  ctx.strokeStyle = rgba(P.kinu, 0.6); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(tx + 1.2, ty); ctx.lineTo(tx + 1.2, ty - 1); ctx.moveTo(tx + 2.8, ty); ctx.lineTo(tx + 2.8, ty - 1); ctx.stroke();
}
/** n 枚から 1 枚ほどけるとき、その小札の左上（drawNameCloth と同じ x,y で） */
export function nameTagAt(x: number, y: number, n: number): { x: number; y: number } { const i = TAG_ORDER[Math.max(0, Math.min(8, 9 - Math.round(n)))]; const [tx, ty] = tagSlot(i); return { x: x + tx, y: y + ty }; }
/** 名札がほどけて飛ぶ（★の 0.3〜1.0 秒を u 0..1 に）。x,y は小札の左上: 震える（±0.5px・12Hz）→ 上辺から生成りと墨の糸 3 本にほどけ、右上（芯の方角）へ 40〜60px 昇って α→0 */
export function drawTagUnravel(ctx: C, x: number, y: number, u: number, time = 0) {
  const t = clamp01(u), R = rng(hashStr('tagfly'));
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (t < 0.43) { const j = Math.sin(time * TAU * 12) * 0.5; nameTag(ctx, x + j, y, rng(7)); ctx.restore(); return; }
  const k = (t - 0.43) / 0.57;
  // 残る小札（上辺から下へほどけて短くなる）
  if (k < 0.7) { ctx.save(); ctx.beginPath(); ctx.rect(x - 1, y + 9 * (k / 0.7), 6, 10); ctx.clip(); nameTag(ctx, x, y, rng(7)); ctx.restore(); }
  for (let i = 0; i < 3; i++) {
    const L = 40 + R() * 20, sx = x + 1 + i * 1.2, sy = y + 9 * Math.min(1, k / 0.7), ex = sx + L * 0.55 * k, ey = sy - L * k;
    ctx.globalAlpha = Math.max(0, 1 - k * 1.1);
    line(ctx, [[sx, sy], [(sx + ex) / 2 + 3 * Math.sin(i + k * 3), (sy + ey) / 2], [ex, ey]], 0.5, i === 1 ? P.sumi : P.kinu);
  }
  ctx.restore();
}

// ================================================================ ほどける大樹と背景の穴（§12.8 A4_04）
/** 大樹（L1 の座標。x は幹の中心、yFloor は根もと）。u=0 は立った姿、0<u<1 はほどける途中（★の 0.4〜1.2 秒）、u≥1 は描かない。
 *  ほどけ: 根もとから上へクリップ線＋縦の糸、糸は白緑を帯に寄せた色（L28〜32）と薄墨、糸束 3 本のゆるい S 字で右上の空へ吸われる。葉の塊は外側から 1px の点に崩れて糸を追う */
export function drawTreeUnravel(ctx: C, x: number, yFloor: number, u: number, time = 0) {
  if (u >= 1) return;
  const area = 'A4', bg = AREA_ART.A4.bg, trunkC = inBand(mix(bg, P.hiwada, 0.3), area), crownC = inBand(mix(bg, P.rokusho, 0.35), area), moss = inBand(mix(bg, P.rokusho, 0.5), area);
  const H = 150, w = 22, top = yFloor - H, cl = yFloor - (H + 30) * clamp01(u);
  const R = rng(hashStr('a4tree'));
  const crowns: number[][] = []; for (let i = 0; i < 7; i++) crowns.push([x + (R() - 0.5) * 70, top + 10 + R() * 40, 16 + R() * 12, 9 + R() * 6]);
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.save(); ctx.beginPath(); ctx.rect(x - 120, yFloor - 260, 240, cl - (yFloor - 260)); ctx.clip();
  // 幹
  ctx.fillStyle = trunkC; ctx.beginPath(); ctx.moveTo(x - w * 0.8, yFloor); ctx.bezierCurveTo(x - w * 0.5, yFloor - 20, x - w * 0.45, top + 40, x - w * 0.3, top); ctx.lineTo(x + w * 0.35, top); ctx.bezierCurveTo(x + w * 0.5, top + 40, x + w * 0.5, yFloor - 20, x + w * 0.85, yFloor); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = rgba(P.kindei, 0.38); ctx.lineWidth = 0.6; ctx.stroke();
  ctx.fillStyle = moss; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.ellipse(x + (R() - 0.5) * w * 0.5, yFloor - H * (0.15 + R() * 0.6), w * 0.22, 2 + R() * 3, 0, 0, TAU); ctx.fill(); }
  // 枝と樹冠（外側から崩れる: u に応じて外側の塊を点に）
  ctx.fillStyle = trunkC; brush(ctx, [[x, top + 30], [x - 24, top + 18], [x - 46, top + 22]], (t) => 3.6 * (1 - t) + 0.6); brush(ctx, [[x, top + 22], [x + 26, top + 10], [x + 50, top + 16]], (t) => 3.6 * (1 - t) + 0.6);
  for (const [cx0, cy0, rx, ry] of crowns) { ctx.beginPath(); ctx.ellipse(cx0, cy0, rx * (1 - 0.6 * clamp01(u * 1.4)), ry * (1 - 0.6 * clamp01(u * 1.4)), 0, 0, TAU); ctx.fillStyle = crownC; ctx.fill(); ctx.strokeStyle = rgba(P.kindei, 0.3); ctx.lineWidth = 0.5; ctx.stroke(); }
  ctx.restore();
  if (u > 0) {
    const th = inBand(atL(mix(P.byakuroku, bg, 0.3), 31), area);
    // 縦の糸（クリップ線の下の幹の幅）→ 3 本の糸束が右上の空へ（ゆるい S 字、波打たない）
    for (let b = 0; b < 3; b++) {
      const bx = x - w * 0.4 + b * w * 0.4, k = clamp01(u * 1.3 - b * 0.08);
      ctx.globalAlpha = 1 - clamp01((u - 0.7) / 0.3);
      for (let j = 0; j < 4; j++) {
        const sx = bx + j * 1.6, pts: number[][] = [];
        for (let q = 0; q <= 16; q++) { const s2 = q / 16, yy = yFloor - (yFloor - cl) * 0.2 - s2 * (H + 60) * k, xx = sx + s2 * s2 * 140 * k + Math.sin(s2 * Math.PI * 1.2 + b) * 6 * s2; pts.push([xx, yy]); }
        line(ctx, pts, 0.5 + (j % 2) * 0.3, j % 2 ? rgba(P.usuzumi, 0.8) : th);
      }
    }
    // 葉の点（外側から 1px の点に崩れて糸の後を追う）
    ctx.fillStyle = crownC; const D = rng(hashStr('a4leaf'));
    for (let i = 0; i < 60; i++) { const c = crowns[i % crowns.length], a = D() * TAU, k = clamp01(u * 1.5 - D() * 0.5); const px = c[0] + Math.cos(a) * c[2] + k * (90 + D() * 60), py = c[1] + Math.sin(a) * c[3] - k * (50 + D() * 40); ctx.globalAlpha = 1 - k; ctx.fillRect(px, py, 1, 1); }
  }
  ctx.restore(); void time;
}
/** 背景の穴（A4_04。大樹のあった所。x,y は中心）: state 'small'（k≤3、56×40）/'large'（k≥4、80×56）/'patched'（B4 後の継ぎ当て）。
 *  縁は薄墨 0.6px のちぎれ線、内側は裏の絹（A4 の帯の上端 L30＋紫 0.5px の糸目）、奥に紅の芯（渦 8px・紅 0.6px 2 巻き・結び玉 2px）。継ぎ当ては苔の継ぎ布＋金泥 0.6px の千鳥がけ（紅は消える） */
export function drawCoreHole(ctx: C, x: number, y: number, state: 'small' | 'large' | 'patched', area = 'A4') {
  const big = state !== 'small', W = big ? 80 : 56, H = big ? 56 : 40, R = rng(hashStr('a4hole'));
  const pts: number[][] = []; for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + 0.3, rr = 0.82 + R() * 0.2; pts.push([x + Math.cos(a) * W / 2 * rr, y + Math.sin(a) * H / 2 * rr + Math.cos(a * 2) * 2]); }
  const bg = (AREA_ART[area] ?? AREA_ART.A4).bg, [lo, hi] = DECO_L[area] ?? DECO_L.A4;
  ctx.save(); ctx.lineJoin = 'round';
  if (state === 'patched') {
    const big2 = pts.map(([px, py]) => [x + (px - x) * ((W / 2 + 4) / (W / 2)), y + (py - y) * ((H / 2 + 4) / (H / 2))]);
    poly(ctx, big2, inBand(atL(mix(P.rokusho, bg, 0.4), 28), area), rgba(P.usuzumi, 0.8), 0.5);
    ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.6; ctx.beginPath(); // 千鳥がけ（X を 6px 間隔、縁に沿って）
    let acc = 0;
    for (let i = 0; i < big2.length; i++) { const [ax, ay] = big2[i], [bx, by] = big2[(i + 1) % big2.length], L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / L, ny = (bx - ax) / L, ux = (bx - ax) / L, uy = (by - ay) / L;
      for (let d = (6 - acc % 6) % 6; d < L; d += 6) { const px = ax + ux * d, py = ay + uy * d; ctx.moveTo(px - ux * 1.8 - nx * 2.2, py - uy * 1.8 - ny * 2.2); ctx.lineTo(px + ux * 1.8 + nx * 2.2, py + uy * 1.8 + ny * 2.2); ctx.moveTo(px + ux * 1.8 - nx * 2.2, py + uy * 1.8 - ny * 2.2); ctx.lineTo(px - ux * 1.8 + nx * 2.2, py - uy * 1.8 + ny * 2.2); }
      acc += L; }
    ctx.stroke(); ctx.restore(); return;
  }
  ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
  ctx.save(); ctx.clip(); ctx.fillStyle = inBand(atL(mix(P.murasaki, bg, 0.5), hi - 2), area); ctx.fillRect(x - W, y - H, W * 2, H * 2);
  ctx.strokeStyle = rgba(P.murasaki, 0.7); ctx.lineWidth = 0.5; ctx.beginPath(); for (let q = -W; q <= W; q += 3) { ctx.moveTo(x + q, y - H); ctx.lineTo(x + q, y + H); ctx.moveTo(x - W, y + q); ctx.lineTo(x + W, y + q); } ctx.stroke();
  // 奥の紅の芯（渦 8px）
  const cx = x + W * 0.12, cy = y - H * 0.08;
  ctx.strokeStyle = P.beni; ctx.lineWidth = 0.6; ctx.beginPath(); for (let i = 0; i <= 56; i++) { const t = i / 56, a = t * 2 * TAU, rr = 1 + 3 * t; i ? ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.92) : ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.92); } ctx.stroke();
  ctx.fillStyle = P.beni; ctx.beginPath(); ctx.arc(cx, cy, 1, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
  ctx.strokeStyle = rgba(P.usuzumi, 0.95); ctx.lineWidth = 0.6; ctx.stroke();
  ctx.strokeStyle = rgba(TALE_LINE[area] ?? P.gindei, 0.4); ctx.lineWidth = 0.4; ctx.stroke(); // 暗い地で縁が読めるよう白緑の細線を重ねる
  ctx.restore(); void lo;
}

// ================================================================ ほどく者の手（§12.8 A6_15、ロック中だけ。画面座標で窓の外の層に）
/** x,y は手のひらの中心（画面座標）。腕は右上の画面外から斜めに入る（長さ 140、前腕の幅 28、手のひら 36×28、指 4 本＋親指）。
 *  open: 破れが縁から開く 0..1（0.2 秒）／grip: 指を握る 0..1（3 段で曲がる） */
export function drawUnmakerHand(ctx: C, x: number, y: number, open: number, grip: number) {
  const o = clamp01(open); if (o <= 0) return;
  const g = Math.floor(clamp01(grip) * 3 + 0.001) / 3, R = rng(hashStr('unmaker-hand'));
  const ang = -38 * D2R, ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux; // 腕の向き（手→肩）: 右上
  const shape = new Path2D();
  const P2 = (a: number, b: number): [number, number] => [x + ux * a + nx * b, y + uy * a + ny * b];
  let first = true; // 腕の上の縁 → 手のひら → 指（行って戻る）→ 親指 → 腕の下の縁、を 1 本の輪郭で回る
  const add = (pts: [number, number][]) => pts.forEach((p) => { if (first) { shape.moveTo(p[0], p[1]); first = false; } else shape.lineTo(p[0], p[1]); });
  // 腕（手首 12 → 肩 150、幅 22→30）＋手のひら（36×28）
  add([P2(150, -16), P2(60, -14), P2(14, -11), P2(8, -15), P2(-8, -15), P2(-18, -12)]);
  // 指 4 本（先は細らずちぎれた料紙の形）。握るほど手のひら側へ曲がる（3 段）
  for (let i = 0; i < 4; i++) {
    const b = -10 + i * 6.6, L = 18 - Math.abs(i - 1.5) * 2.4, bend = g * (1.1 + i * 0.05);
    const k1 = [-18, b], k2 = [-18 - L * 0.5 * Math.cos(bend * 0.6), b + L * 0.5 * Math.sin(bend * 0.6)], k3 = [k2[0] - L * 0.5 * Math.cos(bend * 1.5), k2[1] + L * 0.5 * Math.sin(bend * 1.5)];
    add([P2(k1[0], k1[1] - 2.4), P2(k2[0], k2[1] - 2.2), P2(k3[0] - 0.8, k3[1] - 1.6), P2(k3[0] + 0.6, k3[1] + 0.4), P2(k3[0] - 0.2, k3[1] + 1.8), P2(k2[0], k2[1] + 2.4), P2(k1[0], k1[1] + 2.6)]);
  }
  add([P2(-16, 14), P2(-6, 15), P2(-4 - 6 * Math.cos(g), 22 - 4 * g), P2(-10 - 4 * g, 24 - 6 * g), P2(-6, 26 - 8 * g), P2(2, 17), P2(14, 12), P2(60, 14), P2(150, 16)]); // 親指
  shape.closePath();
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const sc = 0.15 + 0.85 * o; ctx.translate(x, y); ctx.scale(sc, sc); ctx.translate(-x, -y);
  ctx.fillStyle = KURO; ctx.fill(shape);
  ctx.save(); ctx.clip(shape); ctx.strokeStyle = rgba(P.murasaki, 0.5); ctx.lineWidth = 0.5; ctx.beginPath();
  for (let k = -60; k <= 160; k += 2.5) { ctx.moveTo(x + k, y - 120); ctx.lineTo(x + k, y + 60); } for (let k = -120; k <= 60; k += 2.5) { ctx.moveTo(x - 60, y + k); ctx.lineTo(x + 160, y + k); } ctx.stroke(); ctx.restore();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 2; ctx.stroke(shape); ctx.strokeStyle = P.beni; ctx.lineWidth = 1; ctx.stroke(shape);
  // 縁から料紙の繊維が 2〜3px ほつれ出る（薄墨）
  ctx.strokeStyle = rgba(P.usuzumi, 0.6); ctx.lineWidth = 0.4; ctx.beginPath();
  for (let i = 0; i < 40; i++) { const a = R() * 150 - 20, sd = R() < 0.5 ? -1 : 1, [px, py] = P2(a, sd * (a > 10 ? 15 + a * 0.01 : 15)); ctx.moveTo(px, py); ctx.lineTo(px + nx * sd * (2 + R()), py + ny * sd * (2 + R())); }
  ctx.stroke(); ctx.restore();
}
/** ツムギの糸が手に取られる（ワールド座標。sx,sy は糸巻き、hx,hy は手）: 墨 0.7px、手に入る直前の先端 16px だけ紅 0.7px。cut 0..1 で切れて糸巻きへ戻る */
export function drawTakenThread(ctx: C, sx: number, sy: number, hx: number, hy: number, cut = 0) {
  const L0 = Math.hypot(hx - sx, hy - sy) || 1, L = L0 * (1 - clamp01(cut)); if (L < 1) return;
  const ux = (hx - sx) / L0, uy = (hy - sy) / L0, mx = sx + ux * L * 0.5, my = sy + uy * L * 0.5 + 2 * (1 - clamp01(cut));
  ctx.save(); ctx.lineCap = 'butt'; ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7;
  const red = cut > 0 ? 0 : Math.min(16, L), ex = sx + ux * L, ey = sy + uy * L;
  const q = (t: number): [number, number] => { const v = 1 - t; return [v * v * sx + 2 * v * t * mx + t * t * ex, v * v * sy + 2 * v * t * my + t * t * ey]; };
  const split = 1 - red / L; ctx.beginPath(); for (let i = 0; i <= 20; i++) { const [px, py] = q(split * i / 20); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke();
  if (red > 0) { ctx.strokeStyle = P.beni; ctx.beginPath(); for (let i = 0; i <= 6; i++) { const [px, py] = q(split + (1 - split) * i / 6); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke(); }
  ctx.restore();
}

// ================================================================ 帰りの糸・芯へ引かれる糸（§12.9）
/** 帰りの糸（ワールド座標。sx,sy はツムギの糸巻き）: 墨 0.6＋銀泥 0.4 の二本撚り（A8 は主従を逆に）、西へ上向き 16°、はじめの 24px は α1.0・その先 α0.4 で画面端まで。
 *  弛み 1〜3px・1.8 秒周期の揺れ ±1px（tension 1 で弛み 0・揺れ 0）。起点に墨の結び玉 2px。view を渡すと画面の左端まで */
export function drawReturnThread(ctx: C, sx: number, sy: number, tension: number, area: string, time: number, view?: { x: number; y: number; w: number; h: number }) {
  const a = 16 * D2R, dx = -Math.cos(a), dy = -Math.sin(a), ten = clamp01(tension);
  const len = view ? Math.max(24, Math.min((sx - view.x) / Math.cos(a), (sy - view.y) / Math.sin(a))) : 220;
  const sag = (1 + 2 * Math.min(1, len / 200)) * (1 - ten), sw = Math.sin(time * TAU / 1.8) * (1 - ten);
  const ex = sx + dx * len, ey = sy + dy * len, mx = (sx + ex) / 2 - dy * sw, my = (sy + ey) / 2 + sag + dx * sw;
  const inv = area === 'A8', k = Math.min(1, 24 / len);
  const at = (t: number): number[] => { const v = 1 - t; return [v * v * sx + 2 * v * t * mx + t * t * ex, v * v * sy + 2 * v * t * my + t * t * ey]; };
  const sub = (t0: number, t1: number) => { const p0 = at(t0), p2 = at(t1), pm = at((t0 + t1) / 2); return [p0, [2 * pm[0] - (p0[0] + p2[0]) / 2, 2 * pm[1] - (p0[1] + p2[1]) / 2], p2]; };
  twisted(ctx, sub(0, k), inv, 1); if (k < 1) twisted(ctx, sub(k, 1), inv, 0.4);
  ctx.save(); ctx.fillStyle = inv ? P.gindei : P.sumi; ctx.beginPath(); ctx.arc(sx, sy, 1, 0, TAU); ctx.fill(); ctx.restore();
}
/** 芯へ引かれる糸（A6〜A8、0.3 秒を u 0..1 に）: 糸巻きから芯の方角（dir rad）へ墨 0.7px の糸 16〜20px が引かれて縮む（先は α→0）。紅を使わない */
export function drawCoreTug(ctx: C, sx: number, sy: number, u: number, dir: number) {
  if (u <= 0 || u >= 1) return;
  const L = 18 * Math.sin(Math.PI * u), ux = Math.cos(dir), uy = Math.sin(dir);
  ctx.save(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.lineCap = 'butt';
  const seg = (a: number, b: number, al: number) => { ctx.globalAlpha = al; ctx.beginPath(); ctx.moveTo(sx + ux * L * a, sy + uy * L * a + Math.sin(Math.PI * a) * 0.8); ctx.lineTo(sx + ux * L * b, sy + uy * L * b + Math.sin(Math.PI * b) * 0.8); ctx.stroke(); };
  seg(0, 0.6, 1); seg(0.6, 0.85, 0.5); seg(0.85, 1, 0.2); ctx.restore();
}

// ================================================================ 里と各エリアの deco（§12.3・§12.8）
/** ヨリの杖（A1_04、k≥4。x は杖の根もと＝ヨリの idle の足元の x、yFloor は床）: §11.1 と同じ形の杖を鉛直から 12° 傾けて突き立てる（高さ 20）。
 *  糸枠に鳥の子の端切れ 1 枚（6×4）が結ばれ、東へ 50° なびく（2.4 秒周期 ±1px）。糸枠を丸い玉・金にしない */
export function drawYoriStaff(ctx: C, x: number, yFloor: number, time: number, area = 'A1') {
  const a = 12 * D2R, tx = x + Math.sin(a) * 20, ty = yFloor - Math.cos(a) * 20;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 2.0; ctx.beginPath(); ctx.moveTo(x, yFloor + 1); ctx.quadraticCurveTo((x + tx) / 2 + 1, (yFloor + ty) / 2, tx, ty); ctx.stroke();
  ctx.strokeStyle = P.hiwada; ctx.lineWidth = 1.0; ctx.stroke();
  // 端切れ（なびく）
  const sw = Math.sin(time * TAU / 2.4), fa = -40 * D2R + sw * 0.06;
  ctx.save(); ctx.translate(tx + 1.5, ty - 2); ctx.rotate(fa);
  poly(ctx, [[0, -1.6], [6, -2.2 + sw * 0.5], [5.6, 1.8 + sw * 0.5], [0, 1.4]], inBand(mix(P.torinoko, (AREA_ART[area] ?? AREA_ART.A1).bg, 0.25), area), P.sumi, 0.5);
  ctx.restore();
  // 糸枠（4×4、四角い枠に薄墨の糸）
  ctx.save(); ctx.translate(tx, ty - 2.6); ctx.rotate(a);
  ctx.fillStyle = P.kinu; ctx.fillRect(-1.6, -1.6, 3.2, 3.2);
  ctx.strokeStyle = P.usuzumi; ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = -1; k <= 1; k += 0.8) { ctx.moveTo(-1.6, k); ctx.lineTo(1.6, k); } ctx.stroke();
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.strokeRect(-2, -2, 4, 4);
  ctx.restore(); ctx.restore();
}
/** 灯台（A1_09、k≥5。x は竿、yFloor は床）: 檜皮 1px の竿（22px）、油皿（浅い弧 6px）、炎＝丹 4×6 の涙形（先を丸める）＋芯に胡粉 1px。
 *  光は胡粉の楕円 2 段（半径 28 α0.10・半径 44 α0.06、グラデーションにしない）。炎の形が 1.3Hz で ±0.5px 揺れるだけで、またたかない */
export function drawLamp(ctx: C, x: number, yFloor: number, time: number) {
  const top = yFloor - 22, fy = top - 1.2, sw = Math.sin(time * TAU * 1.3) * 0.5;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = rgba(P.gofun, 0.06); ctx.beginPath(); ctx.ellipse(x, fy, 44, 34, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = rgba(P.gofun, 0.10); ctx.beginPath(); ctx.ellipse(x, fy, 28, 22, 0, 0, TAU); ctx.fill();
  line(ctx, [[x, yFloor], [x, top]], 1, P.hiwada); line(ctx, [[x - 2.5, yFloor], [x + 2.5, yFloor]], 0.8, P.hiwada);
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x - 3, top - 0.6); ctx.quadraticCurveTo(x, top + 1.6, x + 3, top - 0.6); ctx.stroke();
  ctx.fillStyle = P.ni; ctx.beginPath(); ctx.moveTo(x - 2, fy); ctx.quadraticCurveTo(x - 2.1, fy - 3, x + sw * 0.6, fy - 6); ctx.quadraticCurveTo(x + 2.1, fy - 3, x + 2, fy); ctx.quadraticCurveTo(x, fy + 1.4, x - 2, fy); ctx.fill();
  ctx.fillStyle = P.gofun; ctx.fillRect(x - 0.5, fy - 2.2, 1, 1.4);
  ctx.restore();
}
/** 献花（A2_02 の抜け殻の脇、P2）: 白緑を帯に寄せた茎 0.5px ×3、花は鳥の子を帯に寄せた 1.5px の点 3〜4。朱・金・胡粉なし、高さ 6 */
export function drawOffering(ctx: C, x: number, yFloor: number, area = 'A2') {
  const [lo, hi] = DECO_L[area] ?? DECO_L.A2, stem = bandTop(P.byakuroku, area, lo, hi), fl = bandTop(P.torinoko, area, lo, hi);
  ctx.save(); for (const [dx, h, bend] of [[-1.2, 5.6, -0.8], [0, 6, 0.3], [1.3, 5, 1]]) line(ctx, [[x + dx * 0.4, yFloor], [x + dx + bend, yFloor - h]], 0.5, stem);
  ctx.fillStyle = fl; for (const [dx, dy] of [[-2.0, -5.6], [0.3, -6], [2.3, -5], [1.0, -4.0]]) { ctx.beginPath(); ctx.arc(x + dx, yFloor + dy, 0.75, 0, TAU); ctx.fill(); }
  ctx.restore();
}
/** 空席（A5_19）: 床に円座（楕円 12×4 の線描、銀泥 0.5px、面は帯の中 L20）を n 個、2 列（後列は 4px 上・6px ずらす）。
 *  huskAt の席に抜け殻 reach。ghosts（P2 の縫い留め後）: 色影が座る絵を銀泥の線描だけで（高さ 12、朱・藍・朱の目なし） */
export function drawSeats(ctx: C, x: number, yFloor: number, n = 6, opt: { huskAt?: number; ghosts?: boolean } = {}) {
  const area = 'A5', fill = inBand(atL(mix(P.nibi, AREA_ART.A5.bg, 0.4), 20), area), pos: number[][] = [];
  const front = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) { const back = i >= front, j = back ? i - front : i; pos.push([x + j * 18 + (back ? 6 : 0), yFloor - (back ? 4 : 0) - 1.5]); }
  ctx.save(); ctx.lineJoin = 'round';
  for (const i of pos.map((_, i) => i).sort((a, b) => pos[a][1] - pos[b][1])) {
    const [cx, cy] = pos[i];
    ctx.beginPath(); ctx.ellipse(cx, cy, 6, 2, 0, 0, TAU); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = rgba(P.gindei, 0.75); ctx.lineWidth = 0.5; ctx.stroke();
    ctx.strokeStyle = rgba(P.gindei, 0.4); ctx.lineWidth = 0.4; ctx.beginPath(); ctx.ellipse(cx, cy, 3.6, 1.1, 0, 0, TAU); ctx.stroke();
    if (opt.huskAt === i) drawHusk(ctx, cx, cy + 1, 'reach', 'A5', -1, 3);
    else if (opt.ghosts) { // 座る色影（銀泥の線描だけ）
      ctx.strokeStyle = rgba(P.gindei, 0.8); ctx.lineWidth = 0.5; ctx.beginPath();
      ctx.moveTo(cx - 4.5, cy); ctx.quadraticCurveTo(cx - 5, cy - 6, cx - 1.6, cy - 8); ctx.quadraticCurveTo(cx - 3, cy - 11.5, cx + 0.4, cy - 12); ctx.quadraticCurveTo(cx + 3, cy - 11.4, cx + 1.8, cy - 8); ctx.quadraticCurveTo(cx + 5, cy - 6, cx + 4.5, cy); ctx.stroke();
    }
  }
  ctx.restore();
}

// ================================================================ P2: 遠景の芯（§12.10）・A5_19 の天井の割れ目
/** 遠景の芯（x,y は中心、d は直径）: 渦の地は裏の絹をその地の帯の中に、線だけ紅、周りに静止した金砂子。A3 は黒い糸 1 本が空へ、A6 は紅の細糸が四方へ 4 本、A7 はほどく者の影（高さ 24）を前に */
export function drawFarCore(ctx: C, x: number, y: number, d: number, area: string) {
  const r = d / 2, R = rng(hashStr('farcore' + area)), bg = (AREA_ART[area] ?? AREA_ART.A1).bg;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (area === 'A3') line(ctx, [[x, y - r], [x + 4, y - r - 30], [x + 2, y - r - 60]], 0.5, P.sumi);
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = inBand(mix(P.murasaki, bg, 0.5), area); ctx.fill();
  ctx.strokeStyle = P.beni; ctx.lineWidth = d >= 20 ? 0.7 : 0.5; ctx.beginPath();
  const turns = d >= 20 ? 4 : d >= 10 ? 3 : 2, N = turns * 24, ball = Math.max(0.6, d * 0.07);
  for (let i = 0; i <= N; i++) { const t = i / N, a = t * turns * TAU, rr = ball + (r - ball - 0.4) * t; i ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.92) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.92); } ctx.stroke();
  ctx.fillStyle = P.beni; ctx.beginPath(); ctx.arc(x, y, ball, 0, TAU); ctx.fill();
  if (area === 'A6') { ctx.strokeStyle = P.beni; ctx.lineWidth = 0.5; ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.5, l1 = r + 12 + R() * 10; ctx.moveTo(x + Math.cos(a) * (r + 1), y + Math.sin(a) * (r + 1)); ctx.lineTo(x + Math.cos(a) * l1, y + Math.sin(a) * l1); } ctx.stroke(); }
  for (let i = 0; i < Math.max(4, d * 0.6); i++) { const a = R() * TAU, dd = r + 1.5 + R() * Math.max(3, r * 0.4); ctx.fillStyle = R() < 0.6 ? P.kinpaku : P.kindei; ctx.globalAlpha = 0.85; ctx.fillRect(x + Math.cos(a) * dd, y + Math.sin(a) * dd, 0.7, 0.7); }
  ctx.globalAlpha = 1;
  if (area === 'A7') { // ほどく者の影（静止）: 人の形の破れ穴（黒紙＋紅の縁）
    const p = weaverPath(x - r * 0.35, y + r * 0.75, 24);
    ctx.fillStyle = KURO; ctx.fill(p); ctx.strokeStyle = P.beni; ctx.lineWidth = 0.8; ctx.stroke(p);
  }
  ctx.restore();
}
/** A5_19 の天井の割れ目（x,yCeil）: 薄墨のちぎれ線 30px から紅 0.5px の糸が 1 本垂れる（len で終わる。まっすぐ・先は細る） */
export function drawCeilingCrack(ctx: C, x: number, yCeil: number, len: number) {
  ctx.save(); line(ctx, [[x - 15, yCeil + 1], [x - 8, yCeil + 2.6], [x - 2, yCeil + 1.4], [x + 5, yCeil + 3.2], [x + 15, yCeil + 1.6]], 0.6, rgba(P.usuzumi, 0.9));
  ctx.strokeStyle = P.beni; ctx.lineCap = 'butt'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(x - 2, yCeil + 1.6); ctx.lineTo(x - 2, yCeil + len * 0.8); ctx.stroke();
  ctx.lineWidth = 0.3; ctx.beginPath(); ctx.moveTo(x - 2, yCeil + len * 0.8); ctx.lineTo(x - 2, yCeil + len); ctx.stroke(); ctx.restore();
}
