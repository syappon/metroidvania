// HUD（§8）: 鳥の子の短冊・朱の結び・金泥の糸のゲージ・色紙形の部屋名・詞書のボス名・巻物の HP 帯・刺繍文の布・取得の詞書
import { VIEW_H, VIEW_W } from '../constants';
import { AREAS } from '../rooms';
import { ITEMS } from '../items';
import type { Game } from '../game';
import { artCfg, Baked, MINCHO, P, bake, hashStr, put, rgba, rng, scaleOf, styleOf, sunago, textM } from './core';
import { drawItemArt, knot } from './props';

const cache = new Map<string, Baked>();
function cached(key: string, w: number, h: number, s: number, draw: (x: CanvasRenderingContext2D) => void): Baked {
  const k = key + ':' + w + 'x' + h + '@' + s;
  let b = cache.get(k);
  if (!b) { b = bake(w, h, s); draw(b.x); cache.set(k, b); if (cache.size > 80) cache.delete(cache.keys().next().value as string); }
  return b;
}
/** 料紙の帯（鳥の子 α、墨の枠、両端に金砂子） */
function paperBand(x: CanvasRenderingContext2D, w: number, h: number, alpha: number, seed: number, frame = true) {
  const R = rng(seed);
  x.globalAlpha = alpha; x.fillStyle = P.torinoko; x.fillRect(0.5, 0.5, w - 1, h - 1); x.globalAlpha = 1;
  // 繊維
  x.lineWidth = 0.4;
  for (let i = 0; i < w * h / 60; i++) { const px = R() * w, py = R() * h; x.strokeStyle = rgba(R() < 0.5 ? '#ffffff' : '#7a6440', 0.12); x.beginPath(); x.moveTo(px, py); x.lineTo(px + 2 + R() * 4, py + (R() - 0.5) * 2); x.stroke(); }
  const ew = Math.min(18, w * 0.18);
  sunago(x, R, 1, 1, ew, h - 2, 6, 0.95); sunago(x, R, w - ew - 1, 1, ew, h - 2, 6, 0.95);
  if (frame) { x.strokeStyle = P.sumi; x.lineWidth = 1; x.strokeRect(0.5, 0.5, w - 1, h - 1); }
}

const open = { loreAt: -1, lore: '' };

