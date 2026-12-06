// Tiny i18n. Every UI string is written in English where it is used:
//   tr('Expand to depth')
//   tr('{0} packages', [count])           {0}, {1}… are filled from the array
// Other languages map the English text to a translation (src/locales/<lang>.js); a missing entry
// falls back to English. English is the default language.
//
// The language lives in a module variable; the UI and the worker each hold their own copy
// (the worker gets it with every request). App re-renders everything when it changes.
import { readStore, writeStore } from './storage.js';
import vi from '../locales/vi.js';

const CATALOGS = { vi };

const KEY = 'lockfile-explorer:lang';
const saved = readStore(KEY);
let lang = saved === 'vi' ? 'vi' : 'en';

export const getLang = () => lang;
export function setLang(l, persist = true) {
  lang = l === 'en' ? 'en' : 'vi';
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  if (persist) writeStore(KEY, lang);
}
/** Translate an English UI string into the current language and fill in {0}, {1}… from `vars`. */
export function tr(en, vars) {
  const text = (CATALOGS[lang] && CATALOGS[lang][en]) || en;
  return vars ? text.replace(/\{(\d+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k]))) : text;
}
export const locale = () => (lang === 'en' ? 'en-US' : 'vi-VN');

/** Parse warnings are stored as { code, n } (see core/parsers/finalize.js) so they follow language switches. */
export function warningText(w) {
  switch (w.code) {
    case 'heuristicRoot': return tr('The lockfile does not list direct dependencies — inferred them from packages nothing depends on. Add package.json for accuracy.');
    case 'noDevInfo': return tr('No devDependencies info (add package.json to filter dev).');
    case 'unresolved': return tr('{0} dependencies not found in the lockfile (skipped).', [w.n]);
    case 'orphans': return tr('{0} packages not reachable from root (extraneous).', [w.n]);
    default: return String(w.code || w);
  }
}
