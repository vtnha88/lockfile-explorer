# Lockfile Explorer

**See why every package is in your `node_modules`.**

Your lockfile records every package your project installs, but it is thousands of lines that nobody reads. So the everyday questions get answered by guesswork: *Who pulls this in? Why is `node_modules` so big? Why are there two versions of X? What did this upgrade actually change?*

Lockfile Explorer answers them. Open one HTML file, drop in a `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml` or `bun.lock`, and you get:

- an **interactive dependency tree** with the path to any package traced from the root
- a **size breakdown** from the npm registry or your real `node_modules`
- a **duplicate finder** with a ready-to-paste `overrides` / `resolutions` fix, or the dependent that blocks it
- a **lockfile diff** showing what an upgrade added, removed and bumped
- a **license review** and an opt-in **vulnerability scan** (OSV.dev)

![Lockfile Explorer demo: load a lockfile, trace a package, find duplicates, compare with an older lockfile, size treemap from node_modules, list view](docs/images/demo.gif)

**Why it's different**
- **One file, no install, no server.** `dist/index.html` (~510 KB) works offline from your disk.
- **Private by default.** Your lockfile never leaves your machine; online lookups only run when you ask and send only package names and versions.
- **Fast on big projects.** Parsing runs in a Web Worker and the tree is drawn on canvas, so thousands of open nodes stay smooth.
- English and Vietnamese UI, light and dark theme.

