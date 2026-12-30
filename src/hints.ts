// 入力源（キーボード・タッチ・ゲームパッド）に応じた操作の案内文（MOBILE §4「タッチ中は操作説明をタッチ用の文に差し替える」）
// キーボードの文は固定のキー名を書かず、{jump} のような差し込みにして「最後に使った表記」（DESIGN §3.1.4: A / B-マウス / B-キー）で埋める。
// タッチはボタン名（跳・針・疾・鉤・染・縫）とスティックの「下」、ゲームパッドは標準配置の名前で書く
import type { InputSource, KeyNotation } from './input';
import { ITEM_BY_ID } from './items';

/** 案内文を決めるのに要る入力の状態（Input がそのまま満たす） */
export interface HintCtx { source: InputSource; notation: KeyNotation }

/** ゲームパッドの標準配置（中断メニューの「操作一覧」でも出す） */
export const PAD_LAYOUT: [string, string][] = [
  ['移動', '左スティック / 十字'], ['ジャンプ', 'A'], ['攻撃', 'X'], ['上切り', '↑ + X'], ['下突き（敵で跳ねる）', '空中で ↓ + X'], ['ダッシュ', 'B'], ['鉤糸', 'Y'],
  ['染め替え', 'RB'], ['縫い直し', 'LB'], ['地図', 'Back'], ['中断', 'Start'], ['決定', 'A / X'], ['文を送る', 'A / 十字上'],
];

type Label = 'move' | 'dirs' | 'sel' | 'jump' | 'attack' | 'dash' | 'hook' | 'dye' | 'heal' | 'up' | 'down' | 'map' | 'pause' | 'ok';
/** 表記ごとのキー名（§3.1.4 の表）。ok はメニューの決定、sel は左右の選択、dirs は泳ぎの方向 */
export const KEY_LABELS: Record<KeyNotation, Record<Label, string>> = {
  A: { move: '←→', dirs: '方向キー', sel: '←→', jump: 'Z', attack: 'X', dash: 'C', hook: 'V', dye: 'F', heal: 'R', up: '↑', down: '↓', map: 'M', pause: 'Esc', ok: 'Z' },
  BM: { move: 'WASD', dirs: 'WASD', sel: 'A/D', jump: 'Space', attack: 'クリック', dash: '右クリック', hook: 'E', dye: 'F', heal: 'R', up: 'W', down: 'S', map: 'Tab', pause: 'Esc', ok: 'クリック' },
  BK: { move: 'WASD', dirs: 'WASD', sel: 'A/D', jump: 'Space', attack: 'J', dash: 'K', hook: 'L', dye: 'U', heal: 'I', up: 'W', down: 'S', map: 'Tab', pause: 'Esc', ok: 'Enter' },
};
/** タッチ・ゲームパッドのボタン名（アイテム説明文の差し込み用） */
const OTHER_LABELS: Record<'touch' | 'gamepad', Record<Label, string>> = {
  touch: { move: 'スティック', dirs: 'スティック', sel: '◀▶', jump: '跳', attack: '針', dash: '疾', hook: '鉤', dye: '染', heal: '縫', up: 'スティックを上', down: 'スティックを下', map: '地図', pause: '止', ok: '跳' },
  gamepad: { move: '左スティック', dirs: '左スティックか十字', sel: '←→', jump: 'A', attack: 'X', dash: 'B', hook: 'Y', dye: 'RB', heal: 'LB', up: '↑', down: '↓', map: 'Back', pause: 'Start', ok: 'A' },
};
function labels(c: HintCtx) { return c.source === 'keyboard' ? KEY_LABELS[c.notation] : OTHER_LABELS[c.source]; }
/** {jump} などをいまの表記で埋める */
export function fillKeys(tmpl: string, c: HintCtx): string {
  const L = labels(c);
  return tmpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in L ? L[k as Label] : m));
}

type ByInput = { keyboard: string; touch: string; gamepad: string };
const T = (keyboard: string, touch: string, gamepad: string): ByInput => ({ keyboard, touch, gamepad });

