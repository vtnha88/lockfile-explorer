import { tr } from '../../shared/i18n.js';
import { normalizeLicense as licenseOf } from '../../shared/license.js';
import { GraphBuilder, ROOT_KEY } from './builder.js';
import { finalize } from './finalize.js';

/* ---------- npm: package-lock.json v1 / v2 / v3 ---------- */

export function parseLockObject(lock, pkgJson, file) {
  const v = lock.lockfileVersion;
  const g = new GraphBuilder();
  const rootName = lock.name || pkgJson?.name || 'root';
  g.node(ROOT_KEY, rootName, lock.version || pkgJson?.version || '');
  let heuristicRoot = false;
  if (lock.packages && v >= 2) parsePackagesMap(lock.packages, g);
  else if (lock.dependencies) heuristicRoot = parseV1(lock.dependencies, g, pkgJson);
  else throw new Error(tr('package-lock.json không có trường "packages" hoặc "dependencies".', 'package-lock.json has no "packages" or "dependencies" field.'));
  return finalize(g, { format: `package-lock.json v${v}`, file, hasDevInfo: true, heuristicRoot });
}

function parsePackagesMap(pk, g) {
  const nameFromPath = (p) => { const i = p.lastIndexOf('node_modules/'); return i < 0 ? p.split('/').pop() : p.slice(i + 13); };
  const real = (p) => { let e = pk[p], n = 0; while (e && e.link && e.resolved != null && n++ < 8) { p = e.resolved; e = pk[p]; } return p; };
  const idxOfPath = new Map([['', 0]]);
  const nodeFor = (p) => {
    let i = idxOfPath.get(p);
    if (i !== undefined) return i;
    const e = pk[p] || {};
    const name = e.name || nameFromPath(p);
    const ver = e.version || (p.includes('node_modules/') ? '' : 'workspace');
    i = g.node(name + '@' + ver, name, ver);
    idxOfPath.set(p, i);
    if (!g.license[i]) g.license[i] = licenseOf(e.license);
    if (e.resolved && !g.resolved[i]) g.resolved[i] = e.resolved;
    g.setDev(i, e.dev === true);
    if (e.optional) g.optional[i] = true;
    return i;
  };
  // Node's module resolution: look in ./node_modules, then walk up the nesting.
  const resolve = (from, dep) => {
    let base = from;
    for (;;) {
      const c = (base ? base + '/' : '') + 'node_modules/' + dep;
      if (pk[c]) return real(c);
      if (!base) return null;
      const k = base.lastIndexOf('/node_modules/');
      base = k >= 0 ? base.slice(0, k) : '';
    }
  };
  const root = pk[''] || {};
  g.license[0] = licenseOf(root.license);
  for (const p in pk) {
    const e = pk[p];
    if (e.link) {
      // top-level workspace links hang off the root
      if (/^node_modules\/(@[^/]+\/)?[^/]+$/.test(p) && e.resolved != null && !String(e.resolved).includes('node_modules/')) {
        g.rootEdge(nodeFor(real(p)), 'workspace');
      }
      continue;
    }
    const i = nodeFor(p);
    const isProject = !p.includes('node_modules/');
    const add = (obj, kind) => {
      if (!obj) return;
      for (const d in obj) {
        const t = resolve(p, d);
        if (t == null) { if (kind !== 'peer') g.unresolved++; continue; }
        const j = nodeFor(t);
        if (i === 0) g.rootEdge(j, kind, obj[d]); else g.edge(i, j, obj[d]);
      }
    };
    add(e.dependencies, 'prod');
    add(e.optionalDependencies, 'optional');
    add(e.peerDependencies, 'peer');
    if (isProject) add(e.devDependencies, 'dev');
  }
}

function parseV1(deps, g, pkgJson) {
  const nodeOf = (name, e) => {
    const i = g.node(name + '@' + e.version, name, e.version);
    if (e.resolved && !g.resolved[i]) g.resolved[i] = e.resolved;
    g.setDev(i, e.dev === true);
    if (e.optional) g.optional[i] = true;
    return i;
  };
  const lookup = (chain, name) => { for (const s of chain) if (s[name]) return s[name]; return null; };
  // iterative walk: [scopeObject, chain of scopes innermost-first]
  const stack = [[deps, [deps]]];
  while (stack.length) {
    const [obj, chain] = stack.pop();
    for (const name in obj) {
      const e = obj[name];
      const i = nodeOf(name, e);
      const own = e.dependencies;
      const look = own ? [own, ...chain] : chain;
      if (e.requires) for (const r in e.requires) {
        const t = lookup(look, r);
        if (t) g.edge(i, nodeOf(r, t), e.requires[r]); else g.unresolved++;
      }
      if (own) stack.push([own, look]);
    }
  }
  if (pkgJson) {
    const addRoot = (obj, kind) => { for (const n in obj || {}) if (deps[n]) g.rootEdge(nodeOf(n, deps[n]), kind, obj[n]); };
    addRoot(pkgJson.dependencies, 'prod');
    addRoot(pkgJson.optionalDependencies, 'optional');
    addRoot(pkgJson.devDependencies, 'dev');
    return false;
  }
  // v1 has no root manifest: top-level packages nobody requires are the direct deps
  const incoming = new Set();
  for (let i = 1; i < g.edges.length; i++) for (const j of g.edges[i]) incoming.add(j);
  for (const n in deps) {
    const i = nodeOf(n, deps[n]);
    if (!incoming.has(i)) g.rootEdge(i, deps[n].dev ? 'dev' : 'prod');
  }
  return true;
}
