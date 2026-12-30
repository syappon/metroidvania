// HUD（§8）: 鳥の子の短冊・朱の結び・金泥の糸のゲージ・色紙形の部屋名・詞書のボス名・巻物の HP 帯・刺繍文の布・取得の詞書
import { VIEW_H, VIEW_W } from '../constants';
import { AREAS } from '../rooms';
import { ITEMS } from '../items';
import type { Game } from '../game';
import { artCfg, Baked, P, bake, fontM, hashStr, put, rgba, rng, scaleOf, styleOf, sunago, textM, wrapM } from './core';
import { kotobaBand, kotobaToast, paperBand } from './ui';
import { drawItemArt, knot } from './props';
import { hudTouch, bossBarTouch } from '../mobile/layout';
import { BTNS, CORNERS, btnPos, cornerPos, stickHome } from '../mobile/controls';
import { toLogical, view } from '../mobile/screen';
import { getOpView } from './opening';
import { captionLayout, captionRect, drawCaption, drawNextCard, drawSkipHint, drawSkipTag, drawWaitMark, markRectAt, placeCard, skipTagRect, type CapLayout } from './caption';

const cache = new Map<string, Baked>();
function cached(key: string, w: number, h: number, s: number, draw: (x: CanvasRenderingContext2D) => void): Baked {
  const k = key + ':' + w + 'x' + h + '@' + s;
  let b = cache.get(k);
  if (!b) { b = bake(w, h, s); draw(b.x); cache.set(k, b); if (cache.size > 80) cache.delete(cache.keys().next().value as string); }
  return b;
}
const open = { loreAt: -1, lore: '' };
const loreCache = new Map<string, string[]>();
let probe: CanvasRenderingContext2D | null = null;
/** 刺繍文の行（文言ごとに 1 回だけ折り返しを計算） */
function loreLines(t: string): string[] {
  let l = loreCache.get(t);
  if (!l) { l = wrapM(probe ??= bake(1, 1, 1).x, t, VIEW_W - 80 - 32, 10); loreCache.set(t, l); }
  return l;
}

