import { tr } from '../../shared/i18n.js';

/** Colour key in the tree's bottom-left corner; extra rows appear with the modes that use them. */
export default function TreeLegend({ dupMode, diff, vulns }) {
  return (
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
  );
}
