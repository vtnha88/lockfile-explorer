import { Wand2, Ban } from 'lucide-react';
import { tr } from '../../shared/i18n.js';

/** Result of core/dedupe.suggest() for one library: merge target, or the dependents that block it. */
export default function DedupeTip({ g, tip, onReveal }) {
  const unknown = tip.unknownRanges > 0 && (
    <span className="block text-neutral-500">{tr(`${tip.unknownRanges} gói không ghi khoảng phiên bản trong lockfile (ví dụ pnpm) — hãy kiểm tra lại.`, `${tip.unknownRanges} dependents have no recorded range in the lockfile (e.g. pnpm) — double-check.`)}</span>
  );
  if (tip.kind === 'merge') return (
    <li className="mt-1 rounded border border-green-500/25 bg-green-500/5 px-2 py-1.5 text-[12px] text-green-300">
      <span className="flex items-center gap-1.5"><Wand2 size={12} />{tr(`Gộp được về ${tip.target} — bỏ ${tip.removes} bản thừa.`, `Can merge to ${tip.target} — removes ${tip.removes} extra ${tip.removes === 1 ? 'copy' : 'copies'}.`)}</span>
      {unknown}
    </li>
  );
  return (
    <li className="mt-1 rounded border border-neutral-800 px-2 py-1.5 text-[12px] text-neutral-400">
      <span className="flex items-center gap-1.5 text-neutral-300"><Ban size={12} />{tr(`Chưa gộp được về ${tip.target}: cần nâng cấp`, `Cannot merge to ${tip.target} yet: upgrade`)}</span>
      <span className="mt-0.5 flex flex-wrap gap-1">
        {tip.blockers.slice(0, 6).map((b, k) => (
          <button key={k} onClick={() => onReveal(b.from)} className="rounded border border-neutral-700 px-1.5 font-mono text-[11px] text-neutral-300 hover:border-neutral-500">
            {g.name[b.from]}@{g.version[b.from]} <span className="text-neutral-500">({b.range})</span>
          </button>
        ))}
        {tip.blockers.length > 6 && <span className="text-neutral-500">+{tip.blockers.length - 6}</span>}
      </span>
      {unknown}
    </li>
  );
}
