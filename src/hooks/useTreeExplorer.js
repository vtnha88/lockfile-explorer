// State of the dependency-tree view for one loaded graph: which branches are open, what is
// selected, the traced search path, the dev filter, and imperative camera commands.
import { useCallback, useMemo, useRef, useState } from 'react';
import { tr } from '../shared/i18n.js';
import { bfsFromRoot, buildVisibleTree, expandToDepth, pathTo, keysOfPath, ROOT_KEY } from '../core/graph.js';

/**
 * notify(text): shows a notice. showTree(): switches to the tree tab (used by reveal).
 * Call reset() when a new graph is loaded.
 */
export function useTreeExplorer(g, { notify, showTree }) {
  const [hideDev, setHideDev] = useState(false);
  const [depth, setDepth] = useState(1);
  const [expanded, setExpanded] = useState(() => new Set([ROOT_KEY]));
  const [sel, setSel] = useState(null);         // { idx, key|null } — key = tree path when picked on the tree
  const [search, setSearch] = useState(null);   // { idx, keys:Set } — traced path to a package
  const [focusOnly, setFocusOnly] = useState(false);
  const [command, setCommand] = useState(null); // { type: 'center'|'root', key?, n } for TreeCanvas
  const selRef = useRef(sel); selRef.current = sel;

  const bfs = useMemo(() => (g ? bfsFromRoot(g, hideDev) : null), [g, hideDev]);
  const tree = useMemo(
    () => (g ? buildVisibleTree(g, expanded, { hideDev, onlyKeys: focusOnly && search ? search.keys : null }) : null),
    [g, expanded, hideDev, focusOnly, search],
  );

  const reset = useCallback(() => {
    setHideDev(false); setDepth(1); setExpanded(new Set([ROOT_KEY]));
    setSel(null); setSearch(null); setFocusOnly(false);
  }, []);

  const clearSearch = useCallback(() => { setSearch(null); setFocusOnly(false); }, []);
  const select = useCallback((idx) => setSel(idx == null ? null : { idx, key: null }), []);

  /** Trace a package back to the root: open the shortest path, highlight it, centre it. */
  const reveal = useCallback((idx) => {
    if (!g) return;
    const p = pathTo(bfs, idx);
    if (!p) {
      setSel({ idx, key: null }); setSearch(null);
      notify(tr(`${g.name[idx]} chỉ được dùng bởi devDependencies — bật lại "dev" để thấy nó trên sơ đồ.`, `${g.name[idx]} is only used by devDependencies — turn "dev" back on to see it on the tree.`));
      return;
    }
    const keys = keysOfPath(p);
    const key = keys[keys.length - 1];
    setExpanded((prev) => { const s = new Set(prev); keys.slice(0, -1).forEach((k) => s.add(k)); return s; });
    setSearch(idx === 0 ? null : { idx, keys: new Set(keys) });
    setSel({ idx, key });
    showTree();
    notify('');
    setCommand({ type: 'center', key, n: performance.now() });
  }, [g, bfs, notify, showTree]);

  /** Click on a node: select it; first click opens a branch, a second click on the selected node closes it. */
  const onNodeClick = useCallback((n) => {
    const wasSelected = selRef.current?.key === n.key;
    setSel({ idx: n.idx, key: n.key });
    if (n.cycle || n.total === 0 || n.key === ROOT_KEY) return;
    setExpanded((prev) => {
      const s = new Set(prev);
      if (!n.expanded) s.add(n.key);
      else if (wasSelected) { s.delete(n.key); const pre = n.key + '>'; for (const k of prev) if (k.startsWith(pre)) s.delete(k); }
      else return prev;
      return s;
    });
  }, []);

  const applyDepth = (d) => {
    setDepth(d);
    const { set, capped } = expandToDepth(g, d, hideDev);
    if (search) [...search.keys].slice(0, -1).forEach((k) => set.add(k)); // keep the traced path open
    setExpanded(set);
    notify(capped ? tr(`Độ sâu ${d} vượt ngưỡng 8.000 nút nên đã dừng sớm — click từng gói để mở tiếp.`, `Depth ${d} exceeds the 8,000-node limit so expansion stopped early — click packages to open more.`) : '');
    setCommand({ type: 'root', n: performance.now() });
  };

  const collapseAll = () => {
    setExpanded(new Set([ROOT_KEY])); setDepth(1); clearSearch(); notify('');
    setCommand({ type: 'root', n: performance.now() });
  };

  const toggleDev = () => {
    const v = !hideDev;
    setHideDev(v);
    if (v && search && g.dev[search.idx]) clearSearch();
  };

  return {
    bfs, tree, hideDev, setHideDev, toggleDev, depth, applyDepth, collapseAll,
    sel, select, search, clearSearch, focusOnly, setFocusOnly, command, reveal, onNodeClick, reset,
  };
}