export function drawHudArt(ctx: CanvasRenderingContext2D, g: Game, time: number) {
  if (artCfg.bgOnly) return; // AD 確認用の「背景だけ」
  const st = g.st, s = scaleOf(ctx);
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // ---- 左上の短冊: 体力（朱の結び）と糸量（糸巻きから伸びる金泥の糸）
  const EK = 1.3;
  const hw = st.maxHp * 12 + 6, gw = st.maxEnergy * EK + 22;
  const pw = Math.ceil(Math.max(hw, gw) + 10), ph = 32;
  put(ctx, cached('tanzaku', pw, ph, s, (x) => paperBand(x, pw, ph, 0.85, 11)), 4, 4);
  for (let i = 0; i < st.maxHp; i++) knot(ctx, 14 + i * 12, 13, 1.0, P.shu, i >= st.hp);
  // 糸巻き
  const gy = 27, gx0 = 21;
  ctx.fillStyle = P.sumi; ctx.fillRect(9.5, gy - 3, 4, 6);
  ctx.fillStyle = P.kindei; ctx.fillRect(8, gy - 4.2, 7, 1.4); ctx.fillRect(8, gy + 2.8, 7, 1.4);
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.5; ctx.strokeRect(8, gy - 4.2, 7, 1.4); ctx.strokeRect(8, gy + 2.8, 7, 1.4);
  const full = st.energy * EK, max = st.maxEnergy * EK;
  // 空の部分は薄墨の点線
  ctx.strokeStyle = P.usuzumi; ctx.lineWidth = 0.7; ctx.setLineDash([1, 1.6]);
  ctx.beginPath(); ctx.moveTo(gx0 + full, gy); ctx.lineTo(gx0 + max, gy); ctx.stroke(); ctx.setLineDash([]);
  // 金泥の糸（糸巻きから横に）
  ctx.beginPath(); ctx.moveTo(13.5, gy); ctx.lineTo(gx0 + full, gy);
  ctx.strokeStyle = P.sumi; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = st.energy >= 30 ? P.kinpaku : P.kindei; ctx.lineWidth = 1.4; ctx.stroke();
  // 縫い直し 1 回分（30）ごとの結び目の目盛り
  for (let k = 30; k <= st.maxEnergy; k += 30) {
    const tx = gx0 + k * EK, on = st.energy >= k;
    ctx.beginPath(); ctx.arc(tx, gy, 1.7, 0, Math.PI * 2); ctx.fillStyle = on ? P.kinpaku : P.torinoko; ctx.fill(); ctx.strokeStyle = P.sumi; ctx.lineWidth = 0.6; ctx.stroke();
  }
  // ---- 右上: 色紙形の部屋名（角に金泥）
  const area = AREAS[g.room.def.area];
  const label = `${area.name}　${g.room.def.name ?? ''}`;
  ctx.font = `10px ${MINCHO}`;
  const lw = Math.ceil(ctx.measureText(label).width) + 16, lh = 17, lx = VIEW_W - lw - 5, ly = 5;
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
  // ---- ボス HP: 画面下の巻物の帯（両端に軸、朱の中身が左から減る）
  if (g.boss && g.bossActive && !g.boss.dead) {
    const b = g.boss, bw = 200, bx = VIEW_W / 2 - bw / 2, by = VIEW_H - 17;
    put(ctx, cached('scroll', bw + 16, 12, s, (x) => {
      paperBand(x, bw + 16, 12, 0.95, 31, false);
      x.fillStyle = P.sumi; x.fillRect(8, 2.5, bw, 7);
      for (const ax of [1, bw + 10]) { x.fillStyle = P.hiwada; x.fillRect(ax, 0, 5, 12); x.strokeStyle = P.sumi; x.lineWidth = 0.8; x.strokeRect(ax + 0.4, 0.4, 4.2, 11.2); x.fillStyle = P.kindei; x.fillRect(ax, 0, 5, 1.6); x.fillRect(ax, 10.4, 5, 1.6); }
    }), bx - 8, by - 2.5);
    const ratio = Math.max(0, b.hp) / b.maxHp;
    ctx.fillStyle = P.torinoko; ctx.fillRect(bx + 0.5, by + 0.5, bw - 1, 6);
    ctx.fillStyle = P.shu; ctx.fillRect(bx + 0.5 + (bw - 1) * (1 - ratio), by + 0.5, (bw - 1) * ratio, 6);
    ctx.strokeStyle = rgba(P.kindei, 0.9); ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = 10; k < bw; k += 10) { ctx.moveTo(bx + k, by + 1); ctx.lineTo(bx + k, by + 6); } ctx.stroke();
    ctx.font = `9px ${MINCHO}`; const nw = ctx.measureText(b.name).width + 12;
    put(ctx, cached('bname:' + b.name, Math.ceil(nw), 13, s, (x) => { paperBand(x, Math.ceil(nw), 13, 0.9, 41); textM(x, b.name, nw / 2, 10, P.sumi, 'center', 9); }), VIEW_W / 2 - nw / 2, by - 17);
  }
  // ---- 開幕のボス名: 詞書の帯（料紙＋金砂子、墨の大きな明朝）
  if (g.bossBannerT > 0 && g.boss) {
    const a = Math.min(1, g.bossBannerT / 0.3, (1.6 - g.bossBannerT) / 0.2 + 0.2);
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    const t = `結び目 ― ${g.boss.name}`;
    put(ctx, cached('kotoba:' + t, 300, 40, s, (x) => {
      paperBand(x, 300, 40, 0.94, hashStr(t));
      x.strokeStyle = P.kindei; x.lineWidth = 0.8; x.beginPath(); x.moveTo(24, 6); x.lineTo(276, 6); x.moveTo(24, 34); x.lineTo(276, 34); x.stroke();
      textM(x, t, 150, 27, P.sumi, 'center', 18, true);
    }), VIEW_W / 2 - 150, 100);
    ctx.globalAlpha = 1;
  }
  // ---- アイテム取得: 詞書の帯（名称・説明、意匠を左に）
  if (g.banner) {
    const b = g.banner, bY = b.low ? 150 : 70;
    if ((b.t > 0 || g.freezeT > 0) && b.t < 3.2) {
      const k = g.freezeT > 0 ? Math.min(1, (0.8 - g.freezeT) / 0.2 + 0.2) : Math.min(1, (3.2 - b.t) / 0.3); // 帯が開いて、最後に薄れる
      ctx.globalAlpha = k;
      put(ctx, cached('get:' + b.title + b.desc, 270, 54, s, (x) => {
        paperBand(x, 270, 54, 0.95, hashStr(b.title));
        x.strokeStyle = P.kindei; x.lineWidth = 0.8; x.beginPath(); x.moveTo(48, 31); x.lineTo(256, 31); x.stroke();
        textM(x, b.title, 152, 25, P.sumi, 'center', 15, true);
        textM(x, b.desc, 152, 45, P.usuzumi, 'center', 9);
      }), VIEW_W / 2 - 135, bY);
      const id = ITEMS.find((it) => it.name === b.title)?.id;
      if (id) drawItemArt(ctx, id, VIEW_W / 2 - 110, bY + 27, time, 1.25);
      ctx.globalAlpha = 1;
    }
    if (b.tutorial && b.t > 0.8 && b.t < 4.0) {
      const by = b.low ? VIEW_H - 46 : 44;
      put(ctx, cached('tut:' + b.tutorial, 244, 20, s, (x) => { paperBand(x, 244, 20, 0.9, 7); textM(x, b.tutorial!, 122, 14, P.sumi, 'center', 10); }), VIEW_W / 2 - 122, by);
    }
  }
  if (g.toast) {
    const tt = g.toast.text;
    put(ctx, cached('toast:' + tt, 284, 18, s, (x) => { paperBand(x, 284, 18, 0.9, 5); textM(x, tt, 142, 13, P.sumi, 'center', 9); }), VIEW_W / 2 - 142, 40);
  }
  // ---- 刺繍文: 生成り絹の布切れ（端がほつれた）、糸色の文字＋縫い目の破線。布が下りてくる
  if (g.mode === 'lore' && g.loreText) {
    if (open.lore !== g.loreText || open.loreAt < 0 || time < open.loreAt) { open.lore = g.loreText; open.loreAt = time; }
    const k = Math.min(1, (time - open.loreAt) / 0.22), e = 1 - (1 - k) * (1 - k);
    const W = VIEW_W - 80, H = 64;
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
      x.font = `10px ${MINCHO}`;
      const lines: string[] = []; let line = '';
      for (const ch of g.loreText!) { if (x.measureText(line + ch).width > W - 32) { lines.push(line); line = ''; } line += ch; }
      if (line) lines.push(line);
      lines.forEach((ln, i) => {
        const yy = 32 + i * 14;
        textM(x, ln, 16, yy, P.ai, 'left', 10);
        x.strokeStyle = rgba(P.shu, 0.7); x.lineWidth = 0.6; x.setLineDash([2.2, 1.6]);
        x.beginPath(); x.moveTo(16, yy + 3.5); x.lineTo(16 + x.measureText(ln).width, yy + 3.5); x.stroke(); x.setLineDash([]);
      });
    });
    const py = 178 - (1 - e) * 40;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 175, VIEW_W, VIEW_H - 175); ctx.clip();
    put(ctx, panel, 40, py);
    ctx.restore();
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
  ctx.restore();
}
