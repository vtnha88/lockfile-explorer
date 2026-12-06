// Builds dist/index.html: one self-contained file (React, D3, Lucide, worker and CSS inlined).
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const common = { bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'none' };
const worker = await build({ ...common, entryPoints: ['src/worker/lockfile.worker.js'] });
const app = await build({
  ...common,
  entryPoints: ['src/main.jsx'],
  jsx: 'automatic',
  define: { __WORKER_SOURCE__: JSON.stringify(worker.outputFiles[0].text), 'process.env.NODE_ENV': '"production"' },
});
const css = execSync('npx tailwindcss -i src/index.css --minify', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const js = app.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync('src/template.html', 'utf8').replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => js);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log(`dist/index.html  ${(html.length / 1024).toFixed(0)} KB`);
