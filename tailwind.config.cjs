/** @type {import('tailwindcss').Config} */
// Palettes are CSS variables: dark theme uses the stock scales, light theme mirrors them
// (50↔950, 100↔900 … 500 stays) so every existing class works in both themes.
const tw = require('tailwindcss/colors');
const NAMES = ['neutral', 'blue', 'red', 'green', 'amber', 'violet', 'orange', 'yellow'];
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return `${n >> 16} ${(n >> 8) & 255} ${n & 255}`; };
const colors = {}, dark = {}, light = {};
for (const c of NAMES) {
  colors[c] = {};
  SHADES.forEach((s, k) => {
    const v = `--c-${c}-${s}`;
    colors[c][s] = `rgb(var(${v}) / <alpha-value>)`;
    dark[v] = rgb(tw[c][s]);
    light[v] = rgb(tw[c][SHADES[SHADES.length - 1 - k]]);
  });
}
// light ground slightly warmer than pure white
light['--c-neutral-950'] = '250 250 250';
light['--c-neutral-900'] = '244 244 245';
module.exports = {
  content: ['./src/**/*.{js,jsx}'],
  theme: { extend: { colors, fontFamily: { mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'] } } },
  plugins: [({ addBase }) => addBase({ ':root': dark, '[data-theme="light"]': light })],
};
