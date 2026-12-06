// Root component: owns the loaded graph and wires feature hooks to the screens.
// Feature state lives in hooks/ (one per feature); this file only composes them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { tr, getLang } from './shared/i18n.js';
import { fmt } from './shared/format.js';
import { NODE_BUDGET } from './core/graph.js';
import { saveFile, initDownloads, PAGE_HTML } from './services/download.js';
import { useLockfileWorker } from './hooks/useLockfileWorker.js';
import { usePreferences } from './hooks/usePreferences.js';
import { useTreeExplorer } from './hooks/useTreeExplorer.js';
import { useOsvScan } from './hooks/useOsvScan.js';
import { usePackageData } from './hooks/usePackageData.js';
import { useComparison } from './hooks/useComparison.js';
import { useShareLink } from './hooks/useShareLink.js';
import { useExporter } from './hooks/useExporter.js';
import AppHeader from './components/layout/AppHeader.jsx';
import Toolbar from './components/layout/Toolbar.jsx';
import StatusBar from './components/layout/StatusBar.jsx';
import { NoticeBanner, BusyOverlay, DropOverlay, ScanAlert } from './components/layout/Overlays.jsx';
import DropZone from './components/start/DropZone.jsx';
import TreeCanvas from './components/tree/TreeCanvas.jsx';
import TreemapView from './components/treemap/TreemapView.jsx';
import ListView from './components/list/ListView.jsx';
import Inspector from './components/inspector/Inspector.jsx';
import DuplicatesPanel from './components/panels/DuplicatesPanel.jsx';
import DiffPanel from './components/panels/DiffPanel.jsx';

const LOCKFILE_ACCEPT = '.json,.lock,.yaml,.yml';

/** Hidden <input type=file> opened from a button; calls onFiles with the picked FileList. */
const HiddenFileInput = ({ inputRef, onFiles, ...props }) => (
  <input ref={inputRef} type="file" multiple className="hidden" {...props}
    onChange={(e) => { if (e.target.files.length) onFiles(e.target.files); e.target.value = ''; }} />
);

