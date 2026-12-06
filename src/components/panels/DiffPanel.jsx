// Old → new lockfile comparison (core/diff.js). Click a row to trace the package on the (new) tree.
import { useEffect, useState } from 'react';
import { GitCompare, ArrowRight, Loader2 } from 'lucide-react';
import { tr } from '../../shared/i18n.js';
import { fmt, fmtBytes } from '../../shared/format.js';
import { sizeDelta } from '../../core/diff.js';
import { lookup } from '../../services/packageData.js';
import { networkErrorText } from '../../services/registry.js';
import { FloatingPanel, FilterInput, Badge } from '../ui/index.jsx';

const TONE = { border: 'border-sky-500/30', icon: 'text-sky-400' };
const BUMP = { major: 'bg-rose-500/15 text-rose-400', minor: 'bg-sky-500/15 text-sky-400' };
const LIMIT = 400; // rows rendered at once; the filter narrows the rest

function SizeChange({ diff }) {
  const [size, setSize] = useState({ status: 'idle' });
  useEffect(() => { setSize({ status: 'idle' }); }, [diff]);
  const run = async () => {
    setSize({ status: 'loading' });
    try { setSize({ status: 'ok', ...(await sizeDelta(diff, lookup)) }); }
    catch (error) { setSize({ status: 'error', error }); }
  };
  return (
    <div className="border-b border-neutral-800 px-3 py-2 text-[12px]">
      {size.status === 'idle' && <button onClick={run} className="text-blue-400 hover:underline">{tr('Tính thay đổi dung lượng (npm registry)', 'Calculate size change (npm registry)')}</button>}
      {size.status === 'loading' && <span className="flex items-center gap-1.5 text-neutral-400"><Loader2 size={12} className="animate-spin" />{tr('Đang tính…', 'Calculating…')}</span>}
      {size.status === 'ok' && (
        <span className="text-neutral-300">
          {tr('Dung lượng', 'Size')}: <b className={size.net > 0 ? 'text-rose-400' : 'text-green-400'}>{size.net > 0 ? '+' : size.net < 0 ? '−' : ''}{fmtBytes(Math.abs(size.net))}</b>
          <span className="text-neutral-500"> (+{fmtBytes(size.plus)} / −{fmtBytes(size.minus)}{size.unknown ? tr(`, ${size.unknown} bản không rõ`, `, ${size.unknown} unknown`) : ''})</span>
        </span>
      )}
      {size.status === 'error' && <span className="text-red-300">{networkErrorText(size.error)}</span>}
    </div>
  );
}

function Row({ e, tab, onReveal }) {
  const target = tab === 'removed' ? null : (e.newIds && e.newIds[0]) ?? e.ids[0];
  return (
    <li>
      <button disabled={target == null} onClick={() => onReveal(target)} title={target == null ? tr('Gói đã bị xoá — không có trên sơ đồ mới', 'Removed — not in the new tree') : ''}
        className="flex w-full flex-col gap-0.5 px-3 py-1.5 text-left hover:bg-neutral-900 disabled:cursor-default disabled:hover:bg-transparent">
        <span className="flex items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate text-[13px] text-neutral-200">{e.name}</span>
          {e.direct && <Badge className="border-blue-500/40 text-blue-300">{tr('trực tiếp', 'direct')}</Badge>}
          {e.dev && <span className="text-[11px] text-violet-300">dev</span>}
          {tab === 'changed' && <span className={`rounded px-1.5 text-[11px] font-medium ${BUMP[e.bump] || 'bg-neutral-800 text-neutral-400'}`}>{e.downgrade ? '↓ ' : ''}{e.bump}</span>}
        </span>
        <span className="flex flex-wrap items-center gap-1 font-mono text-[12px]">
          {tab !== 'added' && <span className={tab === 'removed' ? 'text-red-400 line-through' : 'text-neutral-500'}>{e.from.join(', ')}</span>}
          {tab === 'changed' && <ArrowRight size={11} className="text-neutral-600" />}
          {tab !== 'removed' && <span className={tab === 'added' ? 'text-green-400' : 'text-neutral-200'}>{e.to.join(', ')}</span>}
        </span>
      </button>
    </li>
  );
}

export default function DiffPanel({ diff, oldName, onReveal, onClose }) {
  const [tab, setTab] = useState(diff.changed.length ? 'changed' : diff.added.length ? 'added' : 'removed');
  const [directOnly, setDirectOnly] = useState(false);
  const [q, setQ] = useState('');
  const s = diff.summary;
  const all = diff[tab];
  const list = all.filter((e) => (!directOnly || e.direct) && (!q || e.name.includes(q.trim().toLowerCase())));
  const TABS = [['changed', tr('Đổi bản', 'Updated'), s.changed, 'text-sky-400'], ['added', tr('Thêm', 'Added'), s.added, 'text-green-400'], ['removed', tr('Xoá', 'Removed'), s.removed, 'text-red-400']];

  return (
    <FloatingPanel icon={GitCompare} tone={TONE} label={tr('So sánh lockfile', 'Lockfile comparison')} width="w-[min(380px,calc(100%-24px))]"
      onClose={onClose} closeLabel={tr('Tắt so sánh', 'Close comparison')}
      title={<>{tr('So với', 'Compared with')} <span className="font-mono text-[13px]">{oldName}</span></>}
      subtitle={<>
        {fmt(s.packagesBefore)} → {fmt(s.packagesAfter)} {tr('gói', 'packages')}
        {s.major > 0 && <> · <span className="text-rose-400">{tr(`${s.major} gói lên major`, `${s.major} major bumps`)}</span></>}
        {s.downgrades > 0 && <> · <span className="text-amber-300">{tr(`${s.downgrades} gói hạ phiên bản`, `${s.downgrades} downgrades`)}</span></>}
      </>}>
      <SizeChange diff={diff} />
      <div className="flex items-center gap-1 border-b border-neutral-800 px-2 py-1.5" role="tablist">
        {TABS.map(([id, text, n, color]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`flex h-7 items-center gap-1.5 rounded px-2 text-[12px] ${tab === id ? 'bg-neutral-800 text-neutral-50' : 'text-neutral-400 hover:text-neutral-100'}`}>
            {text}<span className={`rounded-full px-1.5 ${color}`}>{n}</span>
          </button>
        ))}
        <label className="ml-auto flex items-center gap-1.5 text-[12px] text-neutral-400">
          <input type="checkbox" checked={directOnly} onChange={(e) => setDirectOnly(e.target.checked)} className="accent-blue-500" />{tr('Chỉ trực tiếp', 'Direct only')}
        </label>
      </div>
      {all.length > 10 && <div className="px-3 pt-2"><FilterInput value={q} onChange={setQ} /></div>}
      <ul className="min-h-0 flex-1 overflow-y-auto py-1">
        {list.length === 0 && <li className="px-3 py-3 text-[13px] text-neutral-500">{all.length ? tr('Không có gói nào khớp bộ lọc.', 'Nothing matches the filter.') : tr('Không có.', 'None.')}</li>}
        {list.slice(0, LIMIT).map((e) => <Row key={e.name} e={e} tab={tab} onReveal={onReveal} />)}
        {list.length > LIMIT && <li className="px-3 py-2 text-[12px] text-neutral-500">{tr(`+${fmt(list.length - LIMIT)} gói nữa — dùng bộ lọc để thu hẹp`, `+${fmt(list.length - LIMIT)} more — use the filter to narrow down`)}</li>}
      </ul>
    </FloatingPanel>
  );
}
