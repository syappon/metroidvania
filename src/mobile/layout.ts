// タッチ操作中の HUD 配置（MOBILE §2.3・§3.2）。HUD の描画内容は変えず、位置の引数だけを渡す
export const hudTouch = {
  /** タッチの操作レイヤーが見えている（＝HUD をタッチ用の配置にする） */
  on: false,
  /** 右上の色紙形（部屋名・色の状態）を左へずらす量（論理px）。止・図 と重ねないため */
  roomShift: 0,
};
/** タッチ時のボス帯の置き場所（§3.2: 画面上端中央 y=6。HUD 左右の短冊の間に収まらなければ、色紙形の下の段に下ろす）
 *  left = 左上の短冊の右端、right = 右上の色紙形（色の状態を含む）の左端、nw = 名札の幅。返す bx は帯の中身の左端 */
export function bossBarTouch(left: number, right: number, nw: number): { bx: number; by: number; bw: number; nx: number; ny: number } {
  const gap = right - left - 12;
  let bw = Math.min(176, gap - 16);
  if (bw >= 160) {
    const bx = Math.round(left + 6 + (gap - (bw + 16)) / 2 + 8);
    return { bx, by: 8.5, bw, nx: Math.round(bx + bw / 2 - nw / 2), ny: 22 };
  }
  // 間に収まらない（体力・糸量が伸びた終盤）: 色紙形の段（y 5〜22）の下、左の短冊の右側へ
  bw = 176;
  const bx = Math.round(Math.max(left + 14, (left + 480) / 2 - bw / 2));
  return { bx, by: 28.5, bw, nx: Math.round(bx + bw / 2 - nw / 2), ny: 42 };
}
