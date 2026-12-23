// MOBILE §6.1.2: src/mobile/icon.ts の drawIcon を Playwright の Chromium で各サイズのキャンバスに描かせ、PNG を dist/ に保存する。
// Playwright が無い環境では何もしない（ビルドは止めない）
import { build } from 'esbuild';
import fs from 'fs';
import { createRequire } from 'module';

export async function genIcons(outDir = 'dist') {
  let chromium;
  try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch {
    try { ({ chromium } = await import('playwright')); } catch { console.warn('gen-icons: playwright が無いのでアイコンを作らない'); return false; }
  }
  const r = await build({ stdin: { contents: "import { drawIcon } from './src/mobile/icon'; (window as any).drawIcon = drawIcon;", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'es2020' });
  const js = r.outputFiles[0].text;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<!DOCTYPE html><html><body></body></html>');
    await page.addScriptTag({ content: js });
    const list = [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['icon-maskable-512.png', 512, true], ['apple-touch-icon-180.png', 180, false]];
    for (const [name, size, mask] of list) {
      const b64 = await page.evaluate(([size, mask]) => {
        const c = document.createElement('canvas'); c.width = size; c.height = size;
        window.drawIcon(c.getContext('2d'), size, mask);
        return c.toDataURL('image/png').split(',')[1];
      }, [size, mask]);
      fs.writeFileSync(`${outDir}/${name}`, Buffer.from(b64, 'base64'));
    }
  } finally { await browser.close(); }
  return true;
}
if (import.meta.url === `file://${process.argv[1]}`) { fs.mkdirSync('dist', { recursive: true }); await genIcons('dist'); }
