// Small presentational building blocks shared by every screen. They hold no app state.
import { X, Copy, Check } from 'lucide-react';
import { useCopy } from '../../hooks/useCopy.js';
import { tr } from '../../shared/i18n.js';

/** Square icon-only button; `label` is both the tooltip and the accessible name. */
export function IconButton({ label, onClick, children, size = 'h-9 w-9', className = '' }) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label}
      className={`grid ${size} place-items-center rounded-md text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100 ${className}`}>
      {children}
    </button>
  );
}

/** Copies `text` (a string, or a function read at click time) and briefly shows a check mark. */
export function CopyButton({ text, label, icon = Copy, size = 16, className }) {
  const { copied, copy } = useCopy();
  const Icon = icon;
  return (
    <IconButton label={label} onClick={() => copy(typeof text === 'function' ? text() : text)} className={className}>
      {copied ? <Check size={size} className="text-green-400" /> : <Icon size={size} />}
    </IconButton>
  );
}

const TONES = {
  amber: 'border-amber-500/60 bg-amber-500/10 text-amber-200',
  sky: 'border-sky-500/60 bg-sky-500/10 text-sky-300',
  red: 'border-red-500/60 bg-red-500/10 text-red-200',
};

/** Toolbar button; `pressed` gives it the tone's highlighted look. */
export function ToolbarButton({ pressed, tone = 'amber', onClick, title, children }) {
  return (
    <button type="button" onClick={onClick} title={title} aria-pressed={pressed}
      className={`flex h-9 items-center gap-1.5 rounded-md border px-3 text-[13px] ${pressed ? TONES[tone] : 'border-neutral-800 text-neutral-300 hover:border-neutral-600 hover:text-neutral-50'}`}>
      {children}
    </button>
  );
}

/**
 * Pick-one control. options: [[id, text, Icon?]]. role 'tablist' (views) or 'radiogroup' (settings).
 * `labelClass` lets icon+text options hide the text on narrow screens.
 */
export function Segmented({ options, value, onChange, role = 'radiogroup', label, size = 'h-7 px-2.5 text-[12px]', labelClass = '' }) {
  const itemRole = role === 'tablist' ? 'tab' : 'radio';
  return (
    <div className="flex rounded-md border border-neutral-800 p-0.5" role={role} aria-label={label}>
      {options.map(([id, text, Icon]) => {
        const on = value === id;
        return (
          <button key={id} type="button" role={itemRole} aria-selected={itemRole === 'tab' ? on : undefined} aria-checked={itemRole === 'radio' ? on : undefined}
            onClick={() => onChange(id)}
            className={`flex items-center gap-1.5 rounded ${size} ${on ? 'bg-neutral-800 text-neutral-50' : 'text-neutral-400 hover:text-neutral-100'}`}>
            {Icon && <Icon size={14} />}<span className={labelClass}>{text}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Rounded label. tone: any Tailwind classes for border/background/text. */
export const Badge = ({ className = 'border-neutral-700 text-neutral-300', children }) => (
  <span className={`whitespace-nowrap rounded-full border px-1.5 text-[11px] ${className}`}>{children}</span>
);

/** Section heading used inside side panels. */
export const SectionTitle = ({ icon: Icon, children, className = 'text-neutral-400' }) => (
  <h3 className={`mb-1.5 flex items-center gap-1.5 text-[12px] font-medium ${className}`}>{Icon && <Icon size={13} />}{children}</h3>
);

/** Floating panel over the tree (duplicates, comparison): header with icon, title, subtitle, close. */
export function FloatingPanel({ icon: Icon, tone, title, subtitle, onClose, closeLabel, label, width = 'w-[min(360px,calc(100%-24px))]', children }) {
  return (
    <section aria-label={label}
      className={`absolute left-3 top-12 z-20 flex max-h-[calc(100%-120px)] ${width} flex-col rounded-lg border bg-neutral-950/95 shadow-2xl backdrop-blur ${tone.border}`}>
      <header className="flex items-start gap-2 border-b border-neutral-800 px-3 py-2.5">
        <Icon size={15} className={`mt-0.5 ${tone.icon}`} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-semibold text-neutral-100">{title}</h3>
          {subtitle && <p className="text-[12px] text-neutral-500">{subtitle}</p>}
        </div>
        <IconButton label={closeLabel || tr('Đóng', 'Close')} onClick={onClose} size="h-8 w-8"><X size={15} /></IconButton>
      </header>
      {children}
    </section>
  );
}

/** Text filter input used by lists and panels. */
export const FilterInput = ({ value, onChange, className = '' }) => (
  <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={tr('Lọc theo tên', 'Filter by name')} aria-label={tr('Lọc theo tên', 'Filter by name')}
    className={`h-8 w-full rounded border border-neutral-700 bg-neutral-950 px-2 text-[16px] text-neutral-100 outline-none placeholder:text-neutral-500 focus:border-blue-500 sm:text-[12px] ${className}`} />
);
