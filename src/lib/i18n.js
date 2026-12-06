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
