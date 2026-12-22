import { DT, VIEW_H, VIEW_W } from './constants';
import { Input } from './input';
import { Game } from './game';
import { drawHud, drawWorld, text } from './render';
import { drawMap, mapStep, fmtTime } from './map';
import { hasSave, clearSave, saveClearInfo } from './save';
import { initAudio, setSound, sfx, soundOn } from './audio';
import { ITEMS, ITEM_BY_ID } from './items';
import { ROOM_LIST, ROOMS } from './rooms';
import { artCfg, setArt, recordFrame } from './art';
import { drawTitleArt, drawPauseArt, drawEndingArt } from './art/ui';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
let scale = 2;
function resize() {
  scale = Math.max(1, Math.min(4, Math.floor(Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H))));
  canvas.width = VIEW_W * scale; canvas.height = VIEW_H * scale;
  canvas.style.width = `${VIEW_W * scale}px`; canvas.style.height = `${VIEW_H * scale}px`;
}
resize();
window.addEventListener('resize', resize);

const input = new Input();
input.attach(window);
input.onAny = () => initAudio();
const g = new Game(input);

// ---------------------------------------------------------------- タイトル / ポーズ
let titleSel = 0; let confirm = false; let confirmSel = 1;
function titleOptions() { return hasSave() ? ['つづきから', 'はじめから'] : ['はじめから']; }
function titleStep() {
  const opts = titleOptions();
  if (confirm) {
    if (input.pressed('left') || input.pressed('right') || input.pressed('up') || input.pressed('down')) { confirmSel ^= 1; sfx('select'); }
    if (input.pressed('jump') || input.pressed('attack') || input.pressed('pause')) {
      if (confirmSel === 0) { clearSave(); g.newGame(); }
      confirm = false;
    }
    return;
  }
  if (input.pressed('up')) { titleSel = (titleSel + opts.length - 1) % opts.length; sfx('select'); }
  if (input.pressed('down')) { titleSel = (titleSel + 1) % opts.length; sfx('select'); }
  titleSel = Math.min(titleSel, opts.length - 1);
  if (input.pressed('jump') || input.pressed('attack') || input.pressed('pause')) {
    const o = opts[titleSel];
    sfx('select');
    if (o === 'つづきから') { if (!g.continueGame()) g.newGame(); }
    else if (hasSave()) { confirm = true; confirmSel = 1; }
    else g.newGame();
  }
}
let pauseSel = 0;
function pauseStep() {
  const n = 4;
  if (input.pressed('pause')) { g.mode = 'play'; input.clearAll(); return; }
  if (input.pressed('up')) { pauseSel = (pauseSel + n - 1) % n; sfx('select'); }
  if (input.pressed('down')) { pauseSel = (pauseSel + 1) % n; sfx('select'); }
  if (input.pressed('jump') || input.pressed('attack')) {
    if (pauseSel === 0) g.mode = 'play';
    else if (pauseSel === 1) setSound(!soundOn);
    else if (pauseSel === 2) setArt(!artCfg.enabled); // 描画の切替（絵巻 ⇔ 旧描画）。ゲームの状態は変えない
    else { g.mode = 'title'; titleSel = 0; }
    input.clearAll();
  }
}

