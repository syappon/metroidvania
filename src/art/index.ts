// 絵巻描画の入口。drawWorldArt は render.ts の drawWorld と同じ順序で描く（状態は読むだけ、書き換えない）
import { TILE, VIEW_H, VIEW_W } from '../constants';
import type { Game } from '../game';
import { AREAS, ROOMS } from '../rooms';
import { RoomRT } from '../world';
import type { DecoDef } from '../rooms/types';
import { drawDecos } from '../deco';
import { AREA_ART, P, artCfg, artOn, brush, harai, hashStr, opBake, rgba, rimOf, rng, scaleOf, setArt, skyArea, skyBg, styleOf, sunago } from './core';
import { RoomArt, bakeParts, bakeRoom, drawDynFloor, drawWater, dynFloorOf, paperPattern, roomKey } from './terrain';
import { BgArt, bakeBg, drawBgLayers, drawFrontKasumi, hasSky, isInterior, kasumi } from './bg';
import { drawFigure, drawGuideThread, drawPogoRing, drawSlash, poseFromPlayer, basePose, Pose } from './tsumugi';
import { HAMI_POSES, drawE8Bow, drawFoe, drawHamiActor, setHamiKnot, setNightRim, withRim } from './foes';
import { drawCoreTug, drawHusk, drawRedLine, drawReturnThread, drawTagUnravel, drawTakenThread, drawTreeUnravel, drawUnmakerHand, drawUnravel } from './tale';
import { drawCrusherArt, drawDecoArt, drawDoorArt, drawFenceCell, drawGrainArt, drawItemArt, drawLoreArt, drawProjArt, drawWarpArt, drawWheelArt, setDecoArea } from './props';
import { captionRects, drawHudArt, drawObjectiveArt, hudRects, objectiveRect } from './hud';
import { ActorView, NpcView, OP_DEMO, OpView, TaleActor, RiftStage, bakeNear, bakeRift, drawKaname, drawKanameKnot, drawOmenThreads, drawRift, drawUnmaker, getOpView, omenLanternAngle, omenWindowAlpha, opDev, riftGeom, setOpView } from './opening';
import { FOLK_ACTS, FOLK_KINDS, YORI_POSES, drawCrowd, drawFolk, drawYori, headTop, type FolkAct, type FolkKind, type YoriPose } from './npc';
import { captionRect, drawCaption, drawSkipHint, drawSkipTag, drawTalkMark, prebakeCaption, type CaptionView } from './caption';
import { drawEndingVillage, setVillageScene } from './ui';
import { storySheet } from './taleSheet';
import * as TALE from './tale';
import { drawDyeBlocks, drawGoldDust, drawIce, drawKnotGate, drawUpdrafts, prepDye, prepDyeAll } from './gimmick';
import { VeilArt, bakeVeil, drawFootingOverlay, drawVeil, veilBands } from './footing';

export { artOn, drawHudArt, artCfg, setArt };

// ---------------------------------------------------------------- 計測（描画専用）
export const perf = { frames: 0, sum: 0, max: 0, maxNoBake: 0, baked: false, bakeMs: [] as { room: string; terrain: number; bg: number }[], reset() { this.frames = 0; this.sum = 0; this.max = 0; this.maxNoBake = 0; } };
export function recordFrame(ms: number) { const bk = perf.baked || opBake.hit; opBake.hit = false; perf.frames++; perf.sum += ms; if (ms > perf.max) perf.max = ms; if (!bk && ms > perf.maxNoBake) perf.maxNoBake = ms; perf.baked = false; }

let roomArt: RoomArt | null = null;
let bgArt: BgArt | null = null;
let veil: { key: string; b: VeilArt } | null = null;
let decoSplit: { room: unknown; art: DecoDef[]; old: DecoDef[] } | null = null;
const ART_DECO = new Set(['beam', 'post', 'flag', 'tree', 'lantern', 'roof', 'window', 'barrel', 'cart', 'keys', 'roots', 'banner', 'crate', 'arch', 'cloth', 'chain', 'rope', 'pipe', 'waterfall', 'furnace', 'gear', 'shelf', 'abacus', 'globe', 'plumb', 'bell', 'icicle', 'tent', 'snow', 'threads',
  // 導入演出（ART_BIBLE §11.6）
  'laundry', 'fence', 'scarecrow', 'cottonTree', 'well', 'railing', 'tear', 'scrap', 'folk', 'loom', 'frame',
  // 物語（ART_BIBLE §12.11）
  'husk', 'nameCloth', 'yoriStaff', 'seats', 'lamp', 'offering']);
