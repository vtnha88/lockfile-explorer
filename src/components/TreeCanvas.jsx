import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { hierarchy, tree as d3tree } from 'd3-hierarchy';
import { select } from 'd3-selection';
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom';
import { Plus, Minus, Maximize2, Home } from 'lucide-react';
import { fmt } from '../lib/graph.js';
import { NW, NH, ROW, COL, C, drawScene, makeTextFitter, bounds as boundsOf, exportTreePNG, exportTreeSVG } from '../lib/drawTree.js';
import { tr } from '../lib/i18n.js';

const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const parentKey = (k) => { const i = k.lastIndexOf('>'); return i < 0 ? null : k.slice(0, i); };

function TreeCanvas({ g, tree, selectedKey, highlightKeys, targetIdx, onNodeClick, command, graphId, dupMode, vulns, diff, look }, ref) {
  const wrapRef = useRef(null), canvasRef = useRef(null), statsRef = useRef(null);
  const st = useRef({
    t: zoomIdentity, list: [], byKey: new Map(), shown: new Map(), anim: null,
    w: 0, h: 0, dpr: 1, hover: null, raf: 0, zoom: null, needPlace: true, fit: makeTextFitter(), props: {},
  }).current;
  st.props = { g, selectedKey, hl: highlightKeys, targetIdx, dupMode, vulns, diff };

  // Static hierarchical layout (Reingold–Tilford via d3.tree): O(n), no physics.
  const layout = useMemo(() => {
    const root = hierarchy(tree.root, (d) => d.children);
    d3tree().nodeSize([ROW, COL]).separation((a, b) => (a.parent === b.parent ? 1 : 1.2))(root);
    const list = root.descendants().map((d) => ({ n: d.data, x: d.y, y: d.x, pk: d.parent ? d.parent.data.key : null, cx: 0, cy: 0 }));
    return { list, byKey: new Map(list.map((o) => [o.n.key, o])) };
  }, [tree]);

  const schedule = () => { if (!st.raf) st.raf = requestAnimationFrame(draw); };

  function draw() {
    st.raf = 0;
    const cv = canvasRef.current;
    if (!cv || !st.w) return;
    const t0 = performance.now();
    const ctx = cv.getContext('2d');
    const { w, h, dpr, t } = st;
    const k = t.k;

    // positions (eased between previous and new layout)
    let e = 1;
    if (st.anim) { e = Math.min(1, (t0 - st.anim.start) / st.anim.dur); e = 1 - (1 - e) ** 3; }
    const from = st.anim && e < 1 ? st.anim.from : null;
    const shown = new Map();
    for (const o of st.list) {
      if (from) { const f = from.get(o.n.key); o.cx = f.x + (o.x - f.x) * e; o.cy = f.y + (o.y - f.y) * e; }
      else { o.cx = o.x; o.cy = o.y; }
      shown.set(o.n.key, o);
    }
    st.shown = shown;
    if (e >= 1) st.anim = null;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h);
    const gap = 24 * k;
    if (gap > 9) {
      ctx.fillStyle = C.dot;
      for (let x = ((t.x % gap) + gap) % gap; x < w; x += gap) for (let y = ((t.y % gap) + gap) % gap; y < h; y += gap) ctx.fillRect(x, y, 1.5, 1.5);
    }
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * t.x, dpr * t.y);
    const view = { x0: -t.x / k - NW, x1: (w - t.x) / k + 8, y0: -t.y / k - NH, y1: (h - t.y) / k + NH, k };
    const drawn = drawScene(ctx, st.list, st.byKey, { ...st.props, hoverKey: st.hover && st.hover.n.key }, view, st.fit);
    if (statsRef.current) statsRef.current.textContent = tr(`${fmt(st.list.length)} nút · ${fmt(drawn)} trong khung · ${(performance.now() - t0).toFixed(1)} ms/khung`, `${fmt(st.list.length)} nodes · ${fmt(drawn)} in view · ${(performance.now() - t0).toFixed(1)} ms/frame`);
    if (st.anim) schedule();
  }

  // new layout → animate from previous on-screen positions (new nodes grow out of their parent)
  useEffect(() => {
    const from = new Map();
    for (const o of layout.list) {
      let prev = st.shown.get(o.n.key);
      if (!prev) { let k = o.pk; while (k && !st.shown.has(k)) k = parentKey(k); prev = k ? st.shown.get(k) : null; }
      from.set(o.n.key, prev ? { x: prev.cx, y: prev.cy } : { x: o.x, y: o.y });
    }
    st.list = layout.list; st.byKey = layout.byKey;
    st.anim = reduceMotion ? null : { start: performance.now(), dur: 280, from };
    schedule();
  }, [layout]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { schedule(); }, [selectedKey, highlightKeys, targetIdx, dupMode, vulns, diff, look]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyTransform = (t1, animate) => {
    const sel = select(canvasRef.current);
    if (!animate || reduceMotion) { sel.call(st.zoom.transform, t1); return; }
    const a = st.t, start = performance.now(), dur = 420;
    const step = () => {
      let e = Math.min(1, (performance.now() - start) / dur); e = 1 - (1 - e) ** 3;
      sel.call(st.zoom.transform, zoomIdentity.translate(a.x + (t1.x - a.x) * e, a.y + (t1.y - a.y) * e).scale(a.k + (t1.k - a.k) * e));
      if (e < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const bounds = () => boundsOf(st.list);

  // Export the whole expanded tree (not just the viewport). Positions are restored by the next frame.
  useImperativeHandle(ref, () => ({
    exportPNG: async () => { const r = await exportTreePNG(layout.list, layout.byKey, st.props); schedule(); return r; },
    exportSVG: () => { const svg = exportTreeSVG(layout.list, layout.byKey, st.props); schedule(); return svg; },
  }), [layout]); // eslint-disable-line react-hooks/exhaustive-deps
  // 'all': whole tree in view (may drop to block LOD). 'root': root at left, zoom just enough to stay readable.
  const fitView = (mode, animate) => {
    if (!st.w || !st.list.length) { st.needPlace = true; return; }
    st.needPlace = false;
    const { minY, maxY, bw, bh } = bounds();
    const k0 = Math.min((st.w - 64) / bw, (st.h - 48) / bh);
    if (mode === 'all') {
      const k = Math.max(0.05, Math.min(1.1, k0));
      applyTransform(zoomIdentity.translate((st.w - bw * k) / 2, st.h / 2 - ((minY + maxY) / 2) * k).scale(k), animate);
    } else {
      const k = Math.max(0.55, Math.min(1, k0));
      applyTransform(zoomIdentity.translate(32, st.h / 2).scale(k), animate);
    }
  };
  const place = () => fitView('root', false);

  // zoom/pan + resize (set up once)
  useEffect(() => {
    const cv = canvasRef.current;
    st.zoom = d3zoom().scaleExtent([0.05, 2.5]).on('zoom', (ev) => { st.t = ev.transform; schedule(); });
    select(cv).call(st.zoom).on('dblclick.zoom', null);
    const ro = new ResizeObserver(() => {
      if (!wrapRef.current) return; // unmounted (tab switched) before the callback ran
      const r = wrapRef.current.getBoundingClientRect();
      st.w = r.width; st.h = r.height; st.dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(r.width * st.dpr); cv.height = Math.round(r.height * st.dpr);
      cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
      if (st.needPlace) place();
      draw();
    });
    ro.observe(wrapRef.current);
    return () => { ro.disconnect(); select(cv).on('.zoom', null); cancelAnimationFrame(st.raf); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { place(); }, [graphId]); // eslint-disable-line react-hooks/exhaustive-deps

  // imperative commands from the toolbar / search
  useEffect(() => {
    if (!command || !st.w) return;
    const sel = select(canvasRef.current);
    if (command.type === 'zoomIn') st.zoom.scaleBy(sel, 1.3);
    else if (command.type === 'zoomOut') st.zoom.scaleBy(sel, 1 / 1.3);
    else if (command.type === 'root' || command.type === 'all') { st.list = layout.list; fitView(command.type, true); }
    else if (command.type === 'center') {
      const o = layout.byKey.get(command.key);
      if (!o) return;
      const k = Math.max(st.t.k, 0.85);
      applyTransform(zoomIdentity.translate(st.w / 2 - (o.x + NW / 2) * k, st.h / 2 - o.y * k).scale(k), true);
    }
  }, [command]); // eslint-disable-line react-hooks/exhaustive-deps

  const hit = (ev) => {
    const r = canvasRef.current.getBoundingClientRect();
    const [wx, wy] = st.t.invert([ev.clientX - r.left, ev.clientY - r.top]);
    for (let i = st.list.length - 1; i >= 0; i--) {
      const o = st.list[i];
      if (wx >= o.cx && wx <= o.cx + NW && Math.abs(wy - o.cy) <= NH / 2) return o;
    }
    return null;
  };
  const onMove = (ev) => {
    const o = hit(ev);
    if (o !== st.hover) { st.hover = o; canvasRef.current.style.cursor = o ? 'pointer' : 'grab'; schedule(); }
  };
  const onClick = (ev) => { const o = hit(ev); if (o) onNodeClick(o.n); };

  const run = (type) => () => {
    const sel = select(canvasRef.current);
    if (type === 'in') st.zoom.scaleBy(sel, 1.3);
    else if (type === 'out') st.zoom.scaleBy(sel, 1 / 1.3);
    else fitView(type === 'fit' ? 'all' : 'root', true);
  };
  const btn = 'grid h-9 w-9 place-items-center text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500';

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden">
      <canvas
        ref={canvasRef}
        className="block touch-none"
        style={{ cursor: 'grab' }}
        onMouseMove={onMove}
        onMouseLeave={() => { st.hover = null; schedule(); }}
        onClick={onClick}
        role="img"
        aria-label={tr('Sơ đồ cây dependencies. Kéo để di chuyển, cuộn để phóng to, click vào gói để mở.', 'Dependency tree. Drag to pan, scroll to zoom, click a package to expand it.')}
      />
      <div className="pointer-events-none absolute left-3 top-3 rounded-md border border-neutral-800 bg-neutral-950/85 px-2.5 py-1 font-mono text-[12px] text-neutral-500 backdrop-blur">
        <span ref={statsRef} />
      </div>
      <div className="pointer-events-none absolute bottom-3 left-3 hidden max-w-[calc(100%-200px)] flex-wrap gap-x-4 gap-y-1 rounded-md border border-neutral-800 bg-neutral-950/85 px-3 py-2 text-[12px] text-neutral-400 backdrop-blur sm:flex">
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-blue-400" />dependency</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-violet-400" />devDependency</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-red-400" />{tr('vòng lặp', 'cycle')}</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-4 rounded-sm border border-dashed border-neutral-500" />{tr('đã mở ở nhánh khác', 'expanded elsewhere')}</span>
        <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 rounded bg-green-500" />{tr('đường tới gói tìm kiếm', 'path to searched package')}</span>
        {dupMode && <span className="flex items-center gap-1.5"><i className="h-2.5 w-4 rounded-sm border-2 border-amber-500" />{tr('nhiều phiên bản', 'multiple versions')}</span>}
        {diff && <>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-4 rounded-sm border-2 border-green-500" />{tr('gói mới', 'new')}</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-4 rounded-sm border-2 border-sky-400" />{tr('đổi phiên bản', 'updated')}</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-4 rounded-sm border-2 border-rose-400" />{tr('lên major', 'major bump')}</span>
          <span className="flex items-center gap-1.5"><span className="rounded-full bg-green-500/15 px-1 text-[11px] text-green-400">±</span>{tr('có thay đổi bên trong', 'changes inside')}</span>
        </>}
        {vulns && vulns.size > 0 && <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-full bg-red-500" />{tr('có lỗ hổng (OSV)', 'vulnerable (OSV)')}</span>}
      </div>
      <div className="absolute bottom-3 right-3 flex overflow-hidden rounded-md border border-neutral-800 bg-neutral-950/90 backdrop-blur">
        <button className={btn} onClick={run('in')} aria-label={tr('Phóng to', 'Zoom in')} title={tr('Phóng to', 'Zoom in')}><Plus size={16} /></button>
        <button className={btn} onClick={run('out')} aria-label={tr('Thu nhỏ', 'Zoom out')} title={tr('Thu nhỏ', 'Zoom out')}><Minus size={16} /></button>
        <button className={btn} onClick={run('fit')} aria-label={tr('Vừa khung', 'Fit to view')} title={tr('Vừa khung', 'Fit to view')}><Maximize2 size={15} /></button>
        <button className={btn} onClick={run('root')} aria-label={tr('Về root', 'Back to root')} title={tr('Về root', 'Back to root')}><Home size={15} /></button>
      </div>
    </div>
  );
}

export default forwardRef(TreeCanvas);
