// Number formatting in the current UI language.
import { locale } from './i18n.js';

export const fmt = (n) => new Intl.NumberFormat(locale()).format(n);

export function fmtBytes(b) {
  if (b < 1024) return `${b} B`;
  const units = ['KB', 'MB', 'GB'];
  let i = -1;
  do { b /= 1024; i++; } while (b >= 1024 && i < units.length - 1);
  return `${b.toFixed(b < 10 ? 2 : 1)} ${units[i]}`;
}

/** "12%" / "3.4%" for small shares, "—" when the whole is zero. */
export const pct = (part, whole) => (whole ? `${((part / whole) * 100).toFixed(part / whole < 0.1 ? 1 : 0)}%` : '—');

/** File-name-safe slug: "@acme/app" → "-acme-app". */
export const slug = (s) => String(s || 'deps').replace(/[^\w.-]+/g, '-');
