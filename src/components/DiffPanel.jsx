import { useEffect, useState } from 'react';
import { GitCompare, X, ArrowRight, Loader2 } from 'lucide-react';
import { fmt } from '../lib/graph.js';
import { tr } from '../lib/i18n.js';
import { sizeDelta } from '../lib/diff.js';
import { pkgInfo, fmtBytes, RegistryBlockedError, OfflineError } from '../lib/size.js';

const BUMP = {
  major: 'bg-rose-500/15 text-rose-400',
  minor: 'bg-sky-500/15 text-sky-400',
  patch: 'bg-neutral-800 text-neutral-400',
  pre: 'bg-neutral-800 text-neutral-400',
  other: 'bg-neutral-800 text-neutral-400',
};

/** Old → new lockfile comparison. Click a row to trace the package in the (new) tree. */
export default function DiffPanel({ diff, oldName, onReveal, onClose }) {
  const [tab, setTab] = useState(diff.changed.length ? 'changed' : diff.added.length ? 'added' : 'removed');
  const [directOnly, setDirectOnly] = useState(false);
  const [q, setQ] = useState('');
  const [size, setSize] = useState({ status: 'idle' });
  useEffect(() => { setSize({ status: 'idle' }); }, [diff]);

  const s = diff.summary;
  const all = diff[tab];
  const list = all.filter((e) => (!directOnly || e.direct) && (!q || e.name.includes(q.trim().toLowerCase())));
  const calcSize = async () => {
    setSize({ status: 'loading' });
    try { setSize({ status: 'ok', ...(await sizeDelta(diff, guarded)) }); }
    catch (e) { setSize({ status: 'error', msg: e instanceof OfflineError ? tr('Đang offline.', 'Offline.') : tr('Không kết nối được registry.', 'Could not reach the registry.') }); }
  };

  const TABS = [['changed', tr('Đổi bản', 'Updated'), s.changed], ['added', tr('Thêm', 'Added'), s.added], ['removed', tr('Xoá', 'Removed'), s.removed]];
  return (
    <section className="absolute left-3 top-12 z-20 flex max-h-[calc(100%-120px)] w-[min(380px,calc(100%-24px))] flex-col rounded-lg border border-sky-500/30 bg-neutral-950/95 shadow-2xl backdrop-blur" aria-label={tr('So sánh lockfile', 'Lockfile comparison')}>
      <header className="flex items-start gap-2 border-b border-neutral-800 px-3 py-2.5">
        <GitCompare size={16} className="mt-0.5 text-sky-400" />
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-semibold text-neutral-100">{tr('So với', 'Compared with')} <span className="font-mono text-[13px]">{oldName}</span></h3>
          <p className="text-[12px] text-neutral-500">
            {fmt(s.packagesBefore)} → {fmt(s.packagesAfter)} {tr('gói', 'packages')}
            {s.major > 0 && <> · <span className="text-rose-400">{tr(`${s.major} gói lên major`, `${s.major} major bumps`)}</span></>}
            {s.downgrades > 0 && <> · <span className="text-amber-300">{tr(`${s.downgrades} gói hạ phiên bản`, `${s.downgrades} downgrades`)}</span></>}
          </p>
        </div>
        <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100" aria-label={tr('Tắt so sánh', 'Close comparison')}><X size={15} /></button>
      </header>

      <div className="border-b border-neutral-800 px-3 py-2 text-[12px]">
        {size.status === 'idle' && <button onClick={calcSize} className="text-blue-400 hover:underline">{tr('Tính thay đổi dung lượng (npm registry)', 'Calculate size change (npm registry)')}</button>}
        {size.status === 'loading' && <span className="flex items-center gap-1.5 text-neutral-400"><Loader2 size={12} className="animate-spin" />{tr('Đang tính…', 'Calculating…')}</span>}
        {size.status === 'ok' && (
          <span className="text-neutral-300">
            {tr('Dung lượng', 'Size')}: <b className={size.net > 0 ? 'text-rose-400' : 'text-green-400'}>{size.net > 0 ? '+' : size.net < 0 ? '−' : ''}{fmtBytes(Math.abs(size.net))}</b>
            <span className="text-neutral-500"> (+{fmtBytes(size.plus)} / −{fmtBytes(size.minus)}{size.unknown ? tr(`, ${size.unknown} bản không rõ`, `, ${size.unknown} unknown`) : ''})</span>
          </span>
        )}
        {size.status === 'error' && <span className="text-red-300">{size.msg}</span>}
      </div>

      <div className="flex items-center gap-1 border-b border-neutral-800 px-2 py-1.5" role="tablist">
        {TABS.map(([id, text, n]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`flex h-7 items-center gap-1.5 rounded px-2 text-[12px] ${tab === id ? 'bg-neutral-800 text-neutral-50' : 'text-neutral-400 hover:text-neutral-100'}`}>
            {text}<span className={`rounded-full px-1.5 ${id === 'added' ? 'text-green-400' : id === 'removed' ? 'text-red-400' : 'text-sky-400'}`}>{n}</span>
          </button>
        ))}
        <label className="ml-auto flex items-center gap-1.5 text-[12px] text-neutral-400">
          <input type="checkbox" checked={directOnly} onChange={(e) => setDirectOnly(e.target.checked)} className="accent-blue-500" />{tr('Chỉ trực tiếp', 'Direct only')}
        </label>
      </div>
      {all.length > 10 && (
        <div className="px-3 pt-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Lọc theo tên', 'Filter by name')} aria-label={tr('Lọc theo tên', 'Filter by name')}
            className="h-8 w-full rounded border border-neutral-700 bg-neutral-950 px-2 text-[12px] text-neutral-100 outline-none focus:border-blue-500" />
        </div>
      )}
      <ul className="min-h-0 flex-1 overflow-y-auto py-1">
        {list.length === 0 && <li className="px-3 py-3 text-[13px] text-neutral-500">{all.length ? tr('Không có gói nào khớp bộ lọc.', 'Nothing matches the filter.') : tr('Không có.', 'None.')}</li>}
        {list.slice(0, 400).map((e) => {
          const target = tab === 'removed' ? null : (e.newIds && e.newIds[0]) ?? e.ids[0];
          return (
            <li key={e.name}>
              <button disabled={target == null} onClick={() => onReveal(target)} title={target == null ? tr('Gói đã bị xoá — không có trên sơ đồ mới', 'Removed — not in the new tree') : ''}
                className="flex w-full flex-col gap-0.5 px-3 py-1.5 text-left hover:bg-neutral-900 disabled:cursor-default disabled:hover:bg-transparent">
                <span className="flex items-center gap-1.5">
                  <span className="min-w-0 flex-1 truncate text-[13px] text-neutral-200">{e.name}</span>
                  {e.direct && <span className="rounded-full border border-blue-500/40 px-1.5 text-[11px] text-blue-300">{tr('trực tiếp', 'direct')}</span>}
                  {e.dev && <span className="text-[11px] text-violet-300">dev</span>}
                  {tab === 'changed' && <span className={`rounded px-1.5 text-[11px] font-medium ${BUMP[e.bump]}`}>{e.downgrade ? '↓ ' : ''}{e.bump}</span>}
                </span>
                <span className="flex flex-wrap items-center gap-1 font-mono text-[12px]">
                  {tab !== 'added' && <span className={tab === 'removed' ? 'text-red-400 line-through' : 'text-neutral-500'}>{e.from.join(', ')}</span>}
                  {tab === 'changed' && <ArrowRight size={11} className="text-neutral-600" />}
                  {tab !== 'removed' && <span className={tab === 'added' ? 'text-green-400' : 'text-neutral-200'}>{e.to.join(', ')}</span>}
                </span>
              </button>
            </li>
          );
        })}
        {list.length > 400 && <li className="px-3 py-2 text-[12px] text-neutral-500">{tr(`+${fmt(list.length - 400)} gói nữa — dùng bộ lọc để thu hẹp`, `+${fmt(list.length - 400)} more — use the filter to narrow down`)}</li>}
      </ul>
    </section>
  );
}

// network failures abort the whole calculation instead of being counted as "unknown"
async function guarded(name, v) {
  try { return await pkgInfo(name, v); }
  catch (e) { if (e instanceof RegistryBlockedError || e instanceof OfflineError) { e.fatal = true; throw e; } return null; }
}
