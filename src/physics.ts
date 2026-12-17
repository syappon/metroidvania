import { TILE } from './constants';

export interface Body {
  x: number; y: number; w: number; h: number; vx: number; vy: number;
  onGround: boolean; hitL: boolean; hitR: boolean; hitU: boolean;
}
export interface CollideOpts { dropThrough?: boolean; passCurtain?: boolean; noPlatforms?: boolean }
export interface SolidQuery {
  solidAt(tx: number, ty: number, o?: CollideOpts): boolean;
  platformAt(tx: number, ty: number): boolean;
}

export function makeBody(x: number, y: number, w: number, h: number): Body {
  return { x, y, w, h, vx: 0, vy: 0, onGround: false, hitL: false, hitR: false, hitU: false };
}

/** AABB vs タイル。X→Y の順に解決。トンネリング防止のため8px以下に分割 */
export function moveBody(b: Body, dt: number, q: SolidQuery, o: CollideOpts = {}) {
  b.hitL = b.hitR = b.hitU = false;
  b.onGround = false;
  const dx = b.vx * dt, dy = b.vy * dt;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 6));
  let blockedX = false, blockedY = false;
  for (let i = 0; i < steps; i++) {
    if (!blockedX) blockedX = moveX(b, dx / steps, q, o);
    if (!blockedY) blockedY = moveY(b, dy / steps, q, o);
  }
  if (!b.onGround && b.vy >= 0) b.onGround = groundBelow(b, q, o);
}

function moveX(b: Body, dx: number, q: SolidQuery, o: CollideOpts): boolean {
  if (dx === 0) return false;
  b.x += dx;
  const t0 = Math.floor(b.y / TILE), t1 = Math.floor((b.y + b.h - 0.01) / TILE);
  if (dx > 0) {
    const tx = Math.floor((b.x + b.w - 0.01) / TILE);
    for (let ty = t0; ty <= t1; ty++) if (q.solidAt(tx, ty, o)) { b.x = tx * TILE - b.w; b.vx = 0; b.hitR = true; return true; }
  } else {
    const tx = Math.floor(b.x / TILE);
    for (let ty = t0; ty <= t1; ty++) if (q.solidAt(tx, ty, o)) { b.x = (tx + 1) * TILE; b.vx = 0; b.hitL = true; return true; }
  }
  return false;
}

function moveY(b: Body, dy: number, q: SolidQuery, o: CollideOpts): boolean {
  if (dy === 0) return false;
  const prevBottom = b.y + b.h;
  b.y += dy;
  const l = Math.floor(b.x / TILE), r = Math.floor((b.x + b.w - 0.01) / TILE);
  if (dy > 0) {
    const ty = Math.floor((b.y + b.h - 0.01) / TILE);
    for (let tx = l; tx <= r; tx++) {
      const plat = !o.dropThrough && !o.noPlatforms && q.platformAt(tx, ty) && prevBottom <= ty * TILE + 0.5;
      if (q.solidAt(tx, ty, o) || plat) { b.y = ty * TILE - b.h; b.vy = 0; b.onGround = true; return true; }
    }
  } else {
    const ty = Math.floor(b.y / TILE);
    for (let tx = l; tx <= r; tx++) if (q.solidAt(tx, ty, o)) { b.y = (ty + 1) * TILE; b.vy = 0; b.hitU = true; return true; }
  }
  return false;
}

export function groundBelow(b: Body, q: SolidQuery, o: CollideOpts = {}): boolean {
  const bottom = b.y + b.h;
  if (Math.abs(bottom - Math.round(bottom / TILE) * TILE) > 0.5) return false;
  const ty = Math.round(bottom / TILE);
  const l = Math.floor(b.x / TILE), r = Math.floor((b.x + b.w - 0.01) / TILE);
  for (let tx = l; tx <= r; tx++) {
    if (q.solidAt(tx, ty, o)) return true;
    if (!o.dropThrough && !o.noPlatforms && q.platformAt(tx, ty)) return true;
  }
  return false;
}

/** 壁張り付き判定（dir=1 右, -1 左）。chars に含まれるタイルだけを張り付き可能とみなす */
export function wallTouch(b: Body, dir: number, get: (tx: number, ty: number) => string, clingable: (c: string) => boolean): boolean {
  const px = dir > 0 ? b.x + b.w + 0.5 : b.x - 0.5;
  const tx = Math.floor(px / TILE);
  const t0 = Math.floor((b.y + 2) / TILE), t1 = Math.floor((b.y + b.h - 2) / TILE);
  for (let ty = t0; ty <= t1; ty++) if (clingable(get(tx, ty))) return true;
  return false;
}

export function overlap(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}
