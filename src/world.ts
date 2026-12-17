import { TILE } from './constants';
import type { RoomDef } from './rooms/types';
import type { CollideOpts, SolidQuery } from './physics';

/** 実行時の部屋（タイルは可変: 隠し壁・脆床の破壊、扉の開閉） */
export class RoomRT implements SolidQuery {
  def: RoomDef;
  tw: number; th: number; pw: number; ph: number;
  tiles: string[][];
  override = new Set<number>(); // 扉・ボス戦の閉鎖などで一時的に固体化するセル
  color: 'r' | 'b' = 'r';

  constructor(def: RoomDef, broken: Set<string>) {
    this.def = def;
    this.tw = def.w * 30; this.th = def.h * 17;
    this.pw = this.tw * TILE; this.ph = this.th * TILE;
    this.tiles = def.tiles.map((row) => row.split(''));
    for (const key of broken) {
      if (!key.startsWith(def.id + ':')) continue;
      const [x, y] = key.slice(def.id.length + 1).split(',').map(Number);
      if (this.inside(x, y)) this.tiles[y][x] = '.';
    }
  }
  inside(tx: number, ty: number) { return tx >= 0 && ty >= 0 && tx < this.tw && ty < this.th; }
  get(tx: number, ty: number): string {
    const cx = Math.max(0, Math.min(this.tw - 1, tx));
    const cy = Math.max(0, Math.min(this.th - 1, ty));
    return this.tiles[cy][cx];
  }
  raw(tx: number, ty: number): string { return this.inside(tx, ty) ? this.tiles[ty][tx] : '#'; }
  set(tx: number, ty: number, c: string) { if (this.inside(tx, ty)) this.tiles[ty][tx] = c; }
  /** 範囲外は最寄りの縁タイルと同じ扱い（出口の開口部はそのまま抜けられる） */
  solidAt(tx: number, ty: number, o: CollideOpts = {}): boolean {
    const cx = Math.max(0, Math.min(this.tw - 1, tx));
    const cy = Math.max(0, Math.min(this.th - 1, ty));
    if (this.override.has(cy * this.tw + cx)) return true;
    const c = this.tiles[cy][cx];
    switch (c) {
      case '#': case 'I': case 'x': case 'h': return true;
      case '|': return !o.passCurtain;
      case 'r': return this.color === 'r';
      case 'b': return this.color === 'b';
      default: return false;
    }
  }
  platformAt(tx: number, ty: number): boolean {
    if (!this.inside(tx, ty)) return false;
    return this.tiles[ty][tx] === '=';
  }
  /** 矩形（px）が特定タイルに重なるか */
  overlapsChar(x: number, y: number, w: number, h: number, chars: string): boolean {
    const x0 = Math.floor(x / TILE), x1 = Math.floor((x + w - 0.01) / TILE);
    const y0 = Math.floor(y / TILE), y1 = Math.floor((y + h - 0.01) / TILE);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (!this.inside(tx, ty)) continue;
      if (chars.includes(this.tiles[ty][tx])) return true;
    }
    return false;
  }
  rectSolid(x: number, y: number, w: number, h: number, o: CollideOpts = {}): boolean {
    const x0 = Math.floor(x / TILE), x1 = Math.floor((x + w - 0.01) / TILE);
    const y0 = Math.floor(y / TILE), y1 = Math.floor((y + h - 0.01) / TILE);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (this.solidAt(tx, ty, o)) return true;
    return false;
  }
  /** 同じ文字の連結成分（4近傍） */
  component(tx: number, ty: number, c: string): [number, number][] {
    const out: [number, number][] = []; const seen = new Set<number>();
    const st: [number, number][] = [[tx, ty]];
    while (st.length) {
      const [x, y] = st.pop()!;
      if (!this.inside(x, y) || this.tiles[y][x] !== c) continue;
      const k = y * this.tw + x; if (seen.has(k)) continue; seen.add(k);
      out.push([x, y]);
      st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return out;
  }
}
