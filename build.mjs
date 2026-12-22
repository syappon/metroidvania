import { build } from 'esbuild';
import fs from 'fs';
const r = await build({ entryPoints: ['src/main.ts'], bundle: true, write: false, format: 'iife', target: 'es2020', minify: false, legalComments: 'none' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>綻び織りのツムギ</title>
<meta name="claude:search" content="ほどけかけた巨大な織物の世界を糸巻き人形で探索する、2D横スクロールのメトロイドヴァニア。8つのエリアを巡り、二段ジャンプ・ダッシュ・グラップル・色の染め替えなどの能力を集めて道を開き、8体のボスを倒す。キーボードで遊ぶ、図形で描いたシンプルなアクション探索ゲーム。">
<style>
html,body{margin:0;height:100%;background:#0b0907;overflow:hidden}
body{display:flex;align-items:center;justify-content:center}
canvas{image-rendering:pixelated;image-rendering:crisp-edges;display:block}
</style>
</head>
<body>
<canvas id="game" width="960" height="544"></canvas>
<script>
${js}
</script>
</body>
</html>
`;
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(1) + ' KB');
