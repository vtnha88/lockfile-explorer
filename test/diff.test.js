import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectAndParse } from '../src/core/parsers/index.js';
import { changedBelow } from '../src/core/graph.js';
import { diffGraphs, sizeDelta } from '../src/core/diff.js';
import { bumpKind, cmpSemver } from '../src/core/semver.js';

const load = (f) => detectAndParse([{ name: f, text: readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8') }]);
const oldG = load('npm-v3.json'), newG = load('npm-v3-new.json');

test('semver helpers', () => {
  assert.equal(bumpKind('1.2.3', '2.0.0'), 'major');
  assert.equal(bumpKind('0.3.1', '0.4.0'), 'major', '0.x minor is breaking');
  assert.equal(bumpKind('1.2.3', '1.3.0'), 'minor');
  assert.equal(bumpKind('1.2.3', '1.2.4'), 'patch');
  assert.equal(bumpKind('1.0.0-beta.1', '1.0.0-beta.2'), 'pre');
  assert.ok(cmpSemver('1.10.0', '1.9.0') > 0);
  assert.ok(cmpSemver('1.0.0', '1.0.0-rc.1') > 0);
});

test('diffGraphs: added, removed, changed with bump kinds', () => {
  const d = diffGraphs(oldG, newG);
  assert.deepEqual(d.added.map((e) => e.name), ['d']);
  assert.deepEqual(d.removed.map((e) => [e.name, e.from]), [['b', ['1.0.0']]]);
  const byName = Object.fromEntries(d.changed.map((e) => [e.name, e]));
  assert.equal(byName.a.bump, 'major');
  assert.equal(byName.a.direct, true);
  assert.deepEqual(byName.c.from, ['1.0.0', '2.0.0']);
  assert.deepEqual(byName.c.to, ['1.1.0']);
  assert.equal(byName.c.bump, 'major', 'highest version went 2.0.0 → 1.1.0: a downgrade across majors');
  assert.equal(byName.c.downgrade, true);
  assert.equal(d.changed[0].name, 'a', 'direct dependencies first');
  assert.deepEqual(d.summary, { added: 1, removed: 1, changed: 2, major: 1, downgrades: 1, packagesBefore: 4, packagesAfter: 3 });
});

test('diffGraphs: marks + changedBelow point at the new tree', () => {
  const d = diffGraphs(oldG, newG);
  const name = (i) => newG.name[i];
  assert.deepEqual([...d.marks].map(([i, m]) => `${name(i)}:${m}`).sort(), ['a:major', 'c:major', 'd:added']);
  const below = changedBelow(newG, d.marks);
  assert.ok(below.has(0));
  assert.deepEqual([...below].map(name).sort(), ['a', 'd', 'demo'].sort());
});

test('identical lockfiles have no differences', () => {
  const d = diffGraphs(oldG, load('npm-v3.json'));
  assert.equal(d.added.length + d.removed.length + d.changed.length, 0);
  assert.equal(d.marks.size, 0);
});

test('sizeDelta: plus/minus/unknown, network failures abort', async () => {
  const d = diffGraphs(oldG, newG);
  const SZ = { 'd@1.0.0': 100, 'a@2.0.0': 50, 'a@1.0.0': 30, 'c@1.1.0': 10, 'c@1.0.0': 5 }; // b, c@2 unknown
  const r = await sizeDelta(d, async (n, v) => (SZ[`${n}@${v}`] ? { bytes: SZ[`${n}@${v}`] } : null));
  assert.deepEqual(r, { plus: 160, minus: 35, net: 125, unknown: 2 });
  await assert.rejects(sizeDelta(d, async () => { throw new Error('blocked'); }), /blocked/);
});
