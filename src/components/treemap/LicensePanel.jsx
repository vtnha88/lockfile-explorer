import { useMemo, useState } from 'react';
import { ChevronRight, ChevronDown, Scale } from 'lucide-react';
import { tr } from '../../shared/i18n.js';
import { fmt } from '../../shared/format.js';
import { licenseFlag } from '../../shared/license.js';

const FLAG_ORDER = ['copyleft', 'weak', 'custom', 'none'];
const FLAG_UI = {
  copyleft: ['text-red-300', () => tr('Copyleft (GPL, AGPL…)', 'Copyleft (GPL, AGPL…)')],
  weak: ['text-amber-300', () => tr('Copyleft yếu (LGPL, MPL…)', 'Weak copyleft (LGPL, MPL…)')],
  custom: ['text-amber-300', () => tr('License riêng / UNLICENSED', 'Custom / UNLICENSED')],
  none: ['text-neutral-300', () => tr('Không khai báo license', 'No license declared')],
};

/** Project-wide license review, grouped by licenseFlag(); click a package to select it. */
export default function LicensePanel({ g, data, onPick, selectedIdx }) {
  const [open, setOpen] = useState(null);
  const groups = useMemo(() => {
    const m = Object.fromEntries(FLAG_ORDER.map((k) => [k, []]));
    for (let i = 1; i < g.name.length; i++) {
      // "none" only when we actually have metadata for the package (otherwise it's just unknown)
      if (!data.license[i] && Number.isNaN(data.bytes[i])) continue;
      const fl = licenseFlag(data.license[i]);
      if (fl) m[fl].push(i);
    }
    for (const k of FLAG_ORDER) m[k].sort((a, b) => (g.name[a] < g.name[b] ? -1 : 1));
    return m;
  }, [g, data]);
  const flagged = FLAG_ORDER.reduce((s, k) => s + groups[k].length, 0);
  const checked = useMemo(() => { let n = 0; for (let i = 1; i < g.name.length; i++) if (data.license[i] || !Number.isNaN(data.bytes[i])) n++; return n; }, [g, data]);
  const partial = checked < g.name.length - 1;
  return (
    <section className="border-b border-neutral-800 px-4 py-3">
      <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-neutral-200"><Scale size={14} />{tr('License đáng chú ý', 'Licenses to review')}
        <span className={`ml-auto rounded-full px-1.5 text-[12px] font-normal ${flagged ? 'bg-amber-500/15 text-amber-300' : 'bg-neutral-800 text-neutral-400'}`}>{flagged}</span></h3>
      {!flagged && <p className="mt-1 text-[12px] text-neutral-500">{tr('Không thấy GPL/AGPL, license riêng hay gói thiếu license.', 'No GPL/AGPL, custom licenses or packages without a license found.')}</p>}
      {partial && <p className="mt-1 text-[12px] text-amber-300/80">{tr(`Chỉ xét được ${fmt(checked)}/${fmt(g.name.length - 1)} gói — số còn lại không có thông tin license.`, `Only ${fmt(checked)}/${fmt(g.name.length - 1)} packages could be checked — the rest have no license information.`)}</p>}
      <ul className="mt-1.5 space-y-0.5">
        {FLAG_ORDER.filter((k) => groups[k].length).map((k) => (
          <li key={k}>
            <button onClick={() => setOpen(open === k ? null : k)} aria-expanded={open === k} className="flex w-full items-center gap-1.5 rounded px-1 py-1 text-left text-[13px] hover:bg-neutral-900">
              {open === k ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <span className={`flex-1 ${FLAG_UI[k][0]}`}>{FLAG_UI[k][1]()}</span>
              <span className="font-mono text-[12px] text-neutral-400">{groups[k].length}</span>
            </button>
            {open === k && (
              <ul className="mb-1 ml-5 max-h-56 overflow-y-auto">
                {groups[k].map((i) => (
                  <li key={i}>
                    <button onClick={() => onPick(i)} className={`flex w-full items-center gap-2 rounded px-1.5 py-0.5 text-left text-[12px] hover:bg-neutral-900 ${i === selectedIdx ? 'bg-neutral-900' : ''}`}>
                      <span className="min-w-0 flex-1 truncate text-neutral-200">{g.name[i]}<span className="ml-1 font-mono text-neutral-500">{g.version[i]}</span></span>
                      <span className="whitespace-nowrap font-mono text-neutral-400">{data.license[i] || '—'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
