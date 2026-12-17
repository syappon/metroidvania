export type AreaId = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6' | 'A7' | 'A8';
export type Side = 'L' | 'R' | 'U' | 'D';
export interface ExitDef { side: Side; at: number; to: string; toAt: number }
export interface EntityDef { kind: string; x: number; y: number; props?: Record<string, any> }
export interface RoomDef {
  id: string;
  name?: string;
  area: AreaId;
  gx: number; gy: number;
  w: number; h: number;
  tiles: string[];
  exits: ExitDef[];
  entities: EntityDef[];
}
export interface AreaMeta {
  id: AreaId; name: string; bg: string; fg: string; acc: string; acc2?: string;
  factor: number; rooms: number; implemented: boolean; map: string | null;
}