setHamiKnot(drawKanameKnot);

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
  // ST-1 §12.2: A1 屋外の空の時刻（OpView.sky。無ければ 0＝変更前と同じ鍵・同じ絵）
  const op0 = getOpView(), skyN = op0?.sky && hasSky(r.def.id, r.def.area) ? op0.sky : 0;
  const bk = r.def.id + ':' + s + (skyN ? ':sky' + skyN : '');
  if (!roomArt || roomArt.room !== r || roomArt.key !== key) {
    roomArt = bakeRoom(r, s, key); perf.baked = true;
    if (roomArt.hasDye) prepDye(r, s);
    if (roomArt.dynFloor) prepDyeAll(s);
    let bgMs = 0;
    if (!bgArt || bgArt.key !== bk) { bgArt = bakeBg(r, s, bk, skyN); bgMs = bgArt.ms; }
    // 足元霞の鍵は地形と同じ（壊した壁の数を含む: review/art-1 軽-2）。B8 の床は崩れる前の形で決める（床が変わっても焼き直さない）
    if (!veil || veil.key !== key) { const t1 = performance.now(); veil = { key, b: bakeVeil(r, s, veilTiles(r)) }; bgMs += performance.now() - t1; }
    perf.bakeMs.push({ room: r.def.id, terrain: Math.round(roomArt.bakeMs * 10) / 10, bg: Math.round(bgMs * 10) / 10 });
    if (perf.bakeMs.length > 60) perf.bakeMs.shift();
  }
  if (bgArt && bgArt.key !== bk) { bgArt = bakeBg(r, s, bk, skyN); opBake.hit = true; } // 空の段が変わった（部屋の中で k が増えた）
  setNightRim(skyN >= 3 ? P.torinoko : null); // 夜の A1 の敵: 墨の外に鳥の子 0.5px の縁（§12.2 信号の読み）
  if (!decoSplit || decoSplit.room !== r.def) {
    const all = r.def.deco ?? [];
    decoSplit = { room: r.def, art: all.filter((d) => ART_DECO.has(d.k)), old: all.filter((d) => !ART_DECO.has(d.k)) };
  }
  const ra = roomArt, bga = bgArt!;
  const interior = isInterior(r.def.id);

  // L0 料紙の地（ワールド固定）
  ctx.save(); ctx.translate(-cx, -cy);
  ctx.fillStyle = paperPattern(ctx, AREA_ART[r.def.area] ? r.def.area : 'A1', s, styleOf(r.def.area).silk, skyN ? skyBg(skyN) : undefined); ctx.fillRect(cx, cy, VIEW_W, VIEW_H);
  ctx.restore();
  if (artCfg.veilOnly) { // AD 確認用: 地＋足元霞だけ（veilMatte: 地の代わりに黒/白の無地に置く＝霞の不透明度を画素ごとに測るため）
    if (artCfg.veilMatte) { ctx.fillStyle = artCfg.veilMatte; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
    if (veil && !artCfg.noVeil) { ctx.save(); ctx.translate(-cx, -cy); drawVeil(ctx, veil.b, cx, cy, VEIL_A); ctx.restore(); }
    return;
  }
  // L1〜L4（導入演出: L1 の直後に空の裂け目・芯・ほどく者の影、L2 の直後に大鼠の影。演出が無ければ従来どおり）
  const op = getOpView();
  const sky = !!op && hasSky(r.def.id, r.def.area);
  const bgActs = op?.actors?.filter((a) => a.who === 'hami' && a.layer === 'bg');
  const taleBg = op?.tale?.filter((a) => a.who === 'tree' || a.who === 'hand');
  if (op && ((sky && op.rift) || bgActs?.length || taleBg?.length)) {
    const rv = sky ? op.rift : undefined, k = op.kaname;
    drawBgLayers(ctx, bga, cx, cy, {
      alpha: (i) => (i === 0 && rv && rv.near > 0 ? 1 - Math.min(1, rv.near) : 1),
      after: (i) => {
        if (i === 0 && rv) drawRift(ctx, rv, r.def.id, r.pw, r.ph, cx, cy, time, s, k ? { x: k.x - cx, y: k.yFloor - 72 - 40 - cy } : undefined, op.core);
        if (i === 0 && taleBg?.length) drawTaleBg(ctx, taleBg, cx, cy, time); // ほどける大樹（L1 の座標）・ほどく者の手（画面座標。L2 遠霞の前＝§12.11）
        if (i === 1 && bgActs?.length) { ctx.save(); ctx.translate(-Math.round(cx * 0.3), -Math.round(cy * 0.3)); for (const a of bgActs) if (a.who === 'hami') drawHamiActor(ctx, a.x, a.yFeet, a.pose, a.u, a.facing, time); ctx.restore(); }
      },
    });
  } else drawBgLayers(ctx, bga, cx, cy);
  // A8: 金砂子が上へゆっくり流れる（またたかない。§2.4-7）
  if (r.def.area === 'A8') drawGoldDust(ctx, cx, cy, time);

  ctx.save();
  ctx.translate(-cx, -cy);
  if (bga.yatai && bga.yataiAt) ctx.drawImage(bga.yatai.c, 0, 0, bga.yatai.c.width, bga.yatai.c.height, bga.yataiAt.x, bga.yataiAt.y, bga.yatai.w, bga.yatai.h);
  setDecoArea(skyN ? skyArea(skyN) : r.def.area);
  for (const d of decoSplit.art) if (!d.fg) drawDecoArt(ctx, d, time, interior);
  if (decoSplit.old.length) drawDecos(ctx, decoSplit.old, false, area, time);
  if (opDev.deco.length) for (const d of opDev.deco) if (!d.fg) drawDecoArt(ctx, d, time, interior); // AD 確認用の仮置き
  if (op?.deco) for (const d of op.deco) if (!d.fg) drawDecoArt(ctx, d, time, interior); // 物語の段の deco
  if (op?.kaname) drawKaname(ctx, op.kaname.x, op.kaname.yFloor, op.kaname.state, op.kaname.u, time, op.kanamePull); // 要の柱（背景側の deco と同じ層）
  if (op?.tale) for (const a of op.tale) if (a.who === 'husk') drawHusk(ctx, a.x, a.yFeet - (a.drop !== undefined ? dropY(a.drop) : 0), a.shape, a.area, a.facing, a.seed ?? 1); // 抜け殻（背景側の deco の層）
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
  if (op?.npcs) for (const n of op.npcs) drawNpc(ctx, n, time); // NPC（ヨリ・住人）と「↑」の印
  for (const e of g.enemies) if (!drawFoe(ctx, e, g)) e.draw(ctx, g);
  for (const p of g.projs) drawProjArt(ctx, p, time);
  if (op?.actors) for (const a of op.actors) if (a.who === 'knot' || a.layer === 'fg') drawActor(ctx, a, time); // 演出用アクター（前景の大鼠・放られる結び目・ほどける結び目）
  if (op?.tale) for (const a of op.tale) drawTaleActor(ctx, a, time, cy); // 物語の演出用アクター（ほどける住人・飛ぶ名札・降りる紅の細糸・色影の礼）
  if (g.mode === 'dying') drawUnravelArt(ctx, g, 0.6 - g.dyingT, time);
  else drawPlayerArt(ctx, g, time);
  drawPogoRing(ctx, g.pogoFx, P.gofun);
  for (const p of g.particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = PARTICLE[p.color] ?? p.color;
    ctx.fillRect(p.x - 0.2, p.y - 0.2, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
  if (op?.omen) { const o = op.omenRoom ?? { x0: cx + 24, x1: cx + VIEW_W - 24, yCeil: 2 * TILE, yFloor: (r.th - 2) * TILE }; drawOmenThreads(ctx, o.x0, o.x1, o.yCeil, o.yFloor, op.omen); }
  for (const d of decoSplit.art) if (d.fg) drawDecoArt(ctx, d, time, interior);
  if (decoSplit.old.length) drawDecos(ctx, decoSplit.old, true, area, time);
  if (opDev.deco.length) for (const d of opDev.deco) if (d.fg) drawDecoArt(ctx, d, time, interior);
  if (op?.deco) for (const d of op.deco) if (d.fg) drawDecoArt(ctx, d, time, interior);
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
  const op = getOpView();
  if (op?.tsumugi) { // 演出の所作（§11.8）: うなずく・針を掲げる・糸に引かれる（引かれる向きは東＝顔の向きに関係なく）
    const ts = op.tsumugi;
    if (ts.nod) pose.nod = ts.nod;
    if (ts.tug) pose.tug = ts.tug * pl.facing;
    if (ts.raise) { pose.arm = 'raise'; pose.slvF = -2.95; }
  }
  // 導きの糸（ツムギの後ろ）: 糸巻き（足元 −25px、向きと反対へ 1px）から目標の方向へ、画面端まで
  if (op?.guide) drawGuideThread(ctx, fx - pl.facing, fy - 25, op.guide.tx, op.guide.ty, op.guide.tension, op.guide.rewind, time, { x: g.cam.x, y: g.cam.y, w: VIEW_W, h: VIEW_H });
  // 帰りの糸・芯へ引かれる糸・手に取られる糸（§12.9・§12.8）: 起点は同じ糸巻き
  if (op?.ret) drawReturnThread(ctx, fx - pl.facing, fy - 25, op.ret.tension, g.room.def.area, time, { x: g.cam.x, y: g.cam.y, w: VIEW_W, h: VIEW_H });
  if (op?.coreTug) drawCoreTug(ctx, fx - pl.facing, fy - 25, op.coreTug.u, op.coreTug.dir);
  if (op?.tale) for (const a of op.tale) if (a.who === 'hand' && a.open > 0) drawTakenThread(ctx, fx - pl.facing, fy - 25, a.tx, a.ty);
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
  if (pl.attackT > 0) drawSlash(ctx, g.st.attackW, 1 - pl.attackT / 0.10, pl.attackDir);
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
    { name: '上切り', pose: P0({ arm: 'raise', slvF: -2.95, slvB: 0.6, lean: -0.04, hair: 0.3, head: -0.12 }), fx: (c) => drawSlash(c, 24, 0.45, 'up') },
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
// ---------------------------------------------------------------- 導入演出（ART_BIBLE §11）: OpView の人物・アクターを描く
function drawNpc(ctx: CanvasRenderingContext2D, n: NpcView, time: number) {
  if (n.who === 'yori') drawYori(ctx, n.x, n.yFeet, n.pose as YoriPose, n.u, n.facing, time, n.tieTo);
  else if (n.who === 'crowd') drawCrowd(ctx, n.x, n.yFeet, 40, n.n ?? 4, (n.pose as FolkAct) || 'huddle', time, n.seed ?? 1);
  else drawFolk(ctx, n.x, n.yFeet, n.who, (n.pose as FolkAct) || 'idle', n.facing, time, n.seed ?? Math.round(n.x), n.area);
  if (n.mark) drawTalkMark(ctx, n.x, n.yFeet - headTop(n.who), n.mark, time);
}
/** 抜け殻が落ちる（drop 0..1: 4px 上から落ちて 1px 弾む） */
function dropY(q: number): number { return q < 0.6 ? 4 * (1 - (q / 0.6) ** 2) : 1 * Math.sin(Math.PI * (q - 0.6) / 0.4); }
function drawTaleBg(ctx: CanvasRenderingContext2D, acts: TaleActor[], cx: number, cy: number, time: number) {
  for (const a of acts) {
    if (a.who === 'hand') drawUnmakerHand(ctx, a.x, a.y, a.open, a.grip);
    else if (a.who === 'tree') { ctx.save(); ctx.translate(-Math.round(cx * 0.2 * 2) / 2, -Math.round(cy * 0.2 * 2) / 2); drawTreeUnravel(ctx, a.x, a.yFloor, a.u, time); ctx.restore(); }
  }
}
function drawTaleActor(ctx: CanvasRenderingContext2D, a: TaleActor, time: number, cy: number) {
  if (a.who === 'unravel') drawUnravel(ctx, a.x, a.yFeet, a.kind, a.area, a.u, a.facing, time, cy);
  else if (a.who === 'redline') drawRedLine(ctx, a.x, a.yTop, a.yEnd, a.u);
  else if (a.who === 'tag') drawTagUnravel(ctx, a.x, a.y, a.u, time);
  else if (a.who === 'bow') drawE8Bow(ctx, a.x, a.yFeet, a.u, a.color);
}
function drawActor(ctx: CanvasRenderingContext2D, a: ActorView, time: number) {
  if (a.who === 'hami') drawHamiActor(ctx, a.x, a.yFeet, a.pose, a.u, a.facing, time, { knot: a.knot });
  else drawKanameKnot(ctx, a.x, a.y, a.size, a.state, a.u, time, a.to);
}

// ---------------------------------------------------------------- エンディングの一段の背景（A1_02 の右画面: S2 の②と同じ構図）
setVillageScene((x, s) => {
  const def = ROOMS[OP_DEMO.room]; if (!def) return;
  const rt = new RoomRT(def, new Set()), cx = OP_DEMO.camX, cy = OP_DEMO.camY;
  const bg = bakeBg(rt, s, 'village:' + s), ra = bakeRoom(rt, s, 'village:' + s), vl = bakeVeil(rt, s, veilTiles(rt));
  x.save(); x.translate(-cx, -cy); x.fillStyle = paperPattern(x, 'A1', s, false); x.fillRect(cx, cy, VIEW_W, VIEW_H); x.restore();
  drawBgLayers(x, bg, cx, cy, { after: (i) => { if (i === 0) drawRift(x, { stage: 5, open: 1, near: 0, shadow: 0, pull: 0 }, rt.def.id, rt.pw, rt.ph, cx, cy, 0, s); } });
  x.save(); x.translate(-cx, -cy); setDecoArea('A1');
  drawKaname(x, OP_DEMO.kanameX, OP_DEMO.floor, 'restored', 0, 0);
  drawDecoArt(x, { k: 'laundry', ...OP_DEMO.laundry, state: 'still' } as DecoDef, 0, false);
  drawVeil(x, vl, cx, cy, VEIL_A);
  x.drawImage(ra.terrain.c, cx * s, cy * s, VIEW_W * s, VIEW_H * s, cx, cy, VIEW_W, VIEW_H);
  x.restore();
  drawFrontKasumi(x, bg, cx);
  // 朝: 金砂子を多めに撒いた胡粉のすやり霞を上端に 2 枚（空のグラデーションにしない）
  const R = rng(hashStr('village-morning'));
  kasumi(x, R, 150, 40, 260, 12, P.gofun, 0.7, true); kasumi(x, R, 370, 56, 200, 10, P.gofun, 0.65, true);
  sunago(x, R, 40, 34, 230, 14, 22, 0.95); sunago(x, R, 280, 50, 180, 12, 22, 0.95);
  roomArt = null; bgArt = null; bakeParts.length = 0;
});

/** 演出の開始時（暗転中など）に呼ぶ: 今の部屋の裂け目（段階 0〜5 のうち渡したもの）・近い芯・帯を焼いておく。
 *  再生中の render() で焼き込みが起きないようにする（§11.13 性能）。描画もゲームの状態も変えない */
export function opPrewarm(v: OpView, stages: RiftStage[] = []) {
  const g = (window as any).__mv?.game as Game | undefined, c = document.getElementById('game') as HTMLCanvasElement | null;
  if (!g?.room || !c) return;
  const s = Math.max(1, Math.round(c.width / VIEW_W)), r = g.room;
  const cs = v.core?.scale ?? 1;
  for (const st of new Set([...(v.rift && v.rift.stage > 0 ? [v.rift.stage] : []), ...stages])) if (st > 0) bakeRift(r.def.id, r.pw, r.ph, st, s, cs);
  if (v.rift && v.rift.near > 0) bakeNear(r.def.id, r.pw, r.ph, s, cs);
  for (const cv of v.captions ?? []) prebakeCaption(cv, s);
  // ST-1: 空の段（A1 屋外の背景を焼き直す。部屋に入った後・段が変わる前に呼べば、描く時の焼き込みが起きない）
  const skyN = v.sky && hasSky(r.def.id, r.def.area) ? v.sky : 0, bk = r.def.id + ':' + s + (skyN ? ':sky' + skyN : '');
  if (skyN && (!bgArt || bgArt.key !== bk)) { bgArt = bakeBg(r, s, bk, skyN); paperPattern(document.createElement('canvas').getContext('2d')!, 'A1', s, false, skyBg(skyN)); }
  opBake.hit = false;
}

// ---------------------------------------------------------------- 導入演出の一覧（AD 確認用 §11.13 ⑨。演出スクリプトが無くても全部の絵を出す）
export function opSheet(scale = 2, time = 0.3): string {
  const W = 960, cells: { y: number; h: number; title: string; draw: (c: CanvasRenderingContext2D) => void }[] = [];
  let Y = 34;
  const row = (title: string, h: number, draw: (c: CanvasRenderingContext2D) => void) => { cells.push({ y: Y, h, title, draw }); Y += h + 16; };
  const label = (c: CanvasRenderingContext2D, t: string, x: number, y: number) => { c.save(); c.fillStyle = P.sumi; c.font = '7px sans-serif'; c.textAlign = 'center'; c.fillText(t, x, y); c.restore(); };
  const ground = (c: CanvasRenderingContext2D, x: number, y: number, w: number) => { c.fillStyle = rgba(P.usuzumi, 0.5); c.fillRect(x, y, w, 0.6); };
  // 1. ヨリ 6 ポーズ＋身長比較
  row('ヨリ（長老の老人形）6 ポーズ ／ 身長比較（足元を揃え、当たり判定の箱つき: ツムギ 12×24 / ヨリ 16×31 / 端切れ衆 10×17）', 64, (c) => {
    YORI_POSES.forEach((p, i) => { const x = 36 + i * 64; ground(c, x - 26, 52, 52); drawYori(c, x, 52, p, 0.5, 1, time + i * 0.11); label(c, p, x, 62); });
    const bx = 470; ground(c, bx - 20, 52, 200);
    c.save(); c.translate(bx, 52); drawFigure(c, basePose(time)); c.restore();
    drawYori(c, bx + 40, 52, 'idle', 0, 1, time); drawFolk(c, bx + 80, 52, 'hoshite', 'idle', 1, time, 3); drawCrowd(c, bx + 108, 52, 40, 3, 'idle', time, 2);
    c.save(); c.lineWidth = 0.5; c.strokeStyle = '#0090c0'; c.strokeRect(bx - 6, 52 - 24, 12, 24); c.strokeRect(bx + 32, 52 - 31, 16, 31); c.strokeRect(bx + 75, 52 - 17, 10, 17);
    c.strokeStyle = '#c03060'; c.setLineDash([1, 1]); for (const [x0, hh] of [[bx - 14, 24], [bx + 26, 31], [bx + 66, 17]]) { c.beginPath(); c.moveTo(x0, 52 - hh); c.lineTo(x0 + 70, 52 - hh); c.stroke(); } c.restore();
    label(c, 'ツムギ 24', bx - 4, 62); label(c, 'ヨリ 31', bx + 40, 62); label(c, '端切れ衆 17', bx + 84, 62); label(c, '群衆', bx + 128, 62);
  });
  // 2. 端切れ衆 4 種 × 7 動作
  row('端切れ衆 4 種（干し手・見張り・糸車番・門番）× 7 動作（idle / talk / huddle / cower / wave / flinch / hang）', 4 * 36, (c) => {
    FOLK_KINDS.forEach((k, j) => FOLK_ACTS.forEach((a, i) => { const x = 30 + i * 60, y = 30 + j * 36; ground(c, x - 18, y, 36); drawFolk(c, x, y, k as FolkKind, a, 1, time + i * 0.07, 3 + j * 5 + i); if (j === 3) label(c, a, x, y + 8); }));
    FOLK_KINDS.forEach((k, j) => { c.save(); c.fillStyle = P.sumi; c.font = '7px sans-serif'; c.fillText(k, 450, 22 + j * 36); c.restore(); });
    // 群衆 3〜5 体
    [3, 4, 5].forEach((n, i) => { const x = 520 + i * 140; ground(c, x - 6, 120, 70); drawCrowd(c, x, 120, 48, n, i === 2 ? 'cower' : 'huddle', time, 7 + i); label(c, `群衆 n=${n}（${i === 2 ? 'cower' : 'huddle'}）`, x + 24, 130); });
  });
  // 3. ハミカジリ 8 ポーズ（shadow/tail は薄墨の影法師）
  row('ハミカジリの演出用 8 ポーズ（run+結び目 / bite / gnaw / turn 途中 / windup / throw / shadow / tail）', 70, (c) => {
    HAMI_POSES.forEach((p, i) => { const x = 60 + i * 112, y = 56; ground(c, x - 50, y, 100); if (p === 'shadow' || p === 'tail') { c.fillStyle = paperPattern(c, 'A1', scale); c.fillRect(x - 54, y - 40, 108, 44); }
      drawHamiActor(c, x, y, p, p === 'turn' ? 0.35 : p === 'bite' ? 0.8 : p === 'throw' ? 0.3 : 0.5, 1, time, { knot: p === 'run' || p === 'bite' }); label(c, p, x, y + 10); });
  });
  // 4. 要の柱 4 状態・要の結び目 3 状態 × 2 大きさ
  row('要の柱 4 状態（tied / cut / bare / restored）・要の結び目 3 状態 × 2 大きさ（whole / gnawed / unravel 途中: 24px・18px）', 98, (c) => {
    (['tied', 'cut', 'bare', 'restored'] as const).forEach((st, i) => { const x = 30 + i * 56; ground(c, x - 20, 90, 40); drawKaname(c, x, 90, st, 0.6, time); label(c, st, x, 98); });
    (['whole', 'gnawed', 'unravel'] as const).forEach((st, i) => { [24, 18].forEach((sz, j) => { const x = 300 + i * 90 + j * 40, y = 40; drawKanameKnot(c, x, y, sz as 18 | 24, st, st === 'unravel' ? 0.45 : 0, time, { x: x + 20, y: y + 40 }); label(c, `${st} ${sz}`, x, 92); }); });
    // 0.75 秒ずらした 2 枚（垂れ以外の画素が変わらない＝またたかない）
    drawKanameKnot(c, 610 + 230, 40, 24, 'whole', 0, time); drawKanameKnot(c, 650 + 230, 40, 24, 'whole', 0, time + 0.75); label(c, 't と t+0.75 秒', 860, 92);
  });
  // 5. ツムギの所作 3＋導きの糸
  row('ツムギの所作（既定 / うなずく途中 / 針を掲げる / 糸に引かれる途中）・導きの糸（張り 0 / 張り 1 / 巻き戻し途中 / 下向き）', 70, (c) => {
    const ps: [string, Partial<Pose>][] = [['既定', {}], ['うなずく', { nod: 0.5 }], ['針を掲げる', { arm: 'raise', slvF: -2.95 }], ['糸に引かれる', { tug: 0.4 }]];
    ps.forEach(([n, o], i) => { const x = 30 + i * 50; ground(c, x - 18, 60, 36); c.save(); c.translate(x, 60); drawFigure(c, { ...basePose(time), ...o }); c.strokeStyle = '#0090c0'; c.lineWidth = 0.5; c.strokeRect(-6, -24, 12, 24); c.restore(); label(c, n, x, 68); });
    ([[0, 0, '張り 0'], [1, 0, '張り 1'], [0, 0.5, '巻き戻し 0.5']] as const).forEach(([tn, rw, n], i) => { const x = 260 + i * 160; ground(c, x - 10, 60, 150); c.save(); c.translate(x, 60); drawFigure(c, basePose(time)); c.restore(); drawGuideThread(c, x - 1, 35, x + 400, 35, tn, rw, time, { x: x - 20, y: 0, w: 160, h: 70 }); label(c, n, x + 60, 68); });
    const x = 760; ground(c, x - 10, 40, 40); c.save(); c.translate(x, 40); drawFigure(c, basePose(time)); c.restore(); drawGuideThread(c, x - 1, 15, x + 14, 80, 0, 0, time, { x: x - 30, y: 0, w: 120, h: 70 }); label(c, '下向き', x + 30, 68);
  });
  // 6. 空の裂け目 段階 0〜5・開く動き・ほどく者の影・近い芯
  row('空の裂け目 段階 0〜5（A1_02 の右画面の空）・ほどく者の影・近い芯（A1_03 頂上）', 3 * 105, (c) => {
    const cell = (i: number, j: number, rv: { stage: RiftStage; open: number; near: number; shadow: number; pull: number; village?: number }, room: [string, number, number], cam: [number, number], name: string) => {
      const x0 = i * 320, y0 = j * 105, cw = 316, chh = 100;
      c.save(); c.beginPath(); c.rect(x0, y0, cw, chh); c.clip(); c.translate(x0, y0);
      c.fillStyle = paperPattern(c, 'A1', scale); c.fillRect(0, 0, cw, chh);
      c.translate(-150, 0);
      drawRift(c, rv, room[0], room[1], room[2], cam[0], cam[1], time, scale, { x: OP_DEMO.kanameX - cam[0], y: 240 - 112 });
      c.restore(); c.strokeStyle = rgba(P.usuzumi, 0.6); c.lineWidth = 0.5; c.strokeRect(x0, y0, cw, chh); label(c, name, x0 + cw / 2, y0 + chh - 3);
    };
    const A: [string, number, number] = ['A1_02', 960, 272], cam: [number, number] = [480, 0];
    ([0, 1, 2, 3, 4, 5] as RiftStage[]).forEach((st, i) => cell(i % 3, Math.floor(i / 3), { stage: st, open: 1, near: 0, shadow: 0, pull: 0 }, A, cam, `段階 ${st}`));
    cell(0, 2, { stage: 1, open: 1, near: 0, shadow: 1, pull: 0.22, village: 1 }, A, cam, 'ほどく者の影（引く）・里への大糸');
    cell(1, 2, { stage: 1, open: 1, near: 1, shadow: 0, pull: 0 }, ['A1_03', 480, 544], [0, 272], '近い芯（A1_03 頂上の差し替え）');
    cell(2, 2, { stage: 1, open: 1, near: 0.5, shadow: 0, pull: 0 }, ['A1_03', 480, 544], [0, 272], '近い芯へクロスフェード 0.5');
  });
  row('開く動き open 0.2 / 0.5 / 0.75（縫い目が走ってから口が開く）・ほどく者の影の出 1 / 0.4', 100, (c) => {
    [0.2, 0.5, 0.75].forEach((o, i) => { const x0 = 10 + i * 280; c.save(); c.beginPath(); c.rect(x0, 0, 270, 100); c.clip(); c.translate(x0, 0); c.fillStyle = paperPattern(c, 'A1', scale); c.fillRect(0, 0, 270, 100); c.translate(-160, 0); drawRift(c, { stage: 1, open: o, near: 0, shadow: 0, pull: 0 }, 'A1_02', 960, 272, 480, 0, time, scale); c.restore(); label(c, `open ${o}`, x0 + 135, 97); });
    c.save(); c.translate(860, 0); drawUnmaker(c, 40, 80, 1, 0); drawUnmaker(c, 70, 80, 0.4, 0); c.restore(); label(c, '影 出 1 / 0.4', 915, 97);
  });
  // 7. 詞書・目的の短冊・印
  row('詞書 a 語り / b 台詞の短冊（話者名の小札・墨の糸。字を出す途中 20 字）/ c ほどく者の声（滲み出る途中・ほどけて消える途中）', 168, (c) => {
    const box = (x0: number, y0: number, hh: number, v: CaptionView, n: string) => { c.save(); c.translate(x0, y0); c.fillStyle = paperPattern(c, 'A1', scale); c.fillRect(0, 0, 480, hh); drawCaption(c, v, time, []); c.restore(); label(c, n, x0 + 240, y0 + hh - 3); };
    box(0, 0, 52, { kind: 'narr', lines: ['芯にて、ほどく者 糸を引く。'], chars: Infinity, inT: 1, outK: 0 }, 'a 語り（1 行）');
    box(0, 56, 52, { kind: 'voice', lines: ['……ひとつ、締まったか'], chars: Infinity, inT: 0.2, outK: 0 }, 'c 滲み出る途中（0.2 秒）');
    box(0, 112, 52, { kind: 'voice', lines: ['……ひとつ、締まったか'], chars: Infinity, inT: 1, outK: 0.45 }, 'c ほどけて消える途中（0.45）');
    c.save(); c.translate(480, 0); c.fillStyle = paperPattern(c, 'A1', scale); c.fillRect(0, 0, 480, 164); ground(c, 200, 150, 80); drawYori(c, 240, 150, 'talk', 0, 1, time);
    drawCaption(c, { kind: 'say', lines: ['おまえの糸も、あれから紡いだ。', '取り返しておいで'], chars: 20, inT: 1, outK: 0, speaker: 'ヨリ', anchor: { x: 240, y: 150 - 31 } }, time, []);
    drawCaption(c, { kind: 'say', lines: ['要の結び目を、大鼠が！'], chars: Infinity, inT: 1, outK: 0, speaker: 'ヨリ', anchor: { x: 560, y: 100 }, wait: true }, time, []); c.restore();
    label(c, 'b 台詞（話者の頭上 6px）/ 画面外の話者（右）へ斜めの糸＋送り待ちの印', 720, 162);
  });
  row('c 全部（黒紙＋紅の字）/ 2 行の語り＋送り待ちの印 / 目的の短冊（常時 α0.6 / 強調）・「↑」の印 4 種・飛ばすの札・案内', 110, (c) => {
    const box = (x0: number, y0: number, v: CaptionView) => { c.save(); c.translate(x0, y0); c.fillStyle = paperPattern(c, 'A1', scale); c.fillRect(0, 0, 480, 48); drawCaption(c, v, time, []); c.restore(); };
    box(0, 0, { kind: 'voice', lines: ['来るがいい。', '芯ですべてを糸に還す'], chars: Infinity, inT: 1, outK: 0 });
    box(480, 0, { kind: 'narr', lines: ['要の結び目、縫い留む。', 'されど大織布の結び目、なお七つ。'], chars: Infinity, inT: 1, outK: 0, wait: true });
    c.save(); c.translate(0, 50); c.fillStyle = paperPattern(c, 'A1', scale); c.fillRect(0, 0, 960, 58);
    drawObjectiveArt(c, '大鼠ハミカジリを追え ― 東へ', 'chase', 0, false); c.translate(170, 0); drawObjectiveArt(c, '芯へ ― 結び目 1/7', 'knot', 0.5, false); c.translate(130, 0); drawObjectiveArt(c, '芯の門へ ― 結び目 7/7', 'gate', 0, false);
    c.translate(150, 0); ['↑', 'W', '上', '十字上'].forEach((l, i) => drawTalkMark(c, 20 + i * 28, 30, l, time)); drawSkipTag(c, 140, 18); c.restore();
    c.save(); c.translate(480, 50 + 58 - 272); drawSkipHint(c, 0.3); c.restore();
    label(c, '目的: 追え（常時）/ 結び目（強調中: 金泥の枠）/ 芯の門（常時）   「↑」: ↑ / W / 上 / 十字上   飛ばす ▸▸   もう一度で飛ばす（右下）', 480, 108);
  });
  // 8. deco の新種
  row('ほどけていく里の deco（§11.6）: 干し布 still / pulled / limp・柴垣・案山子 fraying・綿の木 fluff / bare・釣瓶・欄干・料紙の破れ 小 / 大・齧られた反物・木箱 / 樽の倒れ（途中・倒れ）・東向きの糸・群衆・機・糸枠', 2 * 80, (c) => {
    setDecoArea('A1');
    c.fillStyle = paperPattern(c, 'A1', scale); c.fillRect(0, 0, W, 160);
    const D = (o: Partial<DecoDef> & { k: string } & Record<string, unknown>, ox: number, oy: number, n: string) => { c.save(); c.translate(ox, oy); drawDecoArt(c, { x: 0, y: 0, ...o } as DecoDef, time, false); c.restore(); label(c, n, ox + ((o.w ?? 1) * 16) / 2, oy + 24); ground(c, ox - 4, oy + 16, (o.w ?? 1) * 16 + 8); };
    D({ k: 'laundry', w: 4, h: 3.5, state: 'still' }, 10, 58, 'laundry still'); D({ k: 'laundry', w: 4, h: 3.5, state: 'pulled' }, 90, 58, 'pulled'); D({ k: 'laundry', w: 4, h: 3.5, state: 'limp' }, 170, 58, 'limp');
    D({ k: 'fence', w: 4, h: 1.2 }, 250, 58, 'fence'); D({ k: 'scarecrow', state: 'fraying' }, 340, 58, 'scarecrow'); D({ k: 'cottonTree', h: 3 }, 390, 58, 'cottonTree fluff'); D({ k: 'cottonTree', h: 3, state: 'bare' }, 450, 58, 'bare');
    D({ k: 'well', w: 2, h: 3 }, 510, 16, 'well'); D({ k: 'railing', w: 5 }, 570, 58, 'railing'); D({ k: 'scrap' }, 670, 58, 'scrap'); D({ k: 'crate', w: 2, h: 2, fallen: 0.5 }, 720, 42, 'crate 途中'); D({ k: 'crate', w: 2, h: 2, fallen: true }, 770, 42, 'crate 倒れ');
    D({ k: 'barrel', w: 1.6, h: 2, fallen: 0.5 }, 830, 42, 'barrel 途中'); D({ k: 'barrel', w: 1.6, h: 2, fallen: true }, 880, 42, '倒れ');
    D({ k: 'tear', w: 2, h: 2 }, 10, 100, 'tear 小'); D({ k: 'tear', w: 4, h: 4, size: 'L' }, 60, 86, 'tear 大'); D({ k: 'threads', w: 5, h: 2, dir: 'e' }, 160, 100, 'threads dir e');
    D({ k: 'folk', w: 3, n: 4, act: 'huddle' }, 270, 138, 'folk（deco の群衆）'); D({ k: 'loom', w: 3 }, 360, 138, 'loom'); D({ k: 'frame' }, 430, 138, 'frame');
    D({ k: 'crate', w: 2, h: 2 }, 480, 122, 'crate（既定）'); D({ k: 'barrel', w: 1.6, h: 2 }, 530, 122, 'barrel（既定）');
  });
  // 9. S0 の予兆
  row('S0 の予兆（omen）: 窓の格子の隙間だけ紅（0.15 秒＝頂点）・灯籠の振れ（0.4 秒）・糸くず 5 本（0.5）', 80, (c) => {
    setDecoArea('A1');
    c.fillStyle = paperPattern(c, 'A1', scale); c.fillRect(0, 0, 480, 80);
    const prev = getOpView();
    [0, 0.1].forEach((om, i) => { setOpView(om ? { omen: om } : null); c.save(); c.translate(20 + i * 70, 10); drawDecoArt(c, { k: 'window', x: 0, y: 0, w: 2, h: 2.5 }, time, true); c.restore(); });
    [0, 0.27].forEach((om, i) => { setOpView(om ? { omen: om } : null); c.save(); c.translate(180 + i * 50, 4); drawDecoArt(c, { k: 'lantern', x: 0, y: 0, h: 1 }, time, true); c.restore(); });
    setOpView(prev);
    drawOmenThreads(c, 300, 470, 4, 76, 0.5);
    label(c, '窓 平常 / 予兆', 75, 66); label(c, '灯籠 平常 / 振れ', 220, 66); label(c, '糸くず', 385, 74);
  });
  const H = Y + 4;
  const cv = document.createElement('canvas'); cv.width = W * scale; cv.height = H * scale;
  const x = cv.getContext('2d')!; x.setTransform(scale, 0, 0, scale, 0, 0); x.lineCap = 'round'; x.lineJoin = 'round';
  x.fillStyle = paperPattern(x, 'A1', scale); x.fillRect(0, 0, W, H);
  x.fillStyle = P.sumi; x.font = '9px sans-serif'; x.fillText('導入演出（OP-1）の絵 一覧 — ART_BIBLE §11.13 ⑨（右向き＝前。描画関数だけで描く: 演出スクリプトなし）', 4, 13);
  for (const cell of cells) { x.save(); x.fillStyle = P.sumi; x.font = '8px sans-serif'; x.fillText(cell.title, 4, cell.y - 3); x.translate(0, cell.y); cell.draw(x); x.restore(); }
  return cv.toDataURL('image/png');
}
/** AD 確認用: ⑩ エンディングの一段の 1 枚（t 秒） */
function endingShot(scale = 2, t = 1.2, time = 0.3): string {
  const cv = document.createElement('canvas'); cv.width = VIEW_W * scale; cv.height = VIEW_H * scale;
  const x = cv.getContext('2d')!; x.setTransform(scale, 0, 0, scale, 0, 0); drawEndingVillage(x, t, 2.5, time); return cv.toDataURL('image/png');
}
/** AD 確認用: OPENING の場面に相当する OpView のひな形（演出スクリプトが無い間の仮置き。部屋に入った後で呼ぶ） */
function demo(name: string, p: { t?: number } = {}): OpView | null {
  const K = OP_DEMO, fl = K.floor, t = p.t ?? 0;
  const g = (window as any).__mv?.game as Game | undefined;
  const px = g ? g.player.cx : 400;
  const laundry = (state: string) => [{ k: 'laundry', ...K.laundry, state }, { k: 'laundry', ...K.laundry2, state }] as unknown as DecoDef[];
  let v: OpView | null = null;
  switch (name) {
    case 's2a': v = { rift: { stage: 1, open: 1, near: 0, shadow: 1, pull: 0.22, village: 1 }, kaname: { x: K.kanameX, yFloor: fl, state: 'tied', u: 0 }, folkPull: 'pulled', captions: [{ kind: 'narr', lines: ['芯にて、ほどく者 糸を引く。'], chars: Infinity, inT: 1, outK: 0 }] }; opDev.deco = laundry('pulled'); break;
    case 's2b': v = { rift: { stage: 1, open: 1, near: 0, shadow: 0, pull: 0.9 }, kaname: { x: K.kanameX, yFloor: fl, state: 'tied', u: 0 }, folkPull: 'pulled', actors: [{ who: 'hami', x: K.kanameX + 14, yFeet: fl, pose: 'bite', u: 0.62, facing: -1, knot: true, layer: 'fg' }] }; opDev.deco = laundry('pulled'); break;
    case 's2c': v = { rift: { stage: 1, open: 1, near: 0, shadow: 0, pull: 0 }, kaname: { x: K.kanameX, yFloor: fl, state: 'bare', u: 0 }, folkPull: 'pulled', npcs: [{ who: 'yori', x: px - 34, yFeet: fl, pose: 'talk', u: 0, facing: 1 }], guide: { tx: px + 400, ty: fl - 140, tension: 0, rewind: 0 },
      captions: [{ kind: 'narr', lines: ['芯にて、ほどく者 糸を引く。'], chars: Infinity, inT: 2, outK: 0 }, { kind: 'say', lines: ['おまえの糸も、あれから紡いだ。', '取り返しておいで'], chars: Infinity, inT: 1, outK: 0, speaker: 'ヨリ', anchor: { x: px - 34 - (g?.cam.x ?? 0), y: fl - 31 - (g?.cam.y ?? 0) }, wait: true }], skipTag: false }; opDev.deco = laundry('pulled'); break;
    case 's2after': v = { rift: { stage: 1, open: 1, near: 0, shadow: 0, pull: 0 }, kaname: { x: K.kanameX, yFloor: fl, state: 'bare', u: 0 }, folkPull: 'pulled', npcs: [{ who: 'yori', x: px - 44, yFeet: fl, pose: 'idle', u: 0, facing: 1, mark: '↑' }], guide: { tx: px + 400, ty: fl - 140, tension: 0, rewind: 0 }, objective: { text: '大鼠ハミカジリを追え ― 東へ', icon: 'chase', hi: 0 } }; opDev.deco = laundry('pulled'); break;
    case 's4': v = { rift: { stage: 1, open: 1, near: 0, shadow: 0, pull: 0 }, folkPull: 'limp', npcs: [{ who: 'yori', x: 20 * 16, yFeet: fl, pose: 'idle', u: 0, facing: 1, mark: '↑' }, { who: 'crowd', x: 10.5 * 16, yFeet: fl, pose: 'huddle', u: 0, facing: 1, n: 5, seed: 3 }, { who: 'mihari', x: 27 * 16, yFeet: fl, pose: 'talk', u: 0, facing: 1, seed: 9 }],
      actors: [{ who: 'hami', x: 160 + t * 300, yFeet: 200, pose: 'shadow', u: 0, facing: 1, layer: 'bg' }], fallen: true, objective: { text: '芯へ ― 結び目 1/7', icon: 'knot', hi: 0 } }; opDev.deco = []; break;
    case 's3': v = { rift: { stage: 1, open: 1, near: t || 1, shadow: 0, pull: 0 }, captions: [{ kind: 'narr', lines: ['あれが綻びの芯。', '糸の行き着く、大織布の真ん中。'], chars: Infinity, inT: 1, outK: 0 }] }; opDev.deco = []; break;
    case 's7a': v = { rift: { stage: 1, open: 1, near: 0, shadow: 0, pull: 0 }, guide: { tx: px + 400, ty: fl - 140, tension: 0, rewind: 0 }, objective: { text: '大鼠ハミカジリを追え ― 東へ', icon: 'chase', hi: 0 } };
      opDev.deco = [{ k: 'threads', x: 33, y: 5, w: 5, h: 3, dir: 'e' }, { k: 'threads', x: 47, y: 6, w: 5, h: 3, dir: 'e' }, { k: 'tear', x: 20, y: 2.5, w: 2, h: 2 }, { k: 'tear', x: 40, y: 1.6, w: 2, h: 2 }, { k: 'tear', x: 52, y: 3, w: 2, h: 2 }] as unknown as DecoDef[]; break;
    case 's7b': v = { rift: { stage: 1, open: 1, near: 0, shadow: 0, pull: 0 }, guide: { tx: px + 400, ty: fl - 140, tension: 0, rewind: 0 }, objective: { text: '大鼠ハミカジリを追え ― 東へ', icon: 'chase', hi: 0 } };
      opDev.deco = [{ k: 'tear', x: 3, y: 1.8, w: 4, h: 4, size: 'L' }, { k: 'tear', x: 21, y: 3, w: 2, h: 2 }, { k: 'scrap', x: 3, y: 14 }, { k: 'scrap', x: 25, y: 14 }] as unknown as DecoDef[]; break;
    case 's9': v = { actors: [{ who: 'hami', x: 20 * 16, yFeet: 14 * 16 + 16, pose: t < 0.5 ? 'gnaw' : 'turn', u: t < 0.5 ? 0 : 0.35, facing: 1, layer: 'fg' }] }; opDev.deco = []; break;
    case 's10': v = { actors: [{ who: 'knot', x: 27.5 * 16, y: 6.3 * 16, size: 18, state: 'unravel', u: 0.5, to: { x: 14 * 16, y: 13 * 16 } }], captions: [{ kind: 'narr', lines: ['要の結び目、縫い留む。', 'されど大織布の結び目、なお七つ。'], chars: Infinity, inT: 1, outK: 0 }, { kind: 'voice', lines: ['……ひとつ、締まったか'], chars: Infinity, inT: 1, outK: t }], guide: { tx: px + 300, ty: 100, tension: 0, rewind: 0.5 } }; opDev.deco = []; break;
    case 's0': v = { omen: t || 0.1, captions: [{ kind: 'narr', lines: ['大織布の端、端切れの里。', '糸巻き人形ツムギは、ここで紡がれた。'], chars: Infinity, inT: 1, outK: 0 }] }; opDev.deco = []; break;
    default: v = null; opDev.deco = [];
  }
  setOpView(v); return v;
}
/** AD 確認用（ST-1 §12.13）: 今の部屋・カメラを、渡した OpView で 1 枚だけオフスクリーンに描く（time 固定＝決定的。ゲームの状態は書かない）。
 *  v が null なら演出なし（変更前との画素差分の基準）。hud: HUD・帯まで描く。cfg: artCfg の一時的な上書き（bgOnly / overlay） */
function storyShot(v: OpView | null, o: { scale?: number; time?: number; hud?: boolean; cfg?: Partial<typeof artCfg>; gray?: boolean } = {}): string {
  const g = (window as any).__mv.game as Game, s = o.scale ?? 2, time = o.time ?? 0.3;
  const cv = document.createElement('canvas'); cv.width = VIEW_W * s; cv.height = VIEW_H * s;
  const x = cv.getContext('2d')!; x.setTransform(s, 0, 0, s, 0, 0); x.imageSmoothingEnabled = false;
  const prev = getOpView(), keep = { ...artCfg };
  Object.assign(artCfg, o.cfg ?? {}); setOpView(v);
  try { drawWorldArt(x, g, time); if (o.hud) drawHudArt(x, g, time); } finally { setOpView(prev); Object.assign(artCfg, keep); }
  if (o.gray) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'saturation'; x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height); }
  return cv.toDataURL('image/png');
}
(window as any).__mvArt = { perf, poseSheet, setArt, cfg: artCfg, bakeParts, bench, veilStats, benchVeil, shot: storyShot,
  op: { set: setOpView, get: getOpView, prewarm: opPrewarm, sheet: opSheet, ending: endingShot, demo, dev: opDev, captionRect, objectiveRect, hudRects: () => hudRects((window as any).__mv.game), captionRects: () => captionRects((window as any).__mv.game), riftGeom,
    // AD の計測用（§11.13）: 描画関数をそのまま呼べるように（状態は書かない）
    fn: { drawYori, drawFolk, drawCrowd, drawHamiActor, drawKaname, drawKanameKnot, drawGuideThread, drawFigure, basePose, drawCaption, drawObjectiveArt, drawRift, bakeRift, omenWindowAlpha, omenLanternAngle, P } },
  // 物語（ST-1 §12.13）: OpView を直接与えて撮る・一覧・焼き込みの先回り・描画関数
  story: { set: setOpView, get: getOpView, shot: storyShot, sheet: storySheet, prewarm: opPrewarm, fn: { ...TALE, drawFolk, drawYori, drawE8Bow, drawKaname, drawRift, drawCaption, prebakeCaption } } };
