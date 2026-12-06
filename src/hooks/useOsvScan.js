import { useEffect, useMemo, useState } from 'react';
import { label } from '../core/graph.js';
import { scanPackages, scanned, idsFor, OsvBlockedError } from '../services/osv.js';

/**
 * Opt-in OSV vulnerability scan of the packages currently on screen; newly opened branches are
 * scanned as they appear. Returns vulns: Map<idx, { ids }> for every package with advisories.
 *   scan.status: 'idle' | 'scanning' (done/total) | 'done' | 'blocked' (no network) | 'error' (msg)
 */
export function useOsvScan(g, tree) {
  const [on, setOn] = useState(false);
  const [scan, setScan] = useState({ status: 'idle' });
  const [tick, setTick] = useState(0); // bumps when new results land in the OSV cache
  const blocked = scan.status === 'blocked';

  useEffect(() => {
    if (!on || !g || !tree || blocked) return undefined;
    let live = true;
    const t = setTimeout(async () => { // debounce while branches open/close
      const seen = new Set(), need = [];
      for (const n of tree.nodes) {
        const i = n.idx;
        if (i === 0 || seen.has(i)) continue;
        seen.add(i);
        const key = label(g, i);
        if (!scanned(key)) need.push({ key, name: g.name[i], version: g.version[i] });
      }
      if (!need.length) { setScan((x) => (x.status === 'scanning' ? x : { status: 'done' })); return; }
      setScan({ status: 'scanning', done: 0, total: need.length });
      try {
        await scanPackages(need, (done, total) => live && setScan({ status: 'scanning', done, total }));
        setScan({ status: 'done' });
      } catch (e) {
        setScan({ status: e instanceof OsvBlockedError ? 'blocked' : 'error', msg: e.message });
      }
      setTick((x) => x + 1);
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [on, g, tree, blocked]);

  const vulns = useMemo(() => {
    const m = new Map();
    if (!g || !on) return m;
    for (let i = 1; i < g.name.length; i++) { const ids = idsFor(label(g, i)); if (ids && ids.length) m.set(i, { ids }); }
    return m;
  }, [g, on, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    on, scan, vulns,
    toggle: () => { setOn((x) => !x); setScan({ status: 'idle' }); },
    retry: () => setScan({ status: 'idle' }),
    reset: () => setScan({ status: 'idle' }),
    idsOf: (i) => (on && g ? idsFor(label(g, i)) : undefined),
  };
}
