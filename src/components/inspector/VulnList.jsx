import { useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { tr } from '../../shared/i18n.js';
import { vulnDetails } from '../../services/osv.js';
import { SectionTitle } from '../ui/index.jsx';

const SEVERITY = {
  CRITICAL: 'bg-red-500 text-white', HIGH: 'bg-red-500/20 text-red-300',
  MODERATE: 'bg-orange-500/20 text-orange-300', MEDIUM: 'bg-orange-500/20 text-orange-300', LOW: 'bg-yellow-500/20 text-yellow-300',
};

/** OSV advisories for one package. ids: undefined = not scanned yet, [] = clean. */
export default function VulnList({ ids }) {
  const [details, setDetails] = useState({});
  useEffect(() => {
    let live = true;
    setDetails({});
    (ids || []).slice(0, 20).forEach((id) => vulnDetails(id).then((d) => live && setDetails((m) => ({ ...m, [id]: d }))).catch(() => {}));
    return () => { live = false; };
  }, [ids]);

  if (!ids) return <p className="rounded-md border border-neutral-800 px-3 py-2 text-neutral-500">{tr('Chưa quét gói này — mở nó trên sơ đồ để quét.', 'Not scanned yet — open it on the tree to scan it.')}</p>;
  if (!ids.length) return <p className="flex items-center gap-1.5 rounded-md border border-green-500/20 bg-green-500/5 px-3 py-2 text-green-300"><ShieldCheck size={14} />{tr('OSV không ghi nhận lỗ hổng cho phiên bản này.', 'OSV lists no vulnerabilities for this version.')}</p>;
  return (
    <section>
      <SectionTitle icon={ShieldAlert} className="text-red-300">{tr('Lỗ hổng đã biết', 'Known vulnerabilities')} ({ids.length}) · {tr('nguồn', 'source')} OSV.dev</SectionTitle>
      <ul className="space-y-1.5">
        {ids.map((id) => {
          const d = details[id];
          return (
            <li key={id} className="rounded-md border border-red-500/25 bg-red-500/5 px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <a href={`https://osv.dev/vulnerability/${encodeURIComponent(id)}`} target="_blank" rel="noopener noreferrer" className="font-mono text-[12px] text-red-200 underline-offset-2 hover:underline">{id}</a>
                {d && d.aliases.map((a) => <span key={a} className="font-mono text-[12px] text-neutral-400">{a}</span>)}
                {d && d.severity && <span className={`rounded px-1.5 text-[11px] font-semibold ${SEVERITY[d.severity] || 'bg-neutral-800 text-neutral-300'}`}>{d.severity}</span>}
              </div>
              <p className="mt-0.5 text-neutral-300">{d ? d.summary || tr('Không có mô tả.', 'No description.') : tr('Đang tải chi tiết…', 'Loading details…')}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
