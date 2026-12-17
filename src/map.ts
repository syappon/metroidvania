// DESIGN §8.2 マップ画面
import { VIEW_H, VIEW_W } from './constants';
import { AREAS, ROOM_LIST } from './rooms';
import { TOTAL_ITEMS } from './items';
import type { Game } from './game';
import { text } from './render';

const CW = 12, CH = 7; // 1画面あたりのセル寸法（px）

export function mapStep(g: Game) {
  const inp = g.input;
  if (inp.pressed('map') || inp.pressed('pause')) { g.mode = 'play'; inp.clearAll(); return; }
  if (g.mapWarp) {
    const list = g.warpList();
    if (!list.length) return;
    if (inp.pressed('left')) g.mapSel = (g.mapSel + list.length - 1) % list.length;
    if (inp.pressed('right')) g.mapSel = (g.mapSel + 1) % list.length;
    if (inp.pressed('jump') || inp.pressed('attack')) {
      const w = list[g.mapSel % list.length];
      if (w.room !== g.room.def.id) g.warpTo(w.room, w.x, w.y); else g.mode = 'play';
      inp.clearAll();
    }
  }
}

export function drawMap(ctx: CanvasRenderingContext2D, g: Game, time: number) {
  const st = g.st, cur = g.room.def;
  ctx.fillStyle = '#0c0a08'; // 不透明（背景のゲーム画面を透かさない） ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '地図', 14, 18, '#f0e0c0', 'left', 12);
  const ox = Math.round(VIEW_W / 2 - (cur.gx + cur.w / 2) * CW), oy = Math.round(VIEW_H / 2 - 10 - (cur.gy + cur.h / 2) * CH);
  const warpSel = g.mapWarp ? g.warpList()[g.mapSel] : undefined;
  for (const r of ROOM_LIST) {
    const visited = st.visited.has(r.id); const mapped = st.hasMap(r.area);
    if (!visited && !mapped) continue;
    const x = ox + r.gx * CW, y = oy + r.gy * CH, w = r.w * CW, h = r.h * CH;
    const a = AREAS[r.area];
    if (visited) { ctx.fillStyle = a.fg; ctx.fillRect(x + 0.5, y + 0.5, w - 1, h - 1); }
    ctx.strokeStyle = visited ? a.acc : 'rgba(200,190,170,0.5)'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (visited) {
      ctx.fillStyle = '#fff8e0';
      for (const e of r.exits) {
        if (e.side === 'L') ctx.fillRect(x - 1, y + (e.at + 2) / 17 * CH, 2, 1);
        if (e.side === 'R') ctx.fillRect(x + w - 1, y + (e.at + 2) / 17 * CH, 2, 1);
        if (e.side === 'U') ctx.fillRect(x + (e.at + 2) / 30 * CW, y - 1, 1, 2);
        if (e.side === 'D') ctx.fillRect(x + (e.at + 2) / 30 * CW, y + h - 1, 1, 2);
      }
    }
    for (const e of r.entities) {
      const ex = x + e.x / 30 * CW, ey = y + e.y / 17 * CH;
      if (e.kind === 'save' && visited) { ctx.fillStyle = '#ffffff'; ctx.fillRect(ex - 1, ey - 1, 2, 2); }
      if (e.kind === 'warp' && (visited || mapped)) {
        ctx.strokeStyle = st.warps.has(r.area) ? '#a0f0ff' : '#808080';
        ctx.beginPath(); ctx.moveTo(ex, ey - 2); ctx.lineTo(ex + 2, ey); ctx.lineTo(ex, ey + 2); ctx.lineTo(ex - 2, ey); ctx.closePath(); ctx.stroke();
        if (warpSel && warpSel.room === r.id && Math.floor(time * 4) % 2) { ctx.strokeStyle = '#ffff60'; ctx.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3); }
      }
      if (e.kind === 'boss' && !st.bosses.has(e.props?.id) && (visited || mapped)) { ctx.fillStyle = '#ff4040'; ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3); }
      if (e.kind === 'item' && !st.has(e.props?.id)) {
        const seen = st.seenItems.has(e.props?.id);
        if (seen || (st.has('P05') && mapped)) { ctx.fillStyle = seen ? '#ffd040' : '#c080ff'; ctx.beginPath(); ctx.arc(ex, ey, 1.6, 0, Math.PI * 2); ctx.fill(); }
      }
    }
  }
  // 現在地（点滅）
  if (Math.floor(time * 3) % 2 === 0) {
    const p = g.player; const x = ox + cur.gx * CW + p.cx / 480 * CW, y = oy + cur.gy * CH + p.cy / 272 * CH;
    ctx.fillStyle = '#ff60c0'; ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
  }
  text(ctx, `収集率 ${st.collected}/${TOTAL_ITEMS}`, VIEW_W - 12, VIEW_H - 24, '#f0e0c0', 'right', 10);
  text(ctx, `プレイ時間 ${fmtTime(st.playTimeSec)}`, VIEW_W - 12, VIEW_H - 10, '#f0e0c0', 'right', 10);
  if (g.mapWarp) {
    const list = g.warpList();
    const w = list[g.mapSel];
    text(ctx, w ? `渡し機: ${AREAS[w.area as keyof typeof AREAS].name}  （←→ 選択 / Z 移動 / M 閉じる）` : '渡し機がまだない', 12, VIEW_H - 10, '#a0f0ff', 'left', 9);
  } else text(ctx, 'M / Esc で閉じる', 12, VIEW_H - 10, '#a09080', 'left', 9);
}

export function fmtTime(s: number) {
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = Math.floor(s) % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