const KEYS_HELP = '←→移動 Z跳 X攻撃 C疾走 V鉤糸 F染め替え R縫い直し ↑調べる M地図 Esc中断';
const artNote = () => `絵: ${artCfg.enabled ? '絵巻（Esc 中断メニュー / URL #classic で旧描画）' : '旧描画（中断メニューで絵巻に戻す）'}`;
function drawTitle(time: number) {
  if (artCfg.enabled) { // 絵巻のタイトル（§8）。項目・順序・選択は同じ値を渡すだけ
    const ci = saveClearInfo();
    drawTitleArt(ctx, time, { options: titleOptions(), sel: titleSel, confirm, confirmSel, artNote: artNote(), keys: KEYS_HELP,
      clear: ci ? { time: fmtTime(ci.time), collected: ci.collected, deaths: ci.deaths, now: ci.now, total: ITEMS.length } : null });
    return;
  }
  ctx.fillStyle = '#1a1410'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.strokeStyle = 'rgba(216,200,160,0.15)';
  for (let i = 0; i < 30; i++) { ctx.beginPath(); ctx.moveTo(i * 17, 0); ctx.lineTo(i * 17 + Math.sin(time + i) * 6, VIEW_H); ctx.stroke(); }
  for (let i = 0; i < 16; i++) { ctx.beginPath(); ctx.moveTo(0, i * 17); ctx.lineTo(VIEW_W, i * 17 + Math.cos(time * 0.7 + i) * 4); ctx.stroke(); }
  text(ctx, '綻び織りのツムギ', VIEW_W / 2, 92, '#f0e0c0', 'center', 26);
  text(ctx, '― ほどけていく布の世界を、糸の力で縫い直す ―', VIEW_W / 2, 114, '#b0a080', 'center', 9);
  const ci = saveClearInfo();
  if (ci) text(ctx, `✦ 縫い留め済み — 初回 ${fmtTime(ci.time)} / 収集 ${ci.collected}/${ITEMS.length} / 死亡 ${ci.deaths}（いま ${ci.now}/${ITEMS.length}）`, VIEW_W / 2, 132, '#ff9ae8', 'center', 9);
  const opts = titleOptions();
  opts.forEach((o, i) => text(ctx, (i === titleSel ? '▶ ' : '　') + o, VIEW_W / 2 - 34, 158 + i * 18, i === titleSel ? '#ffe8a0' : '#c0b090', 'left', 12));
  if (confirm) {
    ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillRect(VIEW_W / 2 - 110, 140, 220, 60);
    text(ctx, 'セーブを上書きしますか？', VIEW_W / 2, 162, '#ffe0c0', 'center', 11);
    text(ctx, (confirmSel === 0 ? '▶はい' : '　はい') + '　　' + (confirmSel === 1 ? '▶いいえ' : '　いいえ'), VIEW_W / 2, 186, '#ffffff', 'center', 11);
  }
  text(ctx, KEYS_HELP, VIEW_W / 2, VIEW_H - 14, '#807060', 'center', 8);
  text(ctx, artNote(), VIEW_W / 2, VIEW_H - 28, '#807060', 'center', 8);
}
/** エンディング: 白い閃光 → 左右から布が閉じ、縫い目に結び目 8 つが灯る → 記録（プレイ時間・収集率・死亡回数） */
function drawEnding() {
  const t = g.endingT, W = VIEW_W, H = VIEW_H;
  if (artCfg.enabled) { // 絵巻のエンディング（§8）: 布が閉じ、絵巻が巻き取られ、奥書と朱の方印
    const st = g.endingStats;
    drawEndingArt(ctx, { t, prompt: 'Z でタイトルへ（つづきからは最後の糸車から、残りの収集へ）',
      stats: [`プレイ時間\t${fmtTime(st.time)}`, `収集率\t${st.collected} / ${ITEMS.length}（${Math.round(st.collected / ITEMS.length * 100)}%）`, `死亡回数\t${st.deaths}`] });
    return;
  }
  if (t < 1.5) { ctx.fillStyle = `rgba(255,255,255,${Math.min(1, t / 1.2)})`; ctx.fillRect(0, 0, W, H); return; }
  ctx.fillStyle = '#0a020a'; ctx.fillRect(0, 0, W, H);
  const k = Math.min(1, (t - 1.5) / 3); const e = 1 - (1 - k) * (1 - k);
  const half = W / 2 * e;
  // 布（織り目の縦横の糸）
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? 0 : W - half;
    ctx.fillStyle = '#3a2030'; ctx.fillRect(x0, 0, half, H);
    ctx.strokeStyle = 'rgba(240,200,220,0.12)';
    for (let x = 0; x < half; x += 6) { ctx.beginPath(); ctx.moveTo(x0 + x, 0); ctx.lineTo(x0 + x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 6) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + half, y); ctx.stroke(); }
  }
  // 縫い目と結び目（布が閉じてから上から順に）
  if (k >= 1) {
    const s = Math.min(1, (t - 4.5) / 1.5);
    ctx.strokeStyle = '#ff3ad0'; ctx.lineWidth = 2; ctx.beginPath();
    for (let y = 0; y < H * s; y += 8) { ctx.moveTo(W / 2 - 5, y); ctx.lineTo(W / 2 + 5, y + 8); }
    ctx.stroke(); ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const y = 20 + i * (H - 40) / 7; if (y > H * s) break;
      ctx.fillStyle = i === 7 ? '#ffffff' : '#ff9ae8'; ctx.beginPath(); ctx.arc(W / 2, y, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (t > 6) {
    const a = Math.min(1, (t - 6) / 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,2,10,0.75)'; ctx.fillRect(W / 2 - 150, 52, 300, 166);
    const st = g.endingStats;
    text(ctx, '綻びは縫い留められ、布は閉じた', W / 2, 80, '#f0e0c0', 'center', 14);
    text(ctx, '― 綻び織りのツムギ　おしまい ―', W / 2, 100, '#ff9ae8', 'center', 10);
    text(ctx, `プレイ時間　${fmtTime(st.time)}`, W / 2, 132, '#f0e0c0', 'center', 11);
    text(ctx, `収集率　${st.collected} / ${ITEMS.length}（${Math.round(st.collected / ITEMS.length * 100)}%）`, W / 2, 152, '#f0e0c0', 'center', 11);
    text(ctx, `死亡回数　${st.deaths}`, W / 2, 172, '#f0e0c0', 'center', 11);
    if (t > 7) text(ctx, 'Z でタイトルへ（つづきからは最後の糸車から、残りの収集へ）', W / 2, 202, '#b0a080', 'center', 8);
    ctx.globalAlpha = 1;
  }
}
function drawPause() {
  const opts = ['再開', `音: ${soundOn ? 'ON' : 'OFF'}`, `絵: ${artCfg.enabled ? '絵巻' : '旧描画'}`, 'タイトルへ戻る'];
  if (artCfg.enabled) { drawPauseArt(ctx, { options: opts, sel: pauseSel, stats: `収集率 ${g.st.collected}/${ITEMS.length}　プレイ時間 ${fmtTime(g.st.playTimeSec)}　死亡 ${g.st.deaths}` }); return; }
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '― 中断 ―', VIEW_W / 2, 90, '#f0e0c0', 'center', 14);
  opts.forEach((o, i) => text(ctx, (i === pauseSel ? '▶ ' : '　') + o, VIEW_W / 2 - 40, 124 + i * 18, i === pauseSel ? '#ffe8a0' : '#c0b090', 'left', 11));
  text(ctx, `収集率 ${g.st.collected}/${ITEMS.length}   プレイ時間 ${fmtTime(g.st.playTimeSec)}   死亡 ${g.st.deaths}`, VIEW_W / 2, 210, '#a09080', 'center', 9);
}

