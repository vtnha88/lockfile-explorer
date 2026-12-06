// Libraries installed in several versions, worst first, each with a merge suggestion.
// Click a version to trace it on the tree.
import { useMemo, useState } from 'react';
import { Copy as CopyIcon, ChevronDown, ChevronRight, Wand2 } from 'lucide-react';
import { tr } from '../../shared/i18n.js';
import { fmt } from '../../shared/format.js';
import { cmpSemver } from '../../core/semver.js';
import { suggest, overrideSnippet } from '../../core/dedupe.js';
import { FloatingPanel, CopyButton, FilterInput } from '../ui/index.jsx';
import DedupeTip from './DedupeTip.jsx';

const TONE = { border: 'border-amber-500/30', icon: 'text-amber-400' };

export default function DuplicatesPanel({ g, bfs, vulns, onReveal, onClose }) {
  const [open, setOpen] = useState(() => new Set(g.duplicates.slice(0, 3).map((d) => d.name)));
  const [q, setQ] = useState('');
  const toggle = (n) => setOpen((s) => { const t = new Set(s); t.has(n) ? t.delete(n) : t.add(n); return t; });

  const extra = useMemo(() => g.duplicates.reduce((s, d) => s + d.ids.length - 1, 0), [g]);
  const tips = useMemo(() => new Map(g.duplicates.map((d) => [d.name, suggest(g, d)])), [g]);
  const snippet = useMemo(() => {
    const mergeable = g.duplicates.filter((d) => tips.get(d.name).kind === 'merge').map((d) => ({ name: d.name, target: tips.get(d.name).target }));
    return mergeable.length ? { ...overrideSnippet(g.meta.format, mergeable), count: mergeable.length } : null;
  }, [g, tips]);
  const list = q ? g.duplicates.filter((d) => d.name.includes(q.trim().toLowerCase())) : g.duplicates;
  const newestFirst = (a, b) => cmpSemver(g.version[b], g.version[a]);

  return (
    <FloatingPanel icon={CopyIcon} tone={TONE} label={tr('Gói trùng phiên bản', 'Duplicate packages')} onClose={onClose} closeLabel={tr('Đóng bảng gói trùng', 'Close Find Duplicates')}
      title={`${fmt(g.duplicates.length)} ${tr('thư viện bị cài nhiều phiên bản', 'libraries installed in several versions')}`}
      subtitle={tr(`${fmt(extra)} bản cài thừa · viền cam trên sơ đồ`, `${fmt(extra)} extra copies · orange outline on the tree`)}>

      {snippet && (
        <div className="border-b border-neutral-800 px-3 py-2 text-[12px]">
          <p className="flex items-start gap-1.5 text-neutral-300"><Wand2 size={13} className="mt-0.5 shrink-0 text-green-400" />
            <span>{tr(`Gộp được ${snippet.count}/${g.duplicates.length} thư viện mà không vi phạm khoảng phiên bản nào.`, `${snippet.count}/${g.duplicates.length} libraries can be merged without breaking any requested range.`)}
              {snippet.tryFirst && <> {tr('Thử trước:', 'Try first:')} <code className="rounded bg-neutral-900 px-1 font-mono">{snippet.tryFirst}</code>.</>}</span></p>
          <div className="relative mt-1.5">
            <pre className="max-h-32 overflow-auto rounded border border-neutral-800 bg-neutral-900 p-2 font-mono text-[11px] text-neutral-300">{JSON.stringify(snippet.json, null, 2)}</pre>
            <CopyButton text={JSON.stringify(snippet.json, null, 2)} label={tr('Copy đoạn cấu hình', 'Copy snippet')} size={13} className="!absolute right-1 top-1 !h-7 !w-7" />
          </div>
          <p className="mt-1 text-neutral-500">{tr(`Dán vào ${snippet.file} rồi chạy ${snippet.then}.`, `Add to ${snippet.file}, then run ${snippet.then}.`)}</p>
        </div>
      )}
      {g.duplicates.length > 8 && <div className="border-b border-neutral-800 p-2"><FilterInput value={q} onChange={setQ} /></div>}

      <ul className="min-h-0 flex-1 overflow-y-auto py-1">
        {g.duplicates.length === 0 && <li className="px-3 py-3 text-[13px] text-neutral-400">{tr('Không có thư viện nào bị cài nhiều phiên bản.', 'No library is installed in more than one version.')}</li>}
        {list.map((d) => (
          <li key={d.name}>
            <button onClick={() => toggle(d.name)} aria-expanded={open.has(d.name)} className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-[13px] hover:bg-neutral-900">
              {open.has(d.name) ? <ChevronDown size={13} className="text-neutral-500" /> : <ChevronRight size={13} className="text-neutral-500" />}
              <span className="min-w-0 flex-1 truncate text-neutral-100">{d.name}</span>
              <span className="whitespace-nowrap rounded-full bg-amber-500/15 px-1.5 text-[12px] text-amber-300">{d.ids.length} {tr('bản', 'versions')}</span>
            </button>
            {open.has(d.name) && (
              <ul className="pb-1 pl-8 pr-3">
                {[...d.ids].sort(newestFirst).map((i) => {
                  const users = g.revOff[i + 1] - g.revOff[i];
                  return (
                    <li key={i}>
                      <button onClick={() => onReveal(i)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded px-2 py-1 text-left text-[12px] hover:bg-neutral-900">
                        <span className="truncate font-mono text-neutral-200">
                          {g.version[i]}
                          {g.dev[i] ? <span className="ml-1.5 text-violet-300">dev</span> : null}
                          {vulns && vulns.has(i) ? <span className="ml-1.5 text-red-400">CVE</span> : null}
                        </span>
                        <span className="whitespace-nowrap text-neutral-500">{users} {tr('gói dùng', users === 1 ? 'dependent' : 'dependents')}{bfs.dist[i] >= 0 ? ` · ${tr('sâu', 'depth')} ${bfs.dist[i]}` : ''}</span>
                      </button>
                    </li>
                  );
                })}
                <DedupeTip g={g} tip={tips.get(d.name)} onReveal={onReveal} />
              </ul>
            )}
          </li>
        ))}
      </ul>
    </FloatingPanel>
  );
}
