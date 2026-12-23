// MOBILE §3.4 操作の設定（中断メニュー →「操作の設定」）と配置の編集。操作はすべてタップ（キーでも動く）
import type { Input } from '../input';
import type { Game } from '../game';
import { VIEW_H, VIEW_W } from '../constants';
import { P, MINCHO, cachedUI, put, scaleOf, rgba, textM, hashStr } from './artkit';
import { paperBand } from '../art/ui';
import { knot } from '../art/props';
import { touchCfg, saveTouchCfg, SIZES, QUALITIES } from './settings';
import { view, toLogical, toCss } from './screen';
import { BTNS, BTN_BY_ID, Controls, CORNERS, btnPos, cornerPos, hudStripW, uiScale, BtnId } from './controls';
import { drawButton, tag } from './overlay';
import type { MainApi } from './menus';
import { sfx } from '../audio';

type F = { id: number; x: number; y: number };
interface Row { label: string; value: () => string; prev?: () => void; next: () => void; arrows: boolean }
const QNAME = { hi: '高', std: '標準', low: '低' } as const;

export class SettingsScreen {
  sel = 0;
  private drag: { id: number; btn: BtnId; x: number; y: number; ok: boolean } | null = null;
  private flash: { btn: BtnId; t: number } | null = null;
  rows: Row[];
  constructor(private g: Game, private input: Input, private c: Controls, private api: MainApi) {
    const save = () => { saveTouchCfg(); this.c.dirty = true; sfx('select'); };
    const relayout = () => window.dispatchEvent(new Event('resize'));
    const step = <T>(arr: readonly T[], v: T, d: number) => arr[Math.max(0, Math.min(arr.length - 1, arr.indexOf(v) + d))];
    this.rows = [
      { label: 'ボタンの大きさ', value: () => `${Math.round(touchCfg.size * 100)}%`, prev: () => { touchCfg.size = step(SIZES, touchCfg.size, -1); save(); }, next: () => { touchCfg.size = step(SIZES, touchCfg.size, 1); save(); }, arrows: true },
      { label: '不透明度', value: () => `${Math.round(touchCfg.opacity * 100)}%`, prev: () => { touchCfg.opacity = Math.max(0.2, Math.round(touchCfg.opacity * 10 - 1) / 10); save(); }, next: () => { touchCfg.opacity = Math.min(0.8, Math.round(touchCfg.opacity * 10 + 1) / 10); save(); }, arrows: true },
      { label: '左右反転（左利き）', value: () => touchCfg.mirror ? '入' : '切', next: () => { touchCfg.mirror = !touchCfg.mirror; save(); }, arrows: false },
      { label: 'スティック', value: () => touchCfg.stick === 'float' ? '浮動' : '固定', next: () => { touchCfg.stick = touchCfg.stick === 'float' ? 'fixed' : 'float'; save(); }, arrows: false },
      { label: '振動', value: () => touchCfg.vibrate ? '入' : '切', next: () => { touchCfg.vibrate = !touchCfg.vibrate; save(); }, arrows: false },
      { label: '画質', value: () => QNAME[touchCfg.quality], prev: () => { touchCfg.quality = step(QUALITIES, touchCfg.quality, -1); save(); relayout(); }, next: () => { touchCfg.quality = step(QUALITIES, touchCfg.quality, 1); save(); relayout(); }, arrows: true },
      { label: '配置の編集', value: () => '→', next: () => { this.api.ui.edit = true; this.c.dirty = true; sfx('select'); }, arrows: false },
      { label: '戻る', value: () => '', next: () => this.back(), arrows: false },
    ];
  }
  back() { this.api.ui.settings = false; this.api.ui.edit = false; this.drag = null; this.input.clearAll(); sfx('select'); }
  /** 2 列 × 4 行（行の高さ 42 論理px ≒ 58pt 以上） */
  private rowRect(i: number) { const col = i < 4 ? 0 : 1, r = i % 4; return { x: 26 + col * 218, y: 54 + r * 42, w: 210, h: 38 }; }

  /** キー操作（中断メニューと同じ文法: ↑↓ 選択、←→ 変更、Z 決定、Esc 戻る） */
  step() {
    const inp = this.input, ui = this.api.ui;
    if (ui.edit) { if (inp.pressed('pause') || inp.pressed('jump')) { ui.edit = false; this.c.dirty = true; inp.clearAll(); } return; }
    if (inp.pressed('pause')) { this.back(); return; }
    const n = this.rows.length;
    if (inp.pressed('up')) { this.sel = (this.sel + n - 1) % n; sfx('select'); }
    if (inp.pressed('down')) { this.sel = (this.sel + 1) % n; sfx('select'); }
    const r = this.rows[this.sel];
    if (inp.pressed('left')) (r.prev ?? r.next)();
    if (inp.pressed('right')) r.next();
    if (inp.pressed('jump') || inp.pressed('attack')) { r.next(); inp.clearAll(); }
  }

