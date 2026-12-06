import { tr } from '../../shared/i18n.js';
import { GraphBuilder, ROOT_KEY, unq, pkgNameOfDescriptor } from './builder.js';
import { finalize } from './finalize.js';

/* ---------- yarn.lock (classic v1 and Berry) ---------- */

export function parseYarn(text, pkgJson, file) {
  const entries = new Map();
  const list = [];
  let cur = null, section = null, berry = false;
  const kv = (line) => {
    const m = line.match(/^("[^"]*"|[^\s:"]+):?\s+(.*)$/);
    return m ? [unq(m[1]), unq(m[2].trim())] : [unq(line.replace(/:$/, '')), ''];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const indent = raw.length - raw.trimStart().length;
    if (indent === 0) {
      section = null; cur = null;
      if (!line.endsWith(':')) continue;
      const keys = line.slice(0, -1).split(/,\s*/).map((s) => unq(s.trim()));
      if (keys[0] === '__metadata') { berry = true; continue; }
      cur = { descs: keys, version: '', deps: {}, resolved: '', license: '' };
      for (const k of keys) entries.set(k, cur);
      list.push(cur);
    } else if (cur) {
      if (indent <= 2) {
        section = null;
        if (line.endsWith(':')) { section = unq(line.slice(0, -1)); continue; }
        const [k, v] = kv(line);
        if (k === 'version') cur.version = v;
        else if (k === 'resolved' || k === 'resolution') cur.resolved = cur.resolved || v;
        else if (k === 'license') cur.license = v;
      } else if (section === 'dependencies' || section === 'optionalDependencies') {
        const [k, v] = kv(line);
        cur.deps[k] = v;
      }
    }
  }
  if (!list.length) throw new Error(`${file}: ${tr('yarn.lock rỗng hoặc sai định dạng', 'yarn.lock is empty or malformed')}`);

  const g = new GraphBuilder();
  const rootEntry = list.find((e) => e.descs.some((d) => d.includes('@workspace:.')));
  g.node(ROOT_KEY, pkgJson?.name || (rootEntry ? pkgNameOfDescriptor(rootEntry.descs[0]) : 'root'), pkgJson?.version || '');
  const idxOf = new Map();
  if (rootEntry) idxOf.set(rootEntry, 0);
  const byName = new Map();
  for (const e of list) {
    if (idxOf.has(e)) continue;
    const name = pkgNameOfDescriptor(e.descs[0]);
    const i = g.node(name + '@' + e.version, name, e.version);
    if (e.resolved && !g.resolved[i]) g.resolved[i] = e.resolved;
    if (e.license) g.license[i] = e.license;
    idxOf.set(e, i);
    if (!byName.has(name)) byName.set(name, i);
  }
  const find = (n, range) => entries.get(`${n}@${range}`) || entries.get(`${n}@npm:${range}`);
  for (const e of list) {
    const i = idxOf.get(e);
    for (const d in e.deps) {
      const t = find(d, e.deps[d]);
      if (!t) { g.unresolved++; continue; }
      if (i === 0) g.rootEdge(idxOf.get(t), 'prod', e.deps[d]); else g.edge(i, idxOf.get(t), e.deps[d]);
    }
  }
  let heuristicRoot = false;
  if (pkgJson) {
    g.edges[0].clear(); g.rootKind.clear();
    const add = (obj, kind) => {
      for (const n in obj || {}) {
        const t = find(n, obj[n]);
        const j = t ? idxOf.get(t) : byName.get(n);
        if (j !== undefined && j !== 0) g.rootEdge(j, kind, obj[n]);
      }
    };
    add(pkgJson.dependencies, 'prod');
    add(pkgJson.optionalDependencies, 'optional');
    add(pkgJson.devDependencies, 'dev');
  } else if (!rootEntry) {
    heuristicRoot = true;
    const incoming = new Set();
    for (let i = 1; i < g.edges.length; i++) for (const j of g.edges[i]) incoming.add(j);
    for (let i = 1; i < g.edges.length; i++) if (!incoming.has(i)) g.rootEdge(i, 'prod');
  }
  return finalize(g, {
    format: berry ? 'yarn.lock (Berry)' : 'yarn.lock v1',
    file, hasDevInfo: !!pkgJson, deriveDev: !!pkgJson, heuristicRoot,
  });
}
