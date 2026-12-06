# Lockfile Explorer

Visualize `package-lock.json` (v1/v2/v3), `yarn.lock` (classic + Berry), `pnpm-lock.yaml` (v5.x/v6/v9) and `bun.lock` as an interactive dependency tree, 100% client-side. Vietnamese and English UI, light and dark theme.

```
npm install
npm run build     # -> dist/index.html (single self-contained file, ~490 KB)
npm test          # parser, size, diff, dedupe, report and share-link tests (node --test)
npm run shots     # screenshots every theme × language × view into shots/ (needs Chrome, Node ≥ 22)
```

## Features
- **Tree** (canvas, culled, handles ~20k open nodes), **Breakdown** treemap, **List** (virtualised, sortable, filterable)
- **Size**: per package from the npm registry (or a private registry), or measured from a picked `node_modules` folder; treemap by package count or bytes
- **Licenses**: from the lockfile, the registry or `node_modules`; copyleft / custom / missing flagged project-wide
- **Duplicates**: packages installed in several versions, with a merge suggestion that respects every requested range and a ready-to-paste `overrides` / `resolutions` snippet
- **Compare** two lockfiles: added / removed / updated (semver bump, downgrades), size change, changes marked on the tree
- **OSV** vulnerability scan (opt-in), **export** PNG/SVG and CSV/JSON report, **share links** (`#pkg=…&tab=…`)

Network features (registry, OSV) send only package name + version, only on request; results are cached in `localStorage`. Inside a claude.ai artifact frame outbound requests are blocked, so they work when `dist/index.html` is opened directly; picking a `node_modules` folder works everywhere.

## Structure
- `src/worker/lockfile.worker.js` – Web Worker entry: reads + parses files off the main thread
- `src/lib/lockfile.js` – parsers (npm v1 nested, v2/v3 `packages` map with node resolution, yarn v1/Berry, pnpm, bun via the npm model), requested ranges per edge, CSR graph, transitive counts, Tarjan SCC (cycles)
- `src/lib/graph.js` – lazy tree from an `expanded` key set, BFS shortest path, spanning tree for the treemap, search
- `src/lib/size.js` – registry metadata (size, files, license), configurable registry, persistent cache, offline detection
- `src/lib/pkgdata.js` – whole-project size + license from the registry or a `node_modules` folder
- `src/lib/diff.js` – lockfile comparison, semver bump kinds, size delta
- `src/lib/dedupe.js` – semver range evaluation, merge suggestions, override snippets
- `src/lib/report.js` – CSV / JSON report; `src/lib/share.js` – URL-hash view state
- `src/lib/i18n.js` – `tr(vi, en)`; `src/lib/theme.js` – light/dark (Tailwind palettes are CSS variables, see `tailwind.config.cjs`)
- `src/lib/drawTree.js` – node styling + canvas drawing, PNG/SVG export
- `src/lib/osv.js` – OSV.dev batch lookup; `src/lib/download.js` – file saving
- `src/components/` – `TreeCanvas`, `TreemapView`, `ListView`, `Inspector`, `DiffPanel`, `DuplicatesPanel`, `SearchBox`, `DropZone`
- `test/` – fixtures describing one small project in every format; `scripts/screenshots.mjs` – visual check over the DevTools Protocol
