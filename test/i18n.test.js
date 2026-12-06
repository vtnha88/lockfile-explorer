// Guards the translation catalog against drift: every tr('…') string in src/ must have a Vietnamese
// entry, no entry may be orphaned, and placeholders must match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import vi from '../src/locales/vi.js';
import { tr, setLang } from '../src/shared/i18n.js';

const SRC = new URL('../src/', import.meta.url).pathname;
const files = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? (f === 'locales' ? [] : files(p)) : /\.jsx?$/.test(f) ? [p] : [];
});
// tr('…') with a single-quoted literal first argument (the only form the code uses)
const used = new Set();
for (const f of files(SRC)) {
  for (const m of readFileSync(f, 'utf8').matchAll(/(?<![\w.$])tr\('((?:[^'\\]|\\.)*)'/g)) used.add(m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\'));
}
const placeholders = (s) => [...s.matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort().join(',');

test('every UI string has a Vietnamese translation', () => {
  const missing = [...used].filter((k) => !(k in vi));
  assert.deepEqual(missing, []);
});

test('no orphaned translations', () => {
  const orphans = Object.keys(vi).filter((k) => !used.has(k));
  assert.deepEqual(orphans, []);
});

test('translations use the same placeholders as the English text', () => {
  for (const [en, text] of Object.entries(vi)) {
    // a translation may drop a placeholder (e.g. an English plural word) but never invent one
    for (const p of placeholders(text).split(',').filter(Boolean)) assert.ok(placeholders(en).split(',').includes(p), `${en} → ${text}`);
  }
});

test('tr: English by default, Vietnamese on demand, placeholders filled', () => {
  setLang('en', false);
  assert.equal(tr('{0} packages', [3]), '3 packages');
  setLang('vi', false);
  assert.equal(tr('{0} packages', [3]), vi['{0} packages'].replace('{0}', '3'));
  assert.equal(tr('A string nobody translated'), 'A string nobody translated');
  setLang('en', false);
});
