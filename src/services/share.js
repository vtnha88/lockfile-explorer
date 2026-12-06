// Shareable view state in the URL hash. The lockfile itself is never put in the link:
// the recipient opens the link, drops the same lockfile, and the view is restored.
//   #pkg=lodash@4.17.21&tab=treemap&dev=0&m=bytes

export function readHash(hash = typeof location !== 'undefined' ? location.hash : '') {
  const p = new URLSearchParams(String(hash).replace(/^#/, ''));
  return {
    pkg: p.get('pkg') || null,
    tab: ['treemap', 'list'].includes(p.get('tab')) ? p.get('tab') : null,
    hideDev: p.get('dev') === '0',
    metric: p.get('m') === 'bytes' ? 'bytes' : null,
  };
}

export function buildHash({ pkg, tab, hideDev, metric }) {
  const p = new URLSearchParams();
  if (pkg) p.set('pkg', pkg);
  if (tab === 'treemap' || tab === 'list') p.set('tab', tab);
  if (hideDev) p.set('dev', '0');
  if (metric === 'bytes') p.set('m', 'bytes');
  const s = p.toString();
  return s ? '#' + s : '';
}

export function writeHash(state) {
  if (typeof history === 'undefined') return;
  const h = buildHash(state);
  if (h === location.hash || (!h && !location.hash)) return;
  try { history.replaceState(null, '', location.pathname + location.search + h); } catch { /* sandboxed frame */ }
}

/** Package index for "name@version" (or just "name": the shallowest one). */
export function findPackage(g, bfs, label) {
  if (!label) return -1;
  let best = -1;
  for (let i = 1; i < g.name.length; i++) {
    const l = g.version[i] ? `${g.name[i]}@${g.version[i]}` : g.name[i];
    if (l === label) return i;
    if (g.name[i] === label && (best < 0 || (bfs.dist[i] >= 0 && (bfs.dist[best] < 0 || bfs.dist[i] < bfs.dist[best])))) best = i;
  }
  return best;
}

export const shareUrl = () => (typeof location !== 'undefined' ? location.href : '');
