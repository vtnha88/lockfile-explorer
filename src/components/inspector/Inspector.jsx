// Side panel (bottom sheet on phones) with everything about the selected package.
import { useState } from 'react';
import { X, Copy, Link2, ChevronRight, Crosshair } from 'lucide-react';
import { tr } from '../../shared/i18n.js';
import { fmt } from '../../shared/format.js';
import { childrenOf, dependentsOf, pathTo, label } from '../../core/graph.js';
import { shareUrl } from '../../services/share.js';
import { IconButton, CopyButton } from '../ui/index.jsx';
import { usePackageInfo } from './usePackageInfo.js';
import LicenseValue from './LicenseValue.jsx';
import SizeSection from './SizeSection.jsx';
import VulnList from './VulnList.jsx';
import PackageList from './PackageList.jsx';

const KIND_LABEL = ['', 'dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'workspace'];

function badgesOf(g, i, vulnIds) {
  const b = [];
  if (i === 0) b.push(['root', 'border-blue-500/40 text-blue-300']);
  if (g.rootKind[i]) b.push([`direct · ${KIND_LABEL[g.rootKind[i]]}`, 'border-blue-500/40 text-blue-300']);
  if (g.dev[i]) b.push(['dev', 'border-violet-500/40 text-violet-300']);
  if (g.optional[i]) b.push(['optional', 'border-neutral-600 text-neutral-300']);
  if (g.inCycle[i]) b.push([tr('nằm trong vòng lặp', 'in a cycle'), 'border-red-500/40 text-red-300']);
  if (g.dupCount[i] > 1) b.push([tr(`${g.dupCount[i]} phiên bản trong dự án`, `${g.dupCount[i]} versions in project`), 'border-amber-500/40 text-amber-300']);
  if (vulnIds && vulnIds.length) b.push([tr(`${vulnIds.length} lỗ hổng`, `${vulnIds.length} vulnerabilities`), 'border-red-500/50 bg-red-500/10 text-red-300']);
  return b;
}

/**
 * sel: { idx, key|null } — key is the tree path when picked on the tree (shows that exact path),
 * null when picked elsewhere (shows the shortest path).
 */
export default function Inspector({ g, bfs, sel, hideDev, pkgData, scanOn, vulnIds, onClose, onReveal }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const info = usePackageInfo(g, sel ? sel.idx : 0, refreshKey);
  if (!sel) return null;

  const i = sel.idx;
  const path = sel.key ? sel.key.split('>').map(Number) : pathTo(bfs, i) || [i];
  const deps = childrenOf(g, i, false);
  const dependents = dependentsOf(g, i);
  const badges = badgesOf(g, i, vulnIds);
  const stats = [
    [tr('Phụ thuộc trực tiếp', 'Direct dependencies'), deps.length],
    [tr('Transitive (duy nhất)', 'Transitive (unique)'), g.transitive[i] >= 0 ? g.transitive[i] : '—'],
    [tr('Bị phụ thuộc bởi', 'Depended on by'), dependents.length],
    [tr('Độ sâu ngắn nhất', 'Shortest depth'), bfs.dist[i] >= 0 ? bfs.dist[i] : tr('ẩn', 'hidden')],
  ];

  return (
    <aside aria-label={tr('Chi tiết gói', 'Package details')}
      className="fixed inset-x-0 bottom-0 z-30 flex max-h-[62%] flex-col border-t border-neutral-800 bg-neutral-950 shadow-2xl md:static md:z-auto md:max-h-none md:w-[360px] md:shrink-0 md:border-l md:border-t-0 md:shadow-none">
      <header className="flex items-start gap-2 border-b border-neutral-800 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-[17px] font-semibold leading-tight tracking-tight text-neutral-50">{g.name[i]}</h2>
          <p className="mt-0.5 font-mono text-[13px] text-neutral-400">{g.version[i] || tr('không có version', 'no version')}</p>
        </div>
        <CopyButton text={shareUrl} icon={Link2} label={tr('Copy link tới gói này (người nhận cần thả cùng lockfile)', 'Copy a link to this package (the recipient drops the same lockfile)')} />
        <CopyButton text={label(g, i)} icon={Copy} label="Copy name@version" />
        <IconButton label={tr('Đóng', 'Close')} onClick={onClose}><X size={17} /></IconButton>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 text-[13px]">
        {badges.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {badges.map(([t, c]) => <span key={t} className={`rounded-full border px-2 py-0.5 text-[12px] ${c}`}>{t}</span>)}
          </div>
        )}

        <dl className="grid grid-cols-2 gap-2">
          {stats.map(([k, v]) => (
            <div key={k} className="rounded-md border border-neutral-800 bg-neutral-900/50 px-3 py-2">
              <dt className="text-[12px] text-neutral-500">{k}</dt>
              <dd className="font-mono text-[18px] tabular-nums text-neutral-100">{typeof v === 'number' ? fmt(v) : v}</dd>
            </div>
          ))}
        </dl>

        <dl className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          <dt className="text-neutral-500">License</dt>
          <dd className="text-neutral-200"><LicenseValue lock={g.license[i]} info={info} /></dd>
          {g.resolved[i] && (<>
            <dt className="text-neutral-500">Resolved</dt>
            <dd className="break-all font-mono text-[12px] text-neutral-400">{g.resolved[i]}</dd>
          </>)}
        </dl>

        {i !== 0 && <SizeSection g={g} i={i} info={info} measured={pkgData && pkgData.source === 'disk' ? pkgData : null} onRegistryChange={() => setRefreshKey((x) => x + 1)} />}
        {i !== 0 && scanOn && <VulnList ids={vulnIds} />}

        <section>
          <h3 className="mb-2 flex items-center justify-between text-[12px] font-medium text-neutral-400">
            <span>{tr('Đường dẫn từ root', 'Path from root')}{sel.key ? '' : tr(' (ngắn nhất)', ' (shortest)')}</span>
            {i !== 0 && <button onClick={() => onReveal(i)} className="flex items-center gap-1 rounded px-1.5 py-0.5 text-blue-400 hover:bg-neutral-800"><Crosshair size={13} />{tr('Hiện trên sơ đồ', 'Show on tree')}</button>}
          </h3>
          <ol className="flex flex-wrap items-center gap-1">
            {path.map((p, k) => (
              <li key={k} className="flex items-center gap-1">
                {k > 0 && <ChevronRight size={12} className="text-neutral-600" />}
                <button onClick={() => onReveal(p)} className={`rounded border px-1.5 py-0.5 ${p === i ? 'border-blue-500/50 bg-blue-500/10 text-blue-200' : 'border-neutral-800 text-neutral-300 hover:border-neutral-600'}`}>{g.name[p]}</button>
              </li>
            ))}
          </ol>
        </section>

        <PackageList title={tr('Dependents — gói phụ thuộc trực tiếp vào nó', 'Dependents — packages that depend on it directly')} items={dependents} g={g} onPick={onReveal} hideDev={hideDev} />
        <PackageList title={tr('Dependencies trực tiếp', 'Direct dependencies')} items={deps} g={g} onPick={onReveal} hideDev={hideDev} />
      </div>
    </aside>
  );
}
