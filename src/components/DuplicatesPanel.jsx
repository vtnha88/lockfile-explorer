import { useMemo, useState } from 'react';
import { Copy as CopyIcon, X, ChevronDown, ChevronRight, Wand2, Check, Ban } from 'lucide-react';
import { suggest, overrideSnippet } from '../lib/dedupe.js';
import { fmt } from '../lib/graph.js';
import { tr } from '../lib/i18n.js';

/** Packages installed in several versions, worst first. Click a version to trace it in the tree. */
export default function DuplicatesPanel({ g, bfs, onReveal, onClose, vulnKeys }) {
  const [open, setOpen] = useState(() => new Set(g.duplicates.slice(0, 3).map((d) => d.name)));
  const [q, setQ] = useState('');
  const extra = useMemo(() => g.duplicates.reduce((s, d) => s + d.ids.length - 1, 0), [g]);
  const list = q ? g.duplicates.filter((d) => d.name.includes(q.trim().toLowerCase())) : g.duplicates;
  const toggle = (n) => setOpen((s) => { const t = new Set(s); t.has(n) ? t.delete(n) : t.add(n); return t; });
  const cmpVer = (a, b) => g.version[b].localeCompare(g.version[a], undefined, { numeric: true });
  const tips = useMemo(() => new Map(g.duplicates.map((d) => [d.name, suggest(g, d)])), [g]);
  const mergeable = useMemo(() => g.duplicates.filter((d) => tips.get(d.name).kind === 'merge').map((d) => ({ name: d.name, target: tips.get(d.name).target })), [g, tips]);
  const snippet = useMemo(() => (mergeable.length ? overrideSnippet(g.meta.format, mergeable) : null), [g, mergeable]);
  const [copied, setCopied] = useState(false);
  const copySnippet = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(snippet.json, null, 2)); setCopied(true); setTimeout(() => setCopied(false), 1400); } catch { /* clipboard refused */ }
  };

  return (
    <section className="absolute left-3 top-12 z-20 flex max-h-[calc(100%-120px)] w-[min(340px,calc(100%-24px))] flex-col rounded-lg border border-amber-500/30 bg-neutral-950/95 shadow-2xl backdrop-blur" aria-label={tr('Gói trùng phiên bản', 'Duplicate packages')}>
      <header className="flex items-start gap-2 border-b border-neutral-800 px-3 py-2.5">
        <CopyIcon size={15} className="mt-0.5 text-amber-400" />
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-semibold text-neutral-100">{fmt(g.duplicates.length)} {tr('thư viện bị cài nhiều phiên bản', 'libraries installed in several versions')}</h3>
          <p className="text-[12px] text-neutral-500">{tr(`${fmt(extra)} bản cài thừa · viền cam trên sơ đồ`, `${fmt(extra)} extra copies · orange outline on the tree`)}</p>
        </div>
        <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100" aria-label={tr('Tắt Find Duplicates', 'Close Find Duplicates')}><X size={15} /></button>
      </header>
      {snippet && (
        <div className="border-b border-neutral-800 px-3 py-2 text-[12px]">
          <p className="flex items-start gap-1.5 text-neutral-300"><Wand2 size={13} className="mt-0.5 shrink-0 text-green-400" />
            <span>{tr(`Gộp được ${mergeable.length}/${g.duplicates.length} thư viện mà không vi phạm khoảng phiên bản nào.`, `${mergeable.length}/${g.duplicates.length} libraries can be merged without breaking any requested range.`)}
              {snippet.tryFirst && <> {tr('Thử trước:', 'Try first:')} <code className="rounded bg-neutral-900 px-1 font-mono">{snippet.tryFirst}</code>.</>}</span></p>
          <div className="relative mt-1.5">
            <pre className="max-h-32 overflow-auto rounded border border-neutral-800 bg-neutral-900 p-2 font-mono text-[11px] text-neutral-300">{JSON.stringify(snippet.json, null, 2)}</pre>
            <button onClick={copySnippet} className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100" aria-label={tr('Copy đoạn cấu hình', 'Copy snippet')} title={tr('Copy đoạn cấu hình', 'Copy snippet')}>
              {copied ? <Check size={13} className="text-green-400" /> : <CopyIcon size={13} />}
            </button>
          </div>
          <p className="mt-1 text-neutral-500">{tr(`Dán vào ${snippet.file} rồi chạy ${snippet.then}.`, `Add to ${snippet.file}, then run ${snippet.then}.`)}</p>
        </div>
      )}
      {g.duplicates.length > 8 && (
        <div className="border-b border-neutral-800 p-2">
          <input id="dup-filter" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Lọc theo tên', 'Filter by name')}
            className="h-8 w-full rounded border border-neutral-800 bg-neutral-900 px-2 text-[16px] text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-amber-500/40 sm:text-[13px]" />
        </div>
      )}
      <ul className="min-h-0 flex-1 overflow-y-auto py-1">
        {g.duplicates.length === 0 && <li className="px-3 py-3 text-[13px] text-neutral-400">{tr('Không có thư viện nào bị cài nhiều phiên bản.', 'No library is installed in more than one version.')}</li>}
        {list.map((d) => (
          <li key={d.name}>
            <button onClick={() => toggle(d.name)} className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-[13px] hover:bg-neutral-900">
              {open.has(d.name) ? <ChevronDown size={13} className="text-neutral-500" /> : <ChevronRight size={13} className="text-neutral-500" />}
              <span className="min-w-0 flex-1 truncate text-neutral-100">{d.name}</span>
              <span className="whitespace-nowrap rounded-full bg-amber-500/15 px-1.5 text-[12px] text-amber-300">{d.ids.length} {tr('bản', 'versions')}</span>
            </button>
            {open.has(d.name) && (
              <ul className="pb-1 pl-8 pr-3">
                {[...d.ids].sort(cmpVer).map((i) => {
                  const users = g.revOff[i + 1] - g.revOff[i];
                  return (
                    <li key={i}>
                      <button onClick={() => onReveal(i)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded px-2 py-1 text-left text-[12px] hover:bg-neutral-900">
                        <span className="truncate font-mono text-neutral-200">
                          {g.version[i]}
                          {g.dev[i] ? <span className="ml-1.5 text-violet-300">dev</span> : null}
                          {vulnKeys && vulnKeys.has(i) ? <span className="ml-1.5 text-red-400">CVE</span> : null}
                        </span>
                        <span className="whitespace-nowrap text-neutral-500">{users} {tr('gói dùng', users === 1 ? 'dependent' : 'dependents')}{bfs.dist[i] >= 0 ? ` · ${tr('sâu', 'depth')} ${bfs.dist[i]}` : ''}</span>
                      </button>
                    </li>
                  );
                })}
                <Tip g={g} s={tips.get(d.name)} onReveal={onReveal} />
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Tip({ g, s, onReveal }) {
  const unknown = s.unknownRanges > 0 && (
    <span className="block text-neutral-500">{tr(`${s.unknownRanges} gói không ghi khoảng phiên bản trong lockfile (ví dụ pnpm) — hãy kiểm tra lại.`, `${s.unknownRanges} dependents have no recorded range in the lockfile (e.g. pnpm) — double-check.`)}</span>
  );
  if (s.kind === 'merge') return (
    <li className="mt-1 rounded border border-green-500/25 bg-green-500/5 px-2 py-1.5 text-[12px] text-green-300">
      <span className="flex items-center gap-1.5"><Wand2 size={12} />{tr(`Gộp được về ${s.target} — bỏ ${s.removes} bản thừa.`, `Can merge to ${s.target} — removes ${s.removes} extra ${s.removes === 1 ? 'copy' : 'copies'}.`)}</span>
      {unknown}
    </li>
  );
  return (
    <li className="mt-1 rounded border border-neutral-800 px-2 py-1.5 text-[12px] text-neutral-400">
      <span className="flex items-center gap-1.5 text-neutral-300"><Ban size={12} />{tr(`Chưa gộp được về ${s.target}: cần nâng cấp`, `Cannot merge to ${s.target} yet: upgrade`)}</span>
      <span className="mt-0.5 flex flex-wrap gap-1">
        {s.blockers.slice(0, 6).map((b, k) => (
          <button key={k} onClick={() => onReveal(b.from)} className="rounded border border-neutral-700 px-1.5 font-mono text-[11px] text-neutral-300 hover:border-neutral-500">
            {g.name[b.from]}@{g.version[b.from]} <span className="text-neutral-500">({b.range})</span>
          </button>
        ))}
        {s.blockers.length > 6 && <span className="text-neutral-500">+{s.blockers.length - 6}</span>}
      </span>
      {unknown}
    </li>
  );
}