/** 能力取得の帯の案内文。キーボードは items.ts の tutorial（差し込みの雛形） */
const TUTORIAL: Record<string, Omit<ByInput, 'keyboard'>> = {
  A01: { touch: '空中でもう一度 跳', gamepad: '空中でもう一度 A' },
  A02: { touch: '疾 でダッシュ（空中でも1回）', gamepad: 'B でダッシュ（空中でも1回）' },
  A03: { touch: '壁へスティックを倒すと張り付く → 跳 で壁蹴り', gamepad: '壁に向かって倒すと張り付く → A で壁蹴り' },
  A04: { touch: '空中でスティックを下 + 跳 で急降下', gamepad: '空中で ↓ + A で急降下' },
  A05: { touch: '水中ではスティックで泳ぐ', gamepad: '水中では左スティックか十字で泳ぐ' },
  A06: { touch: '鉤 で前方上の杭へ鉤糸', gamepad: 'Y で前方上の杭へ鉤糸' },
  A07: { touch: '染 で朱⇔藍を切り替え', gamepad: 'RB で朱⇔藍を切り替え' },
  A08: { touch: '落下中に 跳 を長押しで滑空', gamepad: '落下中に A 長押しで滑空' },
  A09: { touch: '地上でスティックを下に0.6秒 → 跳', gamepad: '地上で ↓ を0.6秒 → A' },
};
export function tutorialText(itemId: string, c: HintCtx): string | undefined {
  const tmpl = ITEM_BY_ID[itemId]?.tutorial;
  if (!tmpl) return undefined;
  if (c.source !== 'keyboard' && TUTORIAL[itemId]) return TUTORIAL[itemId][c.source];
  return fillKeys(tmpl, c);
}
/** アイテムの説明文（W03 の「{attack}長押し」など差し込みを含むもの） */
export function itemDesc(itemId: string, c: HintCtx): string {
  const d = ITEM_BY_ID[itemId]?.desc ?? '';
  return fillKeys(d, c);
}

const HINT = {
  /** 地図の下の「閉じる」 */
  mapClose: T('{map} / {pause} で閉じる', '右上の × で閉じる', 'Back / Start で閉じる'),
  /** 渡し機の地図の操作。タッチは画面の ◀ ▶・「渡る」の札・× がそのまま操作なので書かない（文の位置に ◀ が重なるため） */
  warpOps: T('{sel} 選択　{ok} 移動　{map} 閉じる', '', '←→ 選択　A 移動　Back 閉じる'),
  /** 旧描画の渡し機の地図の操作（従来の書式） */
  warpOpsClassic: T('{sel} 選択 / {ok} 移動 / {map} 閉じる', '', '←→ 選択 / A 移動 / Back 閉じる'),
  /** 仕立て場の染め台（ボス戦の開始時） */
  dyeField: T('仕立て場の染め台: {dye} で朱⇔藍を切り替えられる（この部屋の戦いの間だけ）', '仕立て場の染め台: 染 で朱⇔藍を切り替えられる（この部屋の戦いの間だけ）', '仕立て場の染め台: RB で朱⇔藍を切り替えられる（この部屋の戦いの間だけ）'),
  /** 風切りの塔（ボス戦の開始時） */
  windField: T('風切りの塔: 落下中に {jump} 長押しで風に乗れる（この部屋の戦いの間だけ）', '風切りの塔: 落下中に 跳 を長押しで風に乗れる（この部屋の戦いの間だけ）', '風切りの塔: 落下中に A 長押しで風に乗れる（この部屋の戦いの間だけ）'),
  /** タイトルの操作一行 */
  titleKeys: T('{move}移動 {jump}跳 {attack}攻撃 {dash}疾走 {hook}鉤糸 {dye}染め替え {heal}縫い直し {up}調べる {map}地図 {pause}中断',
    '左で歩く・跳 跳ぶ・針 斬る・↑で調べる', '左スティック移動 A跳 X攻撃 B疾走 Y鉤糸 RB染め替え LB縫い直し ↑調べる Back地図 Start中断'),
  /** 初めて敵を倒したときの手ほどき（CB-1 §3.5.2）。TEXT §4: 上切り・下突きの 2 枚の手ほどきの短冊に分けた（strike は両方をつないだ文） */
  strike: T('{up}+{attack} で上を斬る／空中で {down}+{attack} で下突き（着地の直前に押すと敵で跳ねる）',
    'スティック上+針 で上を斬る／空中でスティック下+針 で下突き（着地の直前に押すと敵で跳ねる）', '↑+X で上を斬る／空中で ↓+X で下突き（着地の直前に押すと敵で跳ねる）'),
  strikeUp: T('{up}+{attack} で上を斬る', 'スティック上+針 で上を斬る', '↑+X で上を斬る'),
  strikeDown: T('空中で {down}+{attack} で下突き（着地の直前に押すと敵で跳ねる）', '空中でスティック下+針 で下突き（着地の直前に押すと敵で跳ねる）', '空中で ↓+X で下突き（着地の直前に押すと敵で跳ねる）'),
  /** 送り待ちの「次へ」の札（TEXT §2.4） */
  nextCard: T('{jump} で次へ', 'タップで次へ', 'A で次へ'),
  /** 話しかけた吹き出しの「次へ」の札（TEXT §TX-2.5: 吹き出しは ↑ でだけ送る） */
  talkCard: T('{up} で次へ', '吹き出しをタップ', '↑ で次へ'),
  /** 「操作一覧」を閉じる */
  keysClose: T('{ok} / {pause} で閉じる', 'タップで閉じる', 'A / Start で閉じる'),
  /** エンディングの「〜でタイトルへ」 */
  /** 導入演出（OPENING §6.1・§8.3）: NPC の頭上の印と「もう一度で飛ばす」 */
  talkMark: T('{up}', '上', '十字上'),
  skipAgain: T('もう一度 {pause} で飛ばす', 'もう一度 止 で飛ばす', 'もう一度 Start で飛ばす'),
  /** ロック中ずっと出す飛ばし方の札（OPENING §14-3。タッチは「飛ばす ▸▸」の札なので出さない） */
  skipCard: T('{pause} 2回で飛ばす', '', 'Start 2回で飛ばす'),
  endPrompt: T('{ok} でタイトルへ（つづきからは最後の糸車から、残りの収集へ）', 'タップでタイトルへ（つづきからは最後の糸車から、残りの収集へ）', 'A でタイトルへ（つづきからは最後の糸車から、残りの収集へ）'),
};
export type HintKey = keyof typeof HINT;
export function hintText(key: HintKey, c: HintCtx): string {
  const s = HINT[key][c.source];
  return c.source === 'keyboard' ? fillKeys(s, c) : s;
}

