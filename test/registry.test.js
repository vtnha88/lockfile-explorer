import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectAndParse } from '../src/core/parsers/index.js';
import { closureOf } from '../src/core/graph.js';
import { fmtBytes } from '../src/shared/format.js';
import { sumSizes as totalSize } from '../src/services/packageData.js';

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

import { pkgInfo, setRegistry, getRegistry, normalizeRegistry, clearCache, OfflineError } from '../src/services/registry.js';
import { licenseFlag } from '../src/shared/license.js';

test('registry URL: normalised, invalid rejected, empty resets', () => {
  assert.equal(normalizeRegistry('npm.example.com/'), 'https://npm.example.com');
  assert.equal(normalizeRegistry('http://localhost:4873///'), 'http://localhost:4873');
  assert.equal(setRegistry('http://['), false);
  assert.ok(setRegistry('https://npm.example.com/repo/'));
  assert.equal(getRegistry(), 'https://npm.example.com/repo');
  assert.ok(setRegistry(''));
  assert.equal(getRegistry(), 'https://registry.npmjs.org');
});

test('pkgInfo: uses the chosen registry, reads license, caches per registry', async () => {
  clearCache();
  const calls = [];
  globalThis.fetch = async (url) => { calls.push(url); return { ok: true, status: 200, json: async () => ({ license: { type: 'ISC' }, dist: { unpackedSize: 42, fileCount: 2 } }) }; };
  setRegistry('https://npm.example.com');
  assert.deepEqual(await pkgInfo('@scope/x', '1.0.0'), { bytes: 42, files: 2, license: 'ISC' });
  await pkgInfo('@scope/x', '1.0.0');
  assert.deepEqual(calls, ['https://npm.example.com/@scope%2fx/1.0.0'], 'second call served from cache');
  setRegistry('');
  await pkgInfo('@scope/x', '1.0.0');
  assert.equal(calls.length, 2, 'other registry → separate cache entry');
});

test('pkgInfo: 404 → null, array licenses joined, skips non-registry versions', async () => {
  clearCache();
  globalThis.fetch = async (url) => (url.includes('/gone/')
    ? { ok: false, status: 404 }
    : { ok: true, status: 200, json: async () => ({ licenses: [{ type: 'MIT' }, { type: 'Apache-2.0' }], dist: {} }) });
  assert.equal(await pkgInfo('gone', '1.0.0'), null);
  assert.deepEqual(await pkgInfo('old', '0.1.0'), { bytes: null, files: 0, license: 'MIT OR Apache-2.0' });
  assert.equal(await pkgInfo('local', 'file:../x'), null);
});

test('pkgInfo: offline rejects without fetching, but cached data still works', async () => {
  clearCache();
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ dist: { unpackedSize: 7 } }) });
  await pkgInfo('cached', '1.0.0');
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
  try {
    globalThis.fetch = async () => { throw new Error('must not fetch'); };
    assert.equal((await pkgInfo('cached', '1.0.0')).bytes, 7);
    await assert.rejects(pkgInfo('fresh', '1.0.0'), OfflineError);
  } finally {
    if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator;
  }
});

test('licenseFlag', () => {
  assert.equal(licenseFlag('MIT'), null);
  assert.equal(licenseFlag('GPL-3.0-only'), 'copyleft');
  assert.equal(licenseFlag('AGPL-3.0'), 'copyleft');
  assert.equal(licenseFlag('LGPL-2.1'), 'weak');
  assert.equal(licenseFlag('MPL-2.0'), 'weak');
  assert.equal(licenseFlag('UNLICENSED'), 'custom');
  assert.equal(licenseFlag(''), 'none');
});
