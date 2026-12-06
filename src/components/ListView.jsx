import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import { fmt } from '../lib/graph.js';
import { tr } from '../lib/i18n.js';
import { fmtBytes } from '../lib/size.js';
import { packageRows } from '../lib/report.js';

const ROW = 34;

/**
 * Every package in one virtualised, sortable, filterable table — for projects too large to
 * explore as a tree. Rows only render while on screen.
 */
export default function ListView({ g, bfs, pkgData, vulns, selectedIdx, onSelect }) {
  const rows = useMemo(() => packageRows(g, bfs, { pkgData, vulns }).map((r, k) => ({ ...r, idx: k + 1 })), [g, bfs, pkgData, vulns]);
  const [q, setQ] = useState('');
  const [only, setOnly] = useState('all'); // all | direct | dev | dup | cycle | license | vuln
  const [sort, setSort] = useState({ key: 'transitive', dir: -1 });
  const scroller = useRef(null);
  const [view, setView] = useState({ top: 0, h: 600 });

  useEffect(() => {
    const el = scroller.current;
    const ro = new ResizeObserver(() => setView((v) => ({ ...v, h: el.clientHeight })));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const keep = {
      all: () => true, direct: (r) => !!r.direct, dev: (r) => r.dev, dup: (r) => r.versionsInstalled > 1,
      cycle: (r) => r.inCycle, license: (r) => !!r.licenseFlag, vuln: (r) => !!r.vulnerabilities,
    }[only];
    const list = rows.filter((r) => keep(r) && (!needle || r.name.toLowerCase().includes(needle)));
    const { key, dir } = sort;
    const val = (r) => (r[key] == null ? (dir < 0 ? -Infinity : Infinity) : r[key]);
    list.sort((a, b) => {
      const x = val(a), y = val(b);
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir || a.name.localeCompare(b.name);
    });
    return list;
  }, [rows, q, only, sort]);

  const first = Math.max(0, Math.floor(view.top / ROW) - 10);
  const last = Math.min(shown.length, Math.ceil((view.top + view.h) / ROW) + 10);

  const cols = [
    ['name', tr('Gói', 'Package'), 'text-left'],
    ['depth', tr('Độ sâu', 'Depth'), 'text-right'],
    ['dependents', tr('Bị dùng bởi', 'Dependents'), 'text-right'],
    ['transitive', 'Transitive', 'text-right'],
    ...(pkgData ? [['sizeBytes', tr('Dung lượng', 'Size'), 'text-right']] : []),
    ['license', 'License', 'text-left'],
  ];
  const grid = pkgData ? 'grid-cols-[minmax(0,1fr)_64px_92px_92px_96px_150px]' : 'grid-cols-[minmax(0,1fr)_64px_92px_92px_150px]';
  const FILTERS = [
    ['all', tr('Tất cả', 'All')], ['direct', tr('Trực tiếp', 'Direct')], ['dev', 'dev'], ['dup', tr('Trùng bản', 'Duplicated')],
    ['cycle', tr('Vòng lặp', 'In cycle')], ['license', tr('License cần xem', 'License review')], ...(vulns && vulns.size ? [['vuln', tr('Lỗ hổng', 'Vulnerable')]] : []),
  ];
  const sortBy = (key) => setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: key === 'name' || key === 'license' ? 1 : -1 }));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-800 px-4 py-2.5">
        <label className="relative">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input value={q} onChange={(e) => { setQ(e.target.value); scroller.current.scrollTop = 0; }} placeholder={tr('Lọc theo tên', 'Filter by name')} aria-label={tr('Lọc theo tên', 'Filter by name')}
            className="h-8 w-56 rounded-md border border-neutral-800 bg-neutral-900 pl-8 pr-2 text-[13px] text-neutral-100 outline-none focus:border-blue-500" />
        </label>
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={tr('Bộ lọc', 'Filter')}>
          {FILTERS.map(([id, text]) => (
            <button key={id} role="radio" aria-checked={only === id} onClick={() => { setOnly(id); scroller.current.scrollTop = 0; }}
              className={`h-8 rounded-md px-2.5 text-[12px] ${only === id ? 'bg-neutral-800 text-neutral-50' : 'text-neutral-400 hover:text-neutral-100'}`}>{text}</button>
          ))}
        </div>
        <span className="ml-auto text-[12px] text-neutral-500">{tr(`${fmt(shown.length)} / ${fmt(rows.length)} gói`, `${fmt(shown.length)} / ${fmt(rows.length)} packages`)}</span>
      </div>
      <div className={`grid ${grid} gap-x-3 border-b border-neutral-800 px-4 py-1.5 text-[12px] text-neutral-500`} role="row">
        {cols.map(([key, text, align]) => (
          <button key={key} onClick={() => sortBy(key)} role="columnheader" aria-sort={sort.key === key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}
            className={`flex items-center gap-1 ${align === 'text-right' ? 'justify-end' : ''} hover:text-neutral-200 ${sort.key === key ? 'text-neutral-200' : ''}`}>
            {text}{sort.key === key && (sort.dir > 0 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
          </button>
        ))}
      </div>
      <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto" onScroll={(e) => setView({ top: e.currentTarget.scrollTop, h: e.currentTarget.clientHeight })} role="table" aria-rowcount={shown.length}>
        <div style={{ height: shown.length * ROW }} />
        {shown.slice(first, last).map((r, k) => (
          <button key={r.idx} onClick={() => onSelect(r.idx)} role="row"
            className={`absolute left-0 right-0 grid ${grid} items-center gap-x-3 px-4 text-left text-[13px] hover:bg-neutral-900 ${r.idx === selectedIdx ? 'bg-neutral-900 ring-1 ring-inset ring-blue-500/50' : ''}`}
            style={{ top: (first + k) * ROW, height: ROW }}>
            <span className="flex min-w-0 items-center gap-1.5">
              <i className={`h-1.5 w-1.5 shrink-0 rounded-full ${r.inCycle ? 'bg-red-400' : r.dev ? 'bg-violet-400' : 'bg-blue-400'}`} />
              <span className="truncate text-neutral-100">{r.name}</span>
              <span className="shrink-0 font-mono text-[12px] text-neutral-500">{r.version}</span>
              {r.direct && <span className="shrink-0 rounded-full border border-blue-500/40 px-1.5 text-[11px] text-blue-300">{tr('trực tiếp', 'direct')}</span>}
              {r.versionsInstalled > 1 && <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 text-[11px] text-amber-300">×{r.versionsInstalled}</span>}
              {r.vulnerabilities && <span className="shrink-0 rounded-full bg-red-500/15 px-1.5 text-[11px] text-red-300">CVE</span>}
            </span>
            <span className="text-right font-mono text-[12px] tabular-nums text-neutral-400">{r.depth ?? '—'}</span>
            <span className="text-right font-mono text-[12px] tabular-nums text-neutral-300">{fmt(r.dependents)}</span>
            <span className="text-right font-mono text-[12px] tabular-nums text-neutral-300">{r.transitive == null ? '—' : fmt(r.transitive)}</span>
            {pkgData && <span className="text-right font-mono text-[12px] tabular-nums text-neutral-300">{r.sizeBytes == null ? '—' : fmtBytes(r.sizeBytes)}</span>}
            <span className={`truncate text-[12px] ${r.licenseFlag === 'copyleft' ? 'text-red-300' : r.licenseFlag ? 'text-amber-300' : 'text-neutral-400'}`}>{r.license || '—'}</span>
          </button>
        ))}
        {!shown.length && <p className="absolute inset-x-0 top-8 text-center text-[13px] text-neutral-500">{tr('Không có gói nào khớp.', 'No package matches.')}</p>}
      </div>
    </div>
  );
}
