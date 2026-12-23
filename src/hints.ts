// 入力源（キーボード・タッチ・ゲームパッド）に応じた操作の案内文（MOBILE §4「タッチ中は操作説明をタッチ用の文に差し替える」）
// キーボードの文は従来どおり（items.ts の tutorial と同じ）。タッチはボタン名（跳・針・疾・鉤・染・縫）とスティックの「下」、
// ゲームパッドは標準配置（A 跳・B 疾・X 針・Y 鉤・LB 縫・RB 染・Back 地図・Start 中断）の名前で書く
import type { InputSource } from './input';

type ByInput = Record<InputSource, string>;
const T = (keyboard: string, touch: string, gamepad: string): ByInput => ({ keyboard, touch, gamepad });

/** 能力取得の帯の案内文（items.ts の tutorial のキーボード以外の版） */
const TUTORIAL: Record<string, ByInput> = {
  A01: T('空中でもう一度 Z', '空中でもう一度 跳', '空中でもう一度 A'),
  A02: T('C でダッシュ（空中でも1回）', '疾 でダッシュ（空中でも1回）', 'B でダッシュ（空中でも1回）'),
  A03: T('壁に向かって押すと張り付く → Z で壁蹴り', '壁へスティックを倒すと張り付く → 跳 で壁蹴り', '壁に向かって倒すと張り付く → A で壁蹴り'),
  A04: T('空中で ↓ + Z で急降下', '空中でスティックを下 + 跳 で急降下', '空中で ↓ + A で急降下'),
  A05: T('水中では方向キーで泳ぐ', '水中ではスティックで泳ぐ', '水中では左スティックか十字で泳ぐ'),
  A06: T('V で前方上の杭へ鉤糸', '鉤 で前方上の杭へ鉤糸', 'Y で前方上の杭へ鉤糸'),
  A07: T('F で朱⇔藍を切り替え', '染 で朱⇔藍を切り替え', 'RB で朱⇔藍を切り替え'),
  A08: T('落下中に Z 長押しで滑空', '落下中に 跳 を長押しで滑空', '落下中に A 長押しで滑空'),
  A09: T('地上で ↓ を0.6秒 → Z', '地上でスティックを下に0.6秒 → 跳', '地上で ↓ を0.6秒 → A'),
};
export function tutorialText(itemId: string, src: InputSource, fallback?: string): string | undefined {
  const t = TUTORIAL[itemId];
  return t ? t[src] : fallback;
}

const HINT = {
  /** 地図の下の「閉じる」 */
  mapClose: T('M / Esc で閉じる', '右上の × で閉じる', 'Back / Start で閉じる'),
  /** 渡し機の地図の操作。タッチは画面の ◀ ▶・「渡る」の札・× がそのまま操作なので書かない（文の位置に ◀ が重なるため） */
  warpOps: T('←→ 選択　Z 移動　M 閉じる', '', '←→ 選択　A 移動　Back 閉じる'),
  /** 旧描画の渡し機の地図の操作（従来の書式） */
  warpOpsClassic: T('←→ 選択 / Z 移動 / M 閉じる', '', '←→ 選択 / A 移動 / Back 閉じる'),
  /** 仕立て場の染め台（ボス戦の開始時） */
  dyeField: T('仕立て場の染め台: F で朱⇔藍を切り替えられる（この部屋の戦いの間だけ）', '仕立て場の染め台: 染 で朱⇔藍を切り替えられる（この部屋の戦いの間だけ）', '仕立て場の染め台: RB で朱⇔藍を切り替えられる（この部屋の戦いの間だけ）'),
  /** 風切りの塔（ボス戦の開始時） */
  windField: T('風切りの塔: 落下中に Z 長押しで風に乗れる（この部屋の戦いの間だけ）', '風切りの塔: 落下中に 跳 を長押しで風に乗れる（この部屋の戦いの間だけ）', '風切りの塔: 落下中に A 長押しで風に乗れる（この部屋の戦いの間だけ）'),
};
export type HintKey = keyof typeof HINT;
export function hintText(key: HintKey, src: InputSource): string { return HINT[key][src]; }
