// MOBILE §3 操作レイヤーの見た目。ゲームのキャンバスとは別の、画面全体を覆う透明なキャンバスに端末の解像度で描く。
// 状態が変わったときだけ描き直す（署名を比べる）。shadowBlur・filter・getImageData は使わない
import type { Game } from '../game';
import { P, MINCHO, rng, hashStr, rgba } from '../art/core';
import { knot } from '../art/props';
import { view } from './screen';
import { touchCfg } from './settings';
import { BTNS, CORNERS, Controls, btnPos, cornerPos, stickHome, uiScale, BtnDef } from './controls';

/** 筆線の輪（太さが一周で揺れる閉じた円）。w0..w1 の幅、seed で揺れの位相 */
export function brushRing(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, w0: number, w1: number, seed: number, color: string) {
  const n = 48, ph = (seed % 628) / 100;
  x.beginPath();
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, w = w0 + (w1 - w0) * (0.5 + 0.5 * Math.sin(a * 2 + ph)); const rr = r + w / 2; i ? x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  for (let i = n; i >= 0; i--) { const a = i / n * Math.PI * 2, w = w0 + (w1 - w0) * (0.5 + 0.5 * Math.sin(a * 2 + ph)); const rr = r - w / 2; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  x.closePath(); x.fillStyle = color; x.fill();
}
function arc(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, k: number, color: string, w: number) {
  if (k <= 0) return;
  x.beginPath(); x.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, k));
  x.strokeStyle = P.sumi; x.lineWidth = w + 2; x.lineCap = 'round'; x.stroke();
  x.strokeStyle = color; x.lineWidth = w; x.stroke();
}
function glyph(x: CanvasRenderingContext2D, ch: string, cx: number, cy: number, size: number, color: string) {
  x.font = `${Math.round(size)}px ${MINCHO}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = color; x.fillText(ch, cx, cy + size * 0.04);
}
/** 能力ボタン 1 個（§3.3）: 鳥の子の円＋墨の筆線＋金砂子＋墨の明朝 1 字 */
export function drawButton(x: CanvasRenderingContext2D, o: { cx: number; cy: number; r: number; ch: string; pressed: boolean; dim: boolean; main?: boolean; face?: string | null; dotted?: boolean; seed: number }) {
  const s = uiScale();
  x.save(); x.translate(o.cx, o.cy);
  if (o.pressed) x.scale(0.92, 0.92);
  if (o.dotted) { // 配置の編集で未取得のボタン: 点線の輪郭だけ
    x.setLineDash([4, 4]); x.beginPath(); x.arc(0, 0, o.r, 0, Math.PI * 2); x.strokeStyle = P.gofun; x.lineWidth = 1.5; x.stroke(); x.setLineDash([]);
    glyph(x, o.ch, 0, 0, o.r * 0.95, rgba(P.gofun, 0.7)); x.restore(); return;
  }
  x.beginPath(); x.arc(0, 0, o.r, 0, Math.PI * 2); x.fillStyle = o.pressed ? P.sumi : P.torinoko; x.fill();
  if (o.face) { // 染: 面を現在の色の小さな色紙形に
    const q = o.r * 0.62; x.fillStyle = o.face; x.fillRect(-q, -q, q * 2, q * 2);
    x.strokeStyle = P.sumi; x.lineWidth = 1.2; x.strokeRect(-q, -q, q * 2, q * 2);
  }
  const R = rng(o.seed); // 金砂子（ボタンごとに固定）
  const nDots = 3 + Math.floor(R() * 3);
  for (let i = 0; i < nDots; i++) { const a = R() * Math.PI * 2, d = o.r * (0.45 + R() * 0.4); x.fillStyle = P.kinpaku; x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d, (0.9 + R() * 0.8) * s, 0, Math.PI * 2); x.fill(); }
  brushRing(x, 0, 0, o.r, 1.5 * s, 2.5 * s, o.seed, o.pressed ? P.gofun : P.sumi);
  if (o.main) { x.beginPath(); x.arc(0, 0, o.r + 5 * s, 0, Math.PI * 2); x.strokeStyle = P.usuzumi; x.lineWidth = 1; x.stroke(); }
  const col = o.pressed ? P.gofun : o.dim ? P.usuzumi : P.sumi;
  glyph(x, o.ch, 0, 0, o.r * 0.95, o.face ? P.gofun : col);
  x.restore();
}
/** 右上の 止・図: 色紙形（角に金泥）に墨字 */
export function drawCorner(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, ch: string, pressed: boolean) {
  x.save(); x.translate(cx, cy); if (pressed) x.scale(0.92, 0.92);
  const q = r;
  x.fillStyle = pressed ? P.sumi : P.torinoko; x.fillRect(-q, -q, q * 2, q * 2);
  x.strokeStyle = pressed ? P.gofun : P.sumi; x.lineWidth = 1.5; x.strokeRect(-q, -q, q * 2, q * 2);
  x.strokeStyle = P.kindei; x.lineWidth = 2;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.beginPath(); x.moveTo(sx * q, sy * (q - 6)); x.lineTo(sx * q, sy * q); x.lineTo(sx * (q - 6), sy * q); x.stroke(); }
  glyph(x, ch, 0, 0, r * 1.1, pressed ? P.gofun : P.sumi);
  x.restore();
}
/** 鳥の子の小札（手ほどき・↑ 調べる） */
export function tag(x: CanvasRenderingContext2D, t: string, cx: number, cy: number, size: number) {
  x.font = `${Math.round(size)}px ${MINCHO}`;
  const w = x.measureText(t).width + size * 1.2, h = size * 1.7;
  x.fillStyle = rgba(P.torinoko, 0.92); x.fillRect(cx - w / 2, cy - h / 2, w, h);
  x.strokeStyle = P.sumi; x.lineWidth = 1; x.strokeRect(cx - w / 2 + 0.5, cy - h / 2 + 0.5, w - 1, h - 1);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = P.sumi; x.fillText(t, cx, cy + size * 0.05);
}

export class Overlay {
  cv: HTMLCanvasElement; x: CanvasRenderingContext2D;
  private sig = '';
  /** 追加の描き物（地図の × や渡る・横にしてください等）。署名と描画の組 */
  extras: { sig: () => string; draw: (x: CanvasRenderingContext2D) => void }[] = [];
  /** 操作部（スティック・ボタン）を描くか */
  showControls: () => boolean = () => true;
  constructor(private g: Game, private c: Controls) {
    this.cv = document.createElement('canvas');
    this.cv.id = 'touch';
    this.cv.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:2;touch-action:none';
    document.body.appendChild(this.cv);
    this.x = this.cv.getContext('2d')!;
  }
  resize() {
    const d = view.dpr, w = Math.round(view.W * d), h = Math.round(view.H * d);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.cv.style.width = `${view.W}px`; this.cv.style.height = `${view.H}px`;
    this.sig = '';
  }
  private nearInteract(): boolean {
    const g = this.g; if (g.mode !== 'play' || !g.room) return false;
    const p = g.player;
    return g.ents.some((e) => (e.kind === 'save' || e.kind === 'warp' || e.kind === 'lore') && Math.abs(p.cx - (e.x + 8)) < 20 && Math.abs(p.feet - (e.y + 16)) < 20);
  }
  /** 毎フレーム呼ぶ。署名が変わったときだけ描き直す */
  draw(time: number) {
    const g = this.g, c = this.c, q = (v: number, k = 50) => Math.round(v * k);
    const ctl = this.showControls() && c.fade > 0;
    let sig = `${view.W}x${view.H}@${view.dpr}|${ctl ? 1 : 0}|`;
    if (ctl) {
      const ch = c.charges(), st = c.stick, p = g.player;
      const vis = BTNS.filter((b) => b.show(g)).map((b) => b.id).join(',');
      const anim = [...c.appearAt.values()].some((t0) => time - t0 < 3.6);
      sig += [q(c.fade, 20), vis, [...c.held.keys()].sort().join(','), st.active ? `${q(st.cx, 1)},${q(st.cy, 1)},${q(st.fx, 1)},${q(st.fy, 1)}` : '-',
        q(ch.throwK), q(ch.healK), q(ch.skyK), ch.skyK >= 1 ? Math.floor(time * 8) % 2 : 0, p.dashCd > 0 ? 1 : 0, g.st.energy >= 30 ? 1 : 0, g.st.color,
        this.nearInteract() ? 1 : 0, c.tutorialActive() ? `${c.tut.walk}${c.tut.jump}${c.tut.attack}` : '', anim ? q(time, 30) : 0,
        touchCfg.opacity, touchCfg.size, touchCfg.mirror, touchCfg.stick, JSON.stringify(touchCfg.layout), g.st.maxHp, g.st.maxEnergy].join('|');
    }
    for (const e of this.extras) sig += '|' + e.sig();
    if (sig === this.sig && !c.dirty) return;
    this.sig = sig; c.dirty = false;
    const x = this.x, d = view.dpr;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.cv.width, this.cv.height);
    x.setTransform(d, 0, 0, d, 0, 0);
    if (ctl) this.drawControls(x, time);
    for (const e of this.extras) e.draw(x);
  }
  private drawControls(x: CanvasRenderingContext2D, time: number) {
    const g = this.g, c = this.c, s = uiScale(), A = touchCfg.opacity * c.fade, ch = c.charges();
    // スティック: 定位置（触れていない時は α0.25）または触れている位置
    const h = stickHome(), st = c.stick;
    const scx = st.active ? st.cx : h.x, scy = st.active ? st.cy : h.y;
    x.globalAlpha = (st.active ? 0.75 : 0.25 / 0.4 * touchCfg.opacity) * c.fade;
    x.beginPath(); x.arc(scx, scy, h.R * 0.82, 0, Math.PI * 2); x.strokeStyle = rgba(P.gofun, 0.5); x.lineWidth = h.R * 0.22; x.stroke(); // 霞の淡い帯
    brushRing(x, scx, scy, h.R, 1.5 * s, 2.5 * s, 17, P.usuzumi);
    if (ch.skyK > 0) { // 天上糸の溜め: 朱の弧が 0.6 秒で一周 → 満ちたら外枠が金泥に光る
      x.globalAlpha = Math.max(0.75, A) ; arc(x, scx, scy, h.R, ch.skyK, P.shu, 4 * s);
      if (ch.skyK >= 1 && Math.floor(time * 8) % 2 === 0) brushRing(x, scx, scy, h.R + 4 * s, 2 * s, 3 * s, 5, P.kinpaku);
      x.globalAlpha = (st.active ? 0.75 : 0.25) * c.fade;
    }
    const kx = st.active ? st.fx : h.x, ky = st.active ? st.fy : h.y;
    x.save(); x.translate(kx, ky);
    x.beginPath(); x.arc(0, 0, h.knob, 0, Math.PI * 2); x.fillStyle = rgba(P.torinoko, 0.6); x.fill(); x.strokeStyle = P.sumi; x.lineWidth = 1.2; x.stroke();
    knot(x, 0, 0, h.knob / 6.2, P.shu, false); // 朱の結び（HUD の体力の花結びを大きく）
    x.restore();
    // 能力ボタン
    for (const b of BTNS) {
      if (!b.show(g)) continue;
      const p = btnPos(b), pressed = c.held.has(b.id);
      x.globalAlpha = pressed ? 0.75 * c.fade : A;
      drawButton(x, { cx: p.x, cy: p.y, r: p.r, ch: b.ch, pressed, dim: this.dim(b), main: b.id === 'jump', face: b.id === 'dye' ? (g.st.color === 'r' ? P.shu : '#3a5ae0') : null, seed: hashStr(b.id) });
      x.globalAlpha = Math.max(A, 0.75 * c.fade);
      if (b.id === 'attack') arc(x, p.x, p.y, p.r + 3 * s, ch.throwK, P.kinpaku, 3 * s);
      if (b.id === 'heal') arc(x, p.x, p.y, p.r + 3 * s, ch.healK, P.gofun, 3 * s);
      // 取得時の演出（§2.4）: 0.6 秒の朱の糸の結び → 3 秒間 金泥の縁がゆっくり明滅
      const t0 = c.appearAt.get(b.id);
      if (t0 !== undefined && time - t0 < 3.6) {
        const k = time - t0;
        x.globalAlpha = c.fade;
        if (k < 0.6) { arc(x, p.x, p.y, p.r + 4 * s, k / 0.6, P.shu, 2.5 * s); knot(x, p.x, p.y - p.r - 4 * s, 1.6 * s, P.shu, false); }
        else { x.globalAlpha = c.fade * (0.5 + 0.5 * Math.sin((k - 0.6) * Math.PI * 2 / 1.2)); brushRing(x, p.x, p.y, p.r + 3 * s, 2 * s, 3 * s, 9, P.kinpaku); }
      }
    }
    // 右上の 止・図
    for (const k of CORNERS) {
      const p = cornerPos(k, g);
      x.globalAlpha = c.held.has(k.id) ? 0.75 * c.fade : Math.max(A, 0.5 * c.fade);
      drawCorner(x, p.x, p.y, p.r, k.ch, c.held.has(k.id));
    }
    x.globalAlpha = c.fade;
    // ↑ 調べる（表示のみ）
    if (this.nearInteract()) tag(x, '↑ 調べる', h.x, h.y - h.R - 18 * s, 12 * s);
    // 初回の手ほどき（§2.9）
    if (c.tutorialActive()) {
      if (!c.tut.walk) tag(x, '左で歩く', h.x, h.y - h.R - (this.nearInteract() ? 44 : 18) * s, 12 * s);
      const pj = btnPos(BTNS[0]), pa = btnPos(BTNS[1]);
      if (!c.tut.jump) tag(x, '跳ぶ', pj.x, pj.y - pj.r - 16 * s, 12 * s);
      if (!c.tut.attack) tag(x, '斬る', pa.x, pa.y - pa.r - 16 * s, 12 * s);
    }
    x.globalAlpha = 1;
  }
  /** 使えない瞬間は字を薄墨に（押すことはできる） */
  private dim(b: BtnDef): boolean {
    const g = this.g, p = g.player;
    if (b.id === 'dash') return p.dashCd > 0 || p.dashT > 0;
    if (b.id === 'heal') return g.st.energy < 30;
    return false;
  }
}
