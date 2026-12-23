// MOBILE §6 PWA・端末の扱い: Service Worker 登録、全画面、画面スリープ防止、記録の永続化。
// どれも機能検出で、失敗は握りつぶす（file:// や成果物ページでも単一 HTML として壊れない）
import { resumeAudio } from '../audio';

export const isIOS = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
export function isStandalone(): boolean {
  try {
    return !!(navigator as any).standalone || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches;
  } catch { return false; }
}

/** https: か localhost のときだけ、かつ iframe の中（成果物ページ）でないときだけ登録。sw.js が無ければ登録しない */
export function registerSW() {
  try {
    if (!('serviceWorker' in navigator)) return;
    const okProto = location.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    if (!okProto || window.top !== window.self) return;
    fetch('sw.js', { method: 'HEAD', cache: 'no-store' })
      .then((r) => { if (r.ok) return navigator.serviceWorker.register('sw.js').then(() => undefined); return undefined; })
      .catch(() => { /* 握りつぶす */ });
  } catch { /* 握りつぶす */ }
}

let wake: any = null;
export function requestWakeLock() {
  try {
    const wl = (navigator as any).wakeLock;
    if (!wl || document.visibilityState !== 'visible') return;
    if (wake && !wake.released) return;
    wl.request('screen').then((s: any) => { wake = s; }).catch(() => { /* 未対応・拒否 */ });
  } catch { /* 無し */ }
}

let persisted = false;
/** 最初のタップ（§6.3）: 音の開始、全画面（Android）、画面スリープ防止、記録の永続化。iOS の非ホーム画面起動なら札を出すかを返す */
export function firstTap(): { iosHint: boolean } {
  resumeAudio();
  requestWakeLock();
  if (!persisted) {
    persisted = true;
    try { const st = (navigator as any).storage; if (st && typeof st.persist === 'function') st.persist().catch(() => {}); } catch { /* 無し */ }
  }
  if (!isIOS && !isStandalone()) {
    try {
      const el = document.documentElement as any;
      const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null;
      if (p && typeof p.then === 'function') p.then(() => { try { (screen.orientation as any)?.lock?.('landscape')?.catch?.(() => {}); } catch { /* 無し */ } }).catch(() => {});
    } catch { /* 無し */ }
  }
  return { iosHint: isIOS && !isStandalone() };
}