  // ---------------------------------------------------------------- タッチ
  down(f: F): boolean {
    if (this.api.ui.edit) return this.editDown(f);
    const [lx, ly] = toLogical(f.x, f.y);
    for (let i = 0; i < this.rows.length; i++) {
      const R = this.rowRect(i), r = this.rows[i];
      if (lx < R.x || lx > R.x + R.w || ly < R.y || ly > R.y + R.h) continue;
      this.sel = i;
      if (r.arrows && r.prev && lx < R.x + R.w - 70) { if (lx >= R.x + R.w - 118) r.prev(); else r.next(); } // ◀ の辺り（値の左）は戻す
      else r.next();
      this.c.dirty = true;
      return true;
    }
    return true;
  }
  move(f: F) {
    if (!this.drag || this.drag.id !== f.id) return;
    this.drag.x = f.x; this.drag.y = f.y; this.drag.ok = this.valid(this.drag.btn, f.x, f.y);
    this.c.dirty = true;
  }
  up(f: F, cancel: boolean) {
    const d = this.drag;
    if (!d || (d.id !== f.id && f.id >= 0)) return;
    this.drag = null;
    if (!cancel && d.ok) {
      const s = uiScale();
      const dx = touchCfg.mirror ? (d.x - view.safeL) / s : (view.W - view.safeR - d.x) / s, dy = (view.H - view.safeB - d.y) / s;
      touchCfg.layout[d.btn] = [Math.round(dx), Math.round(dy)];
      saveTouchCfg();
    } else this.flash = { btn: d.btn, t: performance.now() }; // 不正な位置: 直前の位置に戻る
    this.c.dirty = true;
  }
  private editBar() {
    const s = uiScale(), y = view.safeT + 30 * s;
    return { reset: { x: view.W / 2 - 70 * s, y, w: 110 * s, h: 40 * s }, done: { x: view.W / 2 + 70 * s, y, w: 110 * s, h: 40 * s } };
  }
  private editDown(f: F): boolean {
    const b = this.editBar();
    for (const [k, r] of Object.entries(b)) {
      if (Math.abs(f.x - r.x) <= r.w / 2 && Math.abs(f.y - r.y) <= r.h / 2) {
        if (k === 'reset') { touchCfg.layout = {}; saveTouchCfg(); sfx('select'); } else { this.api.ui.edit = false; sfx('select'); }
        this.c.dirty = true; return true;
      }
    }
    let best: BtnId | null = null, bd = 1e9;
    for (const bt of BTNS) { const p = btnPos(bt), d = Math.hypot(f.x - p.x, f.y - p.y); if (d <= p.hit && d < bd) { bd = d; best = bt.id; } }
    if (best) { this.drag = { id: f.id, btn: best, x: f.x, y: f.y, ok: true }; this.c.dirty = true; }
    return true;
  }
  /** 置ける位置か: セーフエリア内＋8pt、他のボタンと見た目で 6pt 以上離す、HUD の短冊・色紙形・止・図 に重ねない */
  valid(id: BtnId, x: number, y: number): boolean {
    const s = uiScale(), r = BTN_BY_ID[id].r * s;
    if (x - r < view.safeL + 8 || x + r > view.W - view.safeR - 8 || y - r < view.safeT + 8 || y + r > view.H - view.safeB - 16) return false;
    for (const b of BTNS) { if (b.id === id) continue; const p = btnPos(b); if (Math.hypot(x - p.x, y - p.y) < r + p.r + 6 * s) return false; }
    for (const k of CORNERS) { const p = cornerPos(k, this.g); if (Math.hypot(x - p.x, y - p.y) < r + p.r + 6 * s) return false; }
    const overlap = (rx: number, ry: number, rw: number, rh: number) => { const cx = Math.max(rx, Math.min(x, rx + rw)), cy = Math.max(ry, Math.min(y, ry + rh)); return Math.hypot(x - cx, y - cy) < r; };
    const [hx, hy] = toCss(4, 4);
    if (overlap(hx, hy, hudStripW(this.g) * view.css, 32 * view.css)) return false;
    const [sx, sy] = toCss(VIEW_W - 200, 4);
    if (overlap(sx, sy, 196 * view.css, 20 * view.css)) return false; // 右上の色紙形（部屋名）の辺り
    return true;
  }

