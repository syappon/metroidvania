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

const BTN_IDS = ['jump', 'attack', 'dash', 'hook', 'dye', 'heal'];
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** 読み込んだ値を型ごとに検査し、不正な項目は既定値にする（壊れた設定で起動不能にならない: レビュー mobile-1 中-1・軽-1） */
export function sanitizeTouchCfg(o: unknown): TouchSettings {
  const s: TouchSettings = { ...DEF, layout: {} };
  if (!o || typeof o !== 'object' || Array.isArray(o)) return s;
  const r = o as Record<string, unknown>;
  if (isNum(r.size) && SIZES.includes(r.size)) s.size = r.size;
  if (isNum(r.opacity)) s.opacity = Math.max(0.2, Math.min(0.8, Math.round(r.opacity * 10) / 10));
  if (typeof r.quality === 'string' && (QUALITIES as string[]).includes(r.quality)) s.quality = r.quality as Quality;
  s.stick = r.stick === 'fixed' ? 'fixed' : 'float';
  s.mirror = r.mirror === true;
  s.vibrate = r.vibrate === true;
  s.tutorialDone = r.tutorialDone === true;
  s.iosHint = r.iosHint === true;
  // layout: 既知のボタン id で、[有限の数, 有限の数] の要素だけ残す（他は既定の位置）
  const L = r.layout;
  if (L && typeof L === 'object' && !Array.isArray(L)) {
    for (const id of BTN_IDS) {
      const v = (L as Record<string, unknown>)[id];
      if (Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1])) s.layout[id] = [v[0], v[1]];
    }
  }
  return s;
}
function load(): TouchSettings {
  try {
    const raw = localStorage.getItem(TOUCH_KEY);
    if (!raw) return sanitizeTouchCfg(null);
    return sanitizeTouchCfg(JSON.parse(raw));
  } catch { return sanitizeTouchCfg(null); }
}
export const touchCfg: TouchSettings = load();
export function saveTouchCfg() { try { localStorage.setItem(TOUCH_KEY, JSON.stringify(touchCfg)); } catch { /* 保存できない環境では黙って諦める */ } }
