// Per-package size + license for the whole graph, from one of two sources:
//   'registry' – npm registry metadata (dist.unpackedSize), one request per name@version (cached)
//   'disk'     – a real node_modules folder picked by the user, measured file by file
// Result: { source, bytes: Float64Array (NaN = unknown), copies: Uint16Array, license: string[],
//           known, total, diskBytes, extraneous }
import { pkgInfo, isNetworkDown } from './registry.js';
import { mapLimit } from '../shared/async.js';
import { normalizeLicense } from '../shared/license.js';
import { tr } from '../shared/i18n.js';

const blank = (g, source) => {
  const N = g.name.length;
  const bytes = new Float64Array(N).fill(NaN);
  bytes[0] = 0;
  return { source, bytes, copies: new Uint16Array(N), license: g.license.slice(), known: 0, total: N - 1, diskBytes: 0, extraneous: 0 };
};

/** Registry lookup that turns "no data" and non-network errors into null, but lets network failures through. */
export async function lookup(name, version) {
  try { return await pkgInfo(name, version); }
  catch (e) { if (isNetworkDown(e)) throw e; return null; }
}

/** Size + license of every package from the registry. Rejects if the registry can't be reached. */
export async function loadFromRegistry(g, onProgress = () => {}, isLive = () => true) {
  const d = blank(g, 'registry');
  const indices = Array.from({ length: g.name.length - 1 }, (_, k) => k + 1);
  await mapLimit(indices, 12, async (i) => {
    const v = await lookup(g.name[i], g.version[i]);
    if (v && v.bytes != null) { d.bytes[i] = v.bytes; d.copies[i] = 1; d.known++; d.diskBytes += v.bytes; }
    if (v && !d.license[i] && v.license) d.license[i] = v.license;
  }, { onProgress, isLive, every: 20 });
  return d;
}

/** Sum of registry sizes over some packages (e.g. everything below one package). */
export async function sumSizes(g, indices, onProgress = () => {}, isLive = () => true) {
  let bytes = 0, known = 0, unknown = 0;
  await mapLimit(indices, 8, async (i) => {
    const v = await lookup(g.name[i], g.version[i]);
    if (v && v.bytes != null) { bytes += v.bytes; known++; } else unknown++;
  }, { onProgress, isLive });
  return { bytes, known, unknown };
}

/**
 * Root folder of the package a file belongs to, from its path inside the picked folder:
 * the segment(s) after the last "node_modules" ("@scope/name" counts as one).
 * "proj/node_modules/a/node_modules/@s/b/lib/x.js" → "proj/node_modules/a/node_modules/@s/b"
 */
export function packageRootOf(path) {
  const seg = path.split('/');
  let end = -1;
  for (let k = 0; k < seg.length - 1; k++) {
    if (seg[k] !== 'node_modules') continue;
    const name = seg[k + 1];
    if (!name || name.startsWith('.')) continue; // .bin, .cache, .pnpm, .package-lock.json
    const e = name.startsWith('@') ? k + 2 : k + 1;
    if (e < seg.length - 1) end = e; // must have a file below it
  }
  return end < 0 ? null : seg.slice(0, end + 1).join('/');
}

/**
 * files: [{ path, size, text?: () => Promise<string> }] (path = webkitRelativePath).
 * Sums every file under each package folder (nested node_modules excluded, they are packages
 * of their own), reads each package.json for name + version and matches it to the graph.
 */
export async function loadFromDisk(g, files, onProgress = () => {}) {
  const d = blank(g, 'disk');
  const roots = new Map(); // root -> { bytes, pkg }
  let n = 0;
  for (const f of files) {
    const root = packageRootOf(f.path);
    if (!root) continue;
    let r = roots.get(root);
    if (!r) roots.set(root, (r = { bytes: 0, pkg: null }));
    r.bytes += f.size;
    if (f.path === root + '/package.json') r.pkg = f;
    if (++n % 5000 === 0) onProgress(n, files.length, 'scan');
  }
  if (!roots.size) throw new Error(tr('Thư mục này không có node_modules. Hãy chọn thư mục node_modules hoặc thư mục dự án chứa nó.', 'No node_modules found in that folder. Pick node_modules itself or the project folder containing it.'));

  const idxOf = new Map();
  for (let i = 1; i < g.name.length; i++) idxOf.set(`${g.name[i]}@${g.version[i]}`, i);
  let k = 0;
  for (const [, r] of roots) {
    if (++k % 200 === 0) onProgress(k, roots.size, 'read');
    if (!r.pkg) continue;
    let j;
    try { j = JSON.parse(await r.pkg.text()); } catch { continue; }
    if (!j || !j.name) continue;
    d.diskBytes += r.bytes;
    const i = idxOf.get(`${j.name}@${j.version}`);
    if (i == null) { d.extraneous++; continue; }
    if (Number.isNaN(d.bytes[i])) { d.bytes[i] = r.bytes; d.known++; }
    d.copies[i]++;
    const lic = normalizeLicense(j.license ?? j.licenses);
    if (!d.license[i] && lic) d.license[i] = lic;
  }
  onProgress(roots.size, roots.size, 'read');
  return d;
}

/** Subtree byte totals over the BFS spanning tree (each package counted once, unknown = 0). */
export function spanningBytes(bfs, data) {
  const w = new Float64Array(data.bytes.length);
  for (let h = bfs.order.length - 1; h >= 0; h--) {
    const v = bfs.order[h];
    const b = data.bytes[v];
    w[v] += Number.isNaN(b) ? 0 : b;
    if (v !== 0) w[bfs.parent[v]] += w[v];
  }
  return w;
}