  // ---------------------------------------------------------------- 描画
  sig(): string { return `${this.api.ui.edit}|${this.sel}|${this.drag ? `${this.drag.btn},${Math.round(this.drag.x)},${Math.round(this.drag.y)},${this.drag.ok}` : ''}|${this.flash && performance.now() - this.flash.t < 400 ? 1 : 0}|${JSON.stringify(touchCfg)}`; }
  /** 設定画面（ゲームのキャンバスに論理px で） */
  draw(ctx: CanvasRenderingContext2D) {
    const s = scaleOf(ctx);
    ctx.fillStyle = rgba(P.gofun, 0.6); ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    put(ctx, cachedUI('touchCfg', VIEW_W - 24, VIEW_H - 16, s, (x) => paperBand(x, VIEW_W - 24, VIEW_H - 16, 0.97, 313)), 12, 8);
    textM(ctx, '操作の設定', VIEW_W / 2, 34, P.sumi, 'center', 14, true);
    ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(60, 42); ctx.lineTo(VIEW_W - 60, 42); ctx.stroke();
    this.rows.forEach((r, i) => {
      const R = this.rowRect(i), on = i === this.sel, cy = R.y + R.h / 2 + 4;
      ctx.strokeStyle = rgba(P.sumi, on ? 0.7 : 0.25); ctx.lineWidth = on ? 1 : 0.6; ctx.strokeRect(R.x + 0.5, R.y + 0.5, R.w - 1, R.h - 1);
      if (on) knot(ctx, R.x + 9, cy - 4, 0.9, P.shu, false);
      textM(ctx, r.label, R.x + 18, cy, on ? P.sumi : P.usuzumi, 'left', 10, on);
      const vx = R.x + R.w - 44;
      if (r.arrows) { textM(ctx, '◀', vx - 40, cy, P.sumi, 'center', 10); textM(ctx, '▶', vx + 34, cy, P.sumi, 'center', 10); }
      textM(ctx, r.value(), vx, cy, P.sumi, 'center', 11, true);
    });
    textM(ctx, '消音スイッチが入っていると音が出ません（iOS）', VIEW_W / 2, 238, P.usuzumi, 'center', 8);
    textM(ctx, 'Safari とホーム画面から起動した版の記録は別物です。ホーム画面に追加して遊ぶことを勧めます', VIEW_W / 2, 251, P.usuzumi, 'center', 8);
  }
  /** 配置の編集（操作レイヤーに CSS px で） */
  drawOverlay(x: CanvasRenderingContext2D) {
    if (!this.api.ui.edit) return;
    const s = uiScale();
    x.fillStyle = 'rgba(30,26,23,0.35)'; x.fillRect(0, 0, view.W, view.H);
    // セーフエリアの枠
    x.setLineDash([6, 6]); x.strokeStyle = rgba(P.gofun, 0.5); x.lineWidth = 1;
    x.strokeRect(view.safeL + 8, view.safeT + 8, view.W - view.safeL - view.safeR - 16, view.H - view.safeT - view.safeB - 24); x.setLineDash([]);
    for (const b of BTNS) {
      let p = btnPos(b);
      const dragging = this.drag?.btn === b.id;
      if (dragging) p = { ...p, x: this.drag!.x, y: this.drag!.y };
      x.globalAlpha = dragging ? 0.9 : 0.75;
      drawButton(x, { cx: p.x, cy: p.y, r: p.r, ch: b.ch, pressed: false, dim: false, main: b.id === 'jump', dotted: !b.show(this.g), seed: hashStr(b.id) });
      if (dragging && !this.drag!.ok) { x.globalAlpha = 1; x.strokeStyle = P.shu; x.lineWidth = 3; x.beginPath(); x.arc(p.x, p.y, p.r + 4, 0, Math.PI * 2); x.stroke(); }
      if (this.flash?.btn === b.id && performance.now() - this.flash.t < 400) { x.globalAlpha = 1; x.strokeStyle = P.shu; x.lineWidth = 2; x.beginPath(); x.arc(p.x, p.y, p.r + 4, 0, Math.PI * 2); x.stroke(); }
    }
    x.globalAlpha = 1;
    const bar = this.editBar();
    tag(x, '元に戻す', bar.reset.x, bar.reset.y, 15 * s);
    tag(x, '完了', bar.done.x, bar.done.y, 15 * s);
    x.font = `${Math.round(11 * s)}px ${MINCHO}`; x.fillStyle = P.gofun; x.textAlign = 'center';
    x.fillText('ボタンをドラッグして動かす（点線は未取得）', view.W / 2, bar.done.y + 34 * s);
  }
}
