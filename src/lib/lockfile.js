// Lockfile parsing → compact dependency graph.
// Runs inside the Web Worker. Everything here is pure (no DOM).
//
// Output graph (index 0 is always the project root):
//   name[], version[], license[], resolved[]           string arrays
//   dev, optional, inCycle, rootKind                    Uint8Array flags
//   depOff/depTgt                                       CSR adjacency (children, sorted by name)
//   revOff/revTgt                                       CSR reverse adjacency (dependents)
//   transitive                                          Int32Array, unique packages reachable
//   meta                                                format, counts, warnings

import { load as loadYaml } from 'js-yaml';
import { tr } from './i18n.js';

const ROOT_KEY = '\u0000root';
export const KIND = { none: 0, prod: 1, dev: 2, optional: 3, peer: 4, workspace: 5 };
const KIND_RANK = [0, 5, 1, 3, 2, 4]; // which kind wins when a root dep is listed twice

class GraphBuilder {
  constructor() {
    this.key2i = new Map();
    this.name = []; this.version = []; this.license = []; this.resolved = [];
    this.dev = []; this.optional = []; this.edges = [];
    this.ranges = new Map(); // "parent>child" -> requested range, where the lockfile records it
    this.rootKind = new Map();
    this.unresolved = 0;
  }
  node(key, name, version) {
    let i = this.key2i.get(key);
    if (i === undefined) {
      i = this.name.length;
      this.key2i.set(key, i);
      this.name.push(name); this.version.push(version || '');
      this.license.push(''); this.resolved.push('');
      this.dev.push(null); this.optional.push(false);
      this.edges.push(new Set());
    }
    return i;
  }
  edge(a, b, range) { if (a === b) return; this.edges[a].add(b); if (range && !this.ranges.has(a + '>' + b)) this.ranges.set(a + '>' + b, String(range)); }
  setDev(i, v) { this.dev[i] = this.dev[i] === null ? !!v : this.dev[i] && !!v; }
  rootEdge(j, kind, range) {
    this.edge(0, j, range);
    const k = KIND[kind] || KIND.prod;
    const old = this.rootKind.get(j) || 0;
    if (KIND_RANK[k] > KIND_RANK[old]) this.rootKind.set(j, k);
  }
}

const licenseOf = (l) => (!l ? '' : typeof l === 'string' ? l : l.type || '');
const unq = (s) => s.replace(/^"|"$/g, '');
const pkgNameOfDescriptor = (d) => { const k = d.indexOf('@', 1); return k > 0 ? d.slice(0, k) : d; };

/* ---------- detection ---------- */

