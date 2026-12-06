// Top bar: brand, loaded file, view tabs, export/report, open file, language and theme.
import { GitBranch, Network, LayoutGrid, List as ListIcon, Download, Loader2, Upload, Languages, Sun, Moon } from 'lucide-react';
import { tr } from '../../shared/i18n.js';
import { Segmented } from '../ui/index.jsx';

const cell = 'h-9 px-2.5 text-neutral-300 hover:bg-neutral-800 hover:text-neutral-50 disabled:opacity-50';
const outline = 'flex h-9 items-center gap-1.5 rounded-md border border-neutral-800 text-[13px] text-neutral-300 hover:border-neutral-600 hover:text-neutral-50';

function ExportGroup({ exporting, onImage, onReport }) {
  return (
    <div className="flex items-center overflow-hidden rounded-md border border-neutral-800 text-[13px]" role="group" aria-label={tr('Export sơ đồ', 'Export diagram')}>
      <span className="flex h-9 items-center gap-1.5 border-r border-neutral-800 px-2.5 text-neutral-400">
        {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}<span className="hidden md:inline">Export</span>
      </span>
      <button disabled={exporting} onClick={() => onImage('svg')} className={cell}>SVG</button>
      <button disabled={exporting} onClick={() => onImage('png')} className={`border-l border-neutral-800 ${cell}`}>PNG</button>
      <span className="hidden h-9 border-l border-neutral-800 px-2.5 leading-9 text-neutral-500 2xl:inline-block">{tr('Báo cáo', 'Report')}</span>
      <button onClick={() => onReport('csv')} title={tr('Mỗi gói một dòng — mở bằng Excel/Sheets', 'One row per package — opens in Excel/Sheets')} className={cell}>CSV</button>
      <button onClick={() => onReport('json')} title={tr('Tổng quan, gói trùng + gợi ý, so sánh và danh sách gói', 'Summary, duplicates + suggestions, comparison and package list')} className={`border-l border-neutral-800 ${cell}`}>JSON</button>
    </div>
  );
}

/** meta: graph meta or null (start screen). */
export default function AppHeader({ meta, tab, setTab, exporter, onOpenFile, prefs }) {
  const themeLabel = prefs.theme === 'dark' ? tr('Giao diện sáng', 'Light theme') : tr('Giao diện tối', 'Dark theme');
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-neutral-800 px-4">
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-md bg-neutral-50 text-neutral-950"><GitBranch size={16} strokeWidth={2.4} /></span>
        <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight text-neutral-50">Lockfile Explorer</span>
      </div>
      {meta && (
        <span className="hidden min-w-0 items-center gap-2 text-[13px] text-neutral-500 xl:flex">
          <span className="text-neutral-700">/</span>
          <span className="truncate text-neutral-300">{meta.file}</span>
          <span className="whitespace-nowrap rounded-full border border-neutral-800 px-2 py-0.5 text-[12px]">{meta.format}</span>
        </span>
      )}
      <div className="ml-auto flex items-center gap-2">
        {meta && (<>
          <Segmented role="tablist" value={tab} onChange={setTab} size="h-8 px-3 text-[13px]" labelClass="hidden whitespace-nowrap lg:inline"
            options={[['graph', tr('Sơ đồ cây', 'Tree'), Network], ['treemap', tr('Phân bổ', 'Breakdown'), LayoutGrid], ['list', tr('Danh sách', 'List'), ListIcon]]} />
          <ExportGroup exporting={exporter.exporting} onImage={exporter.exportImage} onReport={exporter.exportReport} />
          <button onClick={onOpenFile} title={tr('Mở file khác', 'Open another file')} aria-label={tr('Mở file khác', 'Open another file')} className={`${outline} px-3`}>
            <Upload size={14} /><span className="hidden whitespace-nowrap 2xl:inline">{tr('Mở file khác', 'Open another file')}</span>
          </button>
        </>)}
        <button onClick={prefs.toggleLang} title={tr('Chuyển sang tiếng Anh', 'Switch to Vietnamese')} aria-label={tr('Ngôn ngữ', 'Language')} className={`${outline} px-2.5`}>
          <Languages size={14} /><span className="font-mono text-[12px] uppercase">{prefs.lang}</span>
        </button>
        <button onClick={prefs.toggleTheme} title={themeLabel} aria-label={themeLabel} className={`${outline} w-9 justify-center`}>
          {prefs.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </div>
    </header>
  );
}
