// Graph analysis run once per parse: CSR adjacency, reachability, dev flags, transitive counts,
// cycles (Tarjan SCC) and duplicates. Pure and synchronous — runs inside the Web Worker.
import { KIND } from './builder.js';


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

/**
 * Freezes a GraphBuilder into the graph every other module reads. Index 0 is the project root.
 *
 *   name[], version[], license[], resolved[]   string arrays, one entry per package
 *   dev, optional, inCycle, rootKind           Uint8Array flags (rootKind: KIND of the edge from root)
 *   depOff/depTgt                              CSR adjacency: children of i are depTgt[depOff[i]..depOff[i+1]), sorted by name
 *   revOff/revTgt                              CSR reverse adjacency (dependents)
 *   transitive                                 Int32Array: unique packages reachable from i
 *   dupCount, duplicates                       packages installed in several versions, with requested ranges
 *   meta                                       format, file, counts, warnings ({ code, n })
 *
 * meta options: format, file, hasDevInfo, deriveDev (compute dev from root kinds), heuristicRoot.
 */
export function finalize(g, meta) {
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
