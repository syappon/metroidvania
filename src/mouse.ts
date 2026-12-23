// PC のマウス（DESIGN §3.1.3）: 左クリック=攻撃・右クリック=ダッシュ・サイドボタン=鉤糸。照準・ポインタロックはしない。
// Pointer Events の pointerType === 'mouse' だけを受ける（タッチ後の互換マウスイベントでは何も起きない）。
// 押下はキャンバス上、離しは window で取る（キャンバス外で離しても押しっぱなしにならない）。
// 2 つ目以降のボタン（左を押したまま右など）は pointerdown ではなく pointermove で届くので、buttons のビットの差分で押し・離しを決める。
import type { Action, Input } from './input';

/** buttons のビット → [アクション, tag]（tag は §3.1.3 の mouse:0 左 / mouse:2 右 / mouse:3・4 サイド） */
const BITS: [number, Action, string][] = [
  [1, 'attack', 'mouse:0'], [2, 'dash', 'mouse:2'], [8, 'hook', 'mouse:3'], [16, 'hook', 'mouse:4'],
];
/** カーソルを隠すまでの静止時間 */
const HIDE_MS = 2000;

export function initMouse(input: Input, canvas: HTMLCanvasElement, playing: () => boolean) {
  const isMouse = (e: PointerEvent) => e.pointerType === 'mouse';
  /** ビットごとの押し・離し。press はキャンバス上の操作のときだけ */
  function sync(e: PointerEvent, allowPress: boolean) {
    for (const [bit, a, tag] of BITS) {
      const on = (e.buttons & bit) !== 0, held = input.tagHeld(a, tag);
      if (on && !held && allowPress) {
        if (input.onAny) input.onAny();
        input.setSource('keyboard'); input.setNotation('BM'); // マウスのボタンも入力源は keyboard（§3.1.4）
        input.vPress(a, tag);
      } else if (!on && held) input.vRelease(a, tag);
    }
  }
  // サイドボタンの「戻る/進む」と中ボタンの自動スクロールを止める
  const stopAux = (e: MouseEvent) => { if (e.button === 1 || e.button === 3 || e.button === 4) e.preventDefault(); };

  canvas.addEventListener('pointerdown', (e) => { if (!isMouse(e)) return; stopAux(e); sync(e, true); moved(); });
  window.addEventListener('pointerdown', (e) => { if (!isMouse(e) || e.target === canvas) return; sync(e, false); });
  window.addEventListener('pointermove', (e) => {
    if (!isMouse(e)) return;
    if (e.button !== -1) { stopAux(e); sync(e, e.target === canvas); } // 押したまま別のボタン（コード押し）
    else sync(e, false); // 離しを取りこぼしていたら（ウィンドウ外で離した等）ここで離す
    if (e.target === canvas) moved();
  });
  window.addEventListener('pointerup', (e) => { if (!isMouse(e)) return; stopAux(e); sync(e, false); });
  window.addEventListener('pointercancel', (e) => { if (!isMouse(e)) return; input.releaseTagged('mouse:'); });
  canvas.addEventListener('mousedown', stopAux);
  window.addEventListener('mouseup', stopAux);
  window.addEventListener('auxclick', stopAux);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  window.addEventListener('blur', () => input.releaseTagged('mouse:'));
  // サイドボタンが抜けるブラウザ向け: プレイ中は離脱確認（未セーブの進行を守る）
  window.addEventListener('beforeunload', (e) => { if (playing() && input.source !== 'touch') { e.preventDefault(); e.returnValue = ''; } });

  // カーソル: プレイ中はキャンバス上で 2 秒動かなければ隠す。メニュー・タイトルでは常に出す
  let lastMove = performance.now(), hidden = false;
  function moved() { lastMove = performance.now(); }
  return {
    frame() {
      const hide = playing() && performance.now() - lastMove > HIDE_MS;
      if (hide !== hidden) { hidden = hide; canvas.style.cursor = hide ? 'none' : ''; }
    },
  };
}
