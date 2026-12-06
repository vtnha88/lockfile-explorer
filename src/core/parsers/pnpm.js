import { load as loadYaml } from 'js-yaml';
import { tr } from '../../shared/i18n.js';
import { GraphBuilder, ROOT_KEY } from './builder.js';
import { finalize } from './finalize.js';

/* ---------- pnpm-lock.yaml (v5.x, v6, v9) ---------- */

export function parsePnpm(text, file) {
  let doc;
  try { doc = loadYaml(text, { json: true }); } catch (e) { throw new Error(`${file}: ${tr('YAML không hợp lệ', 'invalid YAML')} (${e.message.split('\n')[0]})`); }
  if (!doc || doc.lockfileVersion == null) throw new Error(`${file}: ${tr('không phải pnpm-lock.yaml', 'not a pnpm-lock.yaml')}`);
  const ver = parseFloat(doc.lockfileVersion);
  const v5 = ver < 6;
  const pk = doc.packages || {};
  const snaps = doc.snapshots || null; // v9: dependency info lives in snapshots
  const depSrc = snaps || pk;
  const g = new GraphBuilder();
  g.node(ROOT_KEY, 'root', '');

  // "/@babel/core@7.0.0(supports-color@5.5.0)" | "/lodash/4.17.21_react@18.2.0" | "lodash@4.17.21"
  const parseKey = (key) => {
    let k = key.startsWith('/') ? key.slice(1) : key;
    if (v5) {
      const i = k.lastIndexOf('/', k.indexOf('_') < 0 ? k.length : k.indexOf('_'));
      const name = k.slice(0, i);
      return { name, version: k.slice(i + 1).split('_')[0] };
    }
    k = k.replace(/\(.*$/, '');
    const i = k.indexOf('@', 1);
    return { name: k.slice(0, i), version: k.slice(i + 1) };
  };
  const idxOfKey = new Map();
  const nodeOfKey = (key) => {
    let i = idxOfKey.get(key);
    if (i !== undefined) return i;
    const { name, version } = parseKey(key);
    i = g.node(name + '@' + version, name, version);
    idxOfKey.set(key, i);
    const meta = pk[key] || pk[key.replace(/\(.*$/, '')] || {};
    if (meta.resolution?.tarball && !g.resolved[i]) g.resolved[i] = meta.resolution.tarball;
    if (meta.license && !g.license[i]) g.license[i] = meta.license;
    const s = depSrc[key] || meta;
    if (!snaps) g.setDev(i, s.dev === true);
    if (s.optional || meta.optional) g.optional[i] = true;
    return i;
  };
  const importerIdx = new Map([['.', 0]]);
  const findKey = (name, ref) => {
    if (typeof ref === 'object' && ref) ref = ref.version;
    if (ref == null) return null;
    ref = String(ref);
    if (ref.startsWith('link:') || ref.startsWith('workspace:')) return null;
    const cands = ref.startsWith('/') ? [ref] : v5 ? [`/${name}/${ref}`] : snaps ? [`${name}@${ref}`, ref] : [`/${name}@${ref}`, '/' + ref];
    for (const c of cands) if (depSrc[c] || pk[c]) return c;
    return null;
  };
  const linkTarget = (from, ref) => {
    if (typeof ref === 'object' && ref) ref = ref.version;
    if (typeof ref !== 'string' || !ref.startsWith('link:')) return null;
    const parts = (from === '.' ? [] : from.split('/'));
    for (const seg of ref.slice(5).split('/')) { if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg); }
    return importerIdx.get(parts.join('/') || '.') ?? null;
  };

  const importers = doc.importers || { '.': doc };
  for (const path in importers) if (path !== '.') {
    const i = g.node('\u0000ws:' + path, path, 'workspace');
    importerIdx.set(path, i);
  }
  for (const path in importers) {
    const imp = importers[path] || {};
    const i = importerIdx.get(path);
    if (i !== 0) g.rootEdge(i, 'workspace');
    for (const [field, kind] of [['dependencies', 'prod'], ['optionalDependencies', 'optional'], ['devDependencies', 'dev']]) {
      for (const name in imp[field] || {}) {
        const ref = imp[field][name];
        const key = findKey(name, ref);
        const j = key ? nodeOfKey(key) : linkTarget(path, ref);
        if (j == null) { g.unresolved++; continue; }
        const spec = ref && typeof ref === 'object' ? ref.specifier : undefined;
        if (i === 0) g.rootEdge(j, kind, spec); else g.edge(i, j, spec);
      }
    }
  }
  for (const key in depSrc) {
    const e = depSrc[key] || {};
    const i = nodeOfKey(key);
    for (const field of ['dependencies', 'optionalDependencies']) {
      for (const name in e[field] || {}) {
        const k2 = findKey(name, e[field][name]);
        if (k2) g.edge(i, nodeOfKey(k2)); else g.unresolved++;
      }
    }
  }
  return finalize(g, { format: `pnpm-lock.yaml v${doc.lockfileVersion}`, file, hasDevInfo: true, deriveDev: !!snaps });
}
