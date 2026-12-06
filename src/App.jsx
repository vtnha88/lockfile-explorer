import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { List as ListIcon, GitCompare, Sun, Moon, Languages, GitBranch, Network, LayoutGrid, Upload, ChevronsDownUp, EyeOff, Eye, AlertTriangle, X, Loader2, Copy as CopyIcon, ShieldAlert, Download } from 'lucide-react';
import DuplicatesPanel from './components/DuplicatesPanel.jsx';
import { scanPackages, scanned, idsFor, OsvBlockedError } from './lib/osv.js';
import { saveFile, initDownloads, PAGE_HTML, svgElementToString, svgStringToPng } from './lib/download.js';
import { useLockfileWorker } from './hooks/useLockfileWorker.js';
import { bfsFromRoot, buildVisibleTree, expandToDepth, pathTo, keysOfPath, fmt, label, ROOT_KEY, NODE_BUDGET } from './lib/graph.js';
import DropZone from './components/DropZone.jsx';
import TreeCanvas from './components/TreeCanvas.jsx';
import TreemapView from './components/TreemapView.jsx';
import Inspector from './components/Inspector.jsx';
import SearchBox from './components/SearchBox.jsx';
import { tr, getLang, setLang, warningText } from './lib/i18n.js';
import { getTheme, setTheme } from './lib/theme.js';
import { loadFromRegistry, loadFromDisk } from './lib/pkgdata.js';
import { getRegistry, RegistryBlockedError, OfflineError } from './lib/size.js';
import DiffPanel from './components/DiffPanel.jsx';
import { diffGraphs } from './lib/diff.js';
import { changedBelow } from './lib/graph.js';
import { packageRows, toCSV, toJSON } from './lib/report.js';
import { readHash, writeHash, findPackage } from './lib/share.js';
import ListView from './components/ListView.jsx';

