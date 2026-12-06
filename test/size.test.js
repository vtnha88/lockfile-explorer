import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectAndParse } from '../src/lib/lockfile.js';
import { closureOf, fmtBytes, totalSize } from '../src/lib/size.js';

const g = detectAndParse([{ name: 'l.json', text: readFileSync(new URL('./fixtures/npm-v3.json', import.meta.url), 'utf8') }]);
const idx = (n, v) => g.name.findIndex((x, i) => x === n && (!v || g.version[i] === v));

test('closureOf: unique transitive packages, excluding self', () => {
  assert.deepEqual(closureOf(g, 0).map((i) => g.name[i] + '@' + g.version[i]).sort(), ['a@1.0.0', 'b@1.0.0', 'c@1.0.0', 'c@2.0.0']);
  assert.deepEqual(closureOf(g, idx('a')).map((i) => g.version[i]), ['1.0.0']);
});

test('fmtBytes', () => {
  assert.equal(fmtBytes(512), '512 B');
  assert.equal(fmtBytes(2048), '2.00 KB');
  assert.equal(fmtBytes(5 * 1024 * 1024), '5.00 MB');
});

test('totalSize sums registry sizes and counts unknowns', async () => {
  const sizes = { 'a/1.0.0': 1000, 'c/1.0.0': 500 };
  globalThis.fetch = async (url) => {
    const key = url.split('/').slice(-2).join('/');
    return sizes[key] ? { ok: true, json: async () => ({ dist: { unpackedSize: sizes[key], fileCount: 3 } }) } : { ok: false };
  };
  const r = await totalSize(g, closureOf(g, 0));
  assert.equal(r.bytes, 1500);
  assert.equal(r.known, 2);
  assert.equal(r.unknown, 2);
});