export function detectAndParse(files) {
  let lock = null, pkgJson = null, yarnText = null, lockName = '';
  for (const f of files) {
    const t = f.text.replace(/^﻿/, '');
    if (/(^|\/)bun\.lockb$/.test(f.name) || t.startsWith('#!/usr/bin/env bun')) {
      throw new Error(`${f.name}: ${tr('bun.lockb là file nhị phân — chạy "bun install --save-text-lockfile" để tạo bun.lock dạng văn bản rồi thả file đó vào.', 'bun.lockb is binary — run "bun install --save-text-lockfile" to produce a text bun.lock and drop that instead.')}`);
    }
    if (/(^|\/)bun\.lock$/.test(f.name) || /^\s*\{\s*"lockfileVersion"\s*:\s*\d+\s*,\s*(?:"configVersion"\s*:\s*\d+\s*,\s*)?"workspaces"\s*:/.test(t)) {
      return parseBun(t, f.name);
    }
    if (t.trimStart().startsWith('{')) {
      let j;
      try { j = JSON.parse(t); } catch (e) { throw new Error(`${f.name}: ${tr('JSON không hợp lệ', 'invalid JSON')} (${e.message})`); }
      if (j && j.lockfileVersion != null) { lock = j; lockName = f.name; }
      else if (j && (j.dependencies || j.devDependencies || j.name)) pkgJson = j;
      else throw new Error(`${f.name}: ${tr('không phải package-lock.json hay package.json', 'not a package-lock.json or package.json')}`);
    } else if (/^lockfileVersion:/m.test(t) && !/^__metadata:/m.test(t)) {
      return parsePnpm(t, f.name);
    } else if (/^# yarn lockfile v1|^__metadata:|^"?[^\s#][^\n]*@[^\n]*:\s*$/m.test(t)) {
      yarnText = t; lockName = f.name;
    } else {
      throw new Error(`${f.name}: ${tr('không nhận diện được định dạng lockfile', 'unrecognised lockfile format')}`);
    }
  }
  if (lock) return parseLockObject(lock, pkgJson, lockName);
  if (yarnText) return parseYarn(yarnText, pkgJson, lockName);
  if (pkgJson) throw new Error(tr('Cần thêm package-lock.json, yarn.lock hoặc pnpm-lock.yaml — package.json chỉ dùng để bổ sung thông tin.', 'Add a package-lock.json, yarn.lock or pnpm-lock.yaml — package.json only adds extra information.'));
  throw new Error(tr('Không có file nào được nhận diện.', 'No file was recognised.'));
}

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

/* ---------- analysis ---------- */

function toCSR(lists, N) {
  const off = new Int32Array(N + 1);
  for (let i = 0; i < N; i++) off[i + 1] = off[i] + lists[i].length;
  const tgt = new Int32Array(off[N]);
  for (let i = 0; i < N; i++) tgt.set(lists[i], off[i]);
  return { off, tgt };
}

function bfsMark(start, off, tgt, mark, val) {
  const q = [start]; mark[start] = val;
  for (let h = 0; h < q.length; h++) {
    const v = q[h];
    for (let k = off[v]; k < off[v + 1]; k++) { const w = tgt[k]; if (mark[w] !== val) { mark[w] = val; q.push(w); } }
  }
  return q.length;
}

// Iterative Tarjan: strongly connected components, no recursion → no stack overflow.
function scc(N, off, tgt) {
  const index = new Int32Array(N).fill(-1), low = new Int32Array(N), onStack = new Uint8Array(N), comp = new Int32Array(N);
  const stack = [], sizes = [];
  let counter = 0;
  for (let s = 0; s < N; s++) {
    if (index[s] !== -1) continue;
    const call = [[s, off[s]]];
    index[s] = low[s] = counter++; stack.push(s); onStack[s] = 1;
    while (call.length) {
      const fr = call[call.length - 1], v = fr[0];
      if (fr[1] < off[v + 1]) {
        const w = tgt[fr[1]++];
        if (index[w] === -1) { index[w] = low[w] = counter++; stack.push(w); onStack[w] = 1; call.push([w, off[w]]); }
        else if (onStack[w]) low[v] = Math.min(low[v], index[w]);
      } else {
        call.pop();
        if (call.length) { const u = call[call.length - 1][0]; low[u] = Math.min(low[u], low[v]); }
        if (low[v] === index[v]) {
          let w, size = 0;
          do { w = stack.pop(); onStack[w] = 0; comp[w] = sizes.length; size++; } while (w !== v);
          sizes.push(size);
        }
      }
    }
  }
  return { comp, sizes };
}

function finalize(g, meta) {
  const N = g.name.length;
  const names = g.name;
  const cmp = (a, b) => (names[a] < names[b] ? -1 : names[a] > names[b] ? 1 : 0);
  let lists = g.edges.map((s) => [...s].sort(cmp));
  let { off, tgt } = toCSR(lists, N);
  const rootKind = new Uint8Array(N);
  for (const [j, k] of g.rootKind) rootKind[j] = k;

  // Make sure everything is reachable from root (heuristic lockfiles, orphans in cycles)
  const mark = new Uint8Array(N);
  bfsMark(0, off, tgt, mark, 1);
  let orphans = 0;
  for (let i = 1; i < N; i++) if (!mark[i]) orphans++;
  if (orphans && meta.heuristicRoot) {
    for (let i = 1; i < N; i++) if (!mark[i]) {
      lists[0].push(i); rootKind[i] = rootKind[i] || KIND.prod;
      const q = [i]; mark[i] = 1;
      for (let h = 0; h < q.length; h++) for (const w of lists[q[h]]) if (!mark[w]) { mark[w] = 1; q.push(w); }
    }
    lists[0].sort(cmp);
    ({ off, tgt } = toCSR(lists, N));
    orphans = 0;
  }

  const dev = new Uint8Array(N), optional = new Uint8Array(N);
  for (let i = 1; i < N; i++) { dev[i] = g.dev[i] ? 1 : 0; optional[i] = g.optional[i] ? 1 : 0; }
  if (meta.deriveDev) {
    // dev-only = reachable from a dev root dep but not from any non-dev root dep
    const prod = new Uint8Array(N); prod[0] = 1;
    for (let k = off[0]; k < off[1]; k++) { const j = tgt[k]; if (rootKind[j] !== KIND.dev && !prod[j]) bfsMark(j, off, tgt, prod, 1); }
    for (let i = 1; i < N; i++) dev[i] = prod[i] ? 0 : 1;
  }

  // reverse edges
  const rev = Array.from({ length: N }, () => []);
  for (let i = 0; i < N; i++) for (let k = off[i]; k < off[i + 1]; k++) rev[tgt[k]].push(i);
  for (const r of rev) r.sort(cmp);
  const R = toCSR(rev, N);

  // transitive unique dependency count per package (BFS with a stamp array)
  const transitive = new Int32Array(N).fill(-1);
  const stamp = new Int32Array(N).fill(-1);
  const q = new Int32Array(N);
  const t0 = performance.now();
  for (let s = 0; s < N; s++) {
    if (performance.now() - t0 > 4000) break; // safety valve for gigantic graphs
    let h = 0, t = 0; q[t++] = s; stamp[s] = s;
    while (h < t) { const v = q[h++]; for (let k = off[v]; k < off[v + 1]; k++) { const w = tgt[k]; if (stamp[w] !== s) { stamp[w] = s; q[t++] = w; } } }
    transitive[s] = t - 1;
  }

  const { comp, sizes } = scc(N, off, tgt);
  const inCycle = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (sizes[comp[i]] > 1) inCycle[i] = 1;

  let directProd = 0, directDev = 0;
  for (let k = off[0]; k < off[1]; k++) (rootKind[tgt[k]] === KIND.dev ? directDev++ : directProd++);
  let devCount = 0; for (let i = 1; i < N; i++) devCount += dev[i];

  const warnings = [];
  // codes + numbers only: the UI words them in the current language (see warningText in i18n.js)
  if (meta.heuristicRoot) warnings.push({ code: 'heuristicRoot' });
  if (!meta.hasDevInfo) warnings.push({ code: 'noDevInfo' });
  if (g.unresolved) warnings.push({ code: 'unresolved', n: g.unresolved });
  if (orphans) warnings.push({ code: 'orphans', n: orphans });

  // packages installed in more than one version
  const byName = new Map();
  for (let i = 1; i < N; i++) { if (g.version[i] === 'workspace') continue; const a = byName.get(g.name[i]); a ? a.push(i) : byName.set(g.name[i], [i]); }
  const dupCount = new Uint8Array(N);
  const duplicates = [];
  for (const [nm, ids] of byName) if (ids.length > 1) {
    for (const i of ids) dupCount[i] = Math.min(ids.length, 255);
    const wants = [];
    for (const i of ids) for (let k = R.off[i]; k < R.off[i + 1]; k++) { const p = R.tgt[k]; wants.push({ from: p, to: i, range: g.ranges.get(p + '>' + i) || '' }); }
    duplicates.push({ name: nm, ids, wants });
  }
  duplicates.sort((a, b) => b.ids.length - a.ids.length || (a.name < b.name ? -1 : 1));

  return {
    name: g.name, version: g.version, dupCount, duplicates, license: g.license, resolved: g.resolved,
    dev, optional, inCycle, rootKind,
    depOff: off, depTgt: tgt, revOff: R.off, revTgt: R.tgt, transitive,
    meta: {
      format: meta.format, file: meta.file, hasDevInfo: meta.hasDevInfo,
      packages: N - 1, edges: tgt.length, directProd, directDev, devCount,
      cycles: sizes.filter((s) => s > 1).length, dupNames: duplicates.length, warnings,
    },
  };
}

export function transferList(r) {
  return [r.dupCount, r.dev, r.optional, r.inCycle, r.rootKind, r.depOff, r.depTgt, r.revOff, r.revTgt, r.transitive].map((a) => a.buffer);
}
