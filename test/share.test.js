import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectAndParse } from '../src/core/parsers/index.js';
import { bfsFromRoot } from '../src/core/graph.js';
import { readHash, buildHash, findPackage } from '../src/services/share.js';

test('hash round-trip, scoped names survive', () => {
  const st = { pkg: '@babel/core@7.24.0', tab: 'treemap', hideDev: true, metric: 'bytes' };
  assert.deepEqual(readHash(buildHash(st)), st);
  assert.equal(buildHash({ pkg: null, tab: 'graph', hideDev: false, metric: 'count' }), '');
  assert.deepEqual(readHash('#tab=bogus&m=nope'), { pkg: null, tab: null, hideDev: false, metric: null });
});

test('findPackage: exact name@version, or the shallowest by name', () => {
  const g = detectAndParse([{ name: 'l.json', text: readFileSync(new URL('./fixtures/npm-v3.json', import.meta.url), 'utf8') }]);
  const bfs = bfsFromRoot(g, false);
  assert.equal(g.version[findPackage(g, bfs, 'c@2.0.0')], '2.0.0');
  assert.equal(g.version[findPackage(g, bfs, 'c')], '1.0.0', 'c@1 is at depth 2 via a, same as c@2 via b — first found wins ties');
  assert.equal(findPackage(g, bfs, 'nope'), -1);
});
