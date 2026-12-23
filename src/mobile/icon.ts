// MOBILE §6.1.2 アイコン（コード生成）: 鳥の子の地に中央の朱の花結び、墨の輪郭、周りに金砂子、右下に小さく墨の明朝「紡」。
// tools/gen-icons.mjs が Playwright でこの関数を各サイズのキャンバスに描かせて PNG にする（PNG はビルド成果物）。
// ※仕様では src/art/ 側（アーティスト担当）に置くことになっている。並行作業との衝突を避けるため mobile/ に置いた（IMPL_NOTES）
import { P, MINCHO, rng } from '../art/core';
import { knot } from '../art/props';

/** size×size のキャンバスに描く。maskable は図柄を中央 60% に収め、周囲を鳥の子で塗りつぶす */
export function drawIcon(x: CanvasRenderingContext2D, size: number, maskable: boolean) {
  x.save();
  x.fillStyle = P.torinoko; x.fillRect(0, 0, size, size);
  const R = rng(2025);
  // 料紙の繊維
  x.lineWidth = size / 512;
  for (let i = 0; i < 160; i++) { const px = R() * size, py = R() * size; x.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(122,100,64,0.18)'; x.beginPath(); x.moveTo(px, py); x.lineTo(px + size * (0.01 + R() * 0.02), py + (R() - 0.5) * size * 0.01); x.stroke(); }
  const k = maskable ? 0.6 : 0.9, c = size / 2, u = size * k / 100; // u: 図柄の単位（内側の 100 等分）
  // 金砂子（周り）
  for (let i = 0; i < 70; i++) {
    const a = R() * Math.PI * 2, d = (24 + R() * 24) * u;
    x.fillStyle = R() < 0.7 ? P.kinpaku : P.kindei;
    x.beginPath(); x.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, (0.5 + R() * 1.1) * u, 0, Math.PI * 2); x.fill();
  }
  // 墨の輪郭（内側の枠）
  if (!maskable) { x.strokeStyle = P.sumi; x.lineWidth = 2.2 * u; x.strokeRect(c - 47 * u, c - 47 * u, 94 * u, 94 * u); x.strokeStyle = P.kindei; x.lineWidth = 0.8 * u; x.strokeRect(c - 44 * u, c - 44 * u, 88 * u, 88 * u); }
  // 中央の朱の花結び（HUD の体力の意匠を大きく）
  x.save(); x.lineJoin = 'round'; x.lineCap = 'round';
  knot(x, c, c - 2 * u, 5.2 * u, P.shu, false);
  x.restore();
  // 右下の「紡」（墨の明朝）
  x.fillStyle = P.sumi; x.font = `${Math.round(15 * u)}px ${MINCHO}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('紡', c + 33 * u, c + 33 * u);
  x.restore();
}