export default function App() {
  const runWorker = useLockfileWorker();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [lang, setLangState] = useState(getLang);
  const [theme, setThemeState] = useState(getTheme);
  const switchLang = () => { const l = lang === 'vi' ? 'en' : 'vi'; setLang(l); setLangState(l); };
  const switchTheme = () => { const t = theme === 'dark' ? 'light' : 'dark'; setTheme(t); setThemeState(t); };
  const [g, setG] = useState(null);
  const [graphId, setGraphId] = useState(0);
  const [hideDev, setHideDev] = useState(false);
  const [depth, setDepth] = useState(1);
  const [expanded, setExpanded] = useState(() => new Set([ROOT_KEY]));
  const [sel, setSel] = useState(null);           // { idx, key|null }
  const [search, setSearch] = useState(null);     // { idx, keys:Set }
  const [focusOnly, setFocusOnly] = useState(false);
  const [tab, setTab] = useState('graph');
  const [tmFocus, setTmFocus] = useState(0);
  const [command, setCommand] = useState(null);
  const [notice, setNotice] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [dupMode, setDupMode] = useState(false);
  const [scanOn, setScanOn] = useState(false);
  const [scan, setScan] = useState({ status: 'idle' }); // idle | scanning | done | blocked | error
  const [vulnTick, setVulnTick] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [metric, setMetric] = useState('count');           // treemap weight: count | bytes
  const [pkgData, setPkgData] = useState(null);             // see lib/pkgdata.js
  const [dataState, setDataState] = useState({ status: 'idle' });
  const dirRef = useRef(null);
  const cmpRef = useRef(null);
  const [cmp, setCmp] = useState(null);                     // { oldName, diff } – lockfile comparison
  const dataRun = useRef(0);
  const treeRef = useRef(null);
  const fileRef = useRef(null);
  const selRef = useRef(sel); selRef.current = sel;

  const load = useCallback(async (req) => {
    setBusy(true); setError(''); setProgress('');
    try {
      const r = await runWorker({ ...req, lang: getLang() }, setProgress);
      setG(r); setGraphId((x) => x + 1);
      setHideDev(false); setMetric('count'); setDepth(1); setExpanded(new Set([ROOT_KEY]));
      setSel(null); setSearch(null); setFocusOnly(false); setTmFocus(0); setTab('graph'); setNotice(''); setScan({ status: 'idle' });
      dataRun.current++; setPkgData(null); setDataState({ status: 'idle' }); setCmp(null);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }, [runWorker]);
  const loadFiles = (files) => load({ type: 'files', files });
  const loadSample = () => load({ type: 'sample' });

  const bfs = useMemo(() => (g ? bfsFromRoot(g, hideDev) : null), [g, hideDev]);
  const tree = useMemo(
    () => (g ? buildVisibleTree(g, expanded, { hideDev, onlyKeys: focusOnly && search ? search.keys : null }) : null),
    [g, expanded, hideDev, focusOnly, search],
  );

  /** Trace a package back to root: expand along the shortest path, highlight it, center it. */
  const reveal = useCallback((idx) => {
    if (!g) return;
    const p = pathTo(bfs, idx);
    if (!p) {
      setSel({ idx, key: null }); setSearch(null);
      setNotice(tr(`${g.name[idx]} chỉ được dùng bởi devDependencies — bật lại "dev" để thấy nó trên sơ đồ.`, `${g.name[idx]} is only used by devDependencies — turn "dev" back on to see it on the tree.`));
      return;
    }
    const keys = keysOfPath(p);
    const key = keys[keys.length - 1];
    setExpanded((prev) => { const s = new Set(prev); keys.slice(0, -1).forEach((k) => s.add(k)); return s; });
    setSearch(idx === 0 ? null : { idx, keys: new Set(keys) });
    setSel({ idx, key });
    setTab('graph');
    setNotice('');
    setCommand({ type: 'center', key, n: performance.now() });
  }, [g, bfs]);

  const clearSearch = useCallback(() => { setSearch(null); setFocusOnly(false); }, []);

  const onNodeClick = useCallback((n) => {
    const wasSelected = selRef.current?.key === n.key;
    setSel({ idx: n.idx, key: n.key });
    if (n.cycle || n.total === 0 || n.key === ROOT_KEY) return;
    setExpanded((prev) => {
      const s = new Set(prev);
      if (!n.expanded) s.add(n.key);
      else if (wasSelected) { s.delete(n.key); const pre = n.key + '>'; for (const k of prev) if (k.startsWith(pre)) s.delete(k); }
      else return prev;
      return s;
    });
  }, []);

  const applyDepth = (d) => {
    setDepth(d);
    const { set, capped } = expandToDepth(g, d, hideDev);
    if (search) [...search.keys].slice(0, -1).forEach((k) => set.add(k));
    setExpanded(set);
    setNotice(capped ? tr(`Độ sâu ${d} vượt ngưỡng 8.000 nút nên đã dừng sớm — click từng gói để mở tiếp.`, `Depth ${d} exceeds the 8,000-node limit so expansion stopped early — click packages to open more.`) : '');
    setCommand({ type: 'root', n: performance.now() });
  };
  const collapseAll = () => {
    setExpanded(new Set([ROOT_KEY])); setDepth(1); clearSearch(); setNotice('');
    setCommand({ type: 'root', n: performance.now() });
  };
  const toggleDev = () => {
    const v = !hideDev;
    setHideDev(v);
    if (v && search && g.dev[search.idx]) clearSearch();
  };

  useEffect(() => { initDownloads(); }, []);

  // Shareable link: restore the view from the hash once per loaded lockfile, then keep the hash in sync.
  const restored = useRef(0);
  useEffect(() => {
    if (!g || !bfs || restored.current === graphId) return;
    const h = readHash();
    if (h.hideDev && g.meta.hasDevInfo && !hideDev) { setHideDev(true); return; } // bfs changes → effect runs again
    restored.current = graphId;
    if (h.metric) setMetric(h.metric);
    const i = findPackage(g, bfs, h.pkg);
    if (i > 0) reveal(i);
    else if (h.pkg) setNotice(tr(`Link chia sẻ trỏ tới ${h.pkg} nhưng lockfile này không có gói đó.`, `The shared link points to ${h.pkg}, which is not in this lockfile.`));
    if (h.tab) setTab(h.tab);
  }, [g, bfs, graphId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!g || restored.current !== graphId) return;
    writeHash({ pkg: sel && sel.idx > 0 ? label(g, sel.idx) : null, tab, hideDev, metric });
  }, [g, sel, tab, hideDev, metric, graphId]);

  // OSV scan of the packages currently on screen (new ones are scanned as branches open)
  const scanBlocked = scan.status === 'blocked';
  useEffect(() => {
    if (!scanOn || !g || !tree || scanBlocked) return;
    let live = true;
    const t = setTimeout(async () => {
      const seen = new Set(), need = [];
      for (const n of tree.nodes) {
        const i = n.idx;
        if (i === 0 || seen.has(i)) continue;
        seen.add(i);
        const key = label(g, i);
        if (!scanned(key)) need.push({ key, name: g.name[i], version: g.version[i] });
      }
      if (!need.length) { setScan((x) => (x.status === 'scanning' ? x : { status: 'done' })); return; }
      setScan({ status: 'scanning', done: 0, total: need.length });
      try {
        await scanPackages(need, (done, total) => live && setScan({ status: 'scanning', done, total }));
        setScan({ status: 'done' });
      } catch (e) {
        setScan({ status: e instanceof OsvBlockedError ? 'blocked' : 'error', msg: e.message });
      }
      setVulnTick((x) => x + 1);
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [scanOn, g, tree, scanBlocked]);

  const vulns = useMemo(() => {
    const m = new Map();
    if (!g || !scanOn) return m;
    for (let i = 1; i < g.name.length; i++) { const ids = idsFor(label(g, i)); if (ids && ids.length) m.set(i, { ids }); }
    return m;
  }, [g, scanOn, vulnTick]);
  const dataError = (e) => (e instanceof OfflineError ? tr('Đang offline — không tải được từ registry.', 'Offline — cannot fetch from the registry.')
    : e instanceof RegistryBlockedError ? tr(`Không kết nối được ${getRegistry().replace(/^https?:\/\//, '')}. Trong khung artifact kết nối ra ngoài bị chặn — hãy dùng bản standalone, hoặc chọn thư mục node_modules.`, `Could not reach ${getRegistry().replace(/^https?:\/\//, '')}. Outbound requests are blocked inside the artifact frame — use the standalone file, or pick a node_modules folder.`)
    : e && e.message === 'no-node-modules' ? tr('Thư mục này không có node_modules. Hãy chọn thư mục node_modules hoặc thư mục dự án chứa nó.', 'No node_modules found in that folder. Pick node_modules itself or the project folder containing it.')
    : (e && e.message) || String(e));
  const loadRegistryData = async () => {
    const id = ++dataRun.current, live = () => dataRun.current === id;
    setDataState({ status: 'loading', phase: 'fetch', done: 0, total: g.meta.packages });
    try {
      const d = await loadFromRegistry(g, (done, total) => live() && setDataState({ status: 'loading', phase: 'fetch', done, total }), live);
      if (live()) { setPkgData(d); setDataState({ status: 'idle' }); }
    } catch (e) { if (live()) setDataState({ status: 'error', msg: dataError(e) }); }
  };
  const loadFolderData = async (fileList) => {
    const id = ++dataRun.current, live = () => dataRun.current === id;
    const files = Array.from(fileList, (f) => ({ path: f.webkitRelativePath || f.name, size: f.size, text: () => f.text() }));
    setDataState({ status: 'loading', phase: 'scan', done: 0, total: files.length });
    try {
      const d = await loadFromDisk(g, files, (done, total, phase) => live() && setDataState({ status: 'loading', phase, done, total }));
      if (live()) { setPkgData(d); setDataState({ status: 'idle' }); }
    } catch (e) { if (live()) setDataState({ status: 'error', msg: dataError(e) }); }
  };
  const compareWith = async (files) => {
    setBusy(true); setError(''); setProgress('');
    try {
      const oldG = await runWorker({ type: 'files', files, lang: getLang() }, setProgress);
      const diff = diffGraphs(oldG, g);
      diff.below = changedBelow(g, diff.marks);
      setCmp({ oldName: oldG.meta.file, diff }); setDupMode(false); setTab('graph');
    } catch (e) {
      setError(e.message || String(e));
    } finally { setBusy(false); }
  };
  const toggleScan = () => { setScanOn(!scanOn); setScan({ status: 'idle' }); };
  const saveStandalone = async () => {
    try { await saveFile('lockfile-explorer.html', new Blob([PAGE_HTML], { type: 'text/html' })); }
    catch (e) { setError(e.message); }
  };

  const exportReport = async (kind) => {
    const base = (g.name[0] || 'deps').replace(/[^\w.-]+/g, '-') + '-dependencies';
    const extras = { pkgData, vulns: scanOn ? vulns : null, cmp };
    try {
      if (kind === 'csv') await saveFile(base + '.csv', new Blob(['\ufeff' + toCSV(packageRows(g, bfs, extras))], { type: 'text/csv' }));
      else await saveFile(base + '.json', new Blob([toJSON(g, bfs, extras)], { type: 'application/json' }));
    } catch (e) { setError(e.message || String(e)); }
  };
  const doExport = async (kind) => {
    if (tab === 'list') { setNotice(tr('Tab Danh sách không có hình để xuất — dùng Báo cáo CSV/JSON.', 'The List tab has no picture to export — use the CSV/JSON report.')); return; }
    const base = (g.name[0] || 'deps').replace(/[^\w.-]+/g, '-') + (tab === 'graph' ? '-dependency-tree' : '-treemap');
    setExporting(true);
    try {
      if (tab === 'graph') {
        if (kind === 'svg') await saveFile(base + '.svg', new Blob([treeRef.current.exportSVG()], { type: 'image/svg+xml' }));
        else {
          const { blob, scale } = await treeRef.current.exportPNG();
          if (scale < 1) setNotice(tr(`Cây đang mở quá lớn nên PNG chỉ xuất ở ${Math.round(scale * 100)}% — dùng SVG để giữ nét.`, `The open tree is too large, so the PNG was exported at ${Math.round(scale * 100)}% — use SVG for full sharpness.`));
          await saveFile(base + '.png', blob);
        }
      } else {
        const el = document.getElementById('treemap-svg');
        if (!el) throw new Error(tr('Chưa có treemap để xuất — hãy chọn nguồn dung lượng trước.', 'No treemap to export yet — pick a size source first.'));
        const str = svgElementToString(el);
        if (kind === 'svg') await saveFile(base + '.svg', new Blob([str], { type: 'image/svg+xml' }));
        else await saveFile(base + '.png', await svgStringToPng(str, el.width.baseVal.value, el.height.baseVal.value, 2));
      }
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && document.activeElement?.tagName !== 'INPUT') setSel(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const m = g?.meta;
  const ready = !!g;

  return (
    <div className="flex h-full flex-col bg-neutral-950 text-neutral-200"
      onDragOver={(e) => { if (ready && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragOver(true); } }}>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-neutral-800 px-4">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-neutral-50 text-neutral-950"><GitBranch size={16} strokeWidth={2.4} /></span>
          <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight text-neutral-50">Lockfile Explorer</span>
        </div>
        {ready && (
          <span className="hidden min-w-0 items-center gap-2 text-[13px] text-neutral-500 xl:flex">
            <span className="text-neutral-700">/</span>
            <span className="truncate text-neutral-300">{m.file}</span>
            <span className="whitespace-nowrap rounded-full border border-neutral-800 px-2 py-0.5 text-[12px]">{m.format}</span>
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {ready && (
            <div className="flex rounded-md border border-neutral-800 p-0.5" role="tablist">
              {[['graph', tr('Sơ đồ cây', 'Tree'), Network], ['treemap', tr('Phân bổ', 'Breakdown'), LayoutGrid], ['list', tr('Danh sách', 'List'), ListIcon]].map(([id, text, Icon]) => (
                <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                  className={`flex h-8 items-center gap-1.5 rounded px-3 text-[13px] ${tab === id ? 'bg-neutral-800 text-neutral-50' : 'text-neutral-400 hover:text-neutral-100'}`}>
                  <Icon size={14} /><span className="hidden whitespace-nowrap lg:inline">{text}</span>
                </button>
              ))}
            </div>
          )}
          {ready && (
            <div className="flex items-center overflow-hidden rounded-md border border-neutral-800 text-[13px]" role="group" aria-label={tr('Export sơ đồ', 'Export diagram')}>
              <span className="flex h-9 items-center gap-1.5 border-r border-neutral-800 px-2.5 text-neutral-400">
                {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}<span className="hidden md:inline">Export</span>
              </span>
              <button disabled={exporting} onClick={() => doExport('svg')} className="h-9 px-2.5 text-neutral-300 hover:bg-neutral-800 hover:text-neutral-50 disabled:opacity-50">SVG</button>
              <button disabled={exporting} onClick={() => doExport('png')} className="h-9 border-l border-neutral-800 px-2.5 text-neutral-300 hover:bg-neutral-800 hover:text-neutral-50 disabled:opacity-50">PNG</button>
              <span className="hidden h-9 border-l border-neutral-800 px-2.5 leading-9 text-neutral-500 2xl:inline-block">{tr('Báo cáo', 'Report')}</span>
              <button onClick={() => exportReport('csv')} title={tr('Mỗi gói một dòng — mở bằng Excel/Sheets', 'One row per package — opens in Excel/Sheets')} className="h-9 px-2.5 text-neutral-300 hover:bg-neutral-800 hover:text-neutral-50">CSV</button>
              <button onClick={() => exportReport('json')} title={tr('Tổng quan, gói trùng + gợi ý, so sánh và danh sách gói', 'Summary, duplicates + suggestions, comparison and package list')} className="h-9 border-l border-neutral-800 px-2.5 text-neutral-300 hover:bg-neutral-800 hover:text-neutral-50">JSON</button>
            </div>
          )}
          {ready && (
            <button onClick={() => fileRef.current.click()} title={tr('Mở file khác', 'Open another file')} aria-label={tr('Mở file khác', 'Open another file')} className="flex h-9 items-center gap-1.5 rounded-md border border-neutral-800 px-3 text-[13px] text-neutral-300 hover:border-neutral-600 hover:text-neutral-50">
              <Upload size={14} /><span className="hidden whitespace-nowrap 2xl:inline">{tr('Mở file khác', 'Open another file')}</span>
            </button>
          )}
          <button onClick={switchLang} title={tr('Chuyển sang tiếng Anh', 'Switch to Vietnamese')} aria-label={tr('Ngôn ngữ', 'Language')}
            className="flex h-9 items-center gap-1.5 rounded-md border border-neutral-800 px-2.5 text-[13px] text-neutral-300 hover:border-neutral-600 hover:text-neutral-50">
            <Languages size={14} /><span className="font-mono text-[12px] uppercase">{lang}</span>
          </button>
          <button onClick={switchTheme} title={theme === 'dark' ? tr('Giao diện sáng', 'Light theme') : tr('Giao diện tối', 'Dark theme')}
            aria-label={theme === 'dark' ? tr('Giao diện sáng', 'Light theme') : tr('Giao diện tối', 'Dark theme')}
            className="grid h-9 w-9 place-items-center rounded-md border border-neutral-800 text-neutral-300 hover:border-neutral-600 hover:text-neutral-50">
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <input ref={dirRef} type="file" webkitdirectory="" directory="" multiple className="hidden"
            onChange={(e) => { if (e.target.files.length) loadFolderData(e.target.files); e.target.value = ''; }} />
          <input ref={fileRef} type="file" multiple accept=".json,.lock,.yaml,.yml" className="hidden"
            onChange={(e) => { if (e.target.files.length) loadFiles([...e.target.files]); e.target.value = ''; }} />
        </div>
      </header>

      {!ready ? (
        <main className="flex min-h-0 flex-1 overflow-y-auto">
          <DropZone onFiles={loadFiles} onSample={loadSample} busy={busy} progress={progress} error={error} />
        </main>
      ) : (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-neutral-800 px-4 py-2.5">
            <SearchBox key={graphId} g={g} bfs={bfs} onPick={reveal} onClear={clearSearch} />
            {search && (
              <div className="flex min-w-0 items-center gap-1 rounded-md border border-green-500/30 bg-green-500/5 py-0.5 pl-2.5 pr-0.5 text-[13px]">
                <span className="truncate text-green-200">{label(g, search.idx)} · {tr('độ sâu', 'depth')} {search.keys.size - 1}</span>
                <button onClick={() => setFocusOnly(!focusOnly)} title={focusOnly ? tr('Hiện lại các nhánh khác', 'Show the other branches again') : tr('Chỉ giữ đường đi, ẩn nhánh khác', 'Keep only the path, hide other branches')}
                  className="ml-1 flex h-7 items-center gap-1 rounded px-2 text-green-300 hover:bg-green-500/10">
                  {focusOnly ? <Eye size={14} /> : <EyeOff size={14} />}<span className="whitespace-nowrap">{focusOnly ? tr('Hiện nhánh khác', 'Show other branches') : tr('Ẩn nhánh khác', 'Hide other branches')}</span>
                </button>
                <button onClick={clearSearch} className="grid h-7 w-7 place-items-center rounded text-green-300 hover:bg-green-500/10" aria-label={tr('Bỏ highlight', 'Clear highlight')}><X size={14} /></button>
              </div>
            )}
            <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2">
              <button role="switch" aria-checked={!hideDev} onClick={toggleDev} disabled={!m.hasDevInfo}
                title={m.hasDevInfo ? '' : tr('Lockfile này không có thông tin dev', 'This lockfile has no dev information')}
                className="flex h-9 items-center gap-2 text-[13px] text-neutral-300 disabled:opacity-40">
                <span className={`relative h-5 w-9 rounded-full transition-colors ${!hideDev ? 'bg-violet-500' : 'bg-neutral-700'}`}>
                  <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${!hideDev ? 'left-[18px]' : 'left-0.5'}`} />
                </span>
                devDependencies
              </button>
              <label htmlFor="depth" className="flex h-9 items-center gap-2 text-[13px] text-neutral-300">
                {tr('Mở tới độ sâu', 'Expand to depth')}
                <input id="depth" type="range" min={1} max={5} step={1} value={depth} onChange={(e) => applyDepth(+e.target.value)}
                  className="w-24 accent-blue-500" />
                <span className="w-4 text-center font-mono tabular-nums text-neutral-50">{depth}</span>
              </label>
              <button onClick={() => (cmp ? setCmp(null) : cmpRef.current.click())} aria-pressed={!!cmp}
                title={tr('Chọn lockfile cũ (có thể kèm package.json) để so với file đang mở', 'Pick the older lockfile (optionally with package.json) to compare with the open one')}
                className={`flex h-9 items-center gap-1.5 rounded-md border px-3 text-[13px] ${cmp ? 'border-sky-500/60 bg-sky-500/10 text-sky-300' : 'border-neutral-800 text-neutral-300 hover:border-neutral-600 hover:text-neutral-50'}`}>
                <GitCompare size={14} />{tr('So sánh', 'Compare')}
                {cmp && <span className="rounded-full bg-sky-500/20 px-1.5 text-[12px]">{cmp.diff.summary.added + cmp.diff.summary.removed + cmp.diff.summary.changed}</span>}
              </button>
              <input ref={cmpRef} id="compare-input" type="file" multiple accept=".json,.lock,.yaml,.yml" className="hidden"
                onChange={(e) => { if (e.target.files.length) compareWith([...e.target.files]); e.target.value = ''; }} />
              <button onClick={() => { setDupMode(!dupMode); setCmp(null); }} aria-pressed={dupMode}
                className={`flex h-9 items-center gap-1.5 rounded-md border px-3 text-[13px] ${dupMode ? 'border-amber-500/60 bg-amber-500/10 text-amber-200' : 'border-neutral-800 text-neutral-300 hover:border-neutral-600 hover:text-neutral-50'}`}>
                <CopyIcon size={14} />{tr('Tìm gói trùng', 'Find Duplicates')}
                <span className={`rounded-full px-1.5 text-[12px] ${m.dupNames ? 'bg-amber-500/20 text-amber-300' : 'bg-neutral-800 text-neutral-400'}`}>{m.dupNames}</span>
              </button>
              <button onClick={toggleScan} aria-pressed={scanOn}
                title={tr('Gửi tên + version các gói đang hiển thị tới api.osv.dev để tra lỗ hổng đã công bố', 'Sends the name + version of packages on screen to api.osv.dev to look up published vulnerabilities')}
                className={`flex h-9 items-center gap-1.5 rounded-md border px-3 text-[13px] ${scanOn ? 'border-red-500/60 bg-red-500/10 text-red-200' : 'border-neutral-800 text-neutral-300 hover:border-neutral-600 hover:text-neutral-50'}`}>
                {scan.status === 'scanning' ? <Loader2 size={14} className="animate-spin" /> : <ShieldAlert size={14} />}
                {tr('Quét lỗ hổng (OSV)', 'Scan vulnerabilities (OSV)')}
                {scanOn && scan.status === 'scanning' && <span className="font-mono text-[12px] tabular-nums">{scan.done}/{scan.total}</span>}
                {scanOn && scan.status !== 'scanning' && scan.status !== 'blocked' && <span className="rounded-full bg-red-500/20 px-1.5 text-[12px] text-red-300">{vulns.size}</span>}
              </button>
              <button onClick={collapseAll} className="flex h-9 items-center gap-1.5 rounded-md border border-neutral-800 px-3 text-[13px] text-neutral-300 hover:border-neutral-600 hover:text-neutral-50">
                <ChevronsDownUp size={14} />{tr('Thu gọn tất cả', 'Collapse All')}
              </button>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1">
            <main className="relative min-w-0 flex-1">
              {tab === 'graph'
                ? <TreeCanvas look={theme + lang} ref={treeRef} diff={cmp ? cmp.diff : null} dupMode={dupMode} vulns={vulns} g={g} tree={tree} graphId={graphId} selectedKey={sel?.key} highlightKeys={search?.keys || null}
                    targetIdx={search?.idx ?? null} onNodeClick={onNodeClick} command={command} />
                : tab === 'list'
                ? <ListView g={g} bfs={bfs} pkgData={pkgData} vulns={scanOn ? vulns : null} selectedIdx={sel?.idx} onSelect={(idx) => setSel({ idx, key: null })} />
                : <TreemapView g={g} bfs={bfs} focus={tmFocus} setFocus={setTmFocus} selectedIdx={sel?.idx}
                    metric={metric} setMetric={setMetric} data={pkgData} dataState={dataState}
                    onLoadRegistry={loadRegistryData} onPickFolder={() => dirRef.current.click()}
                    onClearData={() => { dataRun.current++; setPkgData(null); setDataState({ status: 'idle' }); }}
                    onSelect={(idx) => setSel({ idx, key: null })} />}
              {cmp && tab === 'graph' && (
                <DiffPanel diff={cmp.diff} oldName={cmp.oldName} onReveal={reveal} onClose={() => setCmp(null)} />
              )}
              {dupMode && tab === 'graph' && (
                <DuplicatesPanel g={g} bfs={bfs} onReveal={reveal} onClose={() => setDupMode(false)} vulnKeys={vulns} />
              )}
              {scanOn && (scan.status === 'blocked' || scan.status === 'error') && (
                <div className="absolute bottom-16 left-1/2 z-20 w-[min(560px,calc(100%-24px))] -translate-x-1/2 rounded-md border border-red-500/30 bg-neutral-950/95 px-3 py-2.5 text-[13px] text-neutral-200 shadow-xl" role="alert">
                  <p className="flex items-start gap-2"><ShieldAlert size={15} className="mt-0.5 shrink-0 text-red-400" />
                    {scan.status === 'blocked'
                      ? <span>{tr('Không kết nối được tới api.osv.dev. Bên trong khung artifact của Claude, trình duyệt chặn mọi kết nối ra ngoài, nên hãy tải bản HTML độc lập và mở nó trực tiếp trên máy để quét.', 'Could not reach api.osv.dev. Inside Claude’s artifact frame the browser blocks all outbound requests, so download the standalone HTML and open it directly on your machine to scan.')}</span>
                      : <span>{tr('OSV.dev báo lỗi', 'OSV.dev error')}: {scan.msg}. {tr('Thử lại sau ít phút.', 'Try again in a few minutes.')}</span>}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2 pl-6">
                    {scan.status === 'blocked' && <button onClick={saveStandalone} className="flex h-8 items-center gap-1.5 rounded bg-neutral-100 px-3 text-[13px] font-medium text-neutral-950 hover:bg-neutral-200"><Download size={14} />{tr('Tải bản standalone (.html)', 'Download standalone (.html)')}</button>}
                    <button onClick={() => setScan({ status: 'idle' })} className="h-8 rounded border border-neutral-700 px-3 text-neutral-300 hover:border-neutral-500">{tr('Thử lại', 'Retry')}</button>
                    <button onClick={toggleScan} className="h-8 rounded px-3 text-neutral-400 hover:text-neutral-100">{tr('Tắt quét', 'Stop scanning')}</button>
                  </div>
                </div>
              )}
              {(notice || tree.truncated || error) && (
                <div className="absolute left-1/2 top-3 z-20 flex w-[min(560px,calc(100%-24px))] -translate-x-1/2 items-start gap-2 rounded-md border border-amber-500/30 bg-neutral-950/95 px-3 py-2 text-[13px] text-amber-100 shadow-xl" role="status">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
                  <span className="flex-1">{error || notice || tr(`Đã chạm giới hạn ${fmt(NODE_BUDGET)} nút hiển thị — một số nhánh không được mở. Thu gọn bớt để mở tiếp.`, `Hit the ${fmt(NODE_BUDGET)} visible-node limit — some branches were not opened. Collapse some to open more.`)}</span>
                  <button onClick={() => { setNotice(''); setError(''); }} className="text-neutral-400 hover:text-neutral-100" aria-label={tr('Đóng thông báo', 'Dismiss')}><X size={14} /></button>
                </div>
              )}
              {busy && (
                <div className="absolute inset-0 z-30 grid place-items-center bg-black/60">
                  <span className="flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-950 px-4 py-2 text-[14px]"><Loader2 size={16} className="animate-spin text-blue-400" />{progress || tr('Đang xử lý…', 'Processing…')}</span>
                </div>
              )}
            </main>
            <Inspector pkgData={pkgData} scanOn={scanOn} vulnIds={sel ? idsFor(label(g, sel.idx)) : undefined} g={g} sel={sel} bfs={bfs} hideDev={hideDev} onClose={() => setSel(null)} onReveal={reveal} />
          </div>

          <footer className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-neutral-800 px-4 py-1.5 text-[12px] text-neutral-500">
            <span><b className="font-medium text-neutral-300">{fmt(m.packages)}</b> {tr('gói', 'packages')}</span>
            <span><b className="font-medium text-neutral-300">{fmt(m.edges)}</b> {tr('liên kết', 'edges')}</span>
            <span>{tr('trực tiếp', 'direct')} <b className="font-medium text-neutral-300">{m.directProd}</b> + <b className="font-medium text-violet-300">{m.directDev}</b> dev</span>
            <span><b className="font-medium text-neutral-300">{fmt(m.devCount)}</b> {tr('gói chỉ dùng cho dev', 'dev-only packages')}</span>
            <span className={m.cycles ? 'text-red-300' : ''}>{m.cycles} {tr('vòng lặp phụ thuộc', 'dependency cycles')}</span>
            <span className={m.dupNames ? 'text-amber-300/90' : ''}>{m.dupNames} {tr('thư viện trùng phiên bản', 'duplicated libraries')}</span>
            {scanOn && scan.status !== 'blocked' && <span className={vulns.size ? 'text-red-300' : ''}>{vulns.size} {tr('gói có lỗ hổng (OSV)', 'vulnerable packages (OSV)')}</span>}
            <span>parse {m.parseMs.toFixed(0)} ms (Web Worker)</span>
            {m.warnings.length > 0 && <span className="text-amber-300/80" title={m.warnings.map(warningText).join('\n')}>⚠ {warningText(m.warnings[0])}</span>}
            <span className="ml-auto hidden lg:inline">{tr('Click: chọn & mở nhánh · click lần nữa: thu gọn · kéo/cuộn: di chuyển/phóng to', 'Click: select & expand · click again: collapse · drag/scroll: pan/zoom')}</span>
          </footer>
        </>
      )}

      {dragOver && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm"
          onDragOver={(e) => e.preventDefault()} onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); if (e.dataTransfer.files.length) loadFiles([...e.dataTransfer.files]); }}>
          <div className="pointer-events-none rounded-xl border border-dashed border-blue-500 px-10 py-8 text-center">
            <Upload className="mx-auto text-blue-400" />
            <p className="mt-2 text-[16px] text-neutral-100">{tr('Thả lockfile để thay dữ liệu hiện tại', 'Drop a lockfile to replace the current data')}</p>
          </div>
        </div>
      )}
    </div>
  );
}
