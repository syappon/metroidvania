// 古いブラウザ対策と、起動後に出た例外の画面表示（スマホで原因を見えるようにする）
// main.ts の先頭で import する（ほかのモジュールより先に評価させる）
const proto = (typeof CanvasRenderingContext2D !== 'undefined' ? CanvasRenderingContext2D.prototype : null) as any;
if (proto && typeof proto.roundRect !== 'function') {
  // Safari 15 以前・Chrome 98 以前に無い。r は数値だけ受ける（このゲームの呼び方）
  proto.roundRect = function (x: number, y: number, w: number, h: number, r: number | number[] = 0) {
    let rr = Array.isArray(r) ? (r[0] ?? 0) : r;
    rr = Math.max(0, Math.min(rr, Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + rr, y);
    this.arcTo(x + w, y, x + w, y + h, rr); this.arcTo(x + w, y + h, x, y + h, rr);
    this.arcTo(x, y + h, x, y, rr); this.arcTo(x, y, x + w, y, rr); this.closePath();
  };
}
const OffC = (globalThis as any).OffscreenCanvasRenderingContext2D;
if (OffC && typeof OffC.prototype.roundRect !== 'function' && proto) OffC.prototype.roundRect = proto.roundRect;

let shown = 0;
function showError(msg: string) {
  if (shown++ > 2 || typeof document === 'undefined') return;
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99;background:#1a1411;color:#f0e6d0;font:12px/1.4 monospace;padding:8px;border:1px solid #c0392b;white-space:pre-wrap;pointer-events:none';
  d.textContent = 'エラー（スクショを送ってください）\n' + msg.slice(0, 400) + '\n' + navigator.userAgent;
  (document.body || document.documentElement).appendChild(d);
}
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => showError(`${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}:${e.colno}`));
  window.addEventListener('unhandledrejection', (e) => { const r: any = (e as any).reason; if (r && r.name === 'NotAllowedError') return; showError('promise: ' + (r && (r.stack || r.message) || String(r))); });
}
export {};
