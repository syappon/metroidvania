// tools/*.ts を esbuild でバンドルして Node で実行する
import { build } from 'esbuild';
import { pathToFileURL } from 'url';
import fs from 'fs';
const name = process.argv[2];
if (!name) { console.error('usage: node tools/run.mjs <validate|solve>'); process.exit(2); }
fs.mkdirSync('.cache', { recursive: true });
const out = `.cache/${name}.mjs`;
await build({ entryPoints: [`tools/${name}.ts`], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'warning' });
await import(pathToFileURL(out).href + '?t=' + Date.now());
