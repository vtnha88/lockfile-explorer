// Visual check: screenshots dist/index.html in every theme × language × view, driving headless Chrome
// over the DevTools Protocol (no Playwright needed; Node ≥ 22 for the built-in WebSocket).
// Usage: npm run build && npm run shots   → shots/<view>-<theme>-<lang>.png
// Set CHROME=/path/to/chrome if it is not in the default macOS location.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import vi from '../src/locales/vi.js';

// buttons are found by their label in either language
const DUP_LABEL = ['Find Duplicates', vi['Find Duplicates']].join('|');

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(CHROME)) { console.error(`Chrome not found at ${CHROME} — set CHROME=...`); process.exit(1); }
const out = resolve('shots');
mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'lfe-chrome-'));
const PORT = 9300 + Math.floor(Math.random() * 500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- views: each step is an expression run in the page, then we wait for `until` (or a fixed delay)
const H = `const $btn = (re) => [...document.querySelectorAll('button')].find((b) => re.test(b.textContent));
  const typeInto = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };`;
const loadSample = { run: `$btn(/Sample/).click()`, until: `!!document.querySelector('canvas') && !document.querySelector('.animate-spin')` };
const VIEWS = {
  home: [],
  tree: [loadSample],
  inspector: [loadSample,
    { run: `typeInto(document.querySelector('input[placeholder]'), 'react')`, until: `document.querySelectorAll('li button').length > 0` },
    { run: `document.querySelector('li button').click()`, until: `!!document.querySelector('aside')` }],
  treemap: [loadSample, { run: `document.querySelectorAll('[role=tab]')[1].click()`, until: `!!document.getElementById('treemap-svg')` }],
  'size-source': [loadSample, { run: `document.querySelectorAll('[role=tab]')[1].click()`, until: `!!document.getElementById('treemap-svg')` },
    { run: `document.querySelectorAll('[role=radio]')[1].click()`, until: `$btn(/node_modules/) != null` }],
  'size-treemap': [loadSample, { run: `document.querySelectorAll('[role=tab]')[1].click()`, until: `!!document.getElementById('treemap-svg')` },
    { run: `document.querySelectorAll('[role=radio]')[1].click()`, until: `$btn(/registry/) != null` },
    { run: `$btn(/registry/).click()`, until: `!!document.getElementById('treemap-svg') || !!document.querySelector('[role=alert]')`, timeout: 60000 }],
  list: [loadSample, { run: `document.querySelectorAll('[role=tab]')[2].click()`, until: `!!document.querySelector('[role=table] [role=row]')` },
    { run: `document.querySelectorAll('[role=table] [role=row]')[2].click()`, until: `!!document.querySelector('aside h2')` }],
  duplicates: [loadSample, { run: `$btn(new RegExp(${JSON.stringify(DUP_LABEL)})).click()`, until: `!!document.querySelector('section.absolute')` }],
};

// ---- minimal CDP client
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`, '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
let wsUrl;
for (let k = 0; k < 50 && !wsUrl; k++) {
  await sleep(200);
  try { wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* not up yet */ }
}
if (!wsUrl) { chrome.kill(); console.error('Could not connect to Chrome'); process.exit(1); }
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const waiting = new Map();
const errors = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && waiting.has(m.id)) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
});
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expr) => (await send('Runtime.evaluate', { expression: `(() => { ${H}; return (${expr}); })()`, returnByValue: true })).result.value;
const waitFor = async (expr, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await evaluate(expr).catch(() => false)) return true; await sleep(100); } return false; };

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 860, deviceScaleFactor: 1, mobile: false });
const url = 'file://' + resolve('dist/index.html');

let failed = 0;
for (const theme of ['dark', 'light']) for (const lang of ['vi', 'en']) for (const [view, steps] of Object.entries(VIEWS)) {
  const name = `${view}-${theme}-${lang}`;
  errors.length = 0;
  const problems = [];
  await send('Page.navigate', { url });
  await waitFor(`document.readyState === 'complete'`);
  await evaluate(`(localStorage.setItem('lockfile-explorer:theme', '${theme}'), localStorage.setItem('lockfile-explorer:lang', '${lang}'), 1)`);
  await send('Page.reload');
  await sleep(300);
  if (!(await waitFor(`!!document.querySelector('header')`))) problems.push('app did not start');
  for (const s of steps) {
    try { await evaluate(s.run); } catch (e) { problems.push(`step failed: ${e.message}`); break; }
    if (!(await waitFor(s.until, s.timeout))) { problems.push(`timed out waiting for: ${s.until}`); break; }
  }
  await sleep(600); // let canvas transitions settle
  const actual = await evaluate(`document.documentElement.dataset.theme + '/' + document.documentElement.lang`);
  if (actual !== `${theme}/${lang}`) problems.push(`expected ${theme}/${lang}, page is ${actual}`);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(out, name + '.png'), Buffer.from(data, 'base64'));
  problems.push(...errors.map((e) => `console: ${e}`));
  if (problems.length) failed++;
  console.log(`${problems.length ? '✗' : '✓'} ${name}.png${problems.map((p) => '\n    ' + p).join('')}`);
}

ws.close(); chrome.kill();
try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold files */ }
console.log(`\n${failed ? failed + ' failed' : 'all ok'} → ${out}`);
process.exit(failed ? 1 : 0);