/** 中断メニューの「操作一覧」（§3.1.4）: 3.1.1 の表を A・B-マウス・B-キーの 3 列で */
export const KEY_TABLE: [string, string, string, string][] = [
  ['移動', '← →', 'A D', 'A D'],
  ['上・下（調べる）', '↑ ↓', 'W S', 'W S'],
  ['ジャンプ', 'Z', 'Space', 'Space'],
  ['攻撃', 'X', '左クリック', 'J / Enter'],
  ['上切り', '↑+X', 'W+クリック', 'W+J / Enter'],
  ['下突き（敵で跳ねる）', '空中 ↓+X', '空中 S+クリック', '空中 S+J / Enter'],
  ['ダッシュ', 'C', '右クリック', 'K'],
  ['鉤糸', 'V', 'E / サイドボタン', 'L / E'],
  ['染め替え', 'F', 'F', 'U / F'],
  ['縫い直し（長押し）', 'R', 'R', 'I / R'],
  ['重錘', '空中 ↓+Z', '空中 S+Space', '空中 S+Space'],
  ['滑空', '落下中 Z 長押し', '落下中 Space 長押し', '落下中 Space 長押し'],
  ['天上糸', '地上 ↓0.6秒→Z', '地上 S0.6秒→Space', '地上 S0.6秒→Space'],
  ['地図', 'M', 'Tab', 'Tab'],
  ['中断', 'Esc', 'Esc / P', 'Esc / P'],
  ['決定', 'Z / X', 'Space / クリック', 'Space / J / Enter'],
  ['文を送る', 'Z / ↑ / Enter', 'Space / W / Enter', 'Space / W / Enter'],
];
export const KEY_TABLE_HEAD = ['', 'A 矢印＋ZXC', 'B マウス', 'B キー'];
export const NOTATION_COL: Record<KeyNotation, number> = { A: 1, BM: 2, BK: 3 };
