export type AreaId = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6' | 'A7' | 'A8';
export type Side = 'L' | 'R' | 'U' | 'D';
export interface ExitDef { side: Side; at: number; to: string; toAt: number }
export interface EntityDef { kind: string; x: number; y: number; props?: Record<string, any> }
/** 装飾（タイル以外の図形。当たり判定なし）。座標・寸法はタイル単位。k は src/deco.ts の DECO_KINDS */
export interface DecoDef { k: string; x: number; y: number; w?: number; h?: number; c?: string; fg?: boolean; a?: number; s?: number;
  /** 導入演出の deco（ART_BIBLE §11.6）の状態・向き・大きさ・群衆の動作と数 */
  state?: string; dir?: string; size?: string; act?: string; n?: number; seed?: number; fallen?: boolean | number }
export interface RoomDef {
  id: string;
  name?: string;
  area: AreaId;
  gx: number; gy: number;
  w: number; h: number;
  tiles: string[];
  exits: ExitDef[];
  entities: EntityDef[];
  deco?: DecoDef[];
}
export interface AreaMeta {
  id: AreaId; name: string; bg: string; fg: string; acc: string; acc2?: string;
  factor: number; rooms: number; implemented: boolean; map: string | null;
}
