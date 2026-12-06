import { useState } from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { tr } from '../../shared/i18n.js';
import { fmt } from '../../shared/format.js';

const PAGE = 40;

/** Coloured dot: red = in a cycle, violet = dev, blue = everything else. */
export const PackageDot = ({ g, i }) => (
  <i className={`h-1.5 w-1.5 shrink-0 rounded-full ${g.inCycle[i] ? 'bg-red-400' : g.dev[i] ? 'bg-violet-400' : i === 0 ? 'bg-blue-500' : 'bg-blue-400'}`} />
);

/** Titled list of packages (dependents / dependencies); click one to reveal it. */
export default function PackageList({ title, items, g, onPick, hideDev }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, PAGE);
  return (
    <section>
      <h3 className="mb-1.5 text-[12px] font-medium text-neutral-400">{title} <span className="text-neutral-600">({fmt(items.length)})</span></h3>
      {items.length === 0 ? <p className="text-neutral-600">{tr('Không có.', 'None.')}</p> : (
        <ul className="divide-y divide-neutral-900 rounded-md border border-neutral-800">
          {shown.map((j) => (
            <li key={j}>
              <button onClick={() => onPick(j)} className={`group flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-neutral-900 ${hideDev && g.dev[j] ? 'opacity-50' : ''}`}>
                <PackageDot g={g} i={j} />
                <span className="min-w-0 flex-1 truncate text-neutral-200">{g.name[j]}</span>
                <span className="whitespace-nowrap font-mono text-[12px] text-neutral-500">{g.version[j]}</span>
                <ArrowUpRight size={13} className="text-neutral-700 group-hover:text-neutral-400" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.length > PAGE && (
        <button onClick={() => setAll(!all)} className="mt-1.5 flex items-center gap-1 text-[12px] text-blue-400 hover:underline">
          <RefreshCw size={12} />{all ? tr('Thu gọn', 'Show less') : tr(`Xem tất cả ${fmt(items.length)}`, `Show all ${fmt(items.length)}`)}
        </button>
      )}
    </section>
  );
}