**Try it in 10 seconds:** open `dist/index.html` and click **Load Sample Data**. See [Installation](#installation) to build it yourself.

---

## Contents
1. [Screenshots](#screenshots)
2. [Installation](#installation)
3. [Usage](#usage)
4. [Real-world example](#real-world-example)
5. [Supported formats](#supported-formats)
6. [Features](#features)
7. [Running and developing](#running-and-developing)
8. [Architecture](#architecture)
9. [Source tree and what each file does](#source-tree-and-what-each-file-does)
10. [Data flow](#data-flow)
11. [Conventions](#conventions)
12. [Roadmap](#roadmap)
13. [Contributing](#contributing)
14. [Known limitations](#known-limitations)

---

## Screenshots

All screenshots show the [real-world example](#real-world-example) below (a project that depends on `express`).

| | |
|---|---|
| **Tree** — open branches, trace a package (green path), details panel ![Tree view with the path to send highlighted and the package details panel](docs/images/inspector.png) | **Compare** — what changed since the old lockfile; outlines on the tree ![Comparison panel listing updated packages with major bumps](docs/images/compare.png) |
| **Breakdown by size** — measured from `node_modules` ![Treemap of express's dependencies weighted by bytes on disk](docs/images/treemap-size.png) | **Duplicates** — and what blocks merging them ![Duplicates panel: ms 2.1.3 and 2.0.0, blocked by debug@2.6.9](docs/images/duplicates.png) |
| **List** — every package, sortable and filterable (light theme) ![List view sorted by transitive count with sizes and licenses](docs/images/list-light.png) | **Overview** — the tree two levels deep ![Dependency tree expanded to depth 2](docs/images/tree.png) |

## Installation

Lockfile Explorer is a single HTML file; there is nothing to install to *use* it.

**Option A — use a built file.** Get `dist/index.html` (from this repository or from whoever shared it with you) and open it in a modern browser (automated checks run in Chrome; see [Known limitations](#known-limitations)). It works from a local disk (`file://`) and offline, except for the optional online lookups.

**Option B — build from source.** Requires Node.js ≥ 22.

```bash
git clone <this repository> lockfile-explorer
cd lockfile-explorer
npm install
npm run build          # → dist/index.html
open dist/index.html   # macOS; use xdg-open on Linux, start on Windows
```

## Usage

1. **Open a lockfile.** Drag it onto the page or click **Choose files…**. For `yarn.lock` and npm v1 lockfiles, select `package.json` together with it so direct and dev dependencies are exact. No lockfile at hand? Click **Load Sample Data**.
2. **Explore the tree.** Click a package to select and expand it, click it again to collapse. Drag to pan, scroll to zoom. **Expand to depth** opens several levels at once; turn off **devDependencies** to see only production code.
3. **Find a package.** Type its name in the search box: the shortest path from the root opens and is highlighted. **Hide other branches** leaves only that path. The details panel on the right shows who depends on it and what it depends on.
4. **Find duplicates.** **Find Duplicates** lists libraries installed in more than one version, with a merge suggestion and a copyable `overrides` / `resolutions` snippet when one version satisfies every dependent.
5. **Compare with an older lockfile.** Click **Compare** and pick the previous lockfile (e.g. from `git show HEAD~1:package-lock.json > old.json`).
6. **See what's heavy.** Open **Breakdown**, switch **Measure** to **Size**, then either **Pick a node_modules folder** (real size, local) or **Fetch from the npm registry**.
7. **Review licenses and vulnerabilities.** The Breakdown sidebar lists licenses to review; **Scan vulnerabilities (OSV)** checks the packages on screen against OSV.dev.
8. **Share or export.** The link icon in the details panel copies a link to the current view (the recipient opens it and drops the same lockfile). **Export** saves SVG/PNG; **CSV** / **JSON** save a full report.

Online lookups (registry, OSV) are off until you use them and send only package names and versions. Inside a sandboxed frame (such as a claude.ai artifact) they are blocked — open the HTML file directly instead.

## Real-world example

A small Express app, upgraded from `express@4.17.1` to `^4.19.2`. To reproduce:

```bash
mkdir realproj && cd realproj && npm init -y && npm install express@^4.19.2 && cd ..
mkdir realproj-old && cd realproj-old && npm init -y && npm install --package-lock-only express@4.17.1 && cd ..
cp realproj-old/package-lock.json package-lock.old.json
```

Open `realproj/package-lock.json` in Lockfile Explorer (the numbers below are from a run in December 2026; newer releases will differ slightly):

- **What's in it** — 68 packages, 127 edges, 1 direct dependency, no cycles (status bar).
- **Why is `send` here?** Search `send` → path `realproj › express › send`; it has 13 direct and 18 transitive dependencies and is used by 2 packages (`express` and `serve-static`).
- **What did the upgrade change?** **Compare** with `package-lock.old.json` → 50 → 68 packages: 24 updated (6 of them major bumps, e.g. `cookie` 0.4.0 → 0.7.2, `depd` 1.1.2 → 2.0.0), 18 added, 0 removed. **Calculate size change** → +746 KB from the registry.
- **Where do the bytes go?** **Breakdown → Size → Pick a node_modules folder** (`realproj/node_modules`) → 68 of 68 packages measured, 2.24 MB on disk; `qs` with its dependencies is the largest block (~789 KB).
- **Why two versions of `ms`?** **Find Duplicates** → `ms` 2.1.3 and 2.0.0; they can't be merged yet because `debug@2.6.9` pins `ms` to exactly `2.0.0` — the fix is upgrading `debug`'s dependents, not an override.
- **Hand it over** — **JSON** exports all of the above (summary, duplicates with the blocking dependents, the comparison, and every package with its size and license) for a ticket or a CI artifact.

---

## Supported formats

| Package manager | File | Notes |
|---|---|---|
| npm | `package-lock.json` v1, v2, v3 | v1 doesn't record direct dependencies → drop `package.json` alongside for accuracy |
| Yarn classic | `yarn.lock` v1 | drop `package.json` alongside to know devDependencies |
| Yarn Berry | `yarn.lock` (`__metadata`) | same |
| pnpm | `pnpm-lock.yaml` v5.x, v6, v9 | including workspaces (`importers`) |
| Bun | `bun.lock` (text) | binary `bun.lockb`: run `bun install --save-text-lockfile` first |

Formats are detected from file contents, not file names.

## Features

**Three views**
- **Tree** — expands click by click, drawn on a canvas so it stays smooth with tens of thousands of nodes (measured < 3 ms per frame with 8,000 open nodes). Dependency cycles become leaves marked "↻"; packages already expanded elsewhere get a dashed outline.
- **Breakdown** — treemap by branch, where each package counts once, in the *first* branch that pulls it in; weighted by **package count** or by **size**. Includes a "heaviest branches" list.
- **List** — every package in a table, sortable by depth / dependents / transitive count / size / license, filterable by direct, dev, duplicated, in cycle, license, vulnerable.

**Search and trace**
- Type a package name → the shortest path from the root to it opens, is highlighted and centred; other branches can be hidden.
- Package details: direct / transitive / dependents counts, depth, path from root, dependents and dependencies, license, tarball URL.
- Hide devDependencies to see only what ships to production.

**Size and license**
- Size of a package and of everything it pulls in, from the **npm registry** (or a private one — Verdaccio, a company mirror — switchable in the details panel). Cached on the device; works offline from the cache.
- Or **pick a `node_modules` folder** to measure the *real* size on disk (including duplicate copies, the `.pnpm` layout, and packages that aren't in the lockfile). Read locally, nothing is uploaded.
- Licenses come from the lockfile, the registry or `node_modules`; a project-wide **"Licenses to review"** panel lists copyleft (GPL/AGPL…), weak copyleft (LGPL/MPL…), custom licenses and missing licenses.

**Duplicated packages**
- Lists libraries installed in several versions, with an orange outline on the tree.
- **Merge suggestion**: finds a version that *every* requested range (`^1.2.0`, `~2.0`…) accepts. If there is one, generates a ready-to-paste `overrides` (npm, bun) / `resolutions` (yarn) / `pnpm.overrides` snippet; if not, names the dependents that block it and the range each one asks for.

**Compare two lockfiles**
- Pick the older lockfile → packages **added / removed / updated**, marked major / minor / patch and downgrades, "direct only" filter, size change.
- On the tree: green = new, blue = updated, rose = major bump; a "±" chip on collapsed branches that have changes inside.

**Security vulnerabilities** (opt-in): looks up [OSV.dev](https://osv.dev) for the packages on screen and shows CVE ids, severity and summary.

**Export and share**
- **SVG / PNG** of the whole open tree or the treemap.
- **CSV report** (one row per package, opens in Excel/Sheets) or **JSON** (summary, duplicates + suggestions, comparison, package list).
- **Share links**: the URL keeps the selected package, tab, dev filter and treemap measure (`#pkg=lodash@4.17.21&tab=treemap`). The recipient opens the link and drops the same lockfile to land on the same view. The lockfile itself is never in the link.

## Running and developing

Requirements: Node.js ≥ 22 (tests and screenshots), Chrome (screenshots only).

```bash
npm install
npm run build     # → dist/index.html: one self-contained file (React, D3, worker and CSS inlined)
npm test          # 45 tests (node --test), < 1 s, no network needed
npm run shots     # screenshots of every theme × language × view into shots/ for a visual check
npm run demo      # re-record docs/images (demo GIF + screenshots) — see Contributing
```

- **Build** (`build.mjs`): esbuild bundles the worker into a string that is inlined into the main bundle; Tailwind generates the CSS; both are inserted into `src/template.html`.
- **Tests** (`test/`): every fixture describes *the same* small project in a different format, so every parser must produce the same tree. The network is faked by replacing `globalThis.fetch`.
- **Screenshots** (`scripts/screenshots.mjs`): drives headless Chrome over the DevTools Protocol, clicks through every screen, and fails if the app doesn't start, a step times out, the theme/language is wrong, or the console logs an error.

## Architecture

### Layers

The code is split into five layers. A layer may import the layers below it, **never the ones above**:

```
┌─────────────────────────────────────────────────────────────┐
│ components/   UI (React), one folder per screen area        │
├─────────────────────────────────────────────────────────────┤
│ hooks/        per-feature state, connects services ↔ UI     │
├─────────────────────────────────────────────────────────────┤
│ services/     I/O: registry, OSV, file downloads, URL hash  │
├─────────────────────────────────────────────────────────────┤
│ core/         pure logic: parsers, graph, semver, diff,     │
│               dedupe, reports — no DOM, no network          │
├─────────────────────────────────────────────────────────────┤
│ shared/       small utilities: i18n, theme, number format,  │
│               license, safe localStorage, mapLimit          │
└─────────────────────────────────────────────────────────────┘
        locales/  translations      worker/  runs core/parsers in a Web Worker
```

As a result, all of `core/` runs in the Web Worker and in Node (tests) without a browser, and UI changes never touch the analysis logic.

### Data model: the frozen graph

Every lockfile parser returns **the same structure** (see `core/parsers/finalize.js`). Each package (`name@version`) is an index `i`; **the project root is always `0`**:

| Field | Type | Meaning |
|---|---|---|
| `name[i]`, `version[i]`, `license[i]`, `resolved[i]` | string arrays | package info |
| `dev`, `optional`, `inCycle`, `rootKind` | `Uint8Array` | flags; `rootKind` = kind of direct dependency (prod/dev/optional/peer/workspace) |
| `depOff` / `depTgt` | `Int32Array` (CSR) | children of `i` are `depTgt[depOff[i] … depOff[i+1])`, sorted by name |
| `revOff` / `revTgt` | `Int32Array` (CSR) | packages that depend on `i` |
| `transitive[i]` | `Int32Array` | number of unique packages `i` pulls in |
| `dupCount`, `duplicates` | | packages installed in several versions + the range each parent requests |
| `meta` | object | format, file name, totals, warnings (`{ code, n }`) |

Numeric arrays (CSR) instead of nested objects keep a 10,000+ package graph light, and move from the worker to the UI without copying (transferable buffers).

The graph can contain cycles; the **on-screen tree** is built lazily from the set of open "path keys" (`"0>12>87"`), and every branch checks its ancestors, so a cycle becomes a leaf instead of an infinite loop (`core/graph.js`).

### Component tree

```
App                                   (src/App.jsx — composition only)
├── AppHeader                         logo, open file, view tabs, Export/Report, open file, language, theme
├── DropZone                          start screen (no lockfile yet)
└── (once a lockfile is loaded)
    ├── Toolbar                       search + path chip, dev, depth, Compare, Duplicates, OSV, Collapse
    │   └── SearchBox
    ├── main
    │   ├── TreeCanvas                "Tree" tab
    │   │   └── TreeLegend
    │   ├── TreemapView               "Breakdown" tab
    │   │   ├── SizeSourcePicker / SizeSourceLine
    │   │   └── LicensePanel
    │   ├── ListView                  "List" tab
    │   ├── DiffPanel                 floating panel while comparing
    │   ├── DuplicatesPanel           floating panel for duplicates
    │   │   └── DedupeTip
    │   └── ScanAlert, NoticeBanner, BusyOverlay
    ├── Inspector                     details of the selected package
    │   ├── LicenseValue
    │   ├── SizeSection
    │   │   └── RegistrySetting
    │   ├── VulnList
    │   └── PackageList (×2)
    └── StatusBar
```

### Feature hooks

| Hook | State it owns | Used by |
|---|---|---|
| `useLockfileWorker` | the Web Worker that parses lockfiles (falls back to the main thread) | App, useComparison |
| `usePreferences` | language, theme | AppHeader |
| `useTreeExplorer` | open branches, selection, traced search path, dev filter, camera commands | Toolbar, TreeCanvas, Inspector… |
| `useOsvScan` | scan on/off, progress, `vulns` | Toolbar, TreeCanvas, Inspector, StatusBar |
| `usePackageData` | project-wide size + license (registry or `node_modules`) | TreemapView, ListView, Inspector |
| `useComparison` | result of comparing with an older lockfile | Toolbar, DiffPanel, TreeCanvas |
| `useShareLink` | keeps the URL hash ↔ view in sync | App |
| `useExporter` | SVG/PNG export, CSV/JSON report | AppHeader |
| `useCopy` | clipboard copy + "copied" state | CopyButton |

## Source tree and what each file does

```
build.mjs                   one-file build: bundle worker + app, generate CSS, fill the template
tailwind.config.cjs         Tailwind palettes are CSS variables; the light theme mirrors the scale (50↔950…)
scripts/screenshots.mjs     theme × language × view screenshots over the Chrome DevTools Protocol
scripts/record-demo.mjs     records docs/images/demo.gif and the README screenshots
docs/images/                README demo GIF and screenshots
test/                       node:test suites + fixtures (one sample project in every format)
src/
├── main.jsx                initialise language/theme, render <App>
├── App.jsx                 app-level state (graph, tab, panel, notices) + wiring hooks to screens
├── template.html           HTML shell the build fills with CSS/JS
├── index.css               Tailwind + a few base styles (scrollbars, reduced motion)
│
├── locales/
│   └── vi.js               Vietnamese translations, keyed by the English source string
│
├── shared/                 ── utilities, depend on nothing else
│   ├── i18n.js             tr('English text', [vars]), current language, parse-warning wording
│   ├── theme.js            light/dark theme on <html data-theme>, onThemeChange for the canvas
│   ├── format.js           fmt (locale-aware numbers), fmtBytes, pct, slug for file names
│   ├── license.js          normalizeLicense (every license field shape), licenseFlag (copyleft…)
│   ├── storage.js          localStorage that never throws (worker, Node, private mode)
│   └── async.js            mapLimit: bounded concurrency, cancellable, with progress
│
├── core/                   ── pure logic: no DOM, no network
│   ├── parsers/
│   │   ├── index.js        detectAndParse: detect each file's format, dispatch to its parser
│   │   ├── builder.js      GraphBuilder (graph under construction), KIND, ROOT_KEY, shared helpers
│   │   ├── finalize.js     freeze the graph: CSR, dev flags, transitive counts, cycles (Tarjan), duplicates
│   │   ├── npm.js          package-lock v1 (nested) and v2/v3 ("packages" map, node_modules resolution)
│   │   ├── yarn.js         yarn.lock classic + Berry
│   │   ├── pnpm.js         pnpm-lock v5/v6/v9, workspaces, link:
│   │   └── bun.js          bun.lock → converted to the package-lock v3 model, then npm.js
│   ├── graph.js            graph queries: children/parents, BFS from root, paths, lazy visible tree,
│   │                       expand to depth, spanning tree for the treemap, search, closureOf, changedBelow
│   ├── semver.js           parseVersion, cmpSemver, bumpKind, satisfies (^ ~ x * >= < || a - b)
│   ├── diff.js             diffGraphs (added/removed/updated + bump kind), sizeDelta
│   ├── dedupe.js           suggest (merge target / blocking dependents), overrideSnippet
│   ├── report.js           packageRows, toCSV (formula-safe for Excel), toJSON
│   └── sample.js           deterministic ~500-package sample lockfile (dev, cycles, duplicates)
│
├── services/               ── talking to the outside world
│   ├── registry.js         npm registry client: size/files/license of one package, registry switch,
│   │                       localStorage cache per registry, offline detection, network error messages
│   ├── packageData.js      project-wide size + license: from the registry or by measuring node_modules;
│   │                       sumSizes, spanningBytes (byte weights for the treemap)
│   ├── osv.js              batched OSV.dev lookup, advisory details
│   ├── download.js         save files (artifact downloads capability or <a download>), SVG→PNG
│   └── share.js            read/write the URL hash, find a package by "name@version"
│
├── worker/
│   └── lockfile.worker.js  takes { type, files|sample, lang }, reads files, runs the parser, returns the graph
│
├── hooks/                  ── per-feature state (see the hooks table above)
│   ├── useLockfileWorker.js   useTreeExplorer.js   useOsvScan.js     usePackageData.js
│   ├── useComparison.js       useShareLink.js      useExporter.js    usePreferences.js
│   └── useCopy.js
│
└── components/             ── UI, one folder per screen area
    ├── ui/index.jsx        shared building blocks: IconButton, CopyButton, ToolbarButton, Segmented,
    │                       Badge, SectionTitle, FloatingPanel, FilterInput
    ├── layout/             AppHeader, Toolbar, SearchBox, StatusBar, Overlays (notice, busy,
    │                       drop target, OSV scan alert)
    ├── start/DropZone.jsx  start screen
    ├── tree/               TreeCanvas (canvas + d3-zoom + transitions), drawTree (node drawing, PNG/SVG
    │                       export), palette (canvas colours per theme), TreeLegend
    ├── treemap/            TreemapView, SizeSource (size data source), LicensePanel
    ├── list/ListView.jsx   virtualised table (only visible rows render)
    ├── inspector/          Inspector + SizeSection, RegistrySetting, LicenseValue, VulnList,
    │                       PackageList, usePackageInfo
    └── panels/             DiffPanel, DuplicatesPanel, DedupeTip
```

## Data flow

```
 file / sample ──► useLockfileWorker ──► worker: detectAndParse ──► graph (frozen, transferable)
                                                                         │
                     App: setG(graph), graphId++ ◄───────────────────────┘
                                │
   ┌──────────────┬─────────────┼───────────────┬─────────────────┬──────────────┐
useTreeExplorer  useOsvScan   usePackageData   useComparison    useShareLink
 (bfs, tree,     (OSV → vulns) (registry /      (worker parses   (URL hash ↔ sel,
  sel, reveal)                  node_modules)    old file →       tab, dev, metric)
   │                 │              │            diffGraphs)
   │                 │              │                 │
   └──────► TreeCanvas / TreemapView / ListView / Inspector / panels  ◄── props
```

- Parsing always runs in a **Web Worker**, so a 10 MB lockfile doesn't freeze the UI; if the browser won't create a worker, the same code runs on the main thread.
- The current language is sent with every worker request (the worker has its own copy of `i18n`), so parse errors come back in the right language.
- Network data (registry, OSV) is only fetched on request, is cached, and every load can be cancelled when the package or file changes (stale results are dropped).

## Conventions

- **UI strings**: write them in English where they are used — `tr('Expand to depth')`, `tr('{0} packages', [n])`. Add the Vietnamese text to `src/locales/vi.js` under the same English key; `test/i18n.test.js` fails if a string has no translation, a translation is orphaned, or placeholders don't match. Never store translated sentences in data — store codes (like the `{ code, n }` parse warnings) and translate at render time.
- **Adding a language**: create `src/locales/<code>.js` with the same keys and register it in `CATALOGS` in `shared/i18n.js`.
- **Colours**: use the existing Tailwind palettes (`neutral`, `blue`, `red`, `green`, `amber`, `violet`, `orange`, `yellow`) — they flip automatically in the light theme. Colours painted on canvas/SVG come from `components/tree/palette.js`.
- **Adding a lockfile format**: create `core/parsers/<name>.js` using `GraphBuilder` + `finalize` (or convert to the package-lock model like `bun.js`), add detection in `parsers/index.js`, add a fixture describing the same sample project to `test/fixtures/` and a case in `test/parsers.test.js`.
- **Adding a stateful feature**: one hook in `hooks/`, components in the matching screen-area folder; `App.jsx` only wires them together.
- Before committing: `npm test && npm run build && npm run shots`.

## Roadmap

Ideas, roughly in order of value. Nothing here is promised; open an issue to discuss before starting on one.

- [ ] **Smarter dedupe** — solve all duplicated libraries together (merging one often unblocks another) and suggest which dependent to upgrade, and to what.
- [ ] **CLI / CI mode** — run the parsers and the report in Node (`npx lockfile-explorer report package-lock.json`) and fail a build on new duplicates, copyleft licenses or major bumps.
- [ ] **Pull-request diff** — a GitHub Action that posts the lockfile comparison as a PR comment.
- [ ] **Workspaces view** — group a monorepo's packages by workspace and show which workspace pulls in what.
- [ ] **Better pnpm ranges** — read requested ranges from packages' manifests so merge suggestions are as reliable as for npm/yarn.
- [ ] **License policy** — a configurable allow/deny list instead of the fixed copyleft/custom/none flags.
- [ ] **Richer share links** — keep open branches in the link, not just the selected package.
- [ ] **Cross-browser checks** — run the screenshot suite in Firefox and Safari (WebKit) too.
- [ ] **More languages** — add a file in `src/locales/` (see [Conventions](#conventions)).

## Contributing

Contributions are welcome — bug reports, new lockfile formats, translations and features.

**Reporting a bug.** Say what you did, what you expected and what happened, and attach the smallest lockfile that shows the problem. Lockfiles can reveal private package names and registry URLs: trim or rename them first. Include the browser and version.

**Setting up.**

```bash
npm install
npm run build && open dist/index.html   # try it
npm test                                # 45 tests, < 1 s
npm run shots                           # screenshots into shots/ (needs Chrome)
```

**Making a change.**

1. Find the right place using [Architecture](#architecture) and the [source tree](#source-tree-and-what-each-file-does): parsing and analysis go in `core/` (no DOM, no network), network and browser I/O in `services/`, feature state in a hook, UI in the matching `components/` folder. A layer never imports from a layer above it.
2. Write every UI string in English with `tr()` and add its Vietnamese translation to `src/locales/vi.js` — `test/i18n.test.js` checks this. If you don't speak Vietnamese, add the English text as the translation and say so in the pull request.
3. Add or update tests in `test/`. Parser changes need a fixture describing the same sample project as the others (`test/fixtures/`), so every format keeps producing the same tree.
4. Run `npm test && npm run build && npm run shots` and look at the screenshots that your change affects, in both themes and both languages.
5. If the UI changed visibly, re-record the README images: set up the [real-world example](#real-world-example), then `npm run demo -- realproj/package-lock.json package-lock.old.json realproj/node_modules`.

**Pull requests.** One topic per pull request; describe what changed and how you checked it (tests, screenshots, browsers). Keep commits focused, with a short imperative summary line ("Add Yarn PnP support", "Fix depth of nested workspaces").

**License.** By contributing you agree that your work is released under the project's license (ISC, as declared in `package.json`).

## Known limitations

- Registry sizes are each package's `unpackedSize`, not the real size of `node_modules` (duplicates, hoisting). For real numbers, pick the `node_modules` folder.
- Inside a claude.ai artifact frame outbound requests are blocked: registry and OSV lookups only work when `dist/index.html` is opened directly. Picking a `node_modules` folder works everywhere.
- Merge suggestions look at one library at a time; merging one library sometimes resolves another, which the tool doesn't detect.
- pnpm only records requested ranges for direct dependencies, so merge suggestions are less certain for pnpm (the tool says so).
- The tree shows at most 20,000 open nodes (8,000 with "Expand to depth"); for larger projects use the List tab.
- Automated checks run in Chrome; Firefox and Safari are not systematically tested.
