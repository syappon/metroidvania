// DESIGN §8.2 マップ画面
import { VIEW_H, VIEW_W } from './constants';
import { AREAS, ROOM_LIST } from './rooms';
import { TOTAL_ITEMS } from './items';
import type { Game } from './game';
import { text } from './render';
import { artCfg } from './art/core';
import { drawMapArt } from './art/ui';
import { hintText } from './hints';

// 1画面あたりのセル寸法（px）は表示する部屋の範囲から決める（30:17 の比を保つ。全体が収まるまで縮める: PT R3 バグ4）
let CW = 12, CH = 7;
/** 直近に描いた地図の配置（タッチで渡し機のアイコンを直接選ぶため: MOBILE §7） */
export const mapView = { ox: 0, oy: 0, CW: 12, CH: 7 };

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
  // 不透明（背景のゲーム画面を透かさない）。review R2 重-1: fillRect が行コメントに入っていた
  ctx.fillStyle = '#0c0a08';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '地図', 14, 18, '#f0e0c0', 'left', 12);
  // 表示する部屋の範囲に合わせて拡大（地図が上の細い帯にしか描かれない: PT R2）
  let gx0 = 1e9, gy0 = 1e9, gx1 = -1e9, gy1 = -1e9;
  for (const r of ROOM_LIST) {
    if (!st.visited.has(r.id) && !st.hasMap(r.area) && r.id !== cur.id) continue;
    gx0 = Math.min(gx0, r.gx); gy0 = Math.min(gy0, r.gy); gx1 = Math.max(gx1, r.gx + r.w); gy1 = Math.max(gy1, r.gy + r.h);
  }
  const top = 28, bottom = VIEW_H - 34, availW = VIEW_W - 24, availH = bottom - top;
  const fitW = availW / Math.max(1, gx1 - gx0), fitH = availH / Math.max(1, gy1 - gy0) * 30 / 17;
  CW = Math.max(3, Math.min(30, Math.floor(Math.min(fitW, fitH))));
  CH = CW * 17 / 30;
  const fits = (gx1 - gx0) * CW <= availW && (gy1 - gy0) * CH <= availH;
  const ccx = fits ? (gx0 + gx1) / 2 : cur.gx + cur.w / 2, ccy = fits ? (gy0 + gy1) / 2 : cur.gy + cur.h / 2;
  const ox = Math.round(VIEW_W / 2 - ccx * CW), oy = Math.round(top + availH / 2 - ccy * CH);
  mapView.ox = ox; mapView.oy = oy; mapView.CW = CW; mapView.CH = CH;
  // 絵巻の地図（§8 絵図）。配置の計算は上と同じ値を渡すだけ
  if (artCfg.enabled) { drawMapArt(ctx, g, time, { ox, oy, CW, CH, top, availH }, TOTAL_ITEMS, fmtTime(st.playTimeSec)); return; }
  const warpSel = g.mapWarp ? g.warpList()[g.mapSel] : undefined;
  ctx.save(); ctx.beginPath(); ctx.rect(4, top - 4, VIEW_W - 8, availH + 8); ctx.clip();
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
      if (e.kind === 'boss' && !st.bosses.has(e.props?.id) && (visited || mapped || (e.props?.id === 'B1' && g.story.objective()?.id === 'chase'))) {
        const goal = e.props?.id === 'B1' && g.story.objective()?.id === 'chase'; // 目的の印（OPENING W7）
        ctx.fillStyle = goal ? '#ff8030' : '#ff4040'; ctx.fillRect(ex - (goal ? 2.5 : 1.5), ey - (goal ? 2.5 : 1.5), goal ? 5 : 3, goal ? 5 : 3);
      }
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
  ctx.restore();
  text(ctx, `収集率 ${st.collected}/${TOTAL_ITEMS}`, VIEW_W - 12, VIEW_H - 24, '#f0e0c0', 'right', 10);
  text(ctx, `プレイ時間 ${fmtTime(st.playTimeSec)}`, VIEW_W - 12, VIEW_H - 10, '#f0e0c0', 'right', 10);
  if (g.mapWarp) {
    const list = g.warpList();
    const w = list[g.mapSel];
    const ops = hintText('warpOpsClassic', g.input);
    text(ctx, w ? `渡し機: ${AREAS[w.area as keyof typeof AREAS].name}${ops ? `  （${ops}）` : ''}` : '渡し機がまだない', 12, VIEW_H - 10, '#a0f0ff', 'left', 9);
  } else text(ctx, hintText('mapClose', g.input), 12, VIEW_H - 10, '#a09080', 'left', 9);
}

export function fmtTime(s: number) {
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = Math.floor(s) % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
