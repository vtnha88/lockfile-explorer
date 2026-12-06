import { useEffect, useRef } from 'react';
import { tr } from '../shared/i18n.js';
import { label } from '../core/graph.js';
import { readHash, writeHash, findPackage } from '../services/share.js';

/**
 * Keeps the URL hash in sync with the view (selected package, tab, dev filter, treemap metric)
 * and, once per loaded lockfile, restores the view from a shared link.
 *   view:  { g, bfs, graphId, sel, tab, hideDev, metric }
 *   apply: { setHideDev, setMetric, setTab, reveal, notify }
 */
export function useShareLink(view, apply) {
  const { g, bfs, graphId, sel, tab, hideDev, metric } = view;
  const restored = useRef(0); // graphId the hash was last applied to

  useEffect(() => {
    if (!g || !bfs || restored.current === graphId) return;
    const h = readHash();
    // dev filter first: bfs changes, this effect runs again with the filtered graph
    if (h.hideDev && g.meta.hasDevInfo && !hideDev) { apply.setHideDev(true); return; }
    restored.current = graphId;
    if (h.metric) apply.setMetric(h.metric);
    const i = findPackage(g, bfs, h.pkg);
    if (i > 0) apply.reveal(i);
    else if (h.pkg) apply.notify(tr(`Link chia sẻ trỏ tới ${h.pkg} nhưng lockfile này không có gói đó.`, `The shared link points to ${h.pkg}, which is not in this lockfile.`));
    if (h.tab) apply.setTab(h.tab);
  }, [g, bfs, graphId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!g || restored.current !== graphId) return; // don't overwrite a link before it was applied
    writeHash({ pkg: sel && sel.idx > 0 ? label(g, sel.idx) : null, tab, hideDev, metric });
  }, [g, sel, tab, hideDev, metric, graphId]);
}
