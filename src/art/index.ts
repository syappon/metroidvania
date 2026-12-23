// 絵巻描画の入口。drawWorldArt は render.ts の drawWorld と同じ順序で描く（状態は読むだけ、書き換えない）
import { TILE, VIEW_H, VIEW_W } from '../constants';
import type { Game } from '../game';
import { AREAS, ROOMS } from '../rooms';
import { RoomRT } from '../world';
import type { DecoDef } from '../rooms/types';
import { drawDecos } from '../deco';
import { AREA_ART, P, artCfg, artOn, brush, harai, rgba, rimOf, scaleOf, setArt, styleOf } from './core';
import { RoomArt, bakeParts, bakeRoom, drawDynFloor, drawWater, dynFloorOf, paperPattern, roomKey } from './terrain';
import { BgArt, bakeBg, drawBgLayers, drawFrontKasumi, isInterior } from './bg';
import { drawFigure, drawSlash, poseFromPlayer, basePose, Pose } from './tsumugi';
import { drawFoe, withRim } from './foes';
import { drawCrusherArt, drawDecoArt, drawDoorArt, drawFenceCell, drawGrainArt, drawItemArt, drawLoreArt, drawProjArt, drawWarpArt, drawWheelArt, setDecoArea } from './props';
import { drawHudArt } from './hud';
import { drawDyeBlocks, drawGoldDust, drawIce, drawKnotGate, drawUpdrafts, prepDye, prepDyeAll } from './gimmick';
import { VeilArt, bakeVeil, drawFootingOverlay, drawVeil, veilBands } from './footing';

export { artOn, drawHudArt, artCfg, setArt };

// ---------------------------------------------------------------- 計測（描画専用）
export const perf = { frames: 0, sum: 0, max: 0, maxNoBake: 0, baked: false, bakeMs: [] as { room: string; terrain: number; bg: number }[], reset() { this.frames = 0; this.sum = 0; this.max = 0; this.maxNoBake = 0; } };
export function recordFrame(ms: number) { perf.frames++; perf.sum += ms; if (ms > perf.max) perf.max = ms; if (!perf.baked && ms > perf.maxNoBake) perf.maxNoBake = ms; perf.baked = false; }

let roomArt: RoomArt | null = null;
let bgArt: BgArt | null = null;
let veil: { key: string; b: VeilArt } | null = null;
let decoSplit: { room: unknown; art: DecoDef[]; old: DecoDef[] } | null = null;
const ART_DECO = new Set(['beam', 'post', 'flag', 'tree', 'lantern', 'roof', 'window', 'barrel', 'cart', 'keys', 'roots', 'banner', 'crate', 'arch', 'cloth', 'chain', 'rope', 'pipe', 'waterfall', 'furnace', 'gear', 'shelf', 'abacus', 'globe', 'plumb', 'bell', 'icicle', 'tent', 'snow', 'threads']);

/** 足元霞の濃さ（霞の中で背景の辺の明度差が 8 を大きく割る濃さ） */
const VEIL_A = 0.8;
/** 足元霞を決めるタイル: B8 の芯は床が崩れる前（床の列を全部 '#'）の形。ほかの部屋は今のタイル */
function veilTiles(r: RoomRT): string[][] | undefined {
  const d = dynFloorOf(r); if (!d) return undefined;
  const t = r.tiles.map((row) => row.slice());
  for (const tx of d.cols) for (let k = 0; k < 2; k++) if (t[d.floorY + k]) t[d.floorY + k][tx] = '#';
  return t;
}

