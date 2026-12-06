// Tiny i18n: every UI string is written in place as tr('tiếng Việt', 'English').
// The language lives in a module variable; the UI and the worker each hold their own copy
// (the worker gets it with every request). App re-renders everything when it changes.
import { readStore, writeStore } from './storage.js';

const KEY = 'lockfile-explorer:lang';
const saved = readStore(KEY);
const guess = typeof navigator !== 'undefined' && !/^vi/i.test(navigator.language || '') ? 'en' : 'vi';
let lang = saved === 'en' || saved === 'vi' ? saved : guess;

export const getLang = () => lang;
export function setLang(l, persist = true) {
  lang = l === 'en' ? 'en' : 'vi';
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  if (persist) writeStore(KEY, lang);
}
export const tr = (vi, en) => (lang === 'en' ? en : vi);
export const locale = () => (lang === 'en' ? 'en-US' : 'vi-VN');

/** Parse warnings are stored as { code, n } (see core/parsers/finalize.js) so they follow language switches. */
export function warningText(w) {
  switch (w.code) {
    case 'heuristicRoot': return tr('Lockfile không ghi dependencies trực tiếp — đã suy ra từ các gói không bị gói nào phụ thuộc. Thả kèm package.json để chính xác hơn.', 'The lockfile does not list direct dependencies — inferred them from packages nothing depends on. Add package.json for accuracy.');
    case 'noDevInfo': return tr('Không có thông tin devDependencies (thả kèm package.json để lọc dev).', 'No devDependencies info (add package.json to filter dev).');
    case 'unresolved': return tr(`${w.n} phụ thuộc không tìm thấy trong lockfile (bỏ qua).`, `${w.n} dependencies not found in the lockfile (skipped).`);
    case 'orphans': return tr(`${w.n} gói không nối tới root (extraneous).`, `${w.n} packages not reachable from root (extraneous).`);
    default: return String(w.code || w);
  }
}
