import { useState } from 'react';
import { getLang } from '../shared/i18n.js';
import { diffGraphs } from '../core/diff.js';
import { changedBelow } from '../core/graph.js';

/**
 * Compare the loaded graph with an older lockfile, parsed by the same worker.
 *   cmp: { oldName, diff } | null — diff.below marks collapsed branches that contain changes.
 * compare(files) resolves when done and rejects with the parser's error.
 */
export function useComparison(g, runWorker) {
  const [cmp, setCmp] = useState(null);
  const compare = async (files, onProgress) => {
    const oldG = await runWorker({ type: 'files', files, lang: getLang() }, onProgress);
    const diff = diffGraphs(oldG, g);
    diff.below = changedBelow(g, diff.marks);
    setCmp({ oldName: oldG.meta.file, diff });
  };
  return { cmp, compare, close: () => setCmp(null) };
}
