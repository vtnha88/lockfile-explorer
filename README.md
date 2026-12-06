# Lockfile Explorer

Visualize `package-lock.json` (v1/v2/v3), `yarn.lock` (classic + Berry) and `pnpm-lock.yaml` (v5.x/v6/v9) as an interactive dependency tree, 100% client-side.

```
npm install
npm run build     # -> dist/index.html (single self-contained file, ~300 KB)
```

## Structure
- `src/worker/lockfile.worker.js` – Web Worker entry: reads + parses files off the main thread
- `src/lib/lockfile.js` – parsers (npm v1 nested, v2/v3 `packages` map with node resolution, yarn v1/Berry), CSR graph, transitive counts, Tarjan SCC (cycles)
- `src/lib/sample.js` – deterministic ~500-package sample lockfile (with dev branches, hubs, cycles, nested duplicate)
- `src/lib/graph.js` – lazy tree from an `expanded` key set, ancestor check for cycles, dedupe, BFS shortest path, spanning tree for treemap, search
- `src/components/TreeCanvas.jsx` – Canvas 2D renderer + d3-zoom, culling, LOD, eased layout transitions
- `src/components/TreemapView.jsx` – drill-down treemap (SVG) + heaviest-branches list
- `src/components/Inspector.jsx`, `SearchBox.jsx`, `DropZone.jsx`, `App.jsx`
- `src/lib/drawTree.js` – shared node styling + canvas drawing, PNG/SVG export of the whole expanded tree
- `src/lib/osv.js` – OSV.dev batch lookup (name + version only, opt-in), advisory details
- `src/lib/download.js` – saves files via the artifact `downloads` capability or `<a download>` when standalone
- `src/components/DuplicatesPanel.jsx` – packages installed in several versions

Note: inside a claude.ai artifact frame outbound fetch is blocked, so the OSV scan only works when `dist/index.html` is opened directly.
