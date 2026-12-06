import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectAndParse } from '../src/core/parsers/index.js';
import { suggest, overrideSnippet } from '../src/core/dedupe.js';
import { satisfies } from '../src/core/semver.js';

test('satisfies: common range forms', () => {
  const T = [
    ['1.2.3', '^1.0.0', true], ['2.0.0', '^1.0.0', false], ['0.2.5', '^0.2.1', true], ['0.3.0', '^0.2.1', false],
    ['0.0.3', '^0.0.3', true], ['0.0.4', '^0.0.3', false], ['1.2.9', '~1.2.3', true], ['1.3.0', '~1.2.3', false],
    ['1.9.0', '1.x', true], ['2.0.0', '1.x', false], ['1.2.3', '1.2.3', true], ['1.2.4', '=1.2.3', false],
    ['3.0.0', '>=2 <4', true], ['4.0.0', '>=2 <4', false], ['1.5.0', '1.0.0 - 1.5.0', true], ['1.5.1', '1.0.0 - 1.5.0', false],
    ['2.1.0', '^1.0.0 || ^2.0.0', true], ['5.0.0', '*', true], ['1.2.0', '<=1.2', true], ['1.3.0', '<=1.2', false],
    ['4.17.21', 'npm:lodash@^4.17.0', true],
  ];
  for (const [v, r, want] of T) assert.equal(satisfies(v, r), want, `${v} vs ${r}`);
  assert.equal(satisfies('1.0.0', 'workspace:*'), null);
  assert.equal(satisfies('1.0.0', 'github:a/b'), null);
  assert.equal(satisfies('1.0.0', ''), null);
});

test('suggest: merge when one version fits every range', () => {
  const g = { version: ['', '1.7.2', '1.7.3', 'x', 'y'] };
  const dup = { name: 'http-errors', ids: [1, 2], wants: [{ from: 3, to: 1, range: '1.7.2' }, { from: 4, to: 2, range: '~1.7.2' }] };
  // 1.7.3 is excluded by the exact "1.7.2", so the only fit is 1.7.2
  assert.deepEqual(suggest(g, dup).target, '1.7.2');
  dup.wants[0].range = '^1.7.0';
  const s = suggest(g, dup);
  assert.equal(s.kind, 'merge'); assert.equal(s.target, '1.7.3'); assert.equal(s.sameMajor, true); assert.equal(s.removes, 1);
});

test('suggest: blocked across majors names the dependents to upgrade', () => {
  const g = { version: ['', '4.3.4', '2.6.9', 'p', 'q'] };
  const s = suggest(g, { name: 'debug', ids: [1, 2], wants: [{ from: 3, to: 1, range: '^4.3.1' }, { from: 4, to: 2, range: '2.6.9' }] });
  assert.equal(s.kind, 'blocked');
  assert.equal(s.target, '4.3.4');
  assert.deepEqual(s.blockers, [{ from: 4, range: '2.6.9', has: '2.6.9' }]);
});

test('ranges recorded from the lockfile reach the duplicates list', () => {
  const g = detectAndParse([{ name: 'l.json', text: readFileSync(new URL('./fixtures/npm-v3.json', import.meta.url), 'utf8') }]);
  const c = g.duplicates.find((d) => d.name === 'c');
  assert.deepEqual(c.wants.map((w) => `${g.name[w.from]}:${w.range}`).sort(), ['a:^1', 'b:^2']);
  assert.equal(suggest(g, c).kind, 'blocked');
});

test('overrideSnippet per package manager', () => {
  const e = [{ name: 'ms', target: '2.1.3' }];
  assert.deepEqual(overrideSnippet('package-lock.json v3', e).json, { overrides: { ms: '2.1.3' } });
  assert.deepEqual(overrideSnippet('yarn.lock v1', e).json, { resolutions: { ms: '2.1.3' } });
  assert.deepEqual(overrideSnippet('pnpm-lock.yaml v9', e).json, { pnpm: { overrides: { ms: '2.1.3' } } });
});