export function drawHudArt(ctx: CanvasRenderingContext2D, g: Game, time: number) {
  if (artCfg.bgOnly || artCfg.veilOnly) return; // AD 確認用の「背景だけ」「霞だけ」
  const st = g.st, s = scaleOf(ctx);
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // ---- 左上の短冊: 体力（朱の結び）と糸量（糸巻きから伸びる金泥の糸）
  const EK = 1.3;
  const hw = st.maxHp * 12 + 6, gw = st.maxEnergy * EK + 22;
  const pw = Math.ceil(Math.max(hw, gw) + 10), ph = 32;
  put(ctx, cached('tanzaku', pw, ph, s, (x) => paperBand(x, pw, ph, 0.85, 11)), 4, 4);
  for (let i = 0; i < st.maxHp; i++) knot(ctx, 14 + i * 12, 13, 1.0, P.shu, i >= st.hp);
  const op = getOpView();
  if (op?.objective) drawObjectiveArt(ctx, op.objective.text, op.objective.icon, op.objective.hi, hudTouch.on); // 目的の短冊（§11.7 A-9）: 体力の短冊の直後に
  // 糸巻き
  const gy = 27, gx0 = 21;
  ctx.fillStyle = P.sumi; ctx.fillRect(9.5, gy - 3, 4, 6);
  ctx.fillStyle = P.kindei; ctx.fillRect(8, gy - 4.2, 7, 1.4); ctx.fillRect(8, gy + 2.8, 7, 1.4);
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.strokeRect(8, gy - 4.2, 7, 1.4); ctx.strokeRect(8, gy + 2.8, 7, 1.4);
  const full = st.energy * EK, max = st.maxEnergy * EK;
  // 糸量（最終修正: playtest art-1 §5。細い糸では残量が読めない）: 太さ 5px の帯。空の部分は薄墨の淡い地＋墨の枠、
  // 糸のある部分は金泥（縫い直し 1 回分の 30 以上で金箔）に墨の枠。10 ごとに短い目盛り、30 ごとに結び目の目盛り
  const gh = 5, gt = gy - gh / 2;
  ctx.fillStyle = rgba(P.usuzumi, 0.32); ctx.fillRect(gx0, gt, max, gh); // 空の部分は薄墨（金の残量と明度で分ける）
  ctx.fillStyle = P.sumi; ctx.fillRect(13.5, gy - 1.3, gx0 - 13.5, 2.6); // 糸巻きから帯へ
  if (full > 0) { ctx.fillStyle = st.energy >= 30 ? P.kinpaku : P.kindei; ctx.fillRect(gx0, gt, full, gh); ctx.fillStyle = rgba('#ffffff', 0.45); ctx.fillRect(gx0, gt + 0.8, full, 1); }
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.9; ctx.strokeRect(gx0, gt, max, gh);
  if (full > 0 && full < max) { ctx.fillStyle = P.sumi; ctx.fillRect(gx0 + full - 0.5, gt - 1, 1.2, gh + 2); } // 残量の端
  ctx.fillStyle = rgba(P.sumi, 0.55);
  for (let k = 10; k < st.maxEnergy; k += 10) if (k % 30) ctx.fillRect(gx0 + k * EK - 0.3, gt + gh - 1.8, 0.6, 1.8);
  for (let k = 30; k <= st.maxEnergy; k += 30) {
    const tx = gx0 + k * EK, on = st.energy >= k;
    ctx.fillStyle = P.sumi; ctx.fillRect(tx - 0.5, gt - 1.5, 1, gh + 3);
    ctx.beginPath(); ctx.arc(tx, gt - 2, 1.6, 0, Math.PI * 2); ctx.fillStyle = on ? P.shu : P.torinoko; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke();
  }
  // ---- 右上: 色紙形の部屋名（角に金泥）
  const area = AREAS[g.room.def.area];
  const label = `${area.name}　${g.room.def.name ?? ''}`;
  ctx.font = fontM(10);
  const lw = Math.ceil(ctx.measureText(label).width) + 16, lh = 17, lx = VIEW_W - lw - 5 - hudTouch.roomShift, ly = 5; // タッチ時は 止・図 を避けて左へ（MOBILE §2.3）
  const darkA = styleOf(g.room.def.area).dark;
  put(ctx, cached('shikishi:' + (darkA ? 'kon:' : '') + label, lw, lh, s, (x) => {
    if (darkA) { // 暗いエリアは紺紙に金泥の字（§8）
      const R = rng(hashStr(label));
      x.globalAlpha = 0.92; x.fillStyle = '#182448'; x.fillRect(0.5, 0.5, lw - 1, lh - 1); x.globalAlpha = 1;
      sunago(x, R, 1, 1, Math.min(18, lw * 0.18), lh - 2, 8, 0.9); sunago(x, R, lw - Math.min(18, lw * 0.18) - 1, 1, Math.min(18, lw * 0.18), lh - 2, 8, 0.9);
      x.strokeStyle = P.sumi; x.lineWidth = 1; x.strokeRect(0.5, 0.5, lw - 1, lh - 1);
    } else paperBand(x, lw, lh, 0.9, hashStr(label), true);
    x.strokeStyle = P.kindei; x.lineWidth = 1.4;
    for (const [cx, cy, dx, dy] of [[1.5, 1.5, 1, 1], [lw - 1.5, 1.5, -1, 1], [1.5, lh - 1.5, 1, -1], [lw - 1.5, lh - 1.5, -1, -1]]) { x.beginPath(); x.moveTo(cx + dx * 5, cy); x.lineTo(cx, cy); x.lineTo(cx, cy + dy * 5); x.stroke(); }
    textM(x, label, lw / 2, 12, darkA ? P.kinpaku : P.sumi, 'center', 10);
  }), lx, ly);
  if (g.canDye()) { // 色の状態: 朱/藍の小さな色紙
    const c = st.color === 'r' ? P.shuBlock : P.aiBlock, cx = lx - 15;
    ctx.fillStyle = c; ctx.fillRect(cx, ly + 2, 12, 12); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.strokeRect(cx + 0.5, ly + 2.5, 11, 11);
    ctx.strokeStyle = st.color === 'r' ? P.kindei : P.gindei; ctx.lineWidth = 0.5; ctx.beginPath(); for (let k = 3; k < 24; k += 4) { ctx.moveTo(cx + Math.min(k, 12), ly + 2 + Math.max(0, k - 12)); ctx.lineTo(cx + Math.max(0, k - 12), ly + 2 + Math.min(k, 12)); } ctx.stroke();
  }
  // 戦いの間だけの力（仕立て場の染め台・風切りの塔の風）: 色紙の外に金泥の破線の枠＝借りものの印。風は「風」の字の色紙
  const dyeF = g.dyeFieldActive() && !st.has('A07'), windF = g.windFieldActive() && !st.has('A08');
  if (dyeF || windF) {
    const fx = lx - 15 - (g.canDye() && windF ? 16 : 0);
    ctx.save(); ctx.setLineDash([2, 1.5]); ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.75;
    if (dyeF) ctx.strokeRect(lx - 17, ly + 0.5, 16, 16);
    if (windF) {
      ctx.setLineDash([]); ctx.fillStyle = P.gofun; ctx.fillRect(fx, ly + 2, 12, 12); ctx.strokeStyle = P.sumi; ctx.lineWidth = 1; ctx.strokeRect(fx + 0.5, ly + 2.5, 11, 11);
      textM(ctx, '風', fx + 6, ly + 11.5, P.gunjo, 'center', 9);
      ctx.setLineDash([2, 1.5]); ctx.strokeStyle = P.kindei; ctx.lineWidth = 0.75; ctx.strokeRect(fx - 2, ly + 0.5, 16, 16);
    }
    ctx.restore();
  }
  // ---- ボス HP: 画面下の巻物の帯（両端に軸、朱の中身が左から減る）。名札は帯の左に同じ高さで並べ、床と予兆（床の上 ~32px）に掛けない
  //      帯は画面の最下段（論理 y 259〜269）に置き、全体を α0.88 で（床の土坡が透けて、床の上の予兆の線とは離れる）
  if (g.boss && g.bossActive && !g.boss.dead) {
    const b = g.boss;
    ctx.font = fontM(9); const nw = Math.ceil(ctx.measureText(b.name).width + 14);
    // タッチ時は画面上端中央へ（下中央は左右の操作部にかかる: MOBILE §3.2）。名札は帯の下に
    const T = hudTouch.on ? bossBarTouch(4 + pw, lx - (g.canDye() || g.windFieldActive() ? 19 : 0), nw) : null;
    const bw = T ? T.bw : 176, by = T ? T.by : VIEW_H - 11;
    const total = nw + 4 + bw + 16, bx = T ? T.bx : Math.round(VIEW_W / 2 - total / 2 + nw + 4 + 8);
    // ツムギかボスの足元が帯の高さまで下りたら（B8 の下段の穴など）帯を薄くして、足元と予兆を隠さない。床（論理 y≈240）に立つ時は濃いまま
    const x0 = bx - 12 - nw - 10, x1 = bx + bw + 18;
    const under = (bx0: number, by1: number, bw0: number) => by1 - g.cam.y > by - 8 && bx0 + bw0 - g.cam.x > x0 && bx0 - g.cam.x < x1;
    const near = !T && (under(g.player.b.x, g.player.b.y + g.player.b.h, g.player.b.w) || under(b.b.x, b.b.y + b.b.h, b.b.w));
    ctx.save(); ctx.globalAlpha = near ? 0.4 : 0.88;
    put(ctx, cached('bname2:' + b.name, nw, 12, s, (x) => { kotobaBand(x, nw, 12, 41, 0.95, false); textM(x, b.name, nw / 2, 9, P.sumi, 'center', 9); }), T ? T.nx : bx - 8 - 4 - nw, T ? T.ny : by - 3);
    put(ctx, cached('scroll2', bw + 16, 12, s, (x) => {
      paperBand(x, bw + 16, 12, 0.95, 31, false);
      x.fillStyle = P.sumi; x.fillRect(8, 2.5, bw, 7);
      for (const ax of [1, bw + 10]) { x.fillStyle = P.hiwada; x.fillRect(ax, 0, 5, 12); x.strokeStyle = P.sumi; x.lineWidth = 0.8; x.strokeRect(ax + 0.4, 0.4, 4.2, 11.2); x.fillStyle = P.kindei; x.fillRect(ax, 0, 5, 1.6); x.fillRect(ax, 10.4, 5, 1.6); }
    }), bx - 8, by - 2.5);
    const ratio = Math.max(0, b.hp) / b.maxHp;
    ctx.fillStyle = P.torinoko; ctx.fillRect(bx + 0.5, by + 0.5, bw - 1, 6);
    ctx.fillStyle = P.shu; ctx.fillRect(bx + 0.5 + (bw - 1) * (1 - ratio), by + 0.5, (bw - 1) * ratio, 6);
    ctx.strokeStyle = rgba(P.kindei, 0.9); ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = 10; k < bw; k += 10) { ctx.moveTo(bx + k, by + 1); ctx.lineTo(bx + k, by + 6); } ctx.stroke();
    ctx.restore();
  }
  // ---- 開幕のボス名: 詞書の帯（料紙＋金砂子、墨の大きな明朝）
  if (g.bossBannerT > 0 && g.boss) { // 出てから H（bossBannerHold）秒で薄れ始め 0.3 秒で消える（TEXT §3）
    const bt = g.bossBannerT, a = Math.min(1, bt / 0.3, 1 - (bt - g.bossBannerHold) / 0.3);
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    const t = `結び目 ― ${g.boss.name}`;
    put(ctx, cached('kotoba:' + t, 300, 40, s, (x) => {
      kotobaBand(x, 300, 40, hashStr(t), 0.95);
      textM(x, t, 150, 27, P.sumi, 'center', 18, true);
    }), VIEW_W / 2 - 150, 100);
    ctx.globalAlpha = 1;
  }
  // ---- アイテム取得: 詞書の帯（名称・説明、意匠を左に）
  const lr = g.lesson && g.mode !== 'map' ? lessonRect(g, op?.objective?.text) : null;
  if (g.banner) { // 手ほどきの短冊が出ていれば、その下へ（TEXT §4）
    const b = g.banner, bY = bannerY(g, lr);
    {
      const k = g.freezeT > 0 ? Math.min(1, (0.8 - g.freezeT) / 0.2 + 0.2) : Math.max(0, Math.min(1, 1 - (b.t - b.hold) / 0.3)); // 帯が開いて、H の後 0.3 秒で薄れる
      ctx.globalAlpha = k;
      put(ctx, cached('get:' + b.title + b.desc, 270, 54, s, (x) => {
        kotobaBand(x, 270, 54, hashStr(b.title), 0.95);
        x.strokeStyle = P.kindei; x.lineWidth = 0.8; x.beginPath(); x.moveTo(48, 31); x.lineTo(256, 31); x.stroke();
        textM(x, b.title, 152, 25, P.sumi, 'center', 15, true);
        textM(x, b.desc, 152, 45, P.usuzumi, 'center', 9);
      }), VIEW_W / 2 - 135, bY);
      const id = ITEMS.find((it) => it.name === b.title)?.id;
      if (id) drawItemArt(ctx, id, VIEW_W / 2 - 110, bY + 27, time, 1.25);
      if (b.wait) { // 三段・S10 の 1 枚目（TEXT §TX-2.1・§TX-2.3）: 印は帯の右下の内側、札は帯の外（下 3px、右寄せ）
        const L = bannerLayout(g, lr);
        drawWaitMark(ctx, VIEW_W / 2 + 135 - 10, bY + 54 - 2, b.wait.waitT);
        if (b.wait.next && L?.nextRect) drawNextCard(ctx, L.nextRect, b.wait.next);
      }
      ctx.globalAlpha = 1;
    }
    // 操作の案内（tutorial）は帯が消えた直後に手ほどきの短冊へ（TEXT §3.4）
  }
  if (g.toast) { // トースト（B6 の「風切りの塔…」のような長い文も画面の内に収める）。H の後 0.3 秒で薄れる。手ほどきの短冊と重なるなら右へ
    const tb = kotobaToast(s, 'toast', g.toast.text, 9, 200);
    let tx = Math.round(VIEW_W / 2 - tb.w / 2);
    if (lr && lr.y < 40 + tb.h && tx < lr.x + lr.w + 4) tx = Math.min(VIEW_W - 4 - tb.w, lr.x + lr.w + 4);
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, 1 - (g.toast.t - g.toast.hold) / 0.3));
    put(ctx, tb, tx, 40); ctx.restore();
  }
  if (lr && g.lesson) drawLesson(ctx, g, lr, s);
  // ---- 刺繍文: 生成り絹の布切れ（端がほつれた）、糸色の文字＋縫い目の破線。布が下りてくる
  if (g.mode === 'lore' && g.loreText) {
    if (open.lore !== g.loreText || open.loreAt < 0 || time < open.loreAt) { open.lore = g.loreText; open.loreAt = time; }
    const k = Math.min(1, (time - open.loreAt) / 0.22), e = 1 - (1 - k) * (1 - k);
    const W = VIEW_W - 80;
    const lines = loreLines(g.loreText), H = Math.max(64, 26 + lines.length * 14);
    const panel = cached('lore:' + g.loreText, W, H + 6, s, (x) => {
      const R = rng(hashStr(g.loreText!));
      x.fillStyle = P.kinu; x.beginPath(); x.moveTo(0, 0); x.lineTo(W, 0);
      for (let yy = 0; yy <= H; yy += 4) x.lineTo(W - R() * 1.5, yy);
      for (let xx = W; xx >= 0; xx -= 3) x.lineTo(xx, H + R() * 2);
      for (let yy = H; yy >= 0; yy -= 4) x.lineTo(R() * 1.5, yy);
      x.closePath(); x.fill();
      x.strokeStyle = P.sumi; x.lineWidth = 0.8; x.stroke();
      // 絹目
      x.strokeStyle = rgba('#000000', 0.04); x.lineWidth = 0.3;
      for (let i = 0; i < W; i += 1.5) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
      // ほつれ糸（下端）
      x.strokeStyle = rgba(P.usuzumi, 0.8); x.lineWidth = 0.4;
      for (let i = 0; i < 14; i++) { const px = 8 + R() * (W - 16); x.beginPath(); x.moveTo(px, H); x.quadraticCurveTo(px + (R() - 0.5) * 4, H + 3, px + (R() - 0.5) * 6, H + 5); x.stroke(); }
      // 上端の掛け竿
      x.fillStyle = P.hiwada; x.fillRect(-0, 0, W, 3); x.strokeStyle = P.sumi; x.lineWidth = 0.6; x.strokeRect(0.3, 0.3, W - 0.6, 2.6);
      textM(x, '― 刺繍文 ―', W / 2, 14, P.taisha, 'center', 8);
      // 本文（藍の糸）と各行の縫い目
      lines.forEach((ln, i) => {
        const yy = 32 + i * 14;
        textM(x, ln, 16, yy, P.ai, 'left', 10);
        x.strokeStyle = rgba(P.shu, 0.7); x.lineWidth = 0.6; x.setLineDash([2.2, 1.6]);
        x.beginPath(); x.moveTo(16, yy + 3.5); x.lineTo(16 + x.measureText(ln).width, yy + 3.5); x.stroke(); x.setLineDash([]);
      });
    });
    // 布は画面の下端から 4px 上で止める（行が多い時は上へ伸ばす）
    // 開き方（最終修正: playtest art-1 §7-1）: 布は定位置のまま、上の掛け竿から下へ巻きほどく（見えるのは上端から e の割合まで）。
    // 文字は布の中にしか出ない（以前は布ごと上から滑らせて上端で切ったので、開き始めに文字だけが布の外に見えた）
    const top = Math.min(178, VIEW_H - 4 - (H + 6));
    const vis = Math.max(4, (H + 6) * e);
    ctx.save(); ctx.beginPath(); ctx.rect(0, top, VIEW_W, vis); ctx.clip();
    put(ctx, panel, 40, top);
    ctx.restore();
    if (e < 1) { // 巻いた布の軸（下端）
      ctx.fillStyle = P.kinu; ctx.fillRect(40, top + vis - 2, W, 4);
      ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.8; ctx.strokeRect(40, top + vis - 2, W, 4);
    }
  } else open.loreAt = -1;
  // ---- 調べられるもの: 金泥の小さな矢じり（丸めた「へ」の字）
  if (g.mode === 'play') {
    const p = g.player;
    for (const e of g.ents) {
      if (e.kind !== 'save' && e.kind !== 'warp' && e.kind !== 'lore') continue;
      if (Math.abs(p.cx - (e.x + 8)) < 20 && Math.abs(p.feet - (e.y + 16)) < 20) {
        const sx = e.x + 8 - g.cam.x, sy = e.y - 16 - g.cam.y + Math.sin(time * 5);
        ctx.beginPath(); ctx.moveTo(sx - 3.5, sy + 2); ctx.lineTo(sx, sy - 2); ctx.lineTo(sx + 3.5, sy + 2);
        ctx.strokeStyle = P.sumi; ctx.lineWidth = 2.6; ctx.stroke(); ctx.strokeStyle = P.kinpaku; ctx.lineWidth = 1.3; ctx.stroke();
      }
    }
  }
  // ---- 導入演出（§11.7）: 詞書の帯・飛ばすの札・案内は HUD の後（演出が無ければ何も描かない）
  if (op && (op.captions?.length || op.skipTag || op.skipHint)) {
    const avoid = [...hudAvoid(pw, ph, lx, lw, lh, ly, op.objective?.text), ...touchRects(g)];
    if (lr) avoid.push(lr);
    if (op.skipTag) { const r = skipTagRect(0, 0); const sx = VIEW_W - r.w - 6 - hudTouch.roomShift, sy = ly + lh + 4; drawSkipTag(ctx, sx, sy); avoid.push({ x: sx, y: sy, w: r.w, h: r.h }); }
    for (const c of op.captions ?? []) { drawCaption(ctx, c, time, avoid); stackCaption(c, avoid); }
    if (op.skipHint && op.skipHint > 0) drawSkipHint(ctx, op.skipHint, op.skipText);
  }
  ctx.restore();
}
/** 取得帯の上端（ツムギと重ならない側。手ほどきの短冊が出ていればその下） */
function bannerY(g: Game, lr: { y: number; h: number } | null): number { const b = g.banner!; return b.low ? 150 : lr ? Math.max(70, lr.y + lr.h + 4) : 70; }
/** 取得帯の配置（テスト用にも: TEXT §TX-2.3）。帯 270×54、字は名（15px）と説明（9px）の外接矩形 */
export function bannerLayout(g: Game, lr0?: { x: number; y: number; w: number; h: number } | null): CapLayout | null {
  const b = g.banner; if (!b) return null;
  const op = getOpView(), lr = lr0 !== undefined ? lr0 : g.lesson && g.mode !== 'map' ? lessonRect(g, op?.objective?.text) : null;
  const y = bannerY(g, lr), rect = { x: VIEW_W / 2 - 135, y, w: 270, h: 54 };
  const x = probe ??= bake(1, 1, 1).x;
  const box = (t: string, cx: number, by: number, size: number, bold: boolean) => { x.font = fontM(size, bold); const m = x.measureText(t), w = m.width; return { x: cx - w / 2 - 0.5, y: by - (m.actualBoundingBoxAscent || size * 0.88) - 0.5, w: w + 1, h: (m.actualBoundingBoxAscent || size * 0.88) + (m.actualBoundingBoxDescent || size * 0.12) + 1 }; };
  const t1 = box(b.title, rect.x + 152, y + 25, 15, true), t2 = box(b.desc, rect.x + 152, y + 45, 9, false);
  const textRect = { x: Math.min(t1.x, t2.x), y: t1.y, w: Math.max(t1.x + t1.w, t2.x + t2.w) - Math.min(t1.x, t2.x), h: t2.y + t2.h - t1.y };
  const avoid = [...hudRects(g), ...touchRects(g)];
  return { rect, textRect, box: rect, markRect: b.wait ? markRectAt(rect.x + rect.w, rect.y + rect.h) : null, nextRect: b.wait?.next ? placeCard(b.wait.next, rect, avoid) : null };
}
/** 2 本目以降の帯は前の帯の下へ（語り＋声が同時に出るとき）: 語り・声の帯の段を全幅で避ける */
function stackCaption(c: { kind: string; lines: string[] }, avoid: { x: number; y: number; w: number; h: number }[]) {
  if (c.kind === 'say' || !c.lines.length) return;
  const r = captionRect(c as Parameters<typeof captionRect>[0], avoid); avoid.push({ x: 0, y: r.y, w: VIEW_W, h: r.h });
}
/** 実際に描く帯の矩形（実装者・AD のテスト用。drawHudArt と同じ順に避ける） */
export function captionRects(g: Game): { kind: string; x: number; y: number; w: number; h: number }[] {
  const op = getOpView(); if (!op?.captions?.length) return [];
  const avoid: { x: number; y: number; w: number; h: number; btn?: true }[] = [...hudRects(g), ...touchRects(g)];
  if (op.skipTag) { const r = skipTagRect(0, 0), lh = 17, ly = 5; avoid.push({ x: VIEW_W - r.w - 6 - hudTouch.roomShift, y: ly + lh + 4, w: r.w, h: r.h }); }
  return op.captions.map((c) => { const r = { kind: c.kind, ...captionRect(c, avoid) }; stackCaption(c, avoid); return r; });
}
/** 帯ごとの配置（rect・textRect・markRect・nextRect。drawHudArt と同じ順に避ける: TEXT §TX-2.3 のテスト用） */
export function captionLayouts(g: Game, op0?: ReturnType<typeof getOpView>): (CapLayout & { kind: string })[] {
  const op = op0 ?? getOpView(); if (!op?.captions?.length) return [];
  const avoid: { x: number; y: number; w: number; h: number; btn?: true }[] = [...hudRects(g), ...touchRects(g)];
  if (op.skipTag) { const r = skipTagRect(0, 0), lh = 17, ly = 5; avoid.push({ x: VIEW_W - r.w - 6 - hudTouch.roomShift, y: ly + lh + 4, w: r.w, h: r.h }); }
  return op.captions.map((c) => { const r = { kind: c.kind, ...captionLayout(c, avoid) }; stackCaption(c, avoid); return r; });
}
/** 話しかけた吹き出しの画面の矩形（タッチの送りの当たり: TEXT §5.1） */
export function talkRect(g: Game, v: Parameters<typeof captionRect>[0]) { return captionRect(v, [...hudRects(g), ...touchRects(g)]); }
/** タッチの操作部（見えているボタン・止・図・スティックの定位置）の論理 px の矩形。帯はこれを避ける（btn: 台詞の帯は横へ逃げる） */
export function touchRects(g: Game): { x: number; y: number; w: number; h: number; btn: true }[] {
  if (!hudTouch.on) return [];
  const o: { x: number; y: number; w: number; h: number; btn: true }[] = [];
  const add = (cx: number, cy: number, r: number) => { const [x, y] = toLogical(cx, cy), rr = r / view.css; o.push({ x: x - rr, y: y - rr, w: rr * 2, h: rr * 2, btn: true }); };
  for (const b of BTNS) if (b.show(g)) { const p = btnPos(b); add(p.x, p.y, p.hit); }
  for (const c of CORNERS) { const p = cornerPos(c, g); add(p.x, p.y, p.hit); }
  const st = stickHome(); add(st.x, st.y, st.R);
  return o;
}
/** 詞書が避ける HUD の矩形（左上の短冊・目的の短冊・右上の色紙形） */
function hudAvoid(pw: number, ph: number, lx: number, lw: number, lh: number, ly: number, obj?: string) {
  const r = [{ x: 4, y: 4, w: pw, h: ph }, { x: lx - 18, y: ly, w: lw + 18, h: lh }];
  if (obj) r.push(objectiveRect(obj, hudTouch.on));
  return r;
}
/** HUD の矩形（実装者のテスト用: captionRect に渡す avoid）。g の体力・糸量と部屋名で決まる */
export function hudRects(g: Game): { x: number; y: number; w: number; h: number }[] {
  const st = g.st, pw = Math.ceil(Math.max(st.maxHp * 12 + 6, st.maxEnergy * 1.3 + 22) + 10);
  const area = AREAS[g.room.def.area], label = `${area.name}　${g.room.def.name ?? ''}`;
  const x = probe ??= bake(1, 1, 1).x; x.font = fontM(10);
  const lw = Math.ceil(x.measureText(label).width) + 16, lx = VIEW_W - lw - 5 - hudTouch.roomShift;
  const op = getOpView();
  const r = hudAvoid(pw, 32, lx, lw, 17, 5, op?.objective?.text);
  if (g.lesson) r.push(lessonRect(g, op?.objective?.text));
  return r;
}