// ---------------------------------------------------------------- ループ
function stepOnce() {
  input.beginStep();
  switch (g.mode) {
    case 'title': titleStep(); break;
    case 'pause': pauseStep(); break;
    case 'map': mapStep(g); break;
    default: g.step(DT);
  }
}
let last = performance.now(); let acc = 0; let time = 0;
function frame(now: number) {
  const el = Math.min(0.25, (now - last) / 1000); last = now;
  acc += el * g.speed; time += el;
  let n = 0;
  while (acc >= DT && n < 2000) { stepOnce(); acc -= DT; n++; }
  render();
  requestAnimationFrame(frame);
}
function render() {
  const t0 = performance.now();
  renderInner();
  if (g.mode !== 'title') recordFrame(performance.now() - t0);
}
function renderInner() {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = false;
  if (g.mode === 'title') { drawTitle(time); return; }
  drawWorld(ctx, g, time);
  if (g.mode === 'ending') { drawEnding(); return; }
  // 地図は HUD の代わりに描く（「地図」の文字と体力のハートが重なる: PT R2 バグ3）
  if (g.mode === 'map') drawMap(ctx, g, time);
  else drawHud(ctx, g, time);
  if (g.mode === 'pause') drawPause();
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- テレメトリ / デバッグAPI（DESIGN §11）
function ensureStarted() { if (g.mode === 'title') g.newGame(); }
const mv = {
  getState() {
    const p = g.player, st = g.st;
    return {
      room: g.room ? g.room.def.id : null, x: Math.round(p.cx), y: Math.round(p.feet),
      hp: st.hp, maxHp: st.maxHp, energy: st.energy, items: [...st.items], bosses: [...st.bosses],
      playTimeSec: Math.round(st.playTimeSec * 100) / 100, deaths: st.deaths,
      // 追加情報
      mode: g.mode, maxEnergy: st.maxEnergy, atk: st.atk, color: st.color,
      tx: Math.floor(p.cx / 16), ty: Math.floor((p.feet - 1) / 16), vx: p.b.vx, vy: p.b.vy, onGround: p.b.onGround,
      area: g.room ? g.room.def.area : null, saveRoom: st.saveRoom, checkRoom: st.checkRoom, visited: st.visited.size, collected: st.collected,
      shortcuts: [...st.shortcuts], boss: g.boss && g.bossActive ? { id: g.boss.bossId, hp: g.boss.hp, phase: g.boss.phase } : null,
    };
  },
  events: g.tele.events,
  warp(roomId: string, x?: number, y?: number) { ensureStarted(); return g.debugWarp(roomId, x, y); },
  give(itemId: string | string[]) {
    ensureStarted();
    let ids = Array.isArray(itemId) ? itemId : [itemId];
    if (itemId === 'abilities') ids = ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09'];
    if (itemId === 'all') ids = ITEMS.map((i) => i.id);
    const ok = ids.filter((id) => ITEM_BY_ID[id]);
    for (const id of ok) g.collectItem(id, true);
    g.st.hp = g.st.maxHp; g.st.energy = g.st.maxEnergy;
    return ok;
  },
  setSpeed(m: number) { g.speed = Math.max(0.1, Math.min(30, m)); return g.speed; },
  newGame() { g.newGame(); },
  continueGame() { return g.continueGame(); },
  rooms() { return ROOM_LIST.map((r) => r.id); },
  room(id?: string) { const r = ROOMS[id ?? (g.room ? g.room.def.id : '')]; return r ? { id: r.id, name: r.name, area: r.area, gx: r.gx, gy: r.gy, w: r.w, h: r.h, exits: r.exits, entities: r.entities } : null; },
  items: ITEMS.map((i) => ({ id: i.id, name: i.name, kind: i.kind, area: i.area, req: i.req })),
  game: g,
};
(window as any).__mv = mv;
