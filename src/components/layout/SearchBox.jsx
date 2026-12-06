import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { searchPackages } from '../../core/graph.js';
import { tr } from '../../shared/i18n.js';

/**
 * Type a package name → after a short pause the best match is revealed automatically
 * (path from root highlighted). ↑/↓/Enter pick another match, Esc clears.
 */
export default function SearchBox({ g, bfs, onPick, onClear }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const matches = useMemo(() => searchPackages(g, bfs, q), [g, bfs, q]);
  const autoRef = useRef(0);

  useEffect(() => {
    clearTimeout(autoRef.current);
    if (!q.trim()) return;
    autoRef.current = setTimeout(() => { if (matches[0]) onPick(matches[0].idx); }, 320);
    return () => clearTimeout(autoRef.current);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') { e.preventDefault(); inputRef.current?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pick = (m) => { clearTimeout(autoRef.current); onPick(m.idx); setOpen(false); };
  const clear = () => { setQ(''); setOpen(false); onClear(); };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, matches.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && matches[active]) { e.preventDefault(); pick(matches[active]); }
    else if (e.key === 'Escape') { clear(); inputRef.current.blur(); }
  };

  return (
    <div className="relative w-full min-w-[200px] sm:w-[300px]">
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
      <input
        id="pkg-search"
        ref={inputRef}
        value={q}
        onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        placeholder={tr('Tìm gói, ví dụ lodash', 'Search packages, e.g. lodash')}
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={open && matches.length > 0}
        aria-controls="pkg-search-list"
        className="h-9 w-full rounded-md border border-neutral-800 bg-neutral-900 pl-9 pr-16 text-[16px] text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-600 focus:outline-none focus:ring-2 focus:ring-blue-500/40 sm:text-[14px]"
      />
      {q ? (
        <button onClick={clear} className="absolute right-1 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100" aria-label={tr('Xoá tìm kiếm', 'Clear search')}><X size={15} /></button>
      ) : (
        <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-neutral-700 px-1.5 font-mono text-[11px] text-neutral-500">/</kbd>
      )}
      {open && q.trim() && (
        <ul id="pkg-search-list" role="listbox" className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 max-h-[320px] overflow-y-auto rounded-md border border-neutral-800 bg-neutral-950 py-1 shadow-2xl">
          {matches.length === 0 && <li className="px-3 py-2 text-[13px] text-neutral-500">{tr('Không có gói nào khớp', 'No package matches')} “{q}”.</li>}
          {matches.map((m, k) => (
            <li key={m.idx} role="option" aria-selected={k === active}>
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(m)}
                onMouseEnter={() => setActive(k)}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] ${k === active ? 'bg-neutral-800/80' : ''}`}>
                <i className={`h-1.5 w-1.5 shrink-0 rounded-full ${g.dev[m.idx] ? 'bg-violet-400' : 'bg-blue-400'}`} />
                <span className="min-w-0 flex-1 truncate text-neutral-100">{g.name[m.idx]}</span>
                <span className="whitespace-nowrap font-mono text-[12px] text-neutral-500">{g.version[m.idx]}</span>
                <span className="whitespace-nowrap text-[12px] text-neutral-500">{m.dist === 999 ? tr('ẩn (dev)', 'hidden (dev)') : `${tr('độ sâu', 'depth')} ${m.dist}`}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
