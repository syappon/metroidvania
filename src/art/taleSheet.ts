// 物語（ST-1）の絵の一覧（AD 確認用 ART_BIBLE §12.13 ⑨）。演出スクリプトが無くても、描画関数だけで全部の絵を出す。
// index.ts だけが import する（tale.ts ↔ caption.ts の循環を避けるため別ファイル）
import { P, rgba, skyBg } from './core';
import { paperPattern } from './terrain';
import { drawFigure, basePose } from './tsumugi';
import { drawE8Bow } from './foes';
import { drawKaname, drawRift } from './opening';
import { STORY_FOLK, STORY_YORI, drawFolk, drawYori, headTop } from './npc';
import { drawCaption, type CaptionView } from './caption';
import { drawScene,
  GUARDS, drawCeilingCrack, drawCoreHole, drawCoreTug, drawFarCore, drawGuardEmblem, drawHusk, drawLamp, drawMemory, drawNameCloth, drawOffering,
  drawRedLine, drawReturnThread, drawSeats, drawTagUnravel, drawTakenThread, drawTreeUnravel, drawUnmakerHand, drawUnravel, drawYoriStaff, nameTagAt, type HuskShape, type MemK,
} from './tale';

type Cx = CanvasRenderingContext2D;

export function storySheet(scale = 2, time = 0.3): string {
  const W = 960, cells: { y: number; h: number; title: string; draw: (c: Cx) => void }[] = [];
  let Y = 34;
  const row = (title: string, h: number, draw: (c: Cx) => void) => { cells.push({ y: Y, h, title, draw }); Y += h + 16; };
  const label = (c: Cx, t: string, x: number, y: number, col: string = P.sumi) => { c.save(); c.fillStyle = col; c.font = '7px sans-serif'; c.textAlign = 'center'; c.fillText(t, x, y); c.restore(); };
  const ground = (c: Cx, x: number, y: number, w: number, col: string = rgba(P.usuzumi, 0.5)) => { c.fillStyle = col; c.fillRect(x, y, w, 0.6); };
  const paper = (c: Cx, area: string, x: number, y: number, w: number, h: number) => { c.save(); c.translate(x, y); c.fillStyle = paperPattern(c, area, scale); c.fillRect(0, 0, w, h); c.restore(); };
  const lightOn = (a: string) => (a === 'A1' || a === 'A6' || a === 'A7' ? P.sumi : P.gofun);

  // 1. 新しい住人 4 種 × 動作（各エリア版と A1 版）
  row('新しい住人 4 種 × 動作（左: そのエリアの版・その地の上 / 右: A1 に避難した版）— 水門番・渡し守（A2）・お針（A3）・苔庵の主（A4）', 4 * 40, (c) => {
    STORY_FOLK.forEach((f, j) => {
      const y = 32 + j * 40;
      paper(c, f.home, 0, j * 40, 470, 40); paper(c, 'A1', 480, j * 40, 480, 40);
      f.acts.forEach((a, i) => {
        const x = 40 + i * 60; ground(c, x - 20, y, 40, rgba(lightOn(f.home), 0.4)); drawFolk(c, x, y, f.kind, a, 1, time + i * 0.1, 5 + i, f.home); label(c, a, x, y + 7, lightOn(f.home));
        const x2 = 520 + i * 60; ground(c, x2 - 20, y, 40); drawFolk(c, x2, y, f.kind, a, 1, time + i * 0.1, 5 + i, 'A1'); label(c, a, x2, y + 7);
      });
      label(c, `${f.kind}（${f.home}）`, 400, y - 14, lightOn(f.home)); label(c, `${f.kind}（A1）`, 900, y - 14);
    });
  });
  // 2. ヨリの新ポーズ 3＋身長比較
  row('ヨリの新ポーズ（frozenSit・rise 途中 0.25/0.6・tie 0.5/1.0）— A7 の地 ／ 身長比較（ツムギ 24・ヨリ 31・座るヨリ 19・端切れ衆 17・お針 15・苔庵 12）', 70, (c) => {
    paper(c, 'A7', 0, 0, 470, 70); paper(c, 'A1', 480, 0, 480, 70);
    const fy = 56;
    ([['frozenSit', 0], ['rise', 0.25], ['rise', 0.6], ['tie', 0.5], ['tie', 1]] as const).forEach(([p, u], i) => {
      const x = 40 + i * 84; ground(c, x - 30, fy, 60); drawYori(c, x, fy, p, u, 1, time, { x: x + 22, y: fy - 25 });
      if (p === 'tie') { c.save(); c.translate(x + 23, fy); c.scale(-1, 1); drawFigure(c, basePose(time)); c.restore(); }
      label(c, `${p} ${u || ''}`, x, fy + 9);
    });
    void STORY_YORI;
    const bx = 520; ground(c, bx - 20, fy, 420);
    c.save(); c.translate(bx, fy); drawFigure(c, basePose(time)); c.restore();
    drawYori(c, bx + 40, fy, 'idle', 0, 1, time); drawYori(c, bx + 90, fy, 'frozenSit', 0, 1, time);
    drawFolk(c, bx + 140, fy, 'hoshite', 'idle', 1, time, 3); drawFolk(c, bx + 175, fy, 'ohari', 'idle', 1, time, 3); drawFolk(c, bx + 210, fy, 'kokean', 'idle', 1, time, 3);
    drawFolk(c, bx + 250, fy, 'watashimori', 'idle', 1, time, 3); drawFolk(c, bx + 300, fy, 'suimonban', 'idle', 1, time, 3);
    c.save(); c.strokeStyle = '#c03060'; c.lineWidth = 0.5; c.setLineDash([1, 1]);
    for (const [x0, hh] of [[bx - 10, 24], [bx + 30, 31], [bx + 78, 19], [bx + 130, 17], [bx + 165, 15], [bx + 200, 12]]) { c.beginPath(); c.moveTo(x0, fy - hh); c.lineTo(x0 + 22, fy - hh); c.stroke(); }
    c.restore();
    ['ツムギ 24', 'ヨリ 31', '座る 19', '端切れ衆 17', 'お針 15', '苔庵 12', '渡し守', '水門番'].forEach((t, i) => label(c, t, bx + [0, 40, 90, 140, 175, 210, 250, 300][i], fy + 9));
    void headTop;
  });
  // 3. ほどける動き 5 コマ＋降りる紅の細糸
  row('ほどける動き（水門番・A2_02）u = 0 / 0.2 / 0.45 / 0.7 / 0.9 ／ 降りる紅の細糸（ロック中だけ）／ 解除後（抜け殻だけ・紅 0）', 90, (c) => {
    paper(c, 'A2', 0, 0, W, 90);
    [0, 0.2, 0.45, 0.7, 0.9].forEach((u, i) => { const x = 50 + i * 120, y = 78; ground(c, x - 30, y, 80, rgba(P.gofun, 0.4)); drawUnravel(c, x, y, 'suimonban', 'A2', u, 1, time, 0); label(c, `u ${u}`, x, y + 9, P.gofun); });
    drawRedLine(c, 680, 0, 60, 0.6); label(c, '細糸 0.6', 680, 87, P.gofun);
    ground(c, 740, 78, 80, rgba(P.gofun, 0.4)); drawHusk(c, 780, 78, 'reach', 'A2', 1, 1); label(c, '解除後', 780, 87, P.gofun);
    ground(c, 840, 78, 100, rgba(P.gofun, 0.4)); drawUnravel(c, 880, 78, 'watashimori', 'A2', 0.45, -1, time, 0); label(c, '渡し守 0.45（kind を替えて）', 890, 87, P.gofun);
  });
  // 4. 抜け殻 4 形 × 置くエリア
  const HA = ['A2', 'A3', 'A5', 'A7', 'A1'];
  row('抜け殻 4 形（lie / sit / reach / frozen）× 置くエリア（A2・A3・A5・A7・A1）— 幅 ≤ 18・高さ ≤ 8（frozen 14）・顔なし・紅金なし', 46, (c) => {
    HA.forEach((a, j) => {
      const x0 = j * 192; paper(c, a, x0, 0, 188, 46);
      (['lie', 'sit', 'reach', 'frozen'] as HuskShape[]).forEach((sh, i) => { const x = x0 + 26 + i * 44; ground(c, x - 14, 34, 28, rgba(lightOn(a), 0.4)); drawHusk(c, x, 34, sh, a, 1, 3 + i); label(c, sh, x, 42, lightOn(a)); });
      label(c, a, x0 + 180, 9, lightOn(a));
    });
  });
  // 5. 名札の布・飛ぶ名札・大樹・穴
  row('名札の布 n=9 / 6 ・名札がほどけて飛ぶ u=0.2/0.6/0.9（A3）／ 大樹 立つ / ほどける 0.5（A4 の L1）／ 穴 小（k≤3）・大（k≥4）・継ぎ当て（B4 後）', 190, (c) => {
    paper(c, 'A3', 0, 0, 300, 190); paper(c, 'A4', 304, 0, W - 304, 190);
    drawNameCloth(c, 14, 20, 9); drawNameCloth(c, 84, 20, 6); label(c, 'n=9', 36, 64, P.gofun); label(c, 'n=6', 106, 64, P.gofun);
    [0.2, 0.6, 0.9].forEach((u, i) => { const x = 160 + i * 46; drawNameCloth(c, x, 20, 8); const t = nameTagAt(x, 20, 8); drawTagUnravel(c, t.x, t.y, u, time); label(c, `飛ぶ ${u}`, x + 20, 64, P.gofun); });
    // お針と名札（A3_03 の構図）
    ground(c, 10, 170, 280, rgba(P.gofun, 0.3)); drawNameCloth(c, 120, 110, 7); drawFolk(c, 100, 170, 'ohari', 'sew', 1, time, 3, 'A3'); label(c, 'A3_03 の構図（お針・名札の布 n=7）', 150, 182, P.gofun);
    drawTreeUnravel(c, 380, 180, 0, time); label(c, '大樹（立つ）', 380, 188, P.gofun);
    drawTreeUnravel(c, 520, 180, 0.5, time); label(c, 'ほどける 0.5', 520, 188, P.gofun);
    drawCoreHole(c, 700, 70, 'small'); label(c, '穴 小', 700, 110, P.gofun);
    drawCoreHole(c, 800, 70, 'large'); label(c, '穴 大', 800, 110, P.gofun);
    drawCoreHole(c, 900, 70, 'patched'); label(c, '継ぎ当て', 900, 110, P.gofun);
  });
  // 6. 帯 d（印 7 種）・帯 c の段 1〜4
  const box = (c: Cx, area: string, x0: number, y0: number, w: number, h: number, v: CaptionView, n: string) => {
    c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip(); c.translate(x0 + w / 2 - 240, y0); c.fillStyle = paperPattern(c, area, scale); c.fillRect(0, 0, 480, h); drawCaption(c, v, time, []); c.restore();
    label(c, n, x0 + w / 2, y0 + h - 3, lightOn(area));
  };
  const GUARD_LINES: Record<string, string> = { B2: '……水は、芯へ流れたがっていた', B3: '端に着くたび、息をついた', B4: '森は、還りたがっていたのか', B5: '縫い直した者は、もとの者ではない', B6: '時を止めたのは、わしだ', B7: '冷たいのは、守るためだった', loom: '布は、継ぎはぎのまま残る' };
  row('帯 d 守り手の名乗り（印 7 種: B2 鯰・B3 杼・B4 繭・B5 鋏・B6 凧・B7 鷺・織機）— 各エリアの地の上', 4 * 34, (c) => {
    const AR: Record<string, string> = { B2: 'A2', B3: 'A3', B4: 'A4', B5: 'A5', B6: 'A6', B7: 'A7', loom: 'A1' };
    GUARDS.forEach((gw, i) => box(c, AR[gw], (i % 2) * 480, Math.floor(i / 2) * 34, 476, 32, { kind: 'guard', lines: [GUARD_LINES[gw]], chars: Infinity, inT: 1, outK: 0, emblem: gw }, gw));
    c.save(); c.translate(480 + 40, 3 * 34 + 8); GUARDS.forEach((gw, i) => { drawGuardEmblem(c, gw, i * 40, 0); }); c.restore();
  });
  row('帯 c ほどく者の声の段 1〜4（k1〜2 / k3〜4 / k5〜6 / k7・B8）— 同じ文言で', 2 * 52, (c) => {
    ([1, 2, 3, 4] as const).forEach((vs, i) => box(c, 'A1', (i % 2) * 480, Math.floor(i / 2) * 52, 476, 50, { kind: 'voice', lines: ['針の子よ。', 'おまえの糸は、芯の糸だ'], chars: Infinity, inT: 2, outK: 0, voiceStage: vs }, `段 ${vs}`));
  });
  // 7. 記憶 7 枚
  row('帯 e 結び目の記憶 7 枚（料紙: k1〜3 鳥の子 / k4〜6 古い鳥の子 / k7 虫損のある生成り）・繰り開き 0.5 ・語りつき（縦組み）', 3 * 62 + 130, (c) => {
    paper(c, 'A1', 0, 0, W, 3 * 62 + 130);
    ([1, 2, 3, 4, 5, 6, 7] as MemK[]).forEach((k, i) => { const x = 10 + (i % 4) * 136, y = 6 + Math.floor(i / 4) * 62; drawMemory(c, k, x, y, 1); label(c, `記憶 ${k}`, x + 60, y + 57); });
    drawMemory(c, 4, 10 + 3 * 136, 6 + 62, 0.5); label(c, '繰り開き 0.5', 10 + 3 * 136 + 60, 6 + 62 + 57);
    c.save(); c.translate(560 - 240 + 200, 130); drawCaption(c, { kind: 'memory', memory: 2, lines: ['布地ごとに、ひとりの織り手。', '織り手は、布を愛した'], chars: Infinity, inT: 2, outK: 0 }, time, []); c.restore();
  });
  // 7b. 里の小窓（ST-2・ST-A19）: 記憶 4 と並べて（料紙と様式の見分け）・繰り開き 0.5・語りつき（横組み）
  row('ST-A19 里の小窓 sato4（いま・語り a の料紙・平塗り）を 記憶 4（過去・白描）と並べて ／ 繰り開き 0.5 ／ 語りつき（横組み）', 62 + 56, (c) => {
    paper(c, 'A1', 0, 0, W, 62 + 56);
    drawMemory(c, 4, 10, 6, 1); label(c, '記憶 4（過去）', 70, 63);
    drawScene(c, 'sato4', 146, 6, 1); label(c, '里の小窓 sato4（いま）', 206, 63);
    drawScene(c, 'sato4', 282, 6, 0.5); label(c, '繰り開き 0.5', 342, 63);
    c.save(); c.translate(560 - 240 + 150, 62); drawCaption(c, { kind: 'narr', scene: 'sato4', lines: ['里の要が、また鳴る。', '長老の姿が、ない。'], chars: Infinity, inT: 2, outK: 0 }, time, []); c.restore();
  });
  // 8. 帰りの糸・芯へ引かれる糸・手・礼・空席・灯・献花・杖・要の pulled
  row('帰りの糸（A7 / A8 の 2 版 × 張り 0 / 1）・芯へ引かれる糸 u=0.5 ・ほどく者の手 open 1 grip 0 / 1 と取られた糸（A6）', 140, (c) => {
    (['A7', 'A8'] as const).forEach((a, j) => [0, 1].forEach((tn, i) => {
      const x0 = j * 240 + i * 120; paper(c, a, x0, 0, 118, 70); const fx = x0 + 96, fy = 60;
      ground(c, x0 + 4, fy, 110, rgba(lightOn(a), 0.4)); drawReturnThread(c, fx - 1, fy - 25, tn, a, time, { x: x0, y: 0, w: 118, h: 70 });
      c.save(); c.translate(fx, fy); c.scale(-1, 1); drawFigure(c, basePose(time)); c.restore(); label(c, `${a} 張り ${tn}`, x0 + 40, 68, lightOn(a));
    }));
    paper(c, 'A6', 480, 0, 480, 140);
    { const fx = 520, fy = 64; ground(c, fx - 20, fy, 60); c.save(); c.translate(fx, fy); drawFigure(c, { ...basePose(time), tug: 0.3 }); c.restore(); drawCoreTug(c, fx - 1, fy - 25, 0.5, -0.6); label(c, '芯へ引かれる 0.5', fx + 10, fy + 9); }
    c.save(); c.beginPath(); c.rect(560, 0, 400, 140); c.clip();
    drawUnmakerHand(c, 700, 60, 1, 0); drawUnmakerHand(c, 880, 60, 1, 1);
    { const fx = 820, fy = 132; c.save(); c.translate(fx, fy); drawFigure(c, { ...basePose(time), tug: 0.3 }); c.restore(); drawTakenThread(c, fx - 1, fy - 25, 862, 78); }
    c.restore(); label(c, '手 grip 0', 700, 136); label(c, '手 grip 1 と取られた糸（先端 16px だけ紅）', 880, 136);
    paper(c, 'A5', 0, 72, 480, 68);
    drawE8Bow(c, 30, 128, 0.2, 'r'); drawE8Bow(c, 66, 128, 0.7, 'r'); drawE8Bow(c, 102, 128, 0.7, 'b'); label(c, '色影の礼 1 / 2 コマ', 66, 137, P.gofun);
    ground(c, 130, 128, 120, rgba(P.gofun, 0.3)); drawSeats(c, 140, 128, 6, { huskAt: 4 }); label(c, '空席（抜け殻 1）', 175, 137, P.gofun);
    drawSeats(c, 260, 128, 6, { ghosts: true }); label(c, '縫い留め後（P2）', 295, 137, P.gofun);
    drawCeilingCrack(c, 400, 74, 50); label(c, '天井の割れ目（P2）', 420, 137, P.gofun);
  });
  row('要の pulled（細糸 k4 0.6 / k5 0.9 / k7 1.2）・ヨリの杖（A1_04）・灯台（A1_09、群衆）・献花（A2_02、P2）', 120, (c) => {
    c.save(); c.fillStyle = paperPattern(c, 'A1', scale, false, skyBg(2)); c.fillRect(0, 0, 480, 120); c.restore(); paper(c, 'A1', 480, 0, 300, 120); paper(c, 'A2', 784, 0, 176, 120);
    [4, 5, 7].forEach((k, i) => { const x = 30 + i * 150; ground(c, x - 20, 112, 40); drawKaname(c, x, 112, 'pulled', 0, time, k); label(c, `pulled k${k}`, x, 119); });
    ground(c, 500, 100, 260); drawYoriStaff(c, 520, 100, time); drawYori(c, 560, 100, 'idle', 0, 1, time); label(c, '杖 / ヨリ idle（足元 x を揃える）', 540, 110);
    drawLamp(c, 690, 100, time); drawFolk(c, 660, 100, 'ohari', 'idle', 1, time, 2); drawFolk(c, 718, 100, 'watashimori', 'lean', -1, time, 4); label(c, '灯台', 690, 110);
    ground(c, 800, 100, 140, rgba(P.gofun, 0.3)); drawHusk(c, 850, 100, 'lie', 'A2', 1, 1); drawOffering(c, 866, 100); label(c, '抜け殻と献花', 860, 110, P.gofun);
  });
  // 9. 空の芯の倍率・遠景の芯（P2）
  row('芯の倍率 1.0 / 1.3 / 1.6（k7 は大糸が震える）・遠景の芯 5 枚（A2 直径 4 / A3 6 / A5 8 / A6 12 / A7 20、P2）', 110, (c) => {
    ([1, 1.3, 1.6] as const).forEach((cs, i) => {
      const x0 = i * 200; c.save(); c.beginPath(); c.rect(x0, 0, 196, 100); c.clip(); c.translate(x0, 0);
      c.fillStyle = paperPattern(c, 'A1', scale); c.fillRect(0, 0, 196, 100); c.translate(-270, 0);
      drawRift(c, { stage: 3, open: 1, near: 0, shadow: 0, pull: 0 }, 'A1_02', 960, 272, 480, 0, time, scale, undefined, { scale: cs, quiver: cs >= 1.6 ? 1 : 0 });
      c.restore(); label(c, `×${cs}`, x0 + 98, 108);
    });
    ([['A2', 4], ['A3', 6], ['A5', 8], ['A6', 12], ['A7', 20]] as const).forEach(([a, d], i) => { const x0 = 600 + i * 72; paper(c, a, x0, 0, 70, 100); drawFarCore(c, x0 + 35, 60, d, a); label(c, `${a} d${d}`, x0 + 35, 96, lightOn(a)); });
  });

  const H = Y + 4;
  const cv = document.createElement('canvas'); cv.width = W * scale; cv.height = H * scale;
  const x = cv.getContext('2d')!; x.setTransform(scale, 0, 0, scale, 0, 0); x.lineCap = 'round'; x.lineJoin = 'round';
  x.fillStyle = paperPattern(x, 'A1', scale); x.fillRect(0, 0, W, H);
  x.fillStyle = P.sumi; x.font = '9px sans-serif'; x.fillText('物語（ST-1）の絵 一覧 — ART_BIBLE §12.13 ⑨（右向き＝前。描画関数だけで描く: 演出スクリプトなし）', 4, 13);
  for (const cell of cells) { x.save(); x.fillStyle = P.sumi; x.font = '8px sans-serif'; x.fillText(cell.title, 4, cell.y - 3); x.translate(0, cell.y); x.beginPath(); x.rect(0, -2, W, cell.h + 14); x.clip(); cell.draw(x); x.restore(); }
  return cv.toDataURL('image/png');
}
