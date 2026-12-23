// mobile/ から使う絵巻の部品（src/art/ は変更せずに読むだけ）
import { paperBand, kotobaBand } from '../art/ui';
export { artCfg, P, MINCHO, fontM, rgba, textM, textV, rng, hashStr } from '../art/core';
/** 料紙の帯を (x,y) に置く（art/ui の paperBand は原点に描くので平行移動で包む） */
export function paperBandSafe(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha: number, seed: number) {
  ctx.save(); ctx.translate(x, y); paperBand(ctx, w, h, alpha, seed); ctx.restore();
}
export function kotobaBandSafe(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  ctx.save(); ctx.translate(x, y); kotobaBand(ctx, w, h, seed, 0.97); ctx.restore();
}
export { cachedUI } from '../art/ui';
export { put, scaleOf } from '../art/core';
