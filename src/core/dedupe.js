// Suggestions for packages installed in several versions.
// Only suggests a version that every known requested range accepts; never forces one outside a range.
import { cmpSemver, parseVersion, satisfies } from './semver.js';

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
      const majors = new Set(versions.map((v) => (parseVersion(v) || {}).major));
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