// ---------------------------------------------------------------- 手ほどきの短冊（TEXT §4）
const LESSON_W = 180;
const lessonLineCache = new Map<string, string[]>();
function lessonLines(t: string): string[] {
  let l = lessonLineCache.get(t);
  if (!l) { l = wrapM(probe ??= bake(1, 1, 1).x, t, LESSON_W - 14, 9).slice(0, 2); lessonLineCache.set(t, l); if (lessonLineCache.size > 40) lessonLineCache.delete(lessonLineCache.keys().next().value as string); }
  return l;
}
/** 目的の短冊のすぐ下（3px）、左揃え。2 行まで・明朝 9px。目的が無ければ目的の位置 */
export function lessonRect(g: Game, obj?: string): { x: number; y: number; w: number; h: number } {
  const t = g.lesson?.text ?? '', lines = lessonLines(t), x = probe ??= bake(1, 1, 1).x; x.font = fontM(9);
  const w = Math.min(LESSON_W, Math.ceil(Math.max(...lines.map((l) => x.measureText(l).width), 0)) + 14);
  const y = obj ? objectiveRect(obj, hudTouch.on).y + 14 + 3 : 39;
  return { x: 4, y, w, h: 5 + lines.length * 12 };
}
function drawLesson(ctx: CanvasRenderingContext2D, g: Game, r: { x: number; y: number; w: number; h: number }, s: number) {
  const l = g.lesson!, lines = lessonLines(l.text);
  const b = cached('lesson:' + l.text, r.w, r.h, s, (x) => {
    paperBand(x, r.w, r.h, 0.88, hashStr(l.text), true);
    x.fillStyle = P.shu; x.fillRect(3, 3, 1.4, r.h - 6); // 左の朱の小さな縦線（手ほどきの印）
    lines.forEach((ln, i) => textM(x, ln, 8, 11.5 + i * 12, P.sumi, 'left', 9));
  });
  ctx.save();
  const k = Math.min(1, l.t / 0.25);
  ctx.globalAlpha = l.done > 0 ? 1 - Math.max(0, (l.done - 0.25) / 0.15) : k;
  put(ctx, b, r.x, r.y);
  if (l.done > 0) { ctx.strokeStyle = P.kindei; ctx.lineWidth = 1.3; ctx.strokeRect(r.x + 0.65, r.y + 0.65, r.w - 1.3, r.h - 1.3); } // できた: 金の縁で 0.4 秒光る
  ctx.restore();
}

