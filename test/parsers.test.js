// Parser tests: every fixture describes the same project, so every parser must agree.
//   demo ─┬─ a@1.0.0 (prod) ── c@1.0.0
//         └─ b@1.0.0 (dev)  ── c@2.0.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectAndParse } from '../src/core/parsers/index.js';
import { makeSampleLock } from '../src/core/sample.js';
import { parseLockObject } from '../src/core/parsers/index.js';
import { setLang, warningText } from '../src/shared/i18n.js';

const fx = (name) => ({ name, text: readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8') });
const PKG = fx('package.json');

const find = (g, name, version) => {
  for (let i = 1; i < g.name.length; i++) if (g.name[i] === name && (!version || g.version[i] === version)) return i;
  return -1;
};
const kids = (g, i) => Array.from(g.depTgt.subarray(g.depOff[i], g.depOff[i + 1])).map((j) => `${g.name[j]}@${g.version[j]}`).sort();

const CASES = [
  ['npm v3', ['npm-v3.json'], 'package-lock.json v3'],
  ['npm v1', ['npm-v1.json', 'package.json'], 'package-lock.json v1'],
  ['yarn v1', ['yarn-v1.lock', 'package.json'], 'yarn.lock v1'],
  ['yarn berry', ['yarn-berry.lock', 'package.json'], 'yarn'],
  ['pnpm v6', ['pnpm-v6.yaml'], 'pnpm'],
  ['pnpm v9', ['pnpm-v9.yaml'], 'pnpm'],
];

setLang('en', false);

for (const [label, files, fmt] of CASES) {
  test(`${label}: graph shape`, () => {
    const g = detectAndParse(files.map((f) => (f === 'package.json' ? PKG : fx(f))));
    assert.match(g.meta.format, new RegExp(fmt.split(' ')[0]));
    assert.equal(g.meta.packages, 4, 'a, b, c@1, c@2');
    const a = find(g, 'a'), b = find(g, 'b'), c1 = find(g, 'c', '1.0.0'), c2 = find(g, 'c', '2.0.0');
    assert.ok(a > 0 && b > 0 && c1 > 0 && c2 > 0, 'all packages present');
    assert.deepEqual(kids(g, 0).map((s) => s.split('@')[0]), ['a', 'b'], 'root → a, b');
    assert.deepEqual(kids(g, a), ['c@1.0.0']);
    assert.deepEqual(kids(g, b), ['c@2.0.0']);
    assert.equal(g.transitive[0], 4);
    assert.equal(g.meta.dupNames, 1, 'c is duplicated');
    assert.equal(g.meta.cycles, 0);
    if (g.meta.hasDevInfo) {
      assert.equal(g.dev[b], 1, 'b is dev'); assert.equal(g.dev[c2], 1, 'c@2 only reached via dev');
      assert.equal(g.dev[a], 0); assert.equal(g.dev[c1], 0);
    }
    // reverse edges mirror forward edges
    assert.deepEqual(Array.from(g.revTgt.subarray(g.revOff[c1], g.revOff[c1 + 1])), [a]);
  });
}

test('sample data: ~500 packages with cycles and duplicates', () => {
  const g = parseLockObject(makeSampleLock(), null, 'sample/package-lock.json');
  assert.ok(g.meta.packages > 400);
  assert.ok(g.meta.cycles > 0);
  assert.ok(g.meta.dupNames > 0);
  // CSR arrays are consistent
  assert.equal(g.depOff[g.name.length], g.depTgt.length);
  assert.equal(g.revOff[g.name.length], g.revTgt.length);
  assert.equal(g.depTgt.length, g.revTgt.length);
});

test('errors are readable and localised', () => {
  assert.throws(() => detectAndParse([{ name: 'x.json', text: '{ nope' }]), /x\.json: invalid JSON/);
  assert.throws(() => detectAndParse([{ name: 'x.txt', text: 'hello world' }]), /unrecognised lockfile format/);
  assert.throws(() => detectAndParse([PKG]), /package\.json only adds/);
  setLang('vi', false);
  assert.throws(() => detectAndParse([{ name: 'x.json', text: '{ nope' }]), /JSON không hợp lệ/);
  setLang('en', false);
});

test('warnings are stored as codes and worded in the current language', () => {
  const g = detectAndParse([fx('yarn-v1.lock')]); // no package.json → no dev info, heuristic roots
  const codes = g.meta.warnings.map((w) => w.code);
  assert.ok(codes.includes('noDevInfo'));
  setLang('en', false);
  assert.match(warningText({ code: 'noDevInfo' }), /No devDependencies/);
  setLang('vi', false);
  assert.match(warningText({ code: 'orphans', n: 3 }), /^3 gói không nối tới root/);
  setLang('en', false);
});

test('bun.lock: same graph as the other formats, dev inferred, key splitting', async () => {
  const { splitBunKey } = await import('../src/core/parsers/bun.js');
  assert.deepEqual(splitBunKey('a/@s/x/c'), ['a', '@s/x', 'c']);
  assert.deepEqual(splitBunKey('@s/x'), ['@s/x']);
  const g = detectAndParse([fx('bun.lock')]);
  assert.equal(g.meta.format, 'bun.lock v1');
  assert.equal(g.meta.packages, 4);
  const b = find(g, 'b'), c2 = find(g, 'c', '2.0.0'), a = find(g, 'a');
  assert.deepEqual(kids(g, b), ['c@2.0.0']);
  assert.deepEqual(kids(g, a), ['c@1.0.0']);
  assert.equal(g.dev[b], 1); assert.equal(g.dev[c2], 1); assert.equal(g.dev[a], 0);
  assert.throws(() => detectAndParse([{ name: 'bun.lockb', text: '\u0000\u0001' }]), /save-text-lockfile/);
});
