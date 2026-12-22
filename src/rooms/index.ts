import type { AreaId, AreaMeta, RoomDef } from './types';
import { ROOMS_A1 } from './a1';
import { ROOMS_A2 } from './a2';
import { ROOMS_A3 } from './a3';
import { ROOMS_A4 } from './a4';
import { ROOMS_A5 } from './a5';
import { ROOMS_A6 } from './a6';
import { ROOMS_A7 } from './a7';
import { ROOMS_A8 } from './a8';

export const AREAS: Record<AreaId, AreaMeta> = {
  A1: { id: 'A1', name: '端切れの里', bg: '#3a3026', fg: '#d8c8a0', acc: '#f0a040', factor: 1, rooms: 18, implemented: true, map: null },
  A2: { id: 'A2', name: '藍の水路', bg: '#0e1a33', fg: '#2a4a8a', acc: '#7fd0ff', factor: 1.25, rooms: 26, implemented: true, map: 'M02' },
  A3: { id: 'A3', name: '茜の工房跡', bg: '#2a0e0a', fg: '#a83a2a', acc: '#ffcc66', factor: 1.5, rooms: 28, implemented: true, map: 'M03' },
  A4: { id: 'A4', name: '苔糸の森', bg: '#0f2210', fg: '#4a7a3a', acc: '#d6f070', factor: 1.75, rooms: 28, implemented: true, map: 'M04' },
  A5: { id: 'A5', name: '鈍色の地下蔵', bg: '#16141e', fg: '#5a5470', acc: '#e04a3a', acc2: '#3a5ae0', factor: 2, rooms: 26, implemented: true, map: 'M05' },
  A6: { id: 'A6', name: '金糸の高楼', bg: '#1e1608', fg: '#c8a040', acc: '#fff2b0', factor: 2.25, rooms: 26, implemented: true, map: 'M06' },
  A7: { id: 'A7', name: '白霜の天幕', bg: '#1a2630', fg: '#c8e0e8', acc: '#ffffff', factor: 2.5, rooms: 22, implemented: true, map: 'M07' },
  A8: { id: 'A8', name: '綻びの芯', bg: '#0a020a', fg: '#2a0a2a', acc: '#ff3ad0', factor: 3, rooms: 12, implemented: true, map: 'M08' },
};

export const ROOM_LIST: RoomDef[] = [...ROOMS_A1, ...ROOMS_A2, ...ROOMS_A3, ...ROOMS_A4, ...ROOMS_A5, ...ROOMS_A6, ...ROOMS_A7, ...ROOMS_A8];
export const ROOMS: Record<string, RoomDef> = {};
for (const r of ROOM_LIST) ROOMS[r.id] = r;

export const START_ROOM = 'A1_01';
