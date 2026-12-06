// Read-only queries over the frozen graph (see core/parsers/finalize.js for its shape).
//
// The *graph* can contain cycles; the *tree* shown on screen is built lazily from
// an "expanded" set of path keys ("0>12>87"), and every branch checks its ancestors,
// so a cycle becomes a leaf instead of an infinite loop.

/** Path key of the root in the on-screen tree (keys are index paths: "0>12>87"). */
export const ROOT_KEY = '0';
export const NODE_BUDGET = 20000; // hard cap on rendered tree nodes

export function childrenOf(g, i, hideDev) {
  const out = [];
  for (let k = g.depOff[i]; k < g.depOff[i + 1]; k++) {
    const c = g.depTgt[k];
    if (hideDev && g.dev[c]) continue;
    out.push(c);
  }
  return out;
}

export function dependentsOf(g, i) {
  return Array.from(g.revTgt.subarray(g.revOff[i], g.revOff[i + 1]));
}

export const label = (g, i) => (g.version[i] ? `${g.name[i]}@${g.version[i]}` : g.name[i]);

/** Shortest-path BFS from root. parent[] doubles as a spanning tree for the treemap. */
export function bfsFromRoot(g, hideDev) {
  const N = g.name.length;
  const dist = new Int32Array(N).fill(-1);
  const parent = new Int32Array(N).fill(-1);
  const order = [0];
  dist[0] = 0;
  for (let h = 0; h < order.length; h++) {
    const v = order[h];
    for (let k = g.depOff[v]; k < g.depOff[v + 1]; k++) {
      const w = g.depTgt[k];
      if (dist[w] !== -1 || (hideDev && g.dev[w])) continue;
      dist[w] = dist[v] + 1; parent[w] = v; order.push(w);
    }
  }
  return { dist, parent, order };
}

export function pathTo(bfs, idx) {
  if (bfs.dist[idx] < 0) return null;
  const p = [];
  for (let v = idx; v !== -1; v = bfs.parent[v]) p.push(v);
  return p.reverse();
}

export function keysOfPath(path) {
  const keys = [];
  let k = '';
  for (const i of path) { k = k ? k + '>' + i : String(i); keys.push(k); }
  return keys;
}

const isAncestor = (n, idx) => { for (let p = n; p; p = p.parent) if (p.idx === idx) return true; return false; };

/**
 * Build the visible tree from the set of expanded keys.
 * BFS order → the shallowest occurrence of a package is the one considered "primary";
 * other expanded-elsewhere copies are marked deduped (like `npm ls`).
 */
export function buildVisibleTree(g, expanded, { hideDev, onlyKeys = null, budget = NODE_BUDGET }) {
  const mk = (key, idx, depth, parent) => ({ key, idx, depth, parent, children: null, total: 0, expanded: false, cycle: false, deduped: false, hidden: 0 });
  const root = mk(ROOT_KEY, 0, 0, null);
  const nodes = [root];
  const expandedPkgs = new Set();
  let truncated = false;
  for (let qi = 0; qi < nodes.length; qi++) {
    const n = nodes[qi];
    if (n.cycle) continue;
    const kids = childrenOf(g, n.idx, hideDev);
    n.total = kids.length;
    if (!kids.length || (n.key !== ROOT_KEY && !expanded.has(n.key))) continue;
    let list = kids;
    if (onlyKeys && onlyKeys.has(n.key)) {
      list = kids.filter((c) => onlyKeys.has(n.key + '>' + c));
      n.hidden = kids.length - list.length;
    }
    if (nodes.length + list.length > budget) { truncated = true; continue; }
    n.expanded = true; n.children = [];
    expandedPkgs.add(n.idx);
    for (const c of list) {
      const ch = mk(n.key + '>' + c, c, n.depth + 1, n);
      ch.cycle = isAncestor(n, c);
      n.children.push(ch); nodes.push(ch);
    }
  }
  for (const n of nodes) {
    if (!n.expanded && !n.cycle && expandedPkgs.has(n.idx)) n.deduped = true;
    if (n.cycle) n.total = 0;
  }
  return { root, nodes, truncated };
}

/** Expand breadth-first up to maxDepth, expanding each package only once (dedupe). */
export function expandToDepth(g, maxDepth, hideDev, budget = 8000) {
  const set = new Set([ROOT_KEY]);
  const seen = new Set([0]);
  const q = [{ key: ROOT_KEY, idx: 0, depth: 0, parent: null }];
  let count = 1, capped = false;
  for (let qi = 0; qi < q.length; qi++) {
    const n = q[qi];
    if (n.depth >= maxDepth) continue;
    if (n.depth > 0) { if (seen.has(n.idx)) continue; seen.add(n.idx); }
    const kids = childrenOf(g, n.idx, hideDev);
    if (!kids.length) continue;
    if (count + kids.length > budget) { capped = true; break; }
    set.add(n.key);
    count += kids.length;
    for (const c of kids) if (!isAncestor(n, c)) q.push({ key: n.key + '>' + c, idx: c, depth: n.depth + 1, parent: n });
  }
  return { set, capped };
}

/** Spanning tree (first time each package is pulled in, BFS order) + subtree sizes. */
export function spanningTree(g, bfs) {
  const N = g.name.length;
  const kids = Array.from({ length: N }, () => []);
  for (const v of bfs.order) if (v !== 0) kids[bfs.parent[v]].push(v);
  const size = new Int32Array(N);
  for (let h = bfs.order.length - 1; h >= 0; h--) {
    const v = bfs.order[h];
    size[v] += 1;
    if (v !== 0) size[bfs.parent[v]] += size[v];
  }
  for (const k of kids) k.sort((a, b) => size[b] - size[a]);
  return { kids, size };
}

export function searchPackages(g, bfs, query, limit = 40) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out = [];
  for (let i = 1; i < g.name.length; i++) {
    const n = g.name[i].toLowerCase();
    const at = n.indexOf(q);
    if (at < 0) continue;
    const score = n === q ? 0 : at === 0 ? 1 : n.endsWith('/' + q) ? 1 : 2;
    out.push({ idx: i, score, dist: bfs.dist[i] < 0 ? 999 : bfs.dist[i] });
  }
  out.sort((a, b) => a.score - b.score || a.dist - b.dist || g.name[a.idx].length - g.name[b.idx].length || (g.name[a.idx] < g.name[b.idx] ? -1 : 1));
  return out.slice(0, limit);
}


/** Packages that have a marked package somewhere below them (reverse reachability, excluding the marks themselves). */
export function changedBelow(g, marks) {
  const out = new Set();
  const stack = [...marks.keys()];
  const seen = new Uint8Array(g.name.length);
  for (const i of stack) seen[i] = 1;
  while (stack.length) {
    const v = stack.pop();
    for (let k = g.revOff[v]; k < g.revOff[v + 1]; k++) {
      const p = g.revTgt[k];
      out.add(p);
      if (!seen[p]) { seen[p] = 1; stack.push(p); }
    }
  }
  return out;
}

/** All unique packages reachable from i (excluding i itself). */
export function closureOf(g, i) {
  const seen = new Uint8Array(g.name.length);
  seen[i] = 1;
  const out = [], stack = [i];
  while (stack.length) {
    const n = stack.pop();
    for (let k = g.depOff[n]; k < g.depOff[n + 1]; k++) {
      const c = g.depTgt[k];
      if (!seen[c]) { seen[c] = 1; out.push(c); stack.push(c); }
    }
  }
  return out;
}
