// Compare two parsed lockfiles (old → new) by package name and installed versions.
//   added    – name only in new
//   removed  – name only in old
//   changed  – name in both, set of installed versions differs
// Each entry also says whether the package is a direct dependency, and the largest semver jump.

const versionsByName = (g) => {
  const m = new Map();
  for (let i = 1; i < g.name.length; i++) {
    if (g.version[i] === 'workspace') continue;
    let e = m.get(g.name[i]);
    if (!e) m.set(g.name[i], (e = { versions: new Set(), ids: [], direct: false, dev: true }));
    e.versions.add(g.version[i]);
    e.ids.push(i);
    if (g.rootKind[i]) e.direct = true;
    if (!g.dev[i]) e.dev = false;
  }
  return m;
};

const parse = (v) => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([\w.-]+))?/.exec(v || '');
  return m ? [+m[1], +m[2], +m[3], m[4] || ''] : null;
};
export function cmpSemver(a, b) {
  const x = parse(a), y = parse(b);
  if (!x || !y) return String(a).localeCompare(String(b), undefined, { numeric: true });
  for (let k = 0; k < 3; k++) if (x[k] !== y[k]) return x[k] - y[k];
  if (x[3] === y[3]) return 0;
  if (!x[3]) return 1; // release > prerelease
  if (!y[3]) return -1;
  return x[3].localeCompare(y[3], undefined, { numeric: true });
}
/** 'major' | 'minor' | 'patch' | 'pre' | 'other' — major for 0.x counts a minor change. */
export function bumpKind(from, to) {
  const x = parse(from), y = parse(to);
  if (!x || !y) return 'other';
  if (x[0] !== y[0]) return 'major';
  if (x[0] === 0 && x[1] !== y[1]) return 'major';
  if (x[1] !== y[1]) return 'minor';
  if (x[2] !== y[2]) return 'patch';
  return 'pre';
}
const RANK = { major: 4, minor: 3, patch: 2, pre: 1, other: 0 };

export function diffGraphs(oldG, newG) {
  const A = versionsByName(oldG), B = versionsByName(newG);
  const added = [], removed = [], changed = [];
  for (const [name, b] of B) {
    const a = A.get(name);
    if (!a) { added.push({ name, to: [...b.versions].sort(cmpSemver), direct: b.direct, dev: b.dev, ids: b.ids }); continue; }
    const same = a.versions.size === b.versions.size && [...a.versions].every((v) => b.versions.has(v));
    if (same) continue;
    const from = [...a.versions].sort(cmpSemver), to = [...b.versions].sort(cmpSemver);
    // the jump that matters: highest old → highest new
    const hiFrom = from[from.length - 1], hiTo = to[to.length - 1];
    const c = cmpSemver(hiTo, hiFrom);
    const bump = c === 0 ? 'other' : c > 0 ? bumpKind(hiFrom, hiTo) : bumpKind(hiTo, hiFrom);
    changed.push({ name, from, to, direct: a.direct || b.direct, dev: b.dev, ids: b.ids, bump, downgrade: c < 0,
      newIds: b.ids.filter((i) => !a.versions.has(newG.version[i])) });
  }
  for (const [name, a] of A) if (!B.has(name)) removed.push({ name, from: [...a.versions].sort(cmpSemver), direct: a.direct, dev: a.dev });

  const order = (x, y) => (y.direct - x.direct) || (RANK[y.bump] || 0) - (RANK[x.bump] || 0) || (x.name < y.name ? -1 : 1);
  added.sort(order); removed.sort(order); changed.sort(order);

  // per-node marks for the tree (indices of the new graph)
  const marks = new Map();
  for (const e of added) for (const i of e.ids) marks.set(i, 'added');
  for (const e of changed) for (const i of e.newIds) marks.set(i, e.bump === 'major' ? 'major' : 'changed');

  return {
    added, removed, changed, marks,
    summary: {
      added: added.length, removed: removed.length, changed: changed.length,
      major: changed.filter((e) => e.bump === 'major' && !e.downgrade).length,
      downgrades: changed.filter((e) => e.downgrade).length,
      packagesBefore: oldG.name.length - 1, packagesAfter: newG.name.length - 1,
    },
  };
}

/** Bytes for one side of the diff from the registry; unknowns are counted, not guessed. */
export async function sizeDelta(d, info) {
  let plus = 0, minus = 0, unknown = 0;
  const jobs = [];
  const add = (name, v, sign) => jobs.push(() => info(name, v).then((r) => { if (r && r.bytes != null) { if (sign > 0) plus += r.bytes; else minus += r.bytes; } else unknown++; }, (e) => { if (e && e.fatal) throw e; unknown++; }));
  for (const e of d.added) for (const v of e.to) add(e.name, v, 1);
  for (const e of d.removed) for (const v of e.from) add(e.name, v, -1);
  for (const e of d.changed) {
    const f = new Set(e.from), t = new Set(e.to);
    for (const v of e.to) if (!f.has(v)) add(e.name, v, 1);
    for (const v of e.from) if (!t.has(v)) add(e.name, v, -1);
  }
  for (let k = 0; k < jobs.length; k += 24) await Promise.all(jobs.slice(k, k + 24).map((j) => j()));
  return { plus, minus, net: plus - minus, unknown };
}
