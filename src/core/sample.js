// Generates a realistic-looking package-lock.json (lockfileVersion 3) with ~500 packages.
// Deterministic (seeded) so every run looks the same. Includes: dev-only branches,
// shared "hub" packages, a nested duplicate version, and two circular dependency loops.

const REAL = `debug ms lodash tslib safe-buffer inherits once wrappy glob minimatch brace-expansion balanced-match
concat-map fs.realpath path-is-absolute inflight lru-cache yallist supports-color has-flag color-convert color-name
ansi-styles escape-string-regexp js-tokens loose-envify object-assign mime mime-types mime-db qs side-channel
get-intrinsic call-bind function-bind has-symbols hasown es-errors define-data-property gopd set-function-length
es-define-property follow-redirects form-data asynckit combined-stream delayed-stream proxy-from-env cross-spawn
which isexe shebang-command shebang-regex path-key picomatch micromatch braces fill-range to-regex-range is-number
chokidar readdirp anymatch normalize-path glob-parent is-glob is-extglob fast-glob merge2 fastq reusify run-parallel
queue-microtask source-map source-map-js nanoid picocolors postcss-value-parser browserslist caniuse-lite
electron-to-chromium node-releases update-browserslist-db escalade json5 minimist resolve is-core-module path-parse
graceful-fs jsonfile universalify fs-extra rimraf mkdirp string-width strip-ansi ansi-regex emoji-regex
is-fullwidth-code-point wrap-ansi cliui yargs yargs-parser y18n get-caller-file require-directory camelcase p-limit
p-locate locate-path find-up path-exists yocto-queue signal-exit onetime mimic-fn strip-final-newline execa
human-signals is-stream npm-run-path get-stream argparse js-yaml acorn acorn-walk estraverse esutils esrecurse
eslint-scope eslint-visitor-keys espree levn prelude-ls type-check optionator deep-is fast-levenshtein word-wrap
flat-cache flatted keyv json-buffer file-entry-cache ignore import-fresh parent-module callsites resolve-from
natural-compare imurmurhash is-path-inside esquery graphemer doctrine globals type-fest @nodelib/fs.stat
@nodelib/fs.walk @nodelib/fs.scandir @babel/parser @babel/types @babel/traverse @babel/generator @babel/template
@babel/helper-plugin-utils @babel/code-frame @babel/highlight @jridgewell/trace-mapping @jridgewell/sourcemap-codec
@jridgewell/resolve-uri @jridgewell/gen-mapping gensync convert-source-map scheduler cookie accepts negotiator
body-parser raw-body bytes iconv-lite safer-buffer http-errors statuses toidentifier setprototypeof depd
content-type type-is media-typer on-finished ee-first finalhandler encodeurl escape-html parseurl send fresh etag
range-parser destroy serve-static merge-descriptors methods utils-merge vary array-flatten path-to-regexp
cookie-signature proxy-addr forwarded ipaddr.js content-disposition sonic-boom thread-stream atomic-sleep
fast-redact on-exit-leak-free pino-std-serializers process-warning real-require safe-stable-stringify`.split(/\s+/);

const WORDS = 'core utils kit shared config schema cache queue stream parser emitter store client tokens events bridge format ui icons layout router state hooks testing logger metrics auth'.split(' ');
const LICENSES = ['MIT', 'MIT', 'MIT', 'MIT', 'MIT', 'MIT', 'ISC', 'ISC', 'Apache-2.0', 'BSD-3-Clause', 'BSD-2-Clause', '0BSD'];

