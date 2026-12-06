import { tr, warningText } from '../../shared/i18n.js';
import { fmt } from '../../shared/format.js';

const B = ({ children, className = 'text-neutral-300' }) => <b className={`font-medium ${className}`}>{children}</b>;

/** Bottom bar: graph totals, scan count, parse time, first parse warning, mouse hints. */
export default function StatusBar({ meta: m, osv }) {
  return (
    <footer className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-neutral-800 px-4 py-1.5 text-[12px] text-neutral-500">
      <span><B>{fmt(m.packages)}</B> {tr('gói', 'packages')}</span>
      <span><B>{fmt(m.edges)}</B> {tr('liên kết', 'edges')}</span>
      <span>{tr('trực tiếp', 'direct')} <B>{m.directProd}</B> + <B className="text-violet-300">{m.directDev}</B> dev</span>
      <span><B>{fmt(m.devCount)}</B> {tr('gói chỉ dùng cho dev', 'dev-only packages')}</span>
      <span className={m.cycles ? 'text-red-300' : ''}>{m.cycles} {tr('vòng lặp phụ thuộc', 'dependency cycles')}</span>
      <span className={m.dupNames ? 'text-amber-300/90' : ''}>{m.dupNames} {tr('thư viện trùng phiên bản', 'duplicated libraries')}</span>
      {osv.on && osv.scan.status !== 'blocked' && <span className={osv.vulns.size ? 'text-red-300' : ''}>{osv.vulns.size} {tr('gói có lỗ hổng (OSV)', 'vulnerable packages (OSV)')}</span>}
      <span>parse {m.parseMs.toFixed(0)} ms (Web Worker)</span>
      {m.warnings.length > 0 && <span className="text-amber-300/80" title={m.warnings.map(warningText).join('\n')}>⚠ {warningText(m.warnings[0])}</span>}
      <span className="ml-auto hidden lg:inline">{tr('Click: chọn & mở nhánh · click lần nữa: thu gọn · kéo/cuộn: di chuyển/phóng to', 'Click: select & expand · click again: collapse · drag/scroll: pan/zoom')}</span>
    </footer>
  );
}
