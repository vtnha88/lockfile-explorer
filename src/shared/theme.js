// Light/dark theme. Sets <html data-theme>, which flips the Tailwind palettes (CSS variables,
// see tailwind.config.cjs). Code that paints outside CSS (the tree canvas) subscribes with onThemeChange.
import { readStore, writeStore } from './storage.js';

const KEY = 'lockfile-explorer:theme';
const prefersLight = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: light)').matches;
let theme = readStore(KEY) || (prefersLight ? 'light' : 'dark');
const listeners = new Set();

export const getTheme = () => theme;

export function setTheme(t, persist = true) {
  theme = t === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  for (const fn of listeners) fn(theme);
  if (persist) writeStore(KEY, theme);
}

/** Calls fn now and on every change. Returns an unsubscribe function. */
export function onThemeChange(fn) {
  listeners.add(fn);
  fn(theme);
  return () => listeners.delete(fn);
}
