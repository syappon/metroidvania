// MOBILE §7 メニューのタッチ操作（すべてタップで完結）・§6.3「画面に触れて開く」・§1.2「横にしてください」
import type { Action, Input } from '../input';
import type { Game } from '../game';
import { VIEW_H, VIEW_W } from '../constants';
import { ROOM_LIST } from '../rooms';
import { mapView } from '../map';
import { artCfg, P, MINCHO, fontM, kotobaBandSafe, paperBandSafe, rgba, textM, textV, cachedUI, put, scaleOf } from './artkit';
import { view, toCss, toLogical } from './screen';
import { Controls, CORNERS, cornerPos, uiScale } from './controls';
import { drawCorner, tag } from './overlay';
import { SettingsScreen } from './settingsui';
import { skipTagAt } from '../art/caption';
import { hudTouch } from './layout';

/** log: 中断メニューの「詞書の帳」を開いている（TEXT §7）。logTop: いちばん上に見えている項目 */
export interface MenuUi { titleSel: number; confirm: boolean; confirmSel: number; pauseSel: number; settings: boolean; edit: boolean; log: boolean; logTop: number }
export interface MainApi {
  ui: MenuUi;
  titleOptions(): string[];
  pauseOptions(): string[];
  resetClock(): void;
}
type F = { id: number; x: number; y: number };
interface Rect { x: number; y: number; w: number; h: number }

let probe: CanvasRenderingContext2D | null = null;
function textW(s: string, size: number): number { probe ??= document.createElement('canvas').getContext('2d')!; probe.font = fontM(size); return probe.measureText(s).width; }

export class Menus {
  gate: boolean;
  iosHint = false;
  loreAt = 0;
  /** 押下中の項目（地を鳥の子に反転して見せる。CSS px） */
  private pressed: { id: number; r: Rect } | null = null;
  /** 「はい」の長押し（0.3 秒で確定） */
  private hold: { id: number; t0: number } | null = null;
  /** 地図の渡し機: 直前にタップしたアイコン */
  settings: SettingsScreen;
  /** 最初のタップで行う処理（音・全画面・スリープ防止・永続化） */
  onFirstTap: (() => void) | null = null;
  /** 「画面に触れて開く」を開く（指を離した・touchend・click・キーのどれでも。利用者の操作の中で呼ぶこと） */
  openGate() { if (!this.gate) return; this.gate = false; if (this.onFirstTap) this.onFirstTap(); }

