// Records the README demo: an animated GIF of dist/index.html plus a few full-size screenshots.
//
//   npm run build
//   node scripts/record-demo.mjs <package-lock.json> <older package-lock.json> <its node_modules> [out dir]
//
// The README images were made from a project containing only `express` (lockfile of ^4.19.2,
// compared with a lockfile of 4.17.1). See "Real-world example" in the README for how to set it up.
// Needs Chrome (set CHROME=… if it is not in the default macOS location) and Node ≥ 22.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PNG } from 'pngjs';
import gifenc from 'gifenc';
const { GIFEncoder, quantize, applyPalette } = gifenc;

const [lock, oldLock, nodeModules, outDir = 'docs/images'] = process.argv.slice(2);
if (!nodeModules) { console.error('usage: node scripts/record-demo.mjs <lockfile> <older lockfile> <node_modules dir> [out dir]'); process.exit(1); }
const repo = resolve(new URL('..', import.meta.url).pathname);
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
mkdirSync(outDir, { recursive: true });
const W = 1280, H = 760, SCALE = 0.6;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=9871', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'lfe-gif-'))}`, 'about:blank'], { stdio: 'ignore' });
let ws;
for (let k = 0; k < 50 && !ws; k++) { await sleep(200); try { const u = (await (await fetch('http://127.0.0.1:9871/json/list')).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; if (u) ws = new WebSocket(u); } catch {} }
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0; const wait = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') console.log('EXC', m.params.exceptionDetails.exception?.description); });
const send = (method, params = {}) => new Promise((r) => { const id = ++seq; wait.set(id, (m) => r(m.result || m.error)); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.value;
const until = async (x, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(x)) return true; await sleep(120); } throw new Error('timeout: ' + x); };
const setFiles = async (sel, files) => { const { root } = await send('DOM.getDocument'); const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: sel }); return send('DOM.setFileInputFiles', { nodeId, files }); };
const H_ = `const $btn = (re) => [...document.querySelectorAll('button')].find((b) => re.test(b.textContent));
  const typeInto = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };`;
const run = (code) => ev(`(() => { ${H_}; ${code}; return true; })()`);

await send('Runtime.enable'); await send('DOM.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'file://' + resolve(repo, 'dist/index.html') });
await until(`!!document.querySelector('#file-input')`);
await ev(`localStorage.setItem('lockfile-explorer:theme','dark'); localStorage.setItem('lockfile-explorer:lang','en'); location.reload(); true`);
await sleep(800); await until(`!!document.querySelector('#file-input')`);

// ---- frames: hold(ms) = one frame shown for ms; burst(n) = n quick frames to capture a transition
const frames = []; // { rgba, w, h, delay }
async function grab(delay) {
  const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale: SCALE } });
  const png = PNG.sync.read(Buffer.from(data, 'base64'));
  frames.push({ rgba: png.data, w: png.width, h: png.height, delay });
}
/** Full-size PNG of the current screen. */
async function still(name) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(outDir, name + '.png'), Buffer.from(data, 'base64'));
}
const hold = (ms) => grab(ms);
const burst = async (n, gap = 110) => { for (let k = 0; k < n; k++) { await grab(gap); await sleep(gap); } };

await hold(1400);                                            // start screen
await setFiles('#file-input', [lock]);
await until(`!!document.querySelector('canvas')`); await burst(4); await hold(1200);
await run(`(() => { const r = document.getElementById('depth'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(r, '2'); r.dispatchEvent(new Event('input', { bubbles: true })); })()`);
await burst(5); await hold(1400);
await still('tree');
await run(`typeInto(document.querySelector('input[placeholder]'), 'send')`);
await sleep(350); await run(`document.querySelector('li button').click()`);
await burst(5); await sleep(900); await hold(2200);         // traced path + inspector
await still('inspector');
await run(`$btn(/Find Duplicates/).click()`); await sleep(500); await hold(2200);
await still('duplicates');
await run(`$btn(/Find Duplicates/).click()`);
await setFiles('#compare-input', [oldLock]);
await until(`!!document.querySelector('[aria-label="Lockfile comparison"]')`); await sleep(500); await hold(2400);
await still('compare');
await run(`document.querySelector('[aria-label="Close comparison"]').click()`);
await run(`document.querySelectorAll('[role=tab]')[1].click()`); await sleep(500); await hold(1200);
await run(`document.querySelectorAll('[role=radio]')[1].click()`); await sleep(400); await hold(1200);
await setFiles('input[webkitdirectory]', [nodeModules]);
await until(`!!document.getElementById('treemap-svg') && /measured/.test(document.body.textContent)`, 30000); await sleep(500); await hold(2600);
await still('treemap-size');
await run(`document.querySelectorAll('[role=tab]')[2].click()`); await sleep(500); await hold(2000);
await run(`document.querySelector('[aria-label="Light theme"]').click()`); await sleep(400); await hold(1800);
await still('list-light');

// ---- encode: one shared palette from a sample of frames keeps colours stable and the file small
const sample = [];
for (const f of frames.filter((_, k) => k % 3 === 0)) for (let p = 0; p < f.rgba.length; p += 4 * 7) sample.push(f.rgba[p], f.rgba[p + 1], f.rgba[p + 2], 255);
const palette = quantize(new Uint8Array(sample), 256);
const gif = GIFEncoder();
for (const f of frames) gif.writeFrame(applyPalette(f.rgba, palette), f.w, f.h, { palette, delay: f.delay });
gif.finish();
writeFileSync(join(outDir, 'demo.gif'), gif.bytes());
console.log('frames', frames.length, 'gif KB', Math.round(gif.bytes().length / 1024));
ws.close(); chrome.kill();
