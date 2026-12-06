// Tiny i18n: tr('tiếng Việt', 'English'). Language lives in a module variable shared by
// the UI and (separately) the worker; App re-renders everything when it changes.
const KEY = 'lockfile-explorer:lang';
const saved = typeof localStorage !== 'undefined' ? (() => { try { return localStorage.getItem(KEY); } catch { return null; } })() : null;
const guess = typeof navigator !== 'undefined' && !/^vi/i.test(navigator.language || '') ? 'en' : 'vi';
let lang = saved === 'en' || saved === 'vi' ? saved : guess;

export const getLang = () => lang;
export function setLang(l, persist = true) {
  lang = l === 'en' ? 'en' : 'vi';
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  if (persist) try { localStorage.setItem(KEY, lang); } catch { /* storage refused */ }
}
export const tr = (vi, en) => (lang === 'en' ? en : vi);
export const locale = () => (lang === 'en' ? 'en-US' : 'vi-VN');

/** Parse warnings are stored as { code, n } so they follow language switches. */
export function warningText(w) {
  switch (w.code) {
    case 'heuristicRoot': return tr('Lockfile không ghi dependencies trực tiếp — đã suy ra từ các gói không bị gói nào phụ thuộc. Thả kèm package.json để chính xác hơn.', 'The lockfile does not list direct dependencies — inferred them from packages nothing depends on. Add package.json for accuracy.');
    case 'noDevInfo': return tr('Không có thông tin devDependencies (thả kèm package.json để lọc dev).', 'No devDependencies info (add package.json to filter dev).');
    case 'unresolved': return tr(`${w.n} phụ thuộc không tìm thấy trong lockfile (bỏ qua).`, `${w.n} dependencies not found in the lockfile (skipped).`);
    case 'orphans': return tr(`${w.n} gói không nối tới root (extraneous).`, `${w.n} packages not reachable from root (extraneous).`);
    default: return String(w.code || w);
  }
}
