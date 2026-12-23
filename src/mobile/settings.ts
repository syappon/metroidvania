// MOBILE §3.4 操作の設定（localStorage `tsumugi_touch_v1`。セーブデータとは別キー）
export type Quality = 'hi' | 'std' | 'low';
export interface TouchSettings {
  version: 1;
  size: number;      // ボタンの大きさ倍率 0.8〜1.3
  opacity: number;   // 通常時の不透明度 0.2〜0.8
  mirror: boolean;   // 左右反転（左利き）
  stick: 'float' | 'fixed';
  layout: Record<string, [number, number]>; // ボタン id → [dx, dy]（§2.3 の座標系。未設定は既定）
  vibrate: boolean;
  quality: Quality;
  tutorialDone: boolean;
  /** iOS の「ホーム画面に追加」の札を出したか（§6.3。二度目以降は出さない） */
  iosHint: boolean;
}
export const TOUCH_KEY = 'tsumugi_touch_v1';
export const SIZES = [0.8, 0.9, 1.0, 1.15, 1.3];
export const QUALITIES: Quality[] = ['hi', 'std', 'low'];
const DEF: TouchSettings = { version: 1, size: 1.0, opacity: 0.4, mirror: false, stick: 'float', layout: {}, vibrate: false, quality: 'std', tutorialDone: false, iosHint: false };

function load(): TouchSettings {
  try {
    const raw = localStorage.getItem(TOUCH_KEY);
    if (!raw) return { ...DEF, layout: {} };
    const o = JSON.parse(raw);
    const s: TouchSettings = { ...DEF, ...o, version: 1 };
    if (!SIZES.includes(s.size)) s.size = 1.0;
    s.opacity = Math.max(0.2, Math.min(0.8, Math.round(Number(s.opacity) * 10) / 10 || 0.4));
    if (!QUALITIES.includes(s.quality)) s.quality = 'std';
    if (s.stick !== 'fixed') s.stick = 'float';
    if (!s.layout || typeof s.layout !== 'object') s.layout = {};
    return s;
  } catch { return { ...DEF, layout: {} }; }
}
export const touchCfg: TouchSettings = load();
export function saveTouchCfg() { try { localStorage.setItem(TOUCH_KEY, JSON.stringify(touchCfg)); } catch { /* 保存できない環境では黙って諦める */ } }
