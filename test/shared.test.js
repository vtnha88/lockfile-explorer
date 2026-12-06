import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapLimit } from '../src/shared/async.js';
import { normalizeLicense, licenseFlag } from '../src/shared/license.js';
import { pct, slug } from '../src/shared/format.js';

test('mapLimit: never more than `limit` in flight, every item once, progress reported', async () => {
  let inFlight = 0, peak = 0;
  const seen = [], progress = [];
  await mapLimit([1, 2, 3, 4, 5, 6, 7], 3, async (x) => {
    inFlight++; peak = Math.max(peak, inFlight);
    await new Promise((r) => setTimeout(r, 5));
    seen.push(x); inFlight--;
  }, { onProgress: (d, n) => progress.push(`${d}/${n}`) });
  assert.equal(peak, 3);
  assert.deepEqual(seen.sort(), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(progress.at(-1), '7/7');
});

test('mapLimit: stops when isLive turns false, rejects on the first error', async () => {
  let n = 0;
  await mapLimit([1, 2, 3, 4, 5], 1, async () => { n++; }, { isLive: () => n < 2 });
  assert.equal(n, 2);
  await assert.rejects(mapLimit([1, 2], 2, async (x) => { if (x === 2) throw new Error('boom'); }), /boom/);
});

test('normalizeLicense: every shape packages use', () => {
  assert.equal(normalizeLicense('MIT'), 'MIT');
  assert.equal(normalizeLicense({ type: 'ISC', url: 'x' }), 'ISC');
  assert.equal(normalizeLicense([{ type: 'MIT' }, 'Apache-2.0']), 'MIT OR Apache-2.0');
  assert.equal(normalizeLicense(null), '');
  assert.equal(licenseFlag(normalizeLicense({ type: 'GPL-2.0' })), 'copyleft');
});

test('format helpers', () => {
  assert.equal(pct(1, 4), '25%');
  assert.equal(pct(1, 40), '2.5%');
  assert.equal(pct(1, 0), '—');
  assert.equal(slug('@acme/app'), '-acme-app');
});
