import { useEffect, useRef, useState } from 'react';
import { HardDrive, Loader2, WifiOff } from 'lucide-react';
import { tr } from '../../shared/i18n.js';
import { fmt, fmtBytes } from '../../shared/format.js';
import { closureOf } from '../../core/graph.js';
import { sumSizes } from '../../services/packageData.js';
import { networkErrorKind, networkErrorText } from '../../services/registry.js';
import { SectionTitle } from '../ui/index.jsx';
import RegistrySetting from './RegistrySetting.jsx';

const Stat = ({ title, children }) => (
  <div className="rounded-md border border-neutral-800 bg-neutral-900/50 px-3 py-2">
    <div className="text-[12px] text-neutral-500">{title}</div>
    {children}
  </div>
);
const Big = ({ children }) => <div className="font-mono text-[18px] tabular-nums text-neutral-100">{children}</div>;

/**
 * Size of the package itself (registry) and, on demand, of everything it pulls in.
 * `measured` is the node_modules scan (services/packageData.js) when the user picked a folder.
 */
export default function SizeSection({ g, i, info, measured, onRegistryChange }) {
  const [total, setTotal] = useState({ status: 'idle' });
  const run = useRef(0); // invalidates a running total when the package changes
  useEffect(() => { run.current++; setTotal({ status: 'idle' }); }, [g, i, info]);

  const deps = g.transitive[i] >= 0 ? g.transitive[i] : closureOf(g, i).length;
  const calcTotal = async () => {
    const list = closureOf(g, i);
    const id = run.current, live = () => run.current === id;
    setTotal({ status: 'loading', done: 0, total: list.length });
    try {
      const r = await sumSizes(g, list, (done, n) => live() && setTotal({ status: 'loading', done, total: n }), live);
      if (live()) setTotal({ status: 'ok', ...r });
    } catch (error) {
      if (live()) setTotal({ status: 'error', error });
    }
  };

  const own = info.status === 'ok' ? fmtBytes(info.bytes)
    : info.status === 'loading' ? '…' : info.status === 'error' ? '—' : tr('unknown');
  const error = info.error || total.error;
  const down = error && networkErrorKind(error) !== 'error';

  return (
    <section>
      <SectionTitle icon={HardDrive}>{tr('Size on disk')}</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Stat title={tr('Package itself')}>
          <Big>{own}</Big>
          {info.status === 'ok' && info.files > 0 && <div className="text-[11px] text-neutral-500">{fmt(info.files)} {tr('files')}</div>}
        </Stat>
        <Stat title={tr('With {0} dependencies', [fmt(deps)])}>
          {total.status === 'ok' ? (<>
            <Big>{fmtBytes(total.bytes + (info.bytes || 0))}</Big>
            {total.unknown > 0 && <div className="text-[11px] text-amber-300/80">{tr('{0} packages with unknown size', [total.unknown])}</div>}
          </>) : total.status === 'loading' ? (
            <div className="flex items-center gap-1.5 py-1 font-mono text-[13px] text-neutral-300"><Loader2 size={13} className="animate-spin" />{total.done}/{total.total}</div>
          ) : deps === 0 ? <Big>{own}</Big> : (
            <button onClick={calcTotal} disabled={down} className="mt-1 text-[12px] text-blue-400 hover:underline disabled:opacity-40">{tr('Calculate total')}</button>
          )}
        </Stat>
      </div>
      {error && (
        <p className={`mt-1.5 flex items-start gap-1.5 text-[12px] ${down ? 'text-neutral-500' : 'text-red-300'}`}>
          {networkErrorKind(error) === 'offline' && <WifiOff size={13} className="mt-0.5 shrink-0" />}{networkErrorText(error)}
        </p>
      )}
      {measured && (
        <p className="mt-1.5 text-[12px] text-neutral-400">
          {Number.isNaN(measured.bytes[i])
            ? tr('This package was not found in the picked node_modules folder.')
            : tr('Measured in node_modules: {0}', [fmtBytes(measured.bytes[i])])
              + (measured.copies[i] > 1 ? tr(' × {0} copies', [measured.copies[i]]) : '')}
        </p>
      )}
      <RegistrySetting onChange={onRegistryChange} />
    </section>
  );
}
