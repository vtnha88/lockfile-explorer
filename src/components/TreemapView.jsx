import { useEffect, useMemo, useRef, useState } from 'react';
import { hierarchy, treemap, treemapSquarify } from 'd3-hierarchy';
import { ChevronRight } from 'lucide-react';
import { spanningTree, pathTo, fmt } from '../lib/graph.js';
import { tr } from '../lib/i18n.js';
import { C } from '../lib/drawTree.js';

const HUES = ['#3b82f6', '#22c55e', '#eab308', '#ec4899', '#06b6d4', '#f97316', '#a78bfa', '#14b8a6'];
const OTHER = '#52525b';

/**
 * Treemap of the BFS spanning tree: every package is counted once, in the branch that
 * first pulls it in. Shows two levels at a time; click a block to drill in.
 */
export default function TreemapView({ g, bfs, focus, setFocus, onSelect, selectedIdx }) {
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

  const { kids, size: sz } = span;
  const total = sz[f] - 1;
  const branches = kids[f];
  const colorOf = useMemo(() => { const m = new Map(); branches.forEach((c, i) => m.set(c, i < HUES.length ? HUES[i] : OTHER)); return m; }, [branches]);

  const cells = useMemo(() => {
    if (!size.w || !size.h || !branches.length) return [];
    const build = (i, d) => ({ idx: i, children: d < 2 && kids[i].length ? kids[i].map((c) => build(c, d + 1)) : undefined });
    const root = hierarchy(build(f, 0))
      .sum((d) => (d.children ? 0 : sz[d.idx]))
      .sort((a, b) => b.value - a.value);
    treemap().tile(treemapSquarify).size([size.w, size.h]).round(true)
      .paddingOuter(3).paddingInner(2).paddingTop((d) => (d.depth === 1 && d.children ? 22 : 3))(root);
    return root.descendants().filter((d) => d.depth > 0);
  }, [f, kids, sz, size, branches]);

  const crumbs = pathTo(bfs, f) || [0];
  const top3 = branches.slice(0, 3).reduce((s, c) => s + sz[c], 0);
  const maxB = branches.length ? sz[branches[0]] : 1;

  const drill = (idx) => { onSelect(idx); if (kids[idx].length) setFocus(idx); };

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="border-b border-neutral-800 px-4 py-3">
          <nav className="flex flex-wrap items-center gap-1 text-[13px] text-neutral-400" aria-label="Breadcrumb">
            {crumbs.map((i, k) => (
              <span key={i} className="flex items-center gap-1">
                {k > 0 && <ChevronRight size={13} className="text-neutral-600" />}
                <button onClick={() => setFocus(i)} className={`rounded px-1.5 py-0.5 hover:bg-neutral-800 hover:text-neutral-100 ${i === f ? 'text-neutral-100' : ''}`}>{g.name[i]}</button>
              </span>
            ))}
          </nav>
          <h2 className="mt-1 text-[17px] font-semibold tracking-tight text-neutral-100">
            {branches.length
              ? <>{tr(`${g.name[f]} kéo theo ${fmt(total)} gói; ${Math.min(3, branches.length)} nhánh lớn nhất chiếm ${Math.round((top3 / Math.max(total, 1)) * 100)}%`, `${g.name[f]} pulls in ${fmt(total)} packages; the ${Math.min(3, branches.length)} largest branches account for ${Math.round((top3 / Math.max(total, 1)) * 100)}%`)}</>
              : <>{g.name[f]} {tr('không có dependency nào', 'has no dependencies')}</>}
          </h2>
        </header>
        <div ref={wrapRef} className="relative min-h-[320px] flex-1" onMouseLeave={() => setTip(null)}>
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
                      {clip(g.name[d.data.idx], w - 70)}<tspan fill={C.muted} fontWeight={400}>  {fmt(sz[d.data.idx])}</tspan>
                    </text>
                  )}
                  {!group && w > 54 && h > 20 && (
                    <text x={6} y={14} fontSize={11} fill={C.text} pointerEvents="none">{clip(g.name[d.data.idx], w - 12)}</text>
                  )}
                  {!group && w > 54 && h > 36 && (
                    <text x={6} y={29} fontSize={11} fill={C.muted} pointerEvents="none">{fmt(sz[d.data.idx])} {tr('gói', 'pkgs')}</text>
                  )}
                </g>
              );
            })}
          </svg>
          {!branches.length && <p className="absolute inset-0 grid place-items-center text-sm text-neutral-500">{tr('Gói này là lá — không có gì bên dưới.', 'This package is a leaf — nothing below it.')}</p>}
          {tip && (
            <div className="pointer-events-none absolute z-10 max-w-[260px] rounded-md border border-neutral-700 bg-neutral-900/95 px-3 py-2 text-[13px] shadow-lg"
              style={{ left: Math.min(tip.x + 14, size.w - 270), top: Math.min(tip.y + 14, size.h - 80) }}>
              <div className="font-medium text-neutral-100">{g.name[tip.idx]}<span className="ml-1 font-mono text-[12px] text-neutral-400">{g.version[tip.idx]}</span></div>
              <div className="text-neutral-400">{tr(`${fmt(sz[tip.idx])} gói lần đầu kéo vào qua nhánh này`, `${fmt(sz[tip.idx])} packages first pulled in by this branch`)} · {pct(sz[tip.idx], total)}</div>
              <div className="text-neutral-500">{fmt(g.transitive[tip.idx])} {tr('gói transitive (kể cả dùng chung)', 'transitive packages (incl. shared)')}</div>
            </div>
          )}
        </div>
      </section>
      <aside className="max-h-[40%] shrink-0 overflow-y-auto border-t border-neutral-800 lg:max-h-none lg:w-[340px] lg:border-l lg:border-t-0">
        <div className="px-4 pb-2 pt-3">
          <h3 className="text-[13px] font-semibold text-neutral-200">{tr('Nhánh nặng nhất trong', 'Heaviest branches in')} {g.name[f]}</h3>
          <p className="text-[12px] text-neutral-500">{tr('Thanh: gói chỉ nhánh đó kéo vào trước · số xám: tổng transitive', 'Bar: packages this branch pulls in first · grey number: total transitive')}</p>
        </div>
        <ol className="px-2 pb-3">
          {branches.slice(0, 25).map((c) => (
            <li key={c}>
              <button onClick={() => drill(c)} className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-md px-2 py-1.5 text-left hover:bg-neutral-900 ${c === selectedIdx ? 'bg-neutral-900' : ''}`}>
                <span className="truncate text-[13px] text-neutral-200">{g.name[c]}</span>
                <span className="whitespace-nowrap text-right font-mono text-[12px] tabular-nums text-neutral-300">{fmt(sz[c])}<span className="text-neutral-600"> / {fmt(g.transitive[c])}</span></span>
                <span className="col-span-2 mt-1 h-1.5 rounded-full bg-neutral-800">
                  <span className="block h-full rounded-full" style={{ width: `${Math.max(2, (sz[c] / maxB) * 100)}%`, background: colorOf.get(c) }} />
                </span>
              </button>
            </li>
          ))}
          {branches.length > 25 && <li className="px-2 py-1 text-[12px] text-neutral-500">+{branches.length - 25} {tr('nhánh nhỏ hơn', 'smaller branches')}</li>}
        </ol>
      </aside>
    </div>
  );
}

const clip = (s, px) => { const n = Math.max(0, Math.floor(px / 6.6)); return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; };
const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(a / b < 0.1 ? 1 : 0)}%` : '—');