// ---------------------------------------------------------------- 目的の短冊（§11.7 A-9）
export type ObjectiveIcon = 'chase' | 'knot' | 'gate';
/** HUD の左上の短冊の下 3px（y=39）、左端は短冊と揃える。高さ 14、幅＝文字幅＋22。タッチでも左上の短冊の位置は同じ（hudTouch は右上だけをずらす） */
export function objectiveRect(text: string, touch: boolean): { x: number; y: number; w: number; h: number } {
  const x = probe ??= bake(1, 1, 1).x; x.font = fontM(9);
  void touch;
  return { x: 4, y: 39, w: Math.ceil(x.measureText(text).width) + 22, h: 14 };
}
/** 目的の短冊。hi は強調の残り 0..1（更新時 3 秒）: 枠を金泥 1.3px に替え α1.0、0.6 秒周期で枠の金泥が α0.6↔1.0。その後 α0.6 で常時 */
export function drawObjectiveArt(ctx: CanvasRenderingContext2D, text: string, icon: ObjectiveIcon, hi: number, touch: boolean) {
  const r = objectiveRect(text, touch), s = scaleOf(ctx);
  const b = cached('obj:' + icon + ':' + text, r.w, r.h, s, (x) => {
    paperBand(x, r.w, r.h, 0.85, hashStr(text), true);
    textM(x, text, 16, 10.2, P.sumi, 'left', 9);
    objIcon(x, icon, 8, 7);
  });
  ctx.save();
  ctx.globalAlpha = hi > 0 ? 1 : 0.6;
  put(ctx, b, r.x, r.y);
  if (hi > 0) {
    const t = (1 - Math.min(1, hi)) * 3, a = 0.8 + 0.2 * Math.cos(t * Math.PI * 2 / 0.6);
    ctx.globalAlpha = a; ctx.strokeStyle = P.kindei; ctx.lineWidth = 1.3; ctx.strokeRect(r.x + 0.65, r.y + 0.65, r.w - 1.3, r.h - 1.3);
  }
  ctx.restore();
}
/** 目的の印（8px）: 追え＝糸巻きから墨の糸が右上へ／結び目＝金泥の 8 輪の小結び（朱にしない）／芯の門＝紅の小さな渦 */
export function objIcon(x: CanvasRenderingContext2D, icon: ObjectiveIcon, cx: number, cy: number) {
  x.save(); x.lineCap = 'round'; x.lineJoin = 'round';
  if (icon === 'chase') {
    x.fillStyle = P.sumi; x.fillRect(cx - 2.6, cy - 1.2, 3, 3.4);
    x.fillStyle = P.kindei; x.fillRect(cx - 3.4, cy - 2.2, 4.6, 1); x.fillRect(cx - 3.4, cy + 2.2, 4.6, 1);
    x.strokeStyle = P.sumi; x.lineWidth = 0.6; x.beginPath(); x.moveTo(cx, cy); x.quadraticCurveTo(cx + 2, cy - 0.5, cx + 3.8, cy - 3.6); x.stroke();
  } else if (icon === 'knot') {
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; x.beginPath(); x.ellipse(cx + Math.cos(a) * 2.2, cy + Math.sin(a) * 2.2 - 0.4, 1.3, 0.9, a, 0, Math.PI * 2); x.fillStyle = P.kindei; x.fill(); x.strokeStyle = P.sumi; x.lineWidth = 0.35; x.stroke(); }
    x.beginPath(); x.arc(cx, cy - 0.4, 0.9, 0, Math.PI * 2); x.fillStyle = P.kindei; x.fill(); x.strokeStyle = P.sumi; x.lineWidth = 0.4; x.stroke();
  } else {
    x.strokeStyle = P.beni; x.lineWidth = 0.6; x.beginPath();
    for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * 2.5 * Math.PI * 2, rr = 0.6 + 3 * t; i ? x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    x.stroke(); x.fillStyle = P.beni; x.beginPath(); x.arc(cx, cy, 0.8, 0, Math.PI * 2); x.fill();
  }
  x.restore();
}