export function drawWorldArt(ctx: CanvasRenderingContext2D, g: Game, time: number) {
  const r = g.room, area = AREAS[r.def.area], s = scaleOf(ctx);
  // 揺れは旧描画と同じ乱数の使い方（Math.random の呼び出し回数を変えない）
  const sx = g.shakeT > 0 ? (Math.random() - 0.5) * 4 : 0, sy = g.shakeT > 0 ? (Math.random() - 0.5) * 4 : 0;
  const cx = Math.round(g.cam.x + sx), cy = Math.round(g.cam.y + sy);
  // 焼き込み（部屋入場・壁の破壊・scale 変更の時だけ）
  const key = roomKey(r, g.st.brokenWalls.size, s);
  if (!roomArt || roomArt.room !== r || roomArt.key !== key) {
    roomArt = bakeRoom(r, s, key); perf.baked = true;
    if (roomArt.hasDye) prepDye(r, s);
    if (roomArt.dynFloor) prepDyeAll(s);
    const bk = r.def.id + ':' + s;
    let bgMs = 0;
    if (!bgArt || bgArt.key !== bk) { bgArt = bakeBg(r, s, bk); bgMs = bgArt.ms; }
    // 足元霞の鍵は地形と同じ（壊した壁の数を含む: review/art-1 軽-2）。B8 の床は崩れる前の形で決める（床が変わっても焼き直さない）
    if (!veil || veil.key !== key) { const t1 = performance.now(); veil = { key, b: bakeVeil(r, s, veilTiles(r)) }; bgMs += performance.now() - t1; }
    perf.bakeMs.push({ room: r.def.id, terrain: Math.round(roomArt.bakeMs * 10) / 10, bg: Math.round(bgMs * 10) / 10 });
    if (perf.bakeMs.length > 60) perf.bakeMs.shift();
  }
  if (!decoSplit || decoSplit.room !== r.def) {
    const all = r.def.deco ?? [];
    decoSplit = { room: r.def, art: all.filter((d) => ART_DECO.has(d.k)), old: all.filter((d) => !ART_DECO.has(d.k)) };
  }
  const ra = roomArt, bga = bgArt!;
  const interior = isInterior(r.def.id);

  // L0 料紙の地（ワールド固定）
  ctx.save(); ctx.translate(-cx, -cy);
  ctx.fillStyle = paperPattern(ctx, AREA_ART[r.def.area] ? r.def.area : 'A1', s, styleOf(r.def.area).silk); ctx.fillRect(cx, cy, VIEW_W, VIEW_H);
  ctx.restore();
  if (artCfg.veilOnly) { // AD 確認用: 地＋足元霞だけ（veilMatte: 地の代わりに黒/白の無地に置く＝霞の不透明度を画素ごとに測るため）
    if (artCfg.veilMatte) { ctx.fillStyle = artCfg.veilMatte; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
    if (veil && !artCfg.noVeil) { ctx.save(); ctx.translate(-cx, -cy); drawVeil(ctx, veil.b, cx, cy, VEIL_A); ctx.restore(); }
    return;
  }
  // L1〜L4
  drawBgLayers(ctx, bga, cx, cy);
  // A8: 金砂子が上へゆっくり流れる（またたかない。§2.4-7）
  if (r.def.area === 'A8') drawGoldDust(ctx, cx, cy, time);

  ctx.save();
  ctx.translate(-cx, -cy);
  if (bga.yatai && bga.yataiAt) ctx.drawImage(bga.yatai.c, 0, 0, bga.yatai.c.width, bga.yatai.c.height, bga.yataiAt.x, bga.yataiAt.y, bga.yatai.w, bga.yatai.h);
  setDecoArea(r.def.area);
  for (const d of decoSplit.art) if (!d.fg) drawDecoArt(ctx, d, time, interior);
  if (decoSplit.old.length) drawDecos(ctx, decoSplit.old, false, area, time);
  // 足元霞（§2.4-2・§4.4）: 立てる面の高さと危険物の真上の背景・装飾を、L4 近霞の色のすやり霞で切る（部屋に固定）
  if (veil && !artCfg.noVeil) drawVeil(ctx, veil.b, cx, cy, VEIL_A);
  if (artCfg.bgOnly) { // AD 確認用: 背景だけ（L0〜L4・足元霞・deco）
    for (const d of decoSplit.art) if (d.fg) drawDecoArt(ctx, d, time, interior);
    if (decoSplit.old.length) drawDecos(ctx, decoSplit.old, true, area, time);
    ctx.restore(); return;
  }

  // 地形（焼いた 1 枚から画面分を切り出す）
  ctx.drawImage(ra.terrain.c, cx * s, cy * s, VIEW_W * s, VIEW_H * s, cx, cy, VIEW_W, VIEW_H);
  drawWater(ctx, ra, time, cx, cx + VIEW_W, cy, cy + VIEW_H);
  if (ra.dynFloor) drawDynFloor(ctx, ra, r, cx, cy); // B8 の床（崩れる・張り替わる・消える）
  // 状態の変わるタイル（朱/藍のブロック・上昇気流）は毎フレーム（焼いた部品を置くだけ）
  if (ra.hasDye) drawDyeBlocks(ctx, r, s, time, cx, cy);
  if (ra.hasWind) drawUpdrafts(ctx, r, r.def.area, time, cx, cy);
  // 一時的な固体（ボス戦の閉鎖など）: エリアの柵（A1 柴垣・A2 水門の板・A3 焼けた格子・A4 蔦の杭）
  if (r.override.size) {
    const doorCells = new Set<number>();
    for (const e of g.ents) if (e.kind === 'door' && !e.open) for (let i = 0; i < e.h / TILE; i++) doorCells.add((Math.floor(e.y / TILE) + i) * r.tw + Math.floor(e.x / TILE));
    for (const k of r.override) {
      if (doorCells.has(k)) continue;
      const tx = k % r.tw, ty = (k - tx) / r.tw, X = tx * TILE, Y = ty * TILE;
      if ('#hxI'.includes(r.tiles[ty][tx])) continue; // 地形の中は焼いた絵のまま
      if (X > cx + VIEW_W || X + TILE < cx || Y > cy + VIEW_H || Y + TILE < cy) continue;
      drawFenceCell(ctx, r.def.area, X, Y, r.override.has(k - r.tw) && !doorCells.has(k - r.tw), r.override.has(k + r.tw) && !doorCells.has(k + r.tw), time);
    }
  }
  // 凍結床（B7。§6.2 摩擦 0.2）: 白群の氷の膜＋墨の縁と斜めの光。上縁の胡粉の雪と明度で分ける
  if (g.ice.length) drawIce(ctx, g.ice, time);
  // 設置物
  // 信号の帯（§2.4-1）: 暗い地では扉・糸車・渡し機・圧搾機を墨＋金泥の縁で地から離す
  const rim = rimOf(r.def.area);
  const sig = (cx0: number, cy0: number, fn: (c: CanvasRenderingContext2D) => void) => { if (rim) withRim(ctx, cx0, cy0, fn, rim); else fn(ctx); };
  for (const e of g.ents) {
    if (e.kind === 'item' && !e.taken) drawItemArt(ctx, e.id, e.x + 8, e.y + 8 + Math.sin(time * 3) * 2, time);
    else if (e.kind === 'save') sig(e.x + 8, e.y + 4, (c) => drawWheelArt(c, e.x + 8, e.y + 2, time, g.saveSpinT > 0, g.st.checkRoom === r.def.id ? g.checkFlashT : 0));
    else if (e.kind === 'warp') sig(e.x + 8, e.y + 4, (c) => drawWarpArt(c, e.x + 8, e.y + 4, time, g.st.warps.has(r.def.area)));
    else if (e.kind === 'lore') drawLoreArt(ctx, e, g, time);
    else if (e.kind === 'door' && !e.open && !e.def.props?.knots) sig(e.x + 8, e.y + e.h / 2, (c) => drawDoorArt(c, e));
    else if (e.kind === 'door' && !e.open) drawKnotGate(ctx, e, g.knotCount(), time);
  }
  for (const e of g.ents) if (e.kind === 'crusher') sig(e.x + e.w / 2, e.y + e.h / 2, (c) => drawCrusherArt(c, e, r.def.area));
  for (const gr of g.grains) drawGrainArt(ctx, gr.x, gr.y);
  for (const e of g.enemies) if (!drawFoe(ctx, e, g)) e.draw(ctx, g);
  for (const p of g.projs) drawProjArt(ctx, p, time);
  if (g.mode === 'dying') drawUnravelArt(ctx, g, 0.6 - g.dyingT, time);
  else drawPlayerArt(ctx, g, time);
  for (const p of g.particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = PARTICLE[p.color] ?? p.color;
    ctx.fillRect(p.x - 0.2, p.y - 0.2, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
  for (const d of decoSplit.art) if (d.fg) drawDecoArt(ctx, d, time, interior);
  if (decoSplit.old.length) drawDecos(ctx, decoSplit.old, true, area, time);
  if (artCfg.overlay) drawFootingOverlay(ctx, r, r.color);
  ctx.restore();
  // L5 前霞（上下端 24px、α ≤ 0.25）
  drawFrontKasumi(ctx, bga, cx);
  if (g.fadeT > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, g.fadeT / 0.2)})`; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
}
/** 粒子の色をパレットへ（土埃は胡粉、破片は生成り） */
const PARTICLE: Record<string, string> = {
  '#a89878': P.gofun, '#efe6d0': P.gofun, '#ffffff': P.gofun, '#fff8e0': P.gofun, '#ffeedd': P.kinpaku,
  '#c0b090': P.kinu, '#d8c8a0': P.kinu, '#e0d0b0': P.kinu, '#ffffa0': P.kinpaku,
};

function drawPlayerArt(ctx: CanvasRenderingContext2D, g: Game, time: number) {
  const pl = g.player, b = pl.b;
  const { pose, f, mode } = poseFromPlayer(pl, g, time);
  const fx = Math.round(b.x) + b.w / 2, fy = Math.round(b.y) + b.h;
  // 二段ジャンプ: 足元に墨の糸の輪（直径 14px、0.2 秒で広がって消える）
  if (f.dblT < 0.2 && f.ring) {
    const k = f.dblT / 0.2, rr = 4 + k * 3;
    ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = P.sumi; ctx.lineWidth = 1.2 - k * 0.6;
    ctx.beginPath(); ctx.ellipse(f.ring.x, f.ring.y, rr, rr * 0.35, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  // ダッシュの残像（胡粉のシルエット 3 枚、α0.35/0.2/0.1、輪郭なし）
  if (mode === 'dash') {
    const dir = pl.dashDir;
    [0.35, 0.2, 0.1].forEach((a, i) => {
      ctx.save(); ctx.globalAlpha = a; ctx.translate(fx - dir * (7 + i * 7), fy); ctx.scale(dir, 1);
      drawFigure(ctx, { ...pose, sil: true }); ctx.restore();
    });
  }
  // 壁張り付きの滑落: 袖の下から胡粉の粉
  if (mode === 'cling' && b.vy > 0) {
    ctx.fillStyle = P.gofun;
    for (let i = 0; i < 4; i++) { const u = ((time * 2.5 + i / 4) % 1); ctx.globalAlpha = 1 - u; ctx.fillRect(fx + pl.facing * (5 - u * 1.5), fy - 8 + u * 12, 1.2, 1.2); }
    ctx.globalAlpha = 1;
  }
  // 鉤糸（墨の糸）
  if (pl.hook) { ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(fx, fy - 16); ctx.lineTo(pl.hook.x, pl.hook.y); ctx.stroke(); }
  ctx.save(); ctx.translate(fx, fy); ctx.scale(pl.facing, 1);
  drawFigure(ctx, pose);
  // 攻撃の払い
  if (pl.attackT > 0) drawSlash(ctx, g.st.attackW, 1 - pl.attackT / 0.10, pl.attackDown);
  ctx.restore();
  if (artCfg.hitbox) { // AD 確認用: 当たり判定（実線）と静止ポーズの許容（破線）
    ctx.save(); ctx.lineWidth = 0.5; ctx.strokeStyle = '#0090c0'; ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.setLineDash([1.5, 1]); ctx.strokeStyle = '#c03060'; ctx.strokeRect(b.x - 3, b.y - 2, b.w + 6, b.h + 2); ctx.restore();
    const ab = pl.attackBox(g); if (ab) { ctx.save(); ctx.lineWidth = 0.5; ctx.strokeStyle = '#e08000'; ctx.strokeRect(ab.x, ab.y, ab.w, ab.h); ctx.restore(); }
  }
  // 被弾: 墨の糸くず 3 本が飛ぶ
  if (f.hurtT < 0.4) {
    const k = f.hurtT / 0.4;
    ctx.save(); ctx.globalAlpha = 1 - k; ctx.fillStyle = P.sumi;
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i - 1) * 0.9 + 0.3, d = 6 + k * 16, px = fx + Math.cos(a) * d, py = fy - 14 + Math.sin(a) * d + k * k * 6;
      brush(ctx, [[px, py], [px + 2, py + 1.2], [px + 3.2, py + 0.4]], harai(0.9));
    }
    ctx.restore();
  }
  // 縫い直し（金泥の輪）
  if (pl.healT > 0) {
    ctx.strokeStyle = P.kindei; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(fx, fy - 12, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, pl.healT)); ctx.stroke();
    ctx.strokeStyle = rgba(P.sumi, 0.6); ctx.lineWidth = 0.4; ctx.stroke();
  }
}

/** 死亡: 輪郭が糸になってほどける（墨の線が解けていく） */
function drawUnravelArt(ctx: CanvasRenderingContext2D, g: Game, t: number, time: number) {
  const pl = g.player, b = pl.b;
  const fx = Math.round(b.x) + b.w / 2, fy = Math.round(b.y) + b.h;
  const k = Math.max(0, Math.min(1, t / 0.6));
  ctx.save(); ctx.globalAlpha = 1 - k; ctx.translate(fx, fy); ctx.scale(pl.facing, 1);
  drawFigure(ctx, { ...basePose(time), hair: 0.8 + k, slvF: -0.8, slvB: 0.9 });
  ctx.restore();
  ctx.save(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.7; ctx.globalAlpha = 1 - k;
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, d = k * 70;
    ctx.beginPath(); ctx.moveTo(fx, fy - 12);
    ctx.bezierCurveTo(fx + Math.cos(a) * d * 0.3, fy - 12 - d * 0.4, fx + Math.cos(a + 0.6) * d * 0.7, fy - 12 + Math.sin(a) * d * 0.5, fx + Math.cos(a) * d, fy - 12 + Math.sin(a) * d);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- キャラシート（AD 確認用。全ポーズを当たり判定の箱つきで並べる）
export function poseSheet(scale = 4): string {
  const t = 0.3;
  const P0 = (o: Partial<Pose>): Pose => ({ ...basePose(t), ...o });
  const run = (i: number) => { const ph = i / 6 * Math.PI * 2, sn = Math.sin(ph); return P0({ lean: 0.14, bob: -Math.abs(Math.cos(ph)) * 0.6, hemF: sn * 1.6, hemB: -sn * 1.8, slvF: 0.44 + Math.cos(ph) * 0.12, slvB: 0.5 - Math.cos(ph) * 0.1, hair: 0.62 }); };
  const cells: { name: string; pose: Pose; fx?: (c: CanvasRenderingContext2D) => void }[] = [
    { name: '待機', pose: P0({}) },
    { name: '待機（呼吸）', pose: P0({ bob: 0.25, slvF: -0.05, slvB: 0.19, hair: 0.18, t: 1.0 }) },
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ name: `走り ${i + 1}/6`, pose: run(i) })),
    { name: 'ジャンプ（上昇）', pose: P0({ hemW: 4.8, slvF: -0.45, slvB: 0.5, hair: -0.05, hairLen: 1.1 }) },
    { name: '頂点', pose: P0({ hemW: 7.2, hemOpen: 0.55, slvF: -0.85, slvB: 0.95, slvOpen: 0.7, hair: 0.6 }) },
    { name: '落下', pose: P0({ slvF: -2.2, slvB: 2.4, hair: 2.6, hemOpen: 1, slvOpen: 0.9 }) },
    { name: '二段ジャンプ', pose: P0({ hemW: 4.8, slvF: -0.45, slvB: 0.5, hair: 0.1, spool: 0.4 }), fx: (c) => { c.strokeStyle = P.sumi; c.lineWidth = 1; c.beginPath(); c.ellipse(0, 0, 6, 2.1, 0, 0, Math.PI * 2); c.stroke(); } },
    { name: '攻撃（横）', pose: P0({ arm: 'thrust', slvF: -1.75, lean: 0.07, slvB: 0.5, hair: 0.5 }), fx: (c) => drawSlash(c, 24, 0.45, false) },
    { name: '下突き', pose: P0({ crouch: 1, arm: 'down', slvF: 0, slvB: 0.9, hair: 2.0, hemW: 4.8 }), fx: (c) => drawSlash(c, 24, 0.45, true) },
    { name: '下突きバウンド', pose: P0({ crouch: 1, arm: 'down', slvF: 0, slvB: 0.9, hair: 1.2, hemW: 4.8, spoolGlow: 1 }) },
    { name: '壁張り付き', pose: P0({ arm: 'wall', slvF: -1.15, slvB: 0.25, hair: 0.35, hemW: 5.4 }), fx: (c) => { c.fillStyle = rgba('#8a5a36', 0.8); c.fillRect(6, -30, 6, 34); } },
    { name: '壁蹴り', pose: P0({ arm: 'spread', slvF: -1.95, slvB: 1.95, hair: 1.45, hemOpen: 1, slvOpen: 1, hemW: 7.4 }) },
    { name: 'ダッシュ（残像）', pose: P0({ lean: 0.35, slvF: 1.45, slvB: 1.55, hair: 1.55, hemB: -2.6, hemF: -0.8, hemW: 5.6, hairLen: 1.15 }), fx: undefined },
    { name: '被弾', pose: P0({ head: -0.35, lean: -0.12, slvF: -1.3, slvB: 1.5, hair: 0.9, hemOpen: 0.6, slvOpen: 0.5 }) },
    { name: '被弾（白点滅）', pose: P0({ head: -0.35, lean: -0.12, slvF: -1.3, slvB: 1.5, hair: 0.9, hemOpen: 0.6, slvOpen: 0.5, white: true }) },
    { name: '滑空（被衣）', pose: P0({ kazuki: 1, arm: 'up', slvF: -2.75, slvB: 2.75, hair: 0.7, hemOpen: 0.35 }) },
  ];
  const cw = 72, chh = 64, cols = 6, rows = Math.ceil(cells.length / cols);
  const c = document.createElement('canvas');
  c.width = cw * cols * scale; c.height = (chh * rows + 18) * scale;
  const x = c.getContext('2d')!;
  x.setTransform(scale, 0, 0, scale, 0, 0);
  x.fillStyle = paperPattern(x, 'A1', scale); x.fillRect(0, 0, cw * cols, chh * rows + 18);
  x.font = `9px sans-serif`; x.fillStyle = P.sumi; x.textAlign = 'left';
  x.fillText('ツムギ ポーズ一覧 — 実線: 当たり判定 12×24 / 破線: 静止ポーズの許容（上 2px・左右 3px）/ 右向き（前 = 右）', 4, 12);
  cells.forEach((cell, i) => {
    const ox = (i % cols) * cw, oy = 18 + Math.floor(i / cols) * chh;
    x.save(); x.translate(ox + cw / 2 - 4, oy + chh - 14);
    // 地面
    x.fillStyle = '#8a5a36'; x.fillRect(-30, 0, 60, 3); x.fillStyle = '#3f8a6a'; x.fillRect(-30, 0, 60, 1.5);
    if (cell.name.startsWith('ダッシュ')) [0.35, 0.2, 0.1].forEach((a, k) => { x.save(); x.globalAlpha = a; x.translate(-(5 + k * 5), 0); drawFigure(x, { ...cell.pose, sil: true }); x.restore(); });
    if (cell.fx && cell.name === '壁張り付き') cell.fx(x);
    drawFigure(x, cell.pose);
    if (cell.fx && cell.name !== '壁張り付き') cell.fx(x);
    x.strokeStyle = '#0090c0'; x.lineWidth = 0.5; x.strokeRect(-6, -24, 12, 24);
    x.setLineDash([1.5, 1]); x.strokeStyle = '#c03060'; x.strokeRect(-9, -26, 18, 26); x.setLineDash([]);
    x.restore();
    x.fillStyle = P.sumi; x.font = `7px sans-serif`; x.textAlign = 'center'; x.fillText(cell.name, ox + cw / 2, oy + chh - 3);
  });
  return c.toDataURL('image/png');
}

if (typeof window !== 'undefined') /** 起動直後の空き時間に、テクスチャと焼き込みの JIT を温めておく（最初の部屋入場の焼き込みを ≤50ms に保つ。描画専用） */
function warm() {
  if (typeof window === 'undefined') return;
  const s = Math.max(1, Math.min(4, Math.floor(Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H))));
  // エリアごとに別のタスクへ分けて、起動直後の 1 タスクを長くしない
  const step = (i: number) => {
    const def = ROOMS[WARM_ROOMS[i]];
    if (def) { const rt = new RoomRT(def, new Set()); bakeRoom(rt, s, 'warm'); bakeBg(rt, s, 'warm'); }
    roomArt = null; bgArt = null; bakeParts.length = 0;
    if (i + 1 < WARM_ROOMS.length) setTimeout(() => step(i + 1), 0);
  };
  step(0);
}
const WARM_ROOMS = ['A1_02', 'A2_02', 'A3_02', 'A4_02', 'A5_02', 'A6_02', 'A7_02', 'A8_02'];
if (typeof window !== 'undefined') setTimeout(warm, 50);

/** 計測用: 今の部屋を n 回焼き直して内訳の平均を返す（描画専用） */
function bench(n = 10) {
  const g = (window as any).__mv.game as Game, s = 2, out: Record<string, number> = {};
  for (let i = 0; i < n; i++) { bakeRoom(g.room, s, 'bench' + i); const p = bakeParts[bakeParts.length - 1] as any; for (const k in p) if (typeof p[k] === 'number') out[k] = (out[k] ?? 0) + p[k] / n; }
  roomArt = null;
  return out;
}
/** 計測用: 全部屋の足元霞の帯（芯の矩形）の統計（描画専用） */
function veilStats() {
  return Object.values(ROOMS).map((def) => { const rt = new RoomRT(def, new Set()); return { id: def.id, pw: rt.pw, ph: rt.ph, bands: veilBands(rt, veilTiles(rt)).map((b) => [Math.round(b.x0), Math.round(b.x1), b.y0, b.y1]) }; });
}
/** 計測用: 今の部屋の足元霞を n 回焼き直した平均 ms（描画専用） */
function benchVeil(n = 10) {
  const g = (window as any).__mv.game as Game, t0 = performance.now();
  for (let i = 0; i < n; i++) bakeVeil(g.room, 2, veilTiles(g.room));
  return (performance.now() - t0) / n;
}
(window as any).__mvArt = { perf, poseSheet, setArt, cfg: artCfg, bakeParts, bench, veilStats, benchVeil };
