// Second bar: search + traced path chip on the left, view controls and analysis modes on the right.
import { GitCompare, Copy as CopyIcon, ShieldAlert, Loader2, ChevronsDownUp, Eye, EyeOff, X } from 'lucide-react';
import { tr } from '../../shared/i18n.js';
import { label } from '../../core/graph.js';
import { ToolbarButton } from '../ui/index.jsx';
import SearchBox from './SearchBox.jsx';

function SearchChip({ g, explorer }) {
  const { search, focusOnly, setFocusOnly, clearSearch } = explorer;
  if (!search) return null;
  return (
    <div className="flex min-w-0 items-center gap-1 rounded-md border border-green-500/30 bg-green-500/5 py-0.5 pl-2.5 pr-0.5 text-[13px]">
      <span className="truncate text-green-200">{label(g, search.idx)} · {tr('độ sâu', 'depth')} {search.keys.size - 1}</span>
      <button onClick={() => setFocusOnly(!focusOnly)} title={focusOnly ? tr('Hiện lại các nhánh khác', 'Show the other branches again') : tr('Chỉ giữ đường đi, ẩn nhánh khác', 'Keep only the path, hide other branches')}
        className="ml-1 flex h-7 items-center gap-1 rounded px-2 text-green-300 hover:bg-green-500/10">
        {focusOnly ? <Eye size={14} /> : <EyeOff size={14} />}<span className="whitespace-nowrap">{focusOnly ? tr('Hiện nhánh khác', 'Show other branches') : tr('Ẩn nhánh khác', 'Hide other branches')}</span>
      </button>
      <button onClick={clearSearch} className="grid h-7 w-7 place-items-center rounded text-green-300 hover:bg-green-500/10" aria-label={tr('Bỏ highlight', 'Clear highlight')}><X size={14} /></button>
    </div>
  );
}

function DevSwitch({ on, onToggle, disabled }) {
  return (
    <button role="switch" aria-checked={on} onClick={onToggle} disabled={disabled}
      title={disabled ? tr('Lockfile này không có thông tin dev', 'This lockfile has no dev information') : ''}
      className="flex h-9 items-center gap-2 text-[13px] text-neutral-300 disabled:opacity-40">
      <span className={`relative h-5 w-9 rounded-full transition-colors ${on ? 'bg-violet-500' : 'bg-neutral-700'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
      devDependencies
    </button>
  );
}

/** mode: 'dup' | 'compare' | null — the floating panel currently open over the tree. */
export default function Toolbar({ g, graphId, explorer, osv, cmp, mode, onToggleDuplicates, onCompare }) {
  const m = g.meta;
  const changes = cmp ? cmp.diff.summary.added + cmp.diff.summary.removed + cmp.diff.summary.changed : 0;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-neutral-800 px-4 py-2.5">
      <SearchBox key={graphId} g={g} bfs={explorer.bfs} onPick={explorer.reveal} onClear={explorer.clearSearch} />
      <SearchChip g={g} explorer={explorer} />
      <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2">
        <DevSwitch on={!explorer.hideDev} onToggle={explorer.toggleDev} disabled={!m.hasDevInfo} />
        <label htmlFor="depth" className="flex h-9 items-center gap-2 text-[13px] text-neutral-300">
          {tr('Mở tới độ sâu', 'Expand to depth')}
          <input id="depth" type="range" min={1} max={5} step={1} value={explorer.depth} onChange={(e) => explorer.applyDepth(+e.target.value)} className="w-24 accent-blue-500" />
          <span className="w-4 text-center font-mono tabular-nums text-neutral-50">{explorer.depth}</span>
        </label>
        <ToolbarButton tone="sky" pressed={mode === 'compare'} onClick={onCompare}
          title={tr('Chọn lockfile cũ (có thể kèm package.json) để so với file đang mở', 'Pick the older lockfile (optionally with package.json) to compare with the open one')}>
          <GitCompare size={14} />{tr('So sánh', 'Compare')}
          {mode === 'compare' && <span className="rounded-full bg-sky-500/20 px-1.5 text-[12px]">{changes}</span>}
        </ToolbarButton>
        <ToolbarButton tone="amber" pressed={mode === 'dup'} onClick={onToggleDuplicates}>
          <CopyIcon size={14} />{tr('Tìm gói trùng', 'Find Duplicates')}
          <span className={`rounded-full px-1.5 text-[12px] ${m.dupNames ? 'bg-amber-500/20 text-amber-300' : 'bg-neutral-800 text-neutral-400'}`}>{m.dupNames}</span>
        </ToolbarButton>
        <ToolbarButton tone="red" pressed={osv.on} onClick={osv.toggle}
          title={tr('Gửi tên + version các gói đang hiển thị tới api.osv.dev để tra lỗ hổng đã công bố', 'Sends the name + version of packages on screen to api.osv.dev to look up published vulnerabilities')}>
          {osv.scan.status === 'scanning' ? <Loader2 size={14} className="animate-spin" /> : <ShieldAlert size={14} />}
          {tr('Quét lỗ hổng (OSV)', 'Scan vulnerabilities (OSV)')}
          {osv.on && osv.scan.status === 'scanning' && <span className="font-mono text-[12px] tabular-nums">{osv.scan.done}/{osv.scan.total}</span>}
          {osv.on && osv.scan.status !== 'scanning' && osv.scan.status !== 'blocked' && <span className="rounded-full bg-red-500/20 px-1.5 text-[12px] text-red-300">{osv.vulns.size}</span>}
        </ToolbarButton>
        <ToolbarButton pressed={false} onClick={explorer.collapseAll}><ChevronsDownUp size={14} />{tr('Thu gọn tất cả', 'Collapse All')}</ToolbarButton>
      </div>
    </div>
  );
}
