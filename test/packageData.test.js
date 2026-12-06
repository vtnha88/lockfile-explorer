import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectAndParse } from '../src/core/parsers/index.js';
import { bfsFromRoot } from '../src/core/graph.js';
import { packageRootOf, loadFromDisk, loadFromRegistry, spanningBytes } from '../src/services/packageData.js';
import { clearCache } from '../src/services/registry.js';

const g = detectAndParse([{ name: 'l.json', text: readFileSync(new URL('./fixtures/npm-v3.json', import.meta.url), 'utf8') }]);
const idx = (n, v) => g.name.findIndex((x, i) => i > 0 && x === n && (!v || g.version[i] === v));

test('packageRootOf', () => {
  assert.equal(packageRootOf('node_modules/a/package.json'), 'node_modules/a');
  assert.equal(packageRootOf('proj/node_modules/a/lib/x.js'), 'proj/node_modules/a');
  assert.equal(packageRootOf('node_modules/@s/b/index.js'), 'node_modules/@s/b');
  assert.equal(packageRootOf('node_modules/a/node_modules/@s/b/x/y.js'), 'node_modules/a/node_modules/@s/b');
  assert.equal(packageRootOf('node_modules/.pnpm/a@1.0.0/node_modules/a/index.js'), 'node_modules/.pnpm/a@1.0.0/node_modules/a');
  assert.equal(packageRootOf('node_modules/.bin/tsc'), null);
  assert.equal(packageRootOf('node_modules/.package-lock.json'), null);
  assert.equal(packageRootOf('src/index.js'), null);
});

const file = (path, size, json) => ({ path, size, text: async () => JSON.stringify(json) });

test('loadFromDisk: measures each package folder, nested copies, extraneous, license', async () => {
  const files = [
    file('node_modules/a/package.json', 100, { name: 'a', version: '1.0.0', license: 'MIT' }),
    file('node_modules/a/index.js', 900, null),
    file('node_modules/c/package.json', 50, { name: 'c', version: '1.0.0', license: { type: 'GPL-3.0' } }),
    file('node_modules/b/package.json', 10, { name: 'b', version: '1.0.0' }),
    file('node_modules/b/node_modules/c/package.json', 20, { name: 'c', version: '2.0.0' }),
    file('node_modules/b/node_modules/c/big.js', 2000, null),
    file('node_modules/zzz/package.json', 5, { name: 'zzz', version: '9.9.9' }),
    file('node_modules/.bin/tool', 1, null),
  ];
  const d = await loadFromDisk(g, files);
  assert.equal(d.source, 'disk');
  assert.equal(d.bytes[idx('a')], 1000);
  assert.equal(d.bytes[idx('b')], 10, 'nested node_modules not counted in b');
  assert.equal(d.bytes[idx('c', '2.0.0')], 2020);
  assert.equal(d.known, 4);
  assert.equal(d.extraneous, 1);
  assert.equal(d.diskBytes, 1000 + 50 + 10 + 2020 + 5);
  assert.equal(d.license[idx('c', '1.0.0')], 'GPL-3.0');
  // treemap weights: root subtree = every known package once
  const w = spanningBytes(bfsFromRoot(g, false), d);
  assert.equal(w[0], 1000 + 50 + 10 + 2020);
  assert.equal(w[idx('a')], 1050);
});

test('loadFromDisk: a folder without node_modules is an error', async () => {
  await assert.rejects(loadFromDisk(g, [file('src/index.js', 1, null)]), /node_modules/);
});

test('loadFromRegistry: fills sizes and missing licenses, counts coverage', async () => {
  clearCache();
  globalThis.fetch = async (url) => (url.endsWith('/b/1.0.0')
    ? { ok: false, status: 404 }
    : { ok: true, status: 200, json: async () => ({ license: 'Apache-2.0', dist: { unpackedSize: 100 } }) });
  const d = await loadFromRegistry(g);
  assert.equal(d.known, 3);
  assert.ok(Number.isNaN(d.bytes[idx('b')]));
  assert.equal(d.license[idx('a')], 'MIT', 'lockfile license kept');
  assert.equal(d.license[idx('c', '1.0.0')], 'Apache-2.0', 'registry fills the gap');
});