export function makeSampleLock(total = 500) {
  let seed = 20261205;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const ver = () => `${Math.floor(rnd() * 8)}.${Math.floor(rnd() * 20)}.${Math.floor(rnd() * 12)}`;

  const prodRoots = ['react', 'react-dom', 'express', 'axios', 'zod', 'date-fns', 'commander', 'chalk', 'uuid', 'pino', 'semver', 'yaml', 'ws', 'dotenv', 'immer', 'clsx'];
  const devRoots = ['webpack', 'eslint', 'jest', 'typescript', '@babel/core', 'postcss', 'prettier', 'vite'];
  const names = [...prodRoots, ...devRoots];
  const used = new Set(names);
  for (const n of REAL) if (!used.has(n)) { used.add(n); names.push(n); }
  while (names.length < total) {
    const n = rnd() < 0.5 ? `@acme/${pick(WORDS)}-${pick(WORDS)}` : `${pick(WORDS)}-${pick(WORDS)}-${pick(WORDS)}`;
    if (!used.has(n)) { used.add(n); names.push(n); }
  }

  // level: 0 = direct deps, larger = deeper. Hubs sit deep and are shared.
  const level = new Map();
  for (const n of prodRoots) level.set(n, 0);
  for (const n of devRoots) level.set(n, 0);
  const pinned = { lodash: 4, ms: 6, debug: 5, tslib: 6, 'safe-buffer': 6, 'get-intrinsic': 4, 'call-bind': 4, 'function-bind': 6, 'has-symbols': 6, minimatch: 4, 'brace-expansion': 5, 'balanced-match': 6, 'concat-map': 6 };
  for (const n of names) if (!level.has(n)) level.set(n, pinned[n] ?? 1 + Math.floor(rnd() * 6));
  const byLevel = Array.from({ length: 8 }, () => []);
  for (const n of names) byLevel[level.get(n)].push(n);
  const hubs = ['debug', 'ms', 'tslib', 'safe-buffer', 'inherits', 'lodash', 'graceful-fs', 'picocolors'];

  const deps = new Map(names.map((n) => [n, new Set()]));
  const deeper = (L) => { const pool = []; for (let k = L + 1; k < 8; k++) pool.push(...byLevel[k]); return pool; };
  for (const n of names) {
    const L = level.get(n);
    const pool = deeper(L);
    if (!pool.length) continue;
    const isBloat = n === 'webpack' || n === 'jest' || n === '@babel/core';
    let k = isBloat ? 14 + Math.floor(rnd() * 6) : L === 0 ? 2 + Math.floor(rnd() * 6) : Math.floor(rnd() * (L < 3 ? 6 : 4));
    while (k-- > 0) deps.get(n).add(pick(pool));
    if (rnd() < 0.35) { const h = pick(hubs); if (level.get(h) > L) deps.get(n).add(h); }
  }
  deps.get('debug').add('ms');
  deps.get('glob').add('minimatch'); deps.get('minimatch').add('brace-expansion');
  deps.get('brace-expansion').add('balanced-match'); deps.get('brace-expansion').add('concat-map');
  for (const n of ['chalk', 'express', 'axios']) deps.get(n).add('debug');
  deps.get('express').add('qs'); deps.get('qs').add('side-channel'); deps.get('side-channel').add('get-intrinsic');
  // Circular dependencies (they exist in the wild: es-abstract family, babel helpers…)
  deps.get('get-intrinsic').add('call-bind'); deps.get('call-bind').add('get-intrinsic');
  deps.get('@babel/traverse').add('@babel/generator'); deps.get('@babel/generator').add('@babel/template'); deps.get('@babel/template').add('@babel/traverse');
  deps.get('commander').add('@acme/' + 'cli-lodash-bridge');
  names.push('@acme/cli-lodash-bridge'); level.set('@acme/cli-lodash-bridge', 2);
  deps.set('@acme/cli-lodash-bridge', new Set(['lodash', 'glob']));

  // every package must be reachable: attach orphans to a shallower package
  const reach = new Set();
  const walk = (roots) => { const q = [...roots]; while (q.length) { const v = q.pop(); if (reach.has(v)) continue; reach.add(v); for (const w of deps.get(v)) q.push(w); } };
  walk([...prodRoots, ...devRoots]);
  for (const n of names) if (!reach.has(n)) {
    const L = level.get(n);
    const parents = [];
    for (let k = 0; k < L; k++) parents.push(...byLevel[k].filter((p) => reach.has(p)));
    deps.get(parents.length ? pick(parents) : pick(prodRoots)).add(n);
    walk([n]);
  }

  // dev-only = not reachable from prod roots
  const prodReach = new Set();
  { const q = [...prodRoots]; while (q.length) { const v = q.pop(); if (prodReach.has(v)) continue; prodReach.add(v); for (const w of deps.get(v)) q.push(w); } }

  const versions = new Map(names.map((n) => [n, ver()]));
  versions.set('lodash', '4.17.21'); versions.set('react', '18.3.1'); versions.set('react-dom', '18.3.1');
  versions.set('minimatch', '9.0.5');
  // real versions with published advisories, so the OSV scan has something to find
  for (const [n, v] of [['axios', '0.21.1'], ['minimist', '1.2.5'], ['json5', '2.2.1'], ['semver', '7.5.1'], ['ws', '8.17.0'], ['express', '4.17.1'], ['qs', '6.5.2'], ['debug', '4.3.4'], ['ms', '2.1.3'], ['chalk', '4.1.2'], ['react', '18.3.1']]) versions.set(n, v);
  const rng = (n) => '^' + versions.get(n);
  const obj = (set) => { const o = {}; for (const d of [...set].sort()) o[d] = rng(d); return o; };

  const packages = {
    '': {
      name: 'acme-dashboard', version: '2.4.0', license: 'UNLICENSED',
      dependencies: obj(prodRoots), devDependencies: obj(devRoots),
    },
  };
  for (const n of names.sort()) {
    const e = {
      version: versions.get(n),
      resolved: `https://registry.npmjs.org/${n}/-/${n.split('/').pop()}-${versions.get(n)}.tgz`,
      license: pick(LICENSES),
    };
    if (!prodReach.has(n)) e.dev = true;
    if (deps.get(n).size) e.dependencies = obj(deps.get(n));
    packages['node_modules/' + n] = e;
  }
  // a nested duplicate: glob pins an older minimatch
  packages['node_modules/glob'].dependencies.minimatch = '^3.1.2';
  packages['node_modules/glob/node_modules/minimatch'] = {
    version: '3.1.2', resolved: 'https://registry.npmjs.org/minimatch/-/minimatch-3.1.2.tgz', license: 'ISC',
    dependencies: { 'brace-expansion': '^1.1.7' },
    ...(packages['node_modules/glob'].dev ? { dev: true } : {}),
  };
  // a few more realistic duplicates (older majors pinned deep in the tree)
  const nested = (parent, name, version, deps) => {
    const par = packages['node_modules/' + parent];
    par.dependencies = { ...(par.dependencies || {}), [name]: '^' + version };
    packages[`node_modules/${parent}/node_modules/${name}`] = {
      version, resolved: `https://registry.npmjs.org/${name}/-/${name.split('/').pop()}-${version}.tgz`, license: 'MIT',
      ...(deps ? { dependencies: deps } : {}), ...(par.dev ? { dev: true } : {}),
    };
  };
  nested('express', 'debug', '2.6.9', { ms: '2.0.0' });
  nested('express', 'ms', '2.0.0');
  nested('@acme/cli-lodash-bridge', 'lodash', '4.17.15');
  nested('jest', 'semver', '6.3.1');
  nested('webpack', 'semver', '5.7.1');
  nested('axios', 'follow-redirects', '1.14.7');
  return { name: 'acme-dashboard', version: '2.4.0', lockfileVersion: 3, requires: true, packages };
}
