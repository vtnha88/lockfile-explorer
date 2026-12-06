import { useCallback, useRef, useState } from 'react';
import { loadFromRegistry, loadFromDisk } from '../services/packageData.js';
import { networkErrorText, isNetworkDown } from '../services/registry.js';

/**
 * Whole-project size + license data (services/packageData.js) for the loaded graph.
 *   data: null until loaded. state: { status: 'idle' | 'loading' (phase, done, total) | 'error' (msg) }
 * Starting a new load or clear() cancels a running one (results of stale runs are dropped).
 */
export function usePackageData(g) {
  const [data, setData] = useState(null);
  const [state, setState] = useState({ status: 'idle' });
  const run = useRef(0);

  const start = async (phase, total, work) => {
    const id = ++run.current, live = () => run.current === id;
    setState({ status: 'loading', phase, done: 0, total });
    try {
      const d = await work((done, n, p = phase) => live() && setState({ status: 'loading', phase: p, done, total: n }), live);
      if (live()) { setData(d); setState({ status: 'idle' }); }
    } catch (e) {
      if (live()) setState({ status: 'error', msg: isNetworkDown(e) ? networkErrorText(e) : e.message || String(e) });
    }
  };

  const loadRegistry = () => start('fetch', g.meta.packages, (progress, live) => loadFromRegistry(g, progress, live));

  /** fileList: FileList from <input webkitdirectory>. */
  const loadFolder = (fileList) => {
    const files = Array.from(fileList, (f) => ({ path: f.webkitRelativePath || f.name, size: f.size, text: () => f.text() }));
    return start('scan', files.length, (progress) => loadFromDisk(g, files, progress));
  };

  const clear = useCallback(() => { run.current++; setData(null); setState({ status: 'idle' }); }, []);

  return { data, state, loadRegistry, loadFolder, clear };
}