  constructor(private g: Game, private input: Input, private c: Controls, private api: MainApi, gate: boolean) {
    this.gate = gate;
    this.settings = new SettingsScreen(g, input, c, api);
  }
  private tap(a: Action) { this.input.vPress(a, 'menu'); this.input.vRelease(a, 'menu'); }
  /** 論理 px の矩形の当たり（高さは 44pt 以上、幅は左右 24pt 以上の余白を足す: §7） */
  private hitL(lx: number, ly: number, x: number, yBase: number, w: number, size: number, padYmin = 22): number {
    const cy = yBase - size * 0.35, half = Math.max(padYmin / view.css, size * 0.85);
    const pad = 24 / view.css;
    if (lx < x - pad || lx > x + w + pad) return -1;
    const d = Math.abs(ly - cy);
    return d <= half ? d : -1;
  }
  private rectL(x: number, yBase: number, w: number, size: number): Rect {
    const [cx, cy] = toCss(x - 4, yBase - size - 3);
    return { x: cx, y: cy, w: (w + 8) * view.css, h: (size + 8) * view.css };
  }
  private titleItems(): { x: number; y: number; w: number; size: number }[] {
    const o = this.api.titleOptions();
    return artCfg.enabled ? o.map((s, i) => ({ x: 148, y: 136 + i * 22, w: textW(s, 13), size: 13 }))
      : o.map((s, i) => ({ x: 206, y: 158 + i * 18, w: textW('▶ ' + s, 12), size: 12 }));
  }
  private confirmItems(): { x: number; y: number; w: number; size: number }[] {
    if (artCfg.enabled) return ['はい', 'いいえ'].map((s, i) => { const w = textW(s, 11), cx = 95 + 105 + (i === 0 ? -38 : 38); return { x: cx - w / 2, y: 153, w, size: 11 }; });
    return [{ x: 196, y: 186, w: 34, size: 11 }, { x: 250, y: 186, w: 44, size: 11 }];
  }
  private pauseItems(): { x: number; y: number; w: number; size: number }[] {
    const o = this.api.pauseOptions(), sp = o.length > 5 ? 13 : o.length > 4 ? 15 : 18;
    return artCfg.enabled ? o.map((s, i) => ({ x: 204, y: 114 + i * sp, w: Math.max(80, textW(s, 11)), size: 11 }))
      : o.map((s, i) => ({ x: 200, y: 124 + i * sp, w: Math.max(80, textW('▶ ' + s, 11)), size: 11 }));
  }
  private pick(items: { x: number; y: number; w: number; size: number }[], lx: number, ly: number): number {
    let best = -1, bd = 1e9;
    items.forEach((it, i) => { const d = this.hitL(lx, ly, it.x, it.y, it.w, it.size, Math.min(22, 0.5 * (items.length > 1 ? Math.abs(items[1].y - items[0].y) : 44) * view.css)); if (d >= 0 && d < bd) { bd = d; best = i; } });
    return best;
  }
  /** 渡し機のアイコン（CSS px）。g.warpList() と同じ順 */
  warpIcons(): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = [], st = this.g.st, m = mapView;
    for (const r of ROOM_LIST) for (const e of r.entities) if (e.kind === 'warp' && st.warps.has(r.area)) {
      const [x, y] = toCss(m.ox + r.gx * m.CW + e.x / 30 * m.CW, m.oy + r.gy * m.CH + e.y / 17 * m.CH);
      out.push({ x, y });
    }
    return out;
  }
  mapArrows(): { l: { x: number; y: number; r: number }; r: { x: number; y: number; r: number } } {
    const s = uiScale(), r = 28 * s, y = view.H - view.safeB - 16 * s - r;
    return { l: { x: view.W / 2 - 130 * s, y, r }, r: { x: view.W / 2 + 130 * s, y, r } };
  }
  private iosHintRect(): { card: Rect; close: { x: number; y: number; r: number } } {
    const s = uiScale(), w = Math.min(view.W - view.safeL - view.safeR - 32, 460 * s), h = 74 * s;
    const card = { x: view.W / 2 - w / 2, y: view.H - view.safeB - 24 * s - h, w, h };
    return { card, close: { x: card.x + card.w - 22 * s, y: card.y + 22 * s, r: 16 * s } };
  }

  // ---------------------------------------------------------------- タッチ
  /** iOS の札: 札のどこを触っても閉じる（× を含む）。札の外は false（プレイ中はスティック・ボタンへ回す: レビュー mobile-1 中-2） */
  hintDown(f: F): boolean {
    if (!this.iosHint) return false;
    const h = this.iosHintRect().card;
    if (f.x >= h.x && f.x <= h.x + h.w && f.y >= h.y && f.y <= h.y + h.h) { this.iosHint = false; return true; }
    return false;
  }
  down(f: F): boolean {
    const g = this.g, ui = this.api.ui;
    if (this.hintDown(f)) return true;
    if (this.gate) return true; // 離したときに開く（利用者の操作の中で音・全画面を始めるため）
    if (ui.edit || ui.settings) return this.settings.down(f);
    const [lx, ly] = toLogical(f.x, f.y);
    if (g.mode === 'title') {
      if (ui.confirm) {
        const it = this.confirmItems(), i = this.pick(it, lx, ly);
        if (i === 0) { this.hold = { id: f.id, t0: performance.now() }; this.pressed = { id: f.id, r: this.rectL(it[0].x, it[0].y, it[0].w, it[0].size) }; }
        else if (i === 1) { ui.confirmSel = 1; this.tap('jump'); this.pressed = { id: f.id, r: this.rectL(it[1].x, it[1].y, it[1].w, it[1].size) }; }
        return true;
      }
      const it = this.titleItems(), i = this.pick(it, lx, ly);
      if (i >= 0) { ui.titleSel = i; this.tap('jump'); this.pressed = { id: f.id, r: this.rectL(it[i].x, it[i].y, it[i].w, it[i].size) }; }
      return true;
    }
    if (g.mode === 'pause' && ui.log) { // 詞書の帳: 右上の × で閉じる。上半分のタップで前へ、下半分で次へ
      if (lx >= VIEW_W - 34 && ly <= 30) this.tap('pause'); else this.tap(ly < VIEW_H / 2 ? 'up' : 'down');
      return true;
    }
    if (g.mode === 'pause') {
      const it = this.pauseItems(), i = this.pick(it, lx, ly);
      if (i >= 0) { ui.pauseSel = i; this.tap('jump'); this.pressed = { id: f.id, r: this.rectL(it[i].x, it[i].y, it[i].w, it[i].size) }; return true; }
      const panel = artCfg.enabled ? { x: 138, y: 58, w: 204, h: 150 } : { x: 150, y: 76, w: 180, h: 140 };
      if (lx < panel.x || lx > panel.x + panel.w || ly < panel.y || ly > panel.y + panel.h) this.tap('pause'); // 霞の上・右上の 止 で「続ける」
      return true;
    }
    if (g.mode === 'map') {
      for (const k of CORNERS) { const p = cornerPos(k, g); if (Math.hypot(f.x - p.x, f.y - p.y) <= p.hit) { this.tap('map'); return true; } }
      if (!g.mapWarp) return true;
      const list = g.warpList(); if (!list.length) return true;
      const icons = this.warpIcons(), s = uiScale();
      const sel = icons[g.mapSel % icons.length];
      if (sel && Math.abs(f.x - sel.x) <= 30 * s && Math.abs(f.y - (sel.y - 26 * s)) <= 14 * s) { this.tap('jump'); return true; } // 「渡る」の札
      let best = -1, bd = 1e9;
      icons.forEach((p, i) => { const dx = Math.abs(f.x - p.x), dy = Math.abs(f.y - p.y); if (dx <= 16 * s && dy <= 16 * s && dx + dy < bd) { bd = dx + dy; best = i; } });
      if (best >= 0) { if (best === g.mapSel) this.tap('jump'); else g.mapSel = best; this.c.dirty = true; return true; }
      const a = this.mapArrows();
      if (Math.hypot(f.x - a.l.x, f.y - a.l.y) <= a.l.r + 6) { this.tap('left'); return true; }
      if (Math.hypot(f.x - a.r.x, f.y - a.r.y) <= a.r.r + 6) { this.tap('right'); return true; }
      return true;
    }
    if (g.mode === 'lore') { if (performance.now() - this.loreAt >= 250) this.tap('jump'); return true; }
    if (g.mode === 'ending') { // エンディングの 3 枚はタップで送り。「飛ばす ▸▸」の札は 1 タップで飛ばす（TEXT §TX-2.6: ロック中と同じ）
      if (g.story.endingPre) { const t = skipTagAt(hudTouch.roomShift); if (lx >= t.x - 6 && lx <= t.x + t.w + 6 && ly >= t.y - 6 && ly <= t.y + t.h + 6) { g.story.skipEnding(this.input); return true; } }
      if (g.story.endingPre || g.endingT > 7) this.tap('jump'); return true;
    }
    return false;
  }
  move(f: F) {
    if (this.api.ui.edit || this.api.ui.settings) { this.settings.move(f); return; }
    if (this.hold && this.hold.id === f.id && this.pressed) { // 「はい」から指が外れたら取り消し
      const r = this.pressed.r;
      if (f.x < r.x - 24 || f.x > r.x + r.w + 24 || f.y < r.y - 24 || f.y > r.y + r.h + 24) { this.hold = null; this.pressed = null; }
    }
  }
  up(f: F, cancel: boolean) {
    if (this.pressed && (this.pressed.id === f.id || f.id < 0)) this.pressed = null;
    if (this.hold && (this.hold.id === f.id || f.id < 0)) this.hold = null;
    if (this.api.ui.edit || this.api.ui.settings) { this.settings.up(f, cancel); return; }
    if (!cancel && f.id >= 0) this.openGate();
  }
  /** 毎フレーム: 「はい」の長押しの確定 */
  frame() {
    const ui = this.api.ui;
    if (this.hold && performance.now() - this.hold.t0 >= 300) {
      if (this.g.mode === 'title' && ui.confirm) { ui.confirmSel = 0; this.tap('jump'); }
      this.hold = null; this.pressed = null;
    }
    if (this.g.mode !== 'title' || !ui.confirm) { if (this.hold) this.hold = null; }
  }

  // ---------------------------------------------------------------- 操作レイヤーへの描き足し
  overlaySig(): string {
    const g = this.g, ui = this.api.ui;
    let s = `${this.gate}|${this.iosHint}|${view.portrait ? Math.floor(performance.now() / 50) : 0}|${this.pressed ? JSON.stringify(this.pressed.r) : ''}|${this.hold ? Math.round((performance.now() - this.hold.t0) / 20) : ''}|${g.mode}|${this.input.source}`;
    if (g.mode === 'map') s += `|${g.mapWarp}|${g.mapSel}|${g.warpList().length}|${mapView.ox},${mapView.oy},${mapView.CW}`;
    if (ui.edit || ui.settings) s += '|' + this.settings.sig();
    return s;
  }
  overlayDraw(x: CanvasRenderingContext2D) {
    const g = this.g, s = uiScale(), ui = this.api.ui;
    if (ui.edit || ui.settings) this.settings.drawOverlay(x);
    if (this.pressed && !view.portrait) {
      const r = this.pressed.r;
      x.fillStyle = rgba(P.torinoko, 0.55); x.fillRect(r.x, r.y, r.w, r.h);
      x.strokeStyle = P.sumi; x.lineWidth = 1; x.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
      if (this.hold) { // 「はい」の長押しの進み（朱の線が満ちる）
        const k = Math.min(1, (performance.now() - this.hold.t0) / 300);
        x.fillStyle = P.shu; x.fillRect(r.x, r.y + r.h - 3, r.w * k, 3);
      }
    }
    // 地図のタッチ用の × ・渡る・◀▶ は入力源がタッチの間だけ（PC・キー・パッドでは描かない: レビュー mobile-1 中-3）
    if (g.mode === 'map' && this.input.source === 'touch' && !view.portrait && !(ui.edit || ui.settings)) {
      const p = cornerPos(CORNERS[1], g);
      x.globalAlpha = 0.9; drawCorner(x, p.x, p.y, p.r, '×', false); x.globalAlpha = 1;
      if (g.mapWarp && g.warpList().length) {
        const icons = this.warpIcons(), sel = icons[g.mapSel % icons.length];
        if (sel) tag(x, '渡る', sel.x, sel.y - 26 * s, 13 * s);
        const a = this.mapArrows();
        for (const [b, ch] of [[a.l, '◀'], [a.r, '▶']] as const) {
          x.globalAlpha = 0.8;
          x.beginPath(); x.arc(b.x, b.y, b.r, 0, Math.PI * 2); x.fillStyle = P.torinoko; x.fill(); x.strokeStyle = P.sumi; x.lineWidth = 2; x.stroke();
          x.font = `${Math.round(b.r * 0.9)}px ${MINCHO}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = P.sumi; x.fillText(ch, b.x, b.y);
          x.globalAlpha = 1;
        }
      }
    }
    if (this.iosHint) {
      const { card, close } = this.iosHintRect();
      x.fillStyle = rgba(P.torinoko, 0.96); x.fillRect(card.x, card.y, card.w, card.h);
      x.strokeStyle = P.sumi; x.lineWidth = 1.5; x.strokeRect(card.x + 0.75, card.y + 0.75, card.w - 1.5, card.h - 1.5);
      x.fillStyle = P.sumi; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      x.font = `${Math.round(14 * s)}px ${MINCHO}`; x.fillText('共有 → ホーム画面に追加 で全画面で遊べます', card.x + 16 * s, card.y + 28 * s);
      x.font = `${Math.round(10.5 * s)}px ${MINCHO}`; x.fillStyle = P.usuzumi;
      x.fillText('Safari で遊ぶ記録とホーム画面から起動した版の記録は別物です。', card.x + 16 * s, card.y + 48 * s);
      x.fillText('Safari では長く開かないと記録が消えることがあります → ホーム画面に追加して遊ぶことを勧めます', card.x + 16 * s, card.y + 64 * s, card.w - 24 * s);
      x.font = `${Math.round(16 * s)}px ${MINCHO}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = P.sumi; x.fillText('×', close.x, close.y);
    }
    if (view.portrait) this.drawPortrait(x);
  }
  /** 横にしてください（§1.2）: 墨 α0.85 でゲーム画面を隠し、鳥の子の短冊に墨の明朝、端末が 90° 回る線画 */
  private drawPortrait(x: CanvasRenderingContext2D) {
    const W = view.W, H = view.H;
    x.fillStyle = 'rgba(30,26,23,0.85)'; x.fillRect(0, 0, W, H);
    const cw = Math.min(W - 48, 260), ch = 220, cx = W / 2, cy = H / 2;
    x.fillStyle = P.torinoko; x.fillRect(cx - cw / 2, cy - ch / 2, cw, ch);
    x.strokeStyle = P.sumi; x.lineWidth = 1.5; x.strokeRect(cx - cw / 2, cy - ch / 2, cw, ch);
    x.strokeStyle = P.kindei; x.lineWidth = 2; x.strokeRect(cx - cw / 2 + 6, cy - ch / 2 + 6, cw - 12, ch - 12);
    const t = (performance.now() / 1000) % 2.4, k = Math.min(1, Math.max(0, (t - 0.6) / 0.8)), e = k * k * (3 - 2 * k);
    x.save(); x.translate(cx, cy - 28); x.rotate(-Math.PI / 2 * e);
    x.strokeStyle = P.sumi; x.lineWidth = 2.5; x.beginPath(); x.roundRect(-22, -38, 44, 76, 7); x.stroke();
    x.lineWidth = 1.5; x.beginPath(); x.moveTo(-8, 31); x.lineTo(8, 31); x.stroke();
    x.restore();
    x.strokeStyle = P.shu; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cy - 28, 52, -Math.PI * 0.9, -Math.PI * 0.6); x.stroke();
    x.font = `22px ${MINCHO}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = P.sumi; x.fillText('横にしてください', cx, cy + 70);
  }

  // ---------------------------------------------------------------- 画面に触れて開く（ゲームのキャンバスに論理px で描く）
  drawGate(ctx: CanvasRenderingContext2D, time: number) {
    const tw = 40, th = 168, tx = VIEW_W / 2 - tw / 2, ty = 42;
    put(ctx, cachedUI('touchGate', VIEW_W, VIEW_H, scaleOf(ctx), (x) => {
      x.fillStyle = '#1a1411'; x.fillRect(0, 0, VIEW_W, VIEW_H);
      paperBandSafe(x, 40, 22, VIEW_W - 80, VIEW_H - 44, 0.95, 71);
      // 題簽（縦長の短冊に墨の明朝の題）
      kotobaBandSafe(x, tx, ty, tw, th, 501);
      x.strokeStyle = P.sumi; x.lineWidth = 0.8; x.strokeRect(tx + 3.5, ty + 3.5, tw - 7, th - 7);
      textV(x, '綻び織りのツムギ', VIEW_W / 2, ty + 14, P.sumi, 17, 1.08, true);
    }), 0, 0);
    const a = 0.55 + 0.45 * Math.sin(time * 2.4);
    ctx.save(); ctx.globalAlpha = a; textM(ctx, '画面に触れて開く', VIEW_W / 2, 236, P.sumi, 'center', 11); ctx.restore();
  }
}
