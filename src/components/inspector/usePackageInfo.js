import { useEffect, useState } from 'react';
import { pkgInfo } from '../../services/registry.js';

/**
 * Registry metadata of package i, refetched when `refreshKey` changes (registry switched, cache cleared).
 *   status: 'loading' | 'ok' (has size) | 'nosize' (license only) | 'none' (not on the registry) | 'error'
 *   bytes, files, license, error
 */
export function usePackageInfo(g, i, refreshKey) {
  const [info, setInfo] = useState({ status: 'loading' });
  useEffect(() => {
    if (!g || !i) { setInfo({ status: 'none' }); return undefined; }
    let live = true;
    setInfo({ status: 'loading' });
    pkgInfo(g.name[i], g.version[i])
      .then((v) => live && setInfo(v ? { status: v.bytes != null ? 'ok' : 'nosize', ...v } : { status: 'none' }))
      .catch((error) => live && setInfo({ status: 'error', error }));
    return () => { live = false; };
  }, [g, i, refreshKey]);
  return info;
}
