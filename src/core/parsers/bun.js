import { tr } from '../../shared/i18n.js';
import { parseLockObject } from './npm.js';

/* ---------- bun: bun.lock (text, JSON with trailing commas) ---------- */
// Packages are keyed by install path ("b/c" = c nested under b, like node_modules), so the
// file is converted to a package-lock v3 "packages" map and handed to the npm parser.
// bun.lock has no dev flags: anything not reachable from prod/optional roots is dev.

/** "a/@s/x/c" → ["a", "@s/x", "c"] */
export function splitBunKey(key) {
  const seg = key.split('/'), out = [];
  for (let k = 0; k < seg.length; k++) out.push(seg[k].startsWith('@') && k + 1 < seg.length ? seg[k] + '/' + seg[++k] : seg[k]);
  return out;
}

export function parseBun(text, file) {
  let j;
  try { j = JSON.parse(text.replace(/,(\s*[}\]])/g, '$1')); }
  catch (e) { throw new Error(`${file}: ${tr('bun.lock không hợp lệ', 'invalid bun.lock')} (${e.message})`); }
  const pk = j.packages || {};
  const ws = (j.workspaces && j.workspaces['']) || {};
  const identOf = (k) => { const id = String((pk[k] || [])[0] || k); const at = id.lastIndexOf('@'); return at > 0 ? [id.slice(0, at), id.slice(at + 1)] : [id, '']; };
  const metaOf = (k) => { const m = pk[k] && pk[k][2]; return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; };
  const resolve = (fromNames, dep) => {
    for (let n = fromNames.length; n >= 0; n--) {
      const key = [...fromNames.slice(0, n), dep].join('/');
      if (pk[key]) return key;
    }
    return null;
  };
  // prod reachability (node resolution from each package's own position)
  const prod = new Set();
  const stack = [];
  for (const d of [...Object.keys(ws.dependencies || {}), ...Object.keys(ws.optionalDependencies || {})]) { const k = resolve([], d); if (k) stack.push(k); }
  while (stack.length) {
    const k = stack.pop();
    if (prod.has(k)) continue;
    prod.add(k);
    const m = metaOf(k), names = splitBunKey(k);
    for (const d of [...Object.keys(m.dependencies || {}), ...Object.keys(m.optionalDependencies || {})]) { const t = resolve(names, d); if (t && !prod.has(t)) stack.push(t); }
  }
  const packages = { '': { name: ws.name, version: ws.version, dependencies: ws.dependencies, devDependencies: ws.devDependencies, optionalDependencies: ws.optionalDependencies, peerDependencies: ws.peerDependencies } };
  for (const k in pk) {
    const [name, version] = identOf(k);
    const m = metaOf(k);
    const resolved = typeof pk[k][1] === 'string' && /^https?:/.test(pk[k][1]) ? pk[k][1] : undefined;
    packages[splitBunKey(k).map((n) => 'node_modules/' + n).join('/')] = {
      name, version: version.replace(/^npm:/, ''), resolved,
      dependencies: m.dependencies, optionalDependencies: m.optionalDependencies, peerDependencies: m.peerDependencies,
      dev: !prod.has(k),
    };
  }
  const r = parseLockObject({ name: ws.name || 'root', version: ws.version || '', lockfileVersion: 3, packages }, null, file);
  r.meta.format = `bun.lock v${j.lockfileVersion ?? '?'}`;
  return r;
}
