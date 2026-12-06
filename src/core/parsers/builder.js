// Mutable graph used while parsing. Every parser creates one, adds nodes/edges, then hands it
// to finalize() (./finalize.js), which freezes it into the compact read-only graph the UI uses.
//
// Node identity is a string key (usually "name@version"), so the same package reached through
// different paths becomes one node. Index 0 is always the project root.

/** Direct-dependency kind of an edge from the root. */
export const KIND = { none: 0, prod: 1, dev: 2, optional: 3, peer: 4, workspace: 5 };
export const KIND_NAMES = ['', 'prod', 'dev', 'optional', 'peer', 'workspace'];
export const ROOT_KEY = '\u0000root';
/** Which kind wins when a root dependency is listed twice (prod beats optional beats dev…). */
const KIND_RANK = [0, 5, 1, 3, 2, 4];

export class GraphBuilder {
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

/** Strips surrounding double quotes (yarn keys/values). */
export const unq = (s) => s.replace(/^"|"$/g, '');
/** "@scope/name@^1.0.0" → "@scope/name" */
export const pkgNameOfDescriptor = (d) => { const k = d.indexOf('@', 1); return k > 0 ? d.slice(0, k) : d; };
