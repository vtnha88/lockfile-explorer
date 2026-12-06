// Colours for everything painted outside CSS: the tree canvas, its PNG/SVG export and the treemap SVG.
// `C` is mutated in place when the theme changes, so readers always see the current palette.
import { onThemeChange } from '../../shared/theme.js';

const DARK = {
  bg: '#0a0a0a', dot: '#1c1c1f', node: '#111113', nodeHover: '#17171a', root: '#0c1526',
  border: '#27272a', borderHover: '#3f3f46', text: '#ededed', muted: '#8b8b94', link: '#2f2f35', linkDim: '#1d1d21',
  accent: '#3b82f6', prod: '#60a5fa', dev: '#a78bfa', path: '#22c55e', cycle: '#f87171', dup: '#f59e0b', vuln: '#ef4444',
  rootBorder: '#1e3a66', chipBg: '#13213b', chipFg: '#93c5fd', cycleBg: '#3a1517', cycleFg: '#fca5a5', mutedBg: '#1c1c20',
  lodDev: '#3b2f5c', lodNode: '#2a2a30', knob: '#3f3f46', targetRing: 'rgba(34,197,94,.45)',
  added: '#4ade80', changed: '#38bdf8', major: '#fb7185', diffChipBg: '#10261a',
};
const LIGHT = {
  bg: '#fafafa', dot: '#e4e4e7', node: '#ffffff', nodeHover: '#f4f4f5', root: '#eff6ff',
  border: '#d4d4d8', borderHover: '#a1a1aa', text: '#18181b', muted: '#71717a', link: '#d4d4d8', linkDim: '#e9e9ec',
  accent: '#2563eb', prod: '#3b82f6', dev: '#8b5cf6', path: '#16a34a', cycle: '#dc2626', dup: '#d97706', vuln: '#dc2626',
  rootBorder: '#93c5fd', chipBg: '#dbeafe', chipFg: '#1d4ed8', cycleBg: '#fee2e2', cycleFg: '#b91c1c', mutedBg: '#f4f4f5',
  lodDev: '#ddd6fe', lodNode: '#d4d4d8', knob: '#a1a1aa', targetRing: 'rgba(22,163,74,.45)',
  added: '#16a34a', changed: '#0284c7', major: '#e11d48', diffChipBg: '#dcfce7',
};

/** Live palette for the current theme. */
export const C = { ...DARK };
onThemeChange((t) => Object.assign(C, t === 'light' ? LIGHT : DARK));
