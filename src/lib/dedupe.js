// Suggestions for packages installed in several versions.
// Only suggests a version that every known requested range accepts; never forces one outside a range.
import { cmpSemver } from './diff.js';

const parseV = (v) => {
  const m = /^\s*v?(\d+)(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([\w.-]+))?(?:\+[\w.-]+)?\s*$/.exec(v || '');
  if (!m) return null;
  const n = (x) => (x == null || /[xX*]/.test(x) ? null : +x);
  return { major: +m[1], minor: n(m[2]), patch: n(m[3]), pre: m[4] || '' };
};
const tuple = (p) => [p.major, p.minor ?? 0, p.patch ?? 0];
const cmpT = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** One comparator set ("a b c" all must hold) → test(version tuple). */
function compileSet(set) {
  const tests = [];
  set = set.trim().replace(/^=\s*/, '');
  const hy = /^(\S+)\s+-\s+(\S+)$/.exec(set);
  if (hy) set = `>=${hy[1]} <=${hy[2]}`;
  for (let tok of set.split(/\s+/).filter(Boolean)) {
    const m = /^(\^|~>?|>=|<=|>|<|=)?\s*(.+)$/.exec(tok);
    const op = m[1] || '', p = parseV(m[2]);
    if (m[2] === '*' || m[2] === 'x' || m[2] === 'latest' || m[2] === '') { tests.push(() => true); continue; }
    if (!p) return null;
    const lo = tuple(p);
    if (op === '^') {
      const hi = p.major > 0 || p.minor == null ? [p.major + 1, 0, 0] : p.minor > 0 || p.patch == null ? [0, p.minor + 1, 0] : [0, 0, (p.patch ?? 0) + 1];
      tests.push((v) => cmpT(v, lo) >= 0 && cmpT(v, hi) < 0);
    } else if (op === '~' || op === '~>') {
      const hi = p.minor == null ? [p.major + 1, 0, 0] : [p.major, p.minor + 1, 0];
      tests.push((v) => cmpT(v, lo) >= 0 && cmpT(v, hi) < 0);
    } else if (op === '>=') tests.push((v) => cmpT(v, lo) >= 0);
    else if (op === '>') tests.push((v) => cmpT(v, lo) > 0);
    else if (op === '<') tests.push((v) => cmpT(v, lo) < 0);
    else if (op === '<=') {
      const hi = p.minor == null ? [p.major + 1, 0, 0] : p.patch == null ? [p.major, p.minor + 1, 0] : null;
      tests.push(hi ? (v) => cmpT(v, hi) < 0 : (v) => cmpT(v, lo) <= 0);
    } else { // exact or x-range
      if (p.minor == null) tests.push((v) => v[0] === p.major);
      else if (p.patch == null) tests.push((v) => v[0] === p.major && v[1] === p.minor);
      else tests.push((v) => cmpT(v, lo) === 0);
    }
  }
  return (v) => tests.every((t) => t(v));
}

/** true / false, or null when the range can't be evaluated (git urls, tags, workspace:, npm: aliases…). */
export function satisfies(version, range) {
  if (range == null || range === '') return null;
  let r = String(range).trim();
  r = r.replace(/^npm:(?:@?[^@]+)@/, '');
  if (/^(workspace:|file:|link:|git|github:|https?:|patch:|portal:)/.test(r)) return null;
  const v = parseV(version);
  if (!v || v.minor == null || v.patch == null) return null;
  if (v.pre) return null; // prerelease matching rules are too subtle to guess
  const sets = r.split('||').map(compileSet);
  if (sets.some((s) => !s)) return null;
  const t = tuple(v);
  return sets.some((s) => s(t));
}

/**
 * For one duplicates entry ({ name, ids, wants:[{from,to,range}] }):
 *   { kind: 'merge', target, sameMajor }   every known range accepts `target` (the highest such version)
 *   { kind: 'blocked', target, blockers }  no single version fits; blockers = dependents whose range excludes the highest
 *   unknownRanges: how many dependents had no evaluable range
 */
export function suggest(g, dup) {
  const versions = [...new Set(dup.ids.map((i) => g.version[i]))].sort(cmpSemver).reverse();
  const wants = dup.wants || [];
  let unknownRanges = 0;
  const evals = wants.map((w) => ({ ...w, ok: versions.map((v) => satisfies(v, w.range)) }));
  for (const e of evals) if (e.ok.every((x) => x === null)) unknownRanges++;
  for (let k = 0; k < versions.length; k++) {
    if (evals.every((e) => e.ok[k] !== false)) {
      const majors = new Set(versions.map((v) => (parseV(v) || {}).major));
      return { kind: 'merge', target: versions[k], versions, unknownRanges, sameMajor: majors.size === 1, removes: dup.ids.length - 1 };
    }
  }
  const top = versions[0];
  const blockers = evals.filter((e) => e.ok[0] === false).map((e) => ({ from: e.from, range: e.range, has: g.version[e.to] }));
  return { kind: 'blocked', target: top, versions, unknownRanges, blockers };
}

/** Override snippet for the package manager that wrote the lockfile. */
export function overrideSnippet(format, entries) {
  const obj = Object.fromEntries(entries.map((e) => [e.name, e.target]));
  if (/^yarn/.test(format)) return { file: 'package.json', json: { resolutions: obj }, then: 'yarn install' };
  if (/^pnpm/.test(format)) return { file: 'package.json', json: { pnpm: { overrides: obj } }, then: 'pnpm install' };
  if (/^bun/.test(format)) return { file: 'package.json', json: { overrides: obj }, then: 'bun install' };
  return { file: 'package.json', json: { overrides: obj }, then: 'npm install', tryFirst: 'npm dedupe' };
}
