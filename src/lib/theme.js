// Light/dark theme: <html data-theme>, Tailwind palettes flip via CSS variables (see tailwind.config.cjs),
// canvas colours come from drawTree's C palette.
import { applyCanvasTheme } from './drawTree.js';
const KEY = 'lockfile-explorer:theme';
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let theme = read() || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');

export const getTheme = () => theme;
export function setTheme(t, persist = true) {
  theme = t === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  applyCanvasTheme(theme);
  if (persist) try { localStorage.setItem(KEY, theme); } catch { /* storage refused */ }
}
