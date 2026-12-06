import { useEffect, useMemo, useRef, useState } from 'react';
import { hierarchy, treemap, treemapSquarify } from 'd3-hierarchy';
import { ChevronRight, ChevronDown, HardDrive, FolderOpen, CloudDownload, Loader2, Scale } from 'lucide-react';
import { spanningTree, pathTo, fmt } from '../lib/graph.js';
import { tr } from '../lib/i18n.js';
import { C } from '../lib/drawTree.js';
import { fmtBytes, licenseFlag } from '../lib/size.js';
import { spanningBytes } from '../lib/pkgdata.js';

const HUES = ['#3b82f6', '#22c55e', '#eab308', '#ec4899', '#06b6d4', '#f97316', '#a78bfa', '#14b8a6'];
const OTHER = '#52525b';

/**
 * Treemap of the BFS spanning tree: every package is counted once, in the branch that
 * first pulls it in. Weighted by package count or by bytes (registry or measured node_modules).
 * Shows two levels at a time; click a block to drill in.
 */
export default function TreemapView({ g, bfs, focus, setFocus, onSelect, selectedIdx, metric, setMetric, data, dataState, onLoadRegistry, onPickFolder, onClearData }) {
  const wrapRef = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [tip, setTip] = useState(null);
  const span = useMemo(() => spanningTree(g, bfs), [g, bfs]);
  const f = bfs.dist[focus] >= 0 ? focus : 0;

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, []);

  const bytesMode = metric === 'bytes' && !!data;
  // W[i] = weight of i's spanning subtree, own(i) = i's own weight
  const W = useMemo(() => (bytesMode ? spanningBytes(bfs, data) : span.size), [bytesMode, bfs, data, span]);
  const own = (i) => (bytesMode ? (Number.isNaN(data.bytes[i]) ? 0 : data.bytes[i]) : 1);
  const show = (v) => (bytesMode ? fmtBytes(v) : fmt(v));
  const showLong = (v) => (bytesMode ? fmtBytes(v) : tr(`${fmt(v)} gói`, `${fmt(v)} packages`));

  const kids = useMemo(() => (bytesMode ? span.kids.map((k) => k.slice().sort((a, b) => W[b] - W[a])) : span.kids), [bytesMode, span, W]);
  const total = W[f] - own(f);
  const branches = kids[f];
  const colorOf = useMemo(() => { const m = new Map(); branches.forEach((c, i) => m.set(c, i < HUES.length ? HUES[i] : OTHER)); return m; }, [branches]);

  const cells = useMemo(() => {
    if (!size.w || !size.h || !branches.length || !(total > 0)) return [];
    const build = (i, d) => ({ idx: i, children: d < 2 && kids[i].length ? kids[i].map((c) => build(c, d + 1)) : undefined });
    const root = hierarchy(build(f, 0))
      .sum((d) => (d.children ? (bytesMode ? own(d.idx) : 0) : W[d.idx]))
      .sort((a, b) => b.value - a.value);
    treemap().tile(treemapSquarify).size([size.w, size.h]).round(true)
      .paddingOuter(3).paddingInner(2).paddingTop((d) => (d.depth === 1 && d.children ? 22 : 3))(root);
    return root.descendants().filter((d) => d.depth > 0 && d.x1 - d.x0 > 0 && d.y1 - d.y0 > 0);
  }, [f, kids, W, size, branches, total, bytesMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const crumbs = pathTo(bfs, f) || [0];
  const top3 = branches.slice(0, 3).reduce((s, c) => s + W[c], 0);
  const maxB = branches.length ? Math.max(1, W[branches[0]]) : 1;
  const drill = (idx) => { onSelect(idx); if (kids[idx].length) setFocus(idx); };
  const needData = metric === 'bytes' && !data;

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="border-b border-neutral-800 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <nav className="flex flex-wrap items-center gap-1 text-[13px] text-neutral-400" aria-label="Breadcrumb">
              {crumbs.map((i, k) => (
                <span key={i} className="flex items-center gap-1">
                  {k > 0 && <ChevronRight size={13} className="text-neutral-600" />}
                  <button onClick={() => setFocus(i)} className={`rounded px-1.5 py-0.5 hover:bg-neutral-800 hover:text-neutral-100 ${i === f ? 'text-neutral-100' : ''}`}>{g.name[i]}</button>
                </span>
              ))}
            </nav>
            <div className="flex items-center gap-2 text-[12px]">
              <span className="text-neutral-500">{tr('Đếm theo', 'Measure')}</span>
              <div className="flex rounded-md border border-neutral-800 p-0.5" role="radiogroup" aria-label={tr('Đếm theo', 'Measure')}>
                {[['count', tr('Số gói', 'Packages')], ['bytes', tr('Dung lượng', 'Size')]].map(([id, text]) => (
                  <button key={id} role="radio" aria-checked={metric === id} onClick={() => setMetric(id)}
                    className={`h-7 rounded px-2.5 ${metric === id ? 'bg-neutral-800 text-neutral-50' : 'text-neutral-400 hover:text-neutral-100'}`}>{text}</button>
                ))}
              </div>
            </div>
          </div>
          {!needData && (
            <h2 className="mt-1 text-[17px] font-semibold tracking-tight text-neutral-100">
              {branches.length
                ? tr(`${g.name[f]} kéo theo ${showLong(total)}; ${Math.min(3, branches.length)} nhánh lớn nhất chiếm ${pct(top3, total)}`, `${g.name[f]} pulls in ${showLong(total)}; the ${Math.min(3, branches.length)} largest branches account for ${pct(top3, total)}`)
                : <>{g.name[f]} {tr('không có dependency nào', 'has no dependencies')}</>}
            </h2>
          )}
          {bytesMode && <DataSourceLine data={data} onClear={onClearData} />}
        </header>
        <div ref={wrapRef} className="relative min-h-[320px] flex-1" onMouseLeave={() => setTip(null)}>
          {needData ? <DataLoader state={dataState} onLoadRegistry={onLoadRegistry} onPickFolder={onPickFolder} packages={g.meta.packages} /> : (
            <svg id="treemap-svg" width={size.w} height={size.h} className="absolute inset-0 block">
              {cells.map((d) => {
                const w = d.x1 - d.x0, h = d.y1 - d.y0;
                const top = d.depth === 1 ? d.data.idx : d.parent.data.idx;
                const col = colorOf.get(top) || OTHER;
                const sel = d.data.idx === selectedIdx;
                const group = d.depth === 1 && d.children;
                return (
                  <g key={d.depth + ':' + d.data.idx} transform={`translate(${d.x0},${d.y0})`}
                    className="cursor-pointer"
                    onClick={(e) => { e.stopPropagation(); drill(d.data.idx); }}
                    onMouseMove={(e) => { const r = wrapRef.current.getBoundingClientRect(); setTip({ x: e.clientX - r.left, y: e.clientY - r.top, idx: d.data.idx }); }}>
                    <rect width={w} height={h} rx={group ? 6 : 3}
                      fill={col} fillOpacity={group ? 0.1 : d.depth === 1 ? 0.32 : 0.26}
                      stroke={sel ? C.text : col} strokeOpacity={sel ? 1 : group ? 0.55 : 0.35} strokeWidth={sel ? 2 : 1} />
                    {group && w > 60 && (
                      <text x={8} y={15} fontSize={12} fontWeight={600} fill={C.text}>
                        {clip(g.name[d.data.idx], w - 70)}<tspan fill={C.muted} fontWeight={400}>  {show(W[d.data.idx])}</tspan>
                      </text>
                    )}
                    {!group && w > 54 && h > 20 && (
                      <text x={6} y={14} fontSize={11} fill={C.text} pointerEvents="none">{clip(g.name[d.data.idx], w - 12)}</text>
                    )}
                    {!group && w > 54 && h > 36 && (
                      <text x={6} y={29} fontSize={11} fill={C.muted} pointerEvents="none">{showLong(W[d.data.idx])}</text>
                    )}
                  </g>
                );
              })}
            </svg>
          )}
          {!needData && !branches.length && <p className="absolute inset-0 grid place-items-center text-sm text-neutral-500">{tr('Gói này là lá — không có gì bên dưới.', 'This package is a leaf — nothing below it.')}</p>}
          {tip && !needData && (
            <div className="pointer-events-none absolute z-10 max-w-[280px] rounded-md border border-neutral-700 bg-neutral-900/95 px-3 py-2 text-[13px] shadow-lg"
              style={{ left: Math.min(tip.x + 14, size.w - 290), top: Math.min(tip.y + 14, size.h - 90) }}>
              <div className="font-medium text-neutral-100">{g.name[tip.idx]}<span className="ml-1 font-mono text-[12px] text-neutral-400">{g.version[tip.idx]}</span></div>
              <div className="text-neutral-400">{tr(`${showLong(W[tip.idx])} lần đầu kéo vào qua nhánh này`, `${showLong(W[tip.idx])} first pulled in by this branch`)} · {pct(W[tip.idx], total)}</div>
              {bytesMode && <div className="text-neutral-500">{tr('Bản thân gói', 'Package itself')}: {Number.isNaN(data.bytes[tip.idx]) ? tr('không rõ', 'unknown') : fmtBytes(data.bytes[tip.idx])}{data.copies[tip.idx] > 1 ? ` × ${data.copies[tip.idx]} ${tr('bản cài', 'copies')}` : ''}</div>}
              <div className="text-neutral-500">{fmt(g.transitive[tip.idx])} {tr('gói transitive (kể cả dùng chung)', 'transitive packages (incl. shared)')}</div>
            </div>
          )}
        </div>
      </section>
      <aside className="max-h-[40%] shrink-0 overflow-y-auto border-t border-neutral-800 lg:max-h-none lg:w-[340px] lg:border-l lg:border-t-0">
        {data && <LicensePanel g={g} data={data} onPick={onSelect} selectedIdx={selectedIdx} />}
        {!needData && (<>
          <div className="px-4 pb-2 pt-3">
            <h3 className="text-[13px] font-semibold text-neutral-200">{tr('Nhánh nặng nhất trong', 'Heaviest branches in')} {g.name[f]}</h3>
            <p className="text-[12px] text-neutral-500">{bytesMode
              ? tr('Thanh: dung lượng gói chỉ nhánh đó kéo vào trước', 'Bar: size of packages this branch pulls in first')
              : tr('Thanh: gói chỉ nhánh đó kéo vào trước · số xám: tổng transitive', 'Bar: packages this branch pulls in first · grey number: total transitive')}</p>
          </div>
          <ol className="px-2 pb-3">
            {branches.slice(0, 25).map((c) => (
              <li key={c}>
                <button onClick={() => drill(c)} className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-md px-2 py-1.5 text-left hover:bg-neutral-900 ${c === selectedIdx ? 'bg-neutral-900' : ''}`}>
                  <span className="truncate text-[13px] text-neutral-200">{g.name[c]}</span>
                  <span className="whitespace-nowrap text-right font-mono text-[12px] tabular-nums text-neutral-300">{show(W[c])}{!bytesMode && <span className="text-neutral-600"> / {fmt(g.transitive[c])}</span>}</span>
                  <span className="col-span-2 mt-1 h-1.5 rounded-full bg-neutral-800">
                    <span className="block h-full rounded-full" style={{ width: `${Math.max(2, (W[c] / maxB) * 100)}%`, background: colorOf.get(c) }} />
                  </span>
                </button>
              </li>
            ))}
            {branches.length > 25 && <li className="px-2 py-1 text-[12px] text-neutral-500">+{branches.length - 25} {tr('nhánh nhỏ hơn', 'smaller branches')}</li>}
          </ol>
        </>)}
      </aside>
    </div>
  );
}

function DataSourceLine({ data, onClear }) {
  const src = data.source === 'disk' ? tr('đo thật từ node_modules', 'measured from node_modules') : 'npm registry';
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-neutral-500">
      <span className="flex items-center gap-1"><HardDrive size={12} />{tr('Nguồn', 'Source')}: {src}</span>
      <span>{tr(`có số liệu ${fmt(data.known)}/${fmt(data.total)} gói`, `${fmt(data.known)}/${fmt(data.total)} packages have data`)}</span>
      {data.source === 'disk' && <span>{tr('tổng trên đĩa', 'total on disk')} {fmtBytes(data.diskBytes)}</span>}
      {data.extraneous > 0 && <span className="text-amber-300/80">{tr(`${fmt(data.extraneous)} gói trên đĩa không có trong lockfile`, `${fmt(data.extraneous)} packages on disk are not in the lockfile`)}</span>}
      <button onClick={onClear} className="text-blue-400 hover:underline">{tr('Đổi nguồn', 'Change source')}</button>
    </p>
  );
}

function DataLoader({ state, onLoadRegistry, onPickFolder, packages }) {
  const busy = state.status === 'loading';
  return (
    <div className="absolute inset-0 grid place-items-center overflow-y-auto p-6">
      <div className="w-full max-w-[560px]">
        <h3 className="text-[16px] font-semibold text-neutral-100">{tr('Cần số liệu dung lượng', 'Size data needed')}</h3>
        <p className="mt-1 text-[13px] text-neutral-400">{tr('Lockfile không ghi dung lượng. Chọn một nguồn:', 'Lockfiles do not record sizes. Pick a source:')}</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button disabled={busy} onClick={onPickFolder} className="rounded-lg border border-neutral-700 p-4 text-left hover:border-blue-500 disabled:opacity-50">
            <FolderOpen size={18} className="text-blue-400" />
            <div className="mt-2 text-[14px] font-medium text-neutral-100">{tr('Chọn thư mục node_modules', 'Pick a node_modules folder')}</div>
            <p className="mt-1 text-[12px] text-neutral-500">{tr('Đo dung lượng thật, kể cả bản cài trùng. Đọc ngay trên máy, không gửi file đi đâu.', 'Measures the real size, duplicates included. Read locally, nothing is uploaded.')}</p>
          </button>
          <button disabled={busy} onClick={onLoadRegistry} className="rounded-lg border border-neutral-700 p-4 text-left hover:border-blue-500 disabled:opacity-50">
            <CloudDownload size={18} className="text-blue-400" />
            <div className="mt-2 text-[14px] font-medium text-neutral-100">{tr('Lấy từ npm registry', 'Fetch from the npm registry')}</div>
            <p className="mt-1 text-[12px] text-neutral-500">{tr(`Gửi tên + version của ${fmt(packages)} gói. Kèm license. Dùng cache nếu đã tải.`, `Sends name + version of ${fmt(packages)} packages. Includes licenses. Uses the cache when available.`)}</p>
          </button>
        </div>
        {busy && (
          <p className="mt-4 flex items-center gap-2 text-[13px] text-neutral-300" role="status">
            <Loader2 size={14} className="animate-spin text-blue-400" />
            {state.phase === 'scan' ? tr(`Đang quét ${fmt(state.done)}/${fmt(state.total)} file…`, `Scanning ${fmt(state.done)}/${fmt(state.total)} files…`)
              : state.phase === 'read' ? tr(`Đang đọc ${fmt(state.done)}/${fmt(state.total)} package.json…`, `Reading ${fmt(state.done)}/${fmt(state.total)} package.json…`)
              : tr(`Đang tải ${fmt(state.done || 0)}/${fmt(state.total || packages)} gói…`, `Fetching ${fmt(state.done || 0)}/${fmt(state.total || packages)} packages…`)}
          </p>
        )}
        {state.status === 'error' && <p className="mt-4 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-200" role="alert">{state.msg}</p>}
      </div>
    </div>
  );
}

const FLAG_ORDER = ['copyleft', 'weak', 'custom', 'none'];
const FLAG_UI = {
  copyleft: ['text-red-300', () => tr('Copyleft (GPL, AGPL…)', 'Copyleft (GPL, AGPL…)')],
  weak: ['text-amber-300', () => tr('Copyleft yếu (LGPL, MPL…)', 'Weak copyleft (LGPL, MPL…)')],
  custom: ['text-amber-300', () => tr('License riêng / UNLICENSED', 'Custom / UNLICENSED')],
  none: ['text-neutral-300', () => tr('Không khai báo license', 'No license declared')],
};

function LicensePanel({ g, data, onPick, selectedIdx }) {
  const [open, setOpen] = useState(null);
  const groups = useMemo(() => {
    const m = Object.fromEntries(FLAG_ORDER.map((k) => [k, []]));
    for (let i = 1; i < g.name.length; i++) {
      // "none" only when we actually have metadata for the package (otherwise it's just unknown)
      if (!data.license[i] && Number.isNaN(data.bytes[i])) continue;
      const fl = licenseFlag(data.license[i]);
      if (fl) m[fl].push(i);
    }
    for (const k of FLAG_ORDER) m[k].sort((a, b) => (g.name[a] < g.name[b] ? -1 : 1));
    return m;
  }, [g, data]);
  const flagged = FLAG_ORDER.reduce((s, k) => s + groups[k].length, 0);
  const checked = useMemo(() => { let n = 0; for (let i = 1; i < g.name.length; i++) if (data.license[i] || !Number.isNaN(data.bytes[i])) n++; return n; }, [g, data]);
  const partial = checked < g.name.length - 1;
  return (
    <section className="border-b border-neutral-800 px-4 py-3">
      <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-neutral-200"><Scale size={14} />{tr('License đáng chú ý', 'Licenses to review')}
        <span className={`ml-auto rounded-full px-1.5 text-[12px] font-normal ${flagged ? 'bg-amber-500/15 text-amber-300' : 'bg-neutral-800 text-neutral-400'}`}>{flagged}</span></h3>
      {!flagged && <p className="mt-1 text-[12px] text-neutral-500">{tr('Không thấy GPL/AGPL, license riêng hay gói thiếu license.', 'No GPL/AGPL, custom licenses or packages without a license found.')}</p>}
      {partial && <p className="mt-1 text-[12px] text-amber-300/80">{tr(`Chỉ xét được ${fmt(checked)}/${fmt(g.name.length - 1)} gói — số còn lại không có thông tin license.`, `Only ${fmt(checked)}/${fmt(g.name.length - 1)} packages could be checked — the rest have no license information.`)}</p>}
      <ul className="mt-1.5 space-y-0.5">
        {FLAG_ORDER.filter((k) => groups[k].length).map((k) => (
          <li key={k}>
            <button onClick={() => setOpen(open === k ? null : k)} aria-expanded={open === k} className="flex w-full items-center gap-1.5 rounded px-1 py-1 text-left text-[13px] hover:bg-neutral-900">
              {open === k ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <span className={`flex-1 ${FLAG_UI[k][0]}`}>{FLAG_UI[k][1]()}</span>
              <span className="font-mono text-[12px] text-neutral-400">{groups[k].length}</span>
            </button>
            {open === k && (
              <ul className="mb-1 ml-5 max-h-56 overflow-y-auto">
                {groups[k].map((i) => (
                  <li key={i}>
                    <button onClick={() => onPick(i)} className={`flex w-full items-center gap-2 rounded px-1.5 py-0.5 text-left text-[12px] hover:bg-neutral-900 ${i === selectedIdx ? 'bg-neutral-900' : ''}`}>
                      <span className="min-w-0 flex-1 truncate text-neutral-200">{g.name[i]}<span className="ml-1 font-mono text-neutral-500">{g.version[i]}</span></span>
                      <span className="whitespace-nowrap font-mono text-neutral-400">{data.license[i] || '—'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

const clip = (s, px) => { const n = Math.max(0, Math.floor(px / 6.6)); return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; };
const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(a / b < 0.1 ? 1 : 0)}%` : '—');
