// Just enough semver for comparing installed versions and evaluating requested ranges.
// Not a full implementation: prereleases are compared but never matched against ranges.

/** "1.2.3-beta.1" → { major, minor, patch, pre }; "1.x" → minor/patch null; null if not a version. */
export function parseVersion(v) {
  const m = /^\s*v?(\d+)(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([\w.-]+))?(?:\+[\w.-]+)?\s*$/.exec(v || '');
  if (!m) return null;
  const n = (x) => (x == null || /[xX*]/.test(x) ? null : +x);
  return { major: +m[1], minor: n(m[2]), patch: n(m[3]), pre: m[4] || '' };
}
const tuple = (p) => [p.major, p.minor ?? 0, p.patch ?? 0];
const cmpTuple = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** Sort comparator; non-semver strings fall back to a natural string compare. */
export function cmpSemver(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return String(a).localeCompare(String(b), undefined, { numeric: true });
  const c = cmpTuple(tuple(x), tuple(y));
  if (c) return c;
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1; // release > prerelease
  if (!y.pre) return -1;
  return x.pre.localeCompare(y.pre, undefined, { numeric: true });
}

/** 'major' | 'minor' | 'patch' | 'pre' | 'other' — a minor change on 0.x counts as major. */
export function bumpKind(from, to) {
  const x = parseVersion(from), y = parseVersion(to);
  if (!x || !y) return 'other';
  if (x.major !== y.major) return 'major';
  if (x.major === 0 && x.minor !== y.minor) return 'major';
  if (x.minor !== y.minor) return 'minor';
  if (x.patch !== y.patch) return 'patch';
  return 'pre';
}

/** One comparator set ("a b c", all must hold) → test(tuple), or null if unparseable. */
function compileSet(set) {
  const tests = [];
  set = set.trim().replace(/^=\s*/, '');
  const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(set);
  if (hyphen) set = `>=${hyphen[1]} <=${hyphen[2]}`;
  for (const tok of set.split(/\s+/).filter(Boolean)) {
    const m = /^(\^|~>?|>=|<=|>|<|=)?\s*(.+)$/.exec(tok);
    const op = m[1] || '', p = parseVersion(m[2]);
    if (['*', 'x', 'latest', ''].includes(m[2])) { tests.push(() => true); continue; }
    if (!p) return null;
    const lo = tuple(p);
    if (op === '^') {
      const hi = p.major > 0 || p.minor == null ? [p.major + 1, 0, 0] : p.minor > 0 || p.patch == null ? [0, p.minor + 1, 0] : [0, 0, (p.patch ?? 0) + 1];
      tests.push((v) => cmpTuple(v, lo) >= 0 && cmpTuple(v, hi) < 0);
    } else if (op === '~' || op === '~>') {
      const hi = p.minor == null ? [p.major + 1, 0, 0] : [p.major, p.minor + 1, 0];
      tests.push((v) => cmpTuple(v, lo) >= 0 && cmpTuple(v, hi) < 0);
    } else if (op === '>=') tests.push((v) => cmpTuple(v, lo) >= 0);
    else if (op === '>') tests.push((v) => cmpTuple(v, lo) > 0);
    else if (op === '<') tests.push((v) => cmpTuple(v, lo) < 0);
    else if (op === '<=') {
      // "<=1.2" means "<1.3.0"
      const hi = p.minor == null ? [p.major + 1, 0, 0] : p.patch == null ? [p.major, p.minor + 1, 0] : null;
      tests.push(hi ? (v) => cmpTuple(v, hi) < 0 : (v) => cmpTuple(v, lo) <= 0);
    } else if (p.minor == null) tests.push((v) => v[0] === p.major);           // "1" / "1.x"
    else if (p.patch == null) tests.push((v) => v[0] === p.major && v[1] === p.minor); // "1.2.x"
    else tests.push((v) => cmpTuple(v, lo) === 0);                              // exact
  }
  return (v) => tests.every((t) => t(v));
}

/** true / false, or null when the range can't be evaluated (git urls, tags, workspace:, file:…). */
export function satisfies(version, range) {
  if (range == null || range === '') return null;
  const r = String(range).trim().replace(/^npm:(?:@?[^@]+)@/, ''); // npm aliases: "npm:lodash@^4"
  if (/^(workspace:|file:|link:|git|github:|https?:|patch:|portal:)/.test(r)) return null;
  const v = parseVersion(version);
  if (!v || v.minor == null || v.patch == null || v.pre) return null;
  const sets = r.split('||').map(compileSet);
  if (sets.some((s) => !s)) return null;
  const t = tuple(v);
  return sets.some((s) => s(t));
}
