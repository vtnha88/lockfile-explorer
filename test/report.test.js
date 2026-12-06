import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectAndParse } from '../src/core/parsers/index.js';
import { bfsFromRoot } from '../src/core/graph.js';
import { packageRows, toCSV, toJSON } from '../src/core/report.js';
import { diffGraphs } from '../src/core/diff.js';

const load = (f) => detectAndParse([{ name: f, text: readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8') }]);
const g = load('npm-v3.json');
const bfs = bfsFromRoot(g, false);

test('packageRows: one row per package with graph facts', () => {
  const rows = packageRows(g, bfs);
  assert.equal(rows.length, 4);
  const a = rows.find((r) => r.name === 'a');
  assert.deepEqual([a.direct, a.dev, a.depth, a.dependencies, a.dependents, a.license], ['prod', false, 1, 1, 1, 'MIT']);
  const c2 = rows.find((r) => r.version === '2.0.0');
  assert.equal(c2.versionsInstalled, 2);
  assert.equal(c2.sizeBytes, null);
});

test('toCSV: header, quoting and formula neutralising', () => {
  const csv = toCSV([{ a: 'x,y', b: 'say "hi"', c: '=SUM(A1)', d: null }]);
  assert.equal(csv, 'a,b,c,d\r\n"x,y","say ""hi""",\'=SUM(A1),\r\n');
  const full = toCSV(packageRows(g, bfs));
  assert.equal(full.trim().split('\r\n').length, 5);
});

test('toJSON: summary, duplicate suggestions, comparison', () => {
  const cmp = { oldName: 'old.json', diff: diffGraphs(g, load('npm-v3-new.json')) };
  const doc = JSON.parse(toJSON(g, bfs, { cmp }));
  assert.equal(doc.summary.packages, 4);
  assert.equal(doc.duplicates[0].name, 'c');
  assert.ok(doc.duplicates[0].suggestion.blockedBy.length > 0);
  assert.equal(doc.comparison.summary.added, 1);
  assert.equal(doc.packages.length, 4);
});