export default function App() {
  const runWorker = useLockfileWorker();
  const prefs = usePreferences();

  // ---- loaded graph + app-level UI state
  const [g, setG] = useState(null);
  const [graphId, setGraphId] = useState(0); // bumps on every load; keys per-graph state
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState('graph');    // 'graph' | 'treemap' | 'list'
  const [panel, setPanel] = useState(null);   // floating panel over the tree: 'dup' | 'compare' | null
  const [tmFocus, setTmFocus] = useState(0);  // treemap drill-down root
  const [metric, setMetric] = useState('count'); // treemap weight: 'count' | 'bytes'
  const [dragOver, setDragOver] = useState(false);
  const treeRef = useRef(null), fileRef = useRef(null), dirRef = useRef(null), cmpRef = useRef(null);

  // ---- features
  const showTree = useCallback(() => setTab('graph'), []);
  const explorer = useTreeExplorer(g, { notify: setNotice, showTree });
  const osv = useOsvScan(g, explorer.tree);
  const sizes = usePackageData(g);
  const comparison = useComparison(g, runWorker);
  const exporter = useExporter({
    g, bfs: explorer.bfs, tab, treeRef,
    extras: { pkgData: sizes.data, vulns: osv.on ? osv.vulns : null, cmp: comparison.cmp },
    onError: setError, notify: setNotice,
  });
  useShareLink(
    { g, bfs: explorer.bfs, graphId, sel: explorer.sel, tab, hideDev: explorer.hideDev, metric },
    { setHideDev: explorer.setHideDev, setMetric, setTab, reveal: explorer.reveal, notify: setNotice },
  );

  /** Runs a worker job behind the busy overlay; errors end up in the banner. */
  const withBusy = async (job) => {
    setBusy(true); setError(''); setProgress('');
    try { await job(); } catch (e) { setError(e.message || String(e)); } finally { setBusy(false); }
  };

  const load = (req) => withBusy(async () => {
    const graph = await runWorker({ ...req, lang: getLang() }, setProgress);
    setG(graph); setGraphId((x) => x + 1);
    explorer.reset(); osv.reset(); sizes.clear(); comparison.close();
    setTab('graph'); setPanel(null); setTmFocus(0); setMetric('count'); setNotice('');
  });
  const loadFiles = (files) => load({ type: 'files', files: [...files] });

  const compareWith = (files) => withBusy(async () => {
    await comparison.compare([...files], setProgress);
    setPanel('compare'); setTab('graph');
  });
  const closePanel = () => { setPanel(null); comparison.close(); };

  const saveStandalone = async () => {
    try { await saveFile('lockfile-explorer.html', new Blob([PAGE_HTML], { type: 'text/html' })); } catch (e) { setError(e.message); }
  };

  useEffect(() => { initDownloads(); }, []);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && document.activeElement?.tagName !== 'INPUT') explorer.select(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [explorer.select]); // eslint-disable-line react-hooks/exhaustive-deps

  const { bfs, tree, sel } = explorer;
  const banner = error || notice || (tree && tree.truncated
    ? tr(`Đã chạm giới hạn ${fmt(NODE_BUDGET)} nút hiển thị — một số nhánh không được mở. Thu gọn bớt để mở tiếp.`, `Hit the ${fmt(NODE_BUDGET)} visible-node limit — some branches were not opened. Collapse some to open more.`)
    : '');

  return (
    <div className="flex h-full flex-col bg-neutral-950 text-neutral-200"
      onDragOver={(e) => { if (g && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragOver(true); } }}>
      <AppHeader meta={g?.meta} tab={tab} setTab={setTab} exporter={exporter} prefs={prefs} onOpenFile={() => fileRef.current.click()} />
      <HiddenFileInput inputRef={fileRef} accept={LOCKFILE_ACCEPT} onFiles={loadFiles} />
      <HiddenFileInput inputRef={cmpRef} id="compare-input" accept={LOCKFILE_ACCEPT} onFiles={compareWith} />
      <HiddenFileInput inputRef={dirRef} webkitdirectory="" directory="" onFiles={sizes.loadFolder} />

      {!g ? (
        <main className="flex min-h-0 flex-1 overflow-y-auto">
          <DropZone onFiles={loadFiles} onSample={() => load({ type: 'sample' })} busy={busy} progress={progress} error={error} />
        </main>
      ) : (<>
        <Toolbar g={g} graphId={graphId} explorer={explorer} osv={osv} cmp={comparison.cmp} mode={panel}
          onToggleDuplicates={() => { comparison.close(); setPanel(panel === 'dup' ? null : 'dup'); }}
          onCompare={() => (panel === 'compare' ? closePanel() : cmpRef.current.click())} />

        <div className="relative flex min-h-0 flex-1">
          <main className="relative min-w-0 flex-1">
            {tab === 'graph' && (
              <TreeCanvas ref={treeRef} g={g} tree={tree} graphId={graphId} command={explorer.command}
                selectedKey={sel?.key} highlightKeys={explorer.search?.keys || null} targetIdx={explorer.search?.idx ?? null}
                dupMode={panel === 'dup'} vulns={osv.vulns} diff={panel === 'compare' ? comparison.cmp?.diff : null}
                redrawKey={prefs.theme + prefs.lang} onNodeClick={explorer.onNodeClick} />
            )}
            {tab === 'list' && (
              <ListView g={g} bfs={bfs} pkgData={sizes.data} vulns={osv.on ? osv.vulns : null} selectedIdx={sel?.idx} onSelect={explorer.select} />
            )}
            {tab === 'treemap' && (
              <TreemapView g={g} bfs={bfs} focus={tmFocus} setFocus={setTmFocus} selectedIdx={sel?.idx} onSelect={explorer.select}
                metric={metric} setMetric={setMetric} data={sizes.data} dataState={sizes.state}
                onLoadRegistry={sizes.loadRegistry} onPickFolder={() => dirRef.current.click()} onClearData={sizes.clear} />
            )}

            {tab === 'graph' && panel === 'compare' && comparison.cmp && (
              <DiffPanel diff={comparison.cmp.diff} oldName={comparison.cmp.oldName} onReveal={explorer.reveal} onClose={closePanel} />
            )}
            {tab === 'graph' && panel === 'dup' && (
              <DuplicatesPanel g={g} bfs={bfs} vulns={osv.vulns} onReveal={explorer.reveal} onClose={() => setPanel(null)} />
            )}
            <ScanAlert osv={osv} onSaveStandalone={saveStandalone} />
            <NoticeBanner text={banner} onDismiss={() => { setNotice(''); setError(''); }} />
            {busy && <BusyOverlay progress={progress} />}
          </main>
          <Inspector g={g} bfs={bfs} sel={sel} hideDev={explorer.hideDev} pkgData={sizes.data}
            scanOn={osv.on} vulnIds={sel ? osv.idsOf(sel.idx) : undefined} onClose={() => explorer.select(null)} onReveal={explorer.reveal} />
        </div>

        <StatusBar meta={g.meta} osv={osv} />
      </>)}

      {dragOver && <DropOverlay onDrop={loadFiles} onLeave={() => setDragOver(false)} />}
    </div>
  );
}
