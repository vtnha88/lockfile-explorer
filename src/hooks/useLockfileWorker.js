import { useCallback, useEffect, useRef } from 'react';
import { processRequest } from '../worker/lockfile.worker.js';
import { tr } from '../shared/i18n.js';

/* global __WORKER_SOURCE__ */

/**
 * Spins up the parsing worker from an inlined blob (the whole app ships as one file).
 * If workers are unavailable, falls back to parsing on the main thread.
 */
export function useLockfileWorker() {
  const ref = useRef({ worker: null, seq: 0, pending: new Map() });

  useEffect(() => {
    const st = ref.current;
    try {
      const url = URL.createObjectURL(new Blob([__WORKER_SOURCE__], { type: 'text/javascript' }));
      st.worker = new Worker(url);
      st.worker.onmessage = (ev) => {
        const { id, progress, result, error } = ev.data;
        const p = st.pending.get(id);
        if (!p) return;
        if (progress) return p.onProgress(progress);
        st.pending.delete(id);
        error ? p.reject(new Error(error)) : p.resolve(result);
      };
      st.worker.onerror = (e) => { for (const p of st.pending.values()) p.reject(new Error(e.message || tr('Worker lỗi', 'Worker error'))); st.pending.clear(); };
    } catch {
      st.worker = null;
    }
    return () => st.worker && st.worker.terminate();
  }, []);

  return useCallback((req, onProgress = () => {}) => {
    const st = ref.current;
    if (!st.worker) return processRequest(req, onProgress);
    const id = ++st.seq;
    return new Promise((resolve, reject) => {
      st.pending.set(id, { resolve, reject, onProgress });
      st.worker.postMessage({ id, ...req });
    });
  }, []);
}
