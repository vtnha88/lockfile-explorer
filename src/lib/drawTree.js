// Shared tree rendering: the live canvas, the PNG export (offscreen canvas) and the SVG export
// all go through nodeStyle(), so what you export is exactly what you see.
import { fmt } from './graph.js';
import { tr } from './i18n.js';

export const NW = 214, NH = 44, ROW = 56, COL = 268, R = 8;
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
export const C = { ...DARK };
export const applyCanvasTheme = (t) => Object.assign(C, t === 'light' ? LIGHT : DARK);
const FONT = 'Inter, system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, monospace';

export function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/** Everything about how one node looks, independent of the output medium. */
export function nodeStyle(n, s) {
  const { g, selectedKey, hl, targetIdx, hoverKey, dupMode, vulns, diff } = s;
  const i = n.idx;
  const onPath = !!(hl && hl.has(n.key));
  const isTarget = targetIdx != null && i === targetIdx;
  const sel = n.key === selectedKey;
  const dup = dupMode && g.dupCount[i] > 1;
  const hover = n.key === hoverKey;
  const dm = diff ? diff.marks.get(i) : null;
  const below = !!(diff && !n.expanded && diff.below.has(i));
  let alpha = 1;
  if (hl) alpha = onPath || isTarget ? 1 : 0.26;
  else if (dupMode && !dup && i !== 0) alpha = 0.45;
  else if (diff && !dm && !below && i !== 0) alpha = 0.4;
  let stroke = C.border, lw = 1;
  if (sel) { stroke = C.accent; lw = 2; }
  else if (onPath || isTarget) { stroke = C.path; lw = 2; }
  else if (dm) { stroke = C[dm]; lw = 2; }
  else if (dup) { stroke = C.dup; lw = 2; }
  else if (n.cycle) stroke = C.cycle;
  else if (hover) stroke = C.borderHover;
  else if (i === 0) stroke = C.rootBorder;
  let chip = null, chipBg = C.chipBg, chipFg = C.chipFg;
  if (n.cycle) { chip = tr('↻ vòng lặp', '↻ cycle'); chipBg = C.cycleBg; chipFg = C.cycleFg; }
  else if (!n.expanded && n.total > 0) { chip = `+${n.total} deps`; if (n.deduped) { chipBg = C.mutedBg; chipFg = C.muted; } }
  else if (n.expanded && n.hidden > 0) { chip = tr(`${n.hidden} ẩn`, `${n.hidden} hidden`); chipBg = C.mutedBg; chipFg = C.muted; }
  if (below && chip) { chipBg = C.diffChipBg; chipFg = C.added; chip = '± ' + chip; }
  let sub = i === 0 ? `root · ${fmt(g.meta.packages)} ${tr('gói', 'packages')}` : (g.version[i] || '—') + (g.dev[i] ? ' · dev' : '');
  if (dup) sub += ` · ${g.dupCount[i]} ${tr('bản', 'versions')}`;
  if (dm) sub += dm === 'added' ? ` · ${tr('mới', 'new')}` : dm === 'major' ? ` · ${tr('lên major', 'major')}` : ` · ${tr('đổi bản', 'updated')}`;
  const v = vulns && vulns.get(i);
  return {
    alpha, stroke, lw, dashed: n.cycle || n.deduped, onPath, isTarget,
    fill: i === 0 ? C.root : hover ? C.nodeHover : C.node,
    lodFill: sel ? C.accent : onPath || isTarget ? C.path : v ? C.vuln : dup ? C.dup : n.cycle ? C.cycle : g.dev[i] ? C.lodDev : i === 0 ? C.accent : C.lodNode,
    dot: n.cycle ? C.cycle : g.dev[i] ? C.dev : C.prod,
    chip, chipBg, chipFg, sub, name: g.name[i], bold: i === 0, expanded: n.expanded,
    vuln: v && v.ids.length ? v.ids.length : 0,
  };
}

export function makeTextFitter() {
  const cache = new Map();
  return (ctx, s, maxW) => {
    if (cache.size > 30000) cache.clear();
    const key = ctx.font + '|' + maxW + '|' + s;
    let r = cache.get(key);
    if (r !== undefined) return r;
    if (ctx.measureText(s).width <= maxW) r = s;
    else {
      let lo = 0, hi = s.length;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ctx.measureText(s.slice(0, m) + '…').width <= maxW) lo = m; else hi = m - 1; }
      r = s.slice(0, lo) + '…';
    }
    cache.set(key, r);
    return r;
  };
}

const bez = (ctx, sx, sy, tx, ty) => { const mx = (sx + tx) / 2; ctx.moveTo(sx, sy); ctx.bezierCurveTo(mx, sy, mx, ty, tx, ty); };

/**
 * Draw links + nodes in world coordinates (caller sets the transform).
 * Uses o.cx/o.cy as positions, culls against view, returns how many nodes were drawn.
 */
export function drawScene(ctx, list, byKey, s, view, fit) {
  const { x0, x1, y0, y1, k } = view;
  const hlLinks = [];
  ctx.beginPath();
  for (const o of list) {
    if (!o.pk) continue;
    const p = byKey.get(o.pk);
    const sx = p.cx + NW, sy = p.cy, tx = o.cx, ty = o.cy;
    if (tx < x0 || sx > x1 + NW || Math.max(sy, ty) < y0 || Math.min(sy, ty) > y1) continue;
    if (s.hl && s.hl.has(o.n.key)) { hlLinks.push(sx, sy, tx, ty); continue; }
    bez(ctx, sx, sy, tx, ty);
  }
  ctx.lineWidth = Math.max(1.2, 1 / k);
  ctx.strokeStyle = s.hl ? C.linkDim : C.link;
  ctx.stroke();
  if (hlLinks.length) {
    ctx.beginPath();
    for (let i = 0; i < hlLinks.length; i += 4) bez(ctx, hlLinks[i], hlLinks[i + 1], hlLinks[i + 2], hlLinks[i + 3]);
    ctx.lineWidth = Math.max(2.5, 2 / k); ctx.strokeStyle = C.path; ctx.stroke();
  }

  const lod = k < 0.42;
  let drawn = 0;
  for (const o of list) {
    const x = o.cx, y = o.cy - NH / 2;
    if (x > x1 || x < x0 || y > y1 || y < y0) continue;
    drawn++;
    const st = nodeStyle(o.n, s);
    ctx.globalAlpha = st.alpha;
    if (lod) { ctx.fillStyle = st.lodFill; ctx.fillRect(x, y, NW, NH); continue; }
    rrect(ctx, x, y, NW, NH, R);
    ctx.fillStyle = st.fill; ctx.fill();
    if (st.dashed) ctx.setLineDash([4, 3]);
    ctx.lineWidth = st.lw; ctx.strokeStyle = st.stroke; ctx.stroke();
    if (st.dashed) ctx.setLineDash([]);
    if (st.isTarget) { rrect(ctx, x - 4, y - 4, NW + 8, NH + 8, R + 3); ctx.lineWidth = 1; ctx.strokeStyle = C.targetRing; ctx.stroke(); }

    ctx.beginPath(); ctx.arc(x + 14, y + 14, 3.5, 0, Math.PI * 2); ctx.fillStyle = st.dot; ctx.fill();

    let chipW = 0;
    if (st.chip) {
      ctx.font = `600 11px ${FONT}`;
      chipW = ctx.measureText(st.chip).width + 14;
      const cx = x + NW - 8 - chipW, cy = y + NH / 2 - 9;
      rrect(ctx, cx, cy, chipW, 18, 9); ctx.fillStyle = st.chipBg; ctx.fill();
      ctx.fillStyle = st.chipFg; ctx.textBaseline = 'middle'; ctx.fillText(st.chip, cx + 7, cy + 9.5);
    }
    if (st.expanded) { ctx.beginPath(); ctx.arc(x + NW, o.cy, 3.5, 0, Math.PI * 2); ctx.fillStyle = st.onPath ? C.path : C.knob; ctx.fill(); }

    const tw = NW - 26 - (chipW ? chipW + 14 : 12);
    ctx.textBaseline = 'alphabetic';
    ctx.font = `${st.bold ? 600 : 500} 13px ${FONT}`;
    ctx.fillStyle = C.text;
    ctx.fillText(fit(ctx, st.name, tw), x + 24, y + 19);
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = C.muted;
    ctx.fillText(fit(ctx, st.sub, tw), x + 24, y + 34);

    if (st.vuln) {
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(x + NW - 2, y + 2, 9, 0, Math.PI * 2);
      ctx.fillStyle = C.vuln; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.bg; ctx.stroke();
      ctx.font = `700 11px ${FONT}`; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(st.vuln > 9 ? '9+' : String(st.vuln), x + NW - 2, y + 2.5);
      ctx.textAlign = 'start';
    }
  }
  ctx.globalAlpha = 1;
  return drawn;
}

export function bounds(list) {
  let minY = Infinity, maxY = -Infinity, maxX = 0;
  for (const o of list) { minY = Math.min(minY, o.y); maxY = Math.max(maxY, o.y); maxX = Math.max(maxX, o.x); }
  return { minY, maxY, bw: maxX + NW, bh: maxY - minY + NH };
}

const PAD = 40, HEAD = 56;

function headerText(s, list) {
  const g = s.g;
  const d = new Date();
  const date = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  return [`${g.name[0]} — ${tr('cây dependencies', 'dependency tree')}`, tr(`${fmt(list.length)} nút đang mở · ${fmt(g.meta.packages)} gói · ${g.meta.format} · xuất ngày ${date}`, `${fmt(list.length)} open nodes · ${fmt(g.meta.packages)} packages · ${g.meta.format} · exported ${d.toISOString().slice(0, 10)}`)];
}

/** Full expanded tree → PNG blob at up to 2×. Tries a large canvas first, then the size every browser accepts. */
export async function exportTreePNG(list, byKey, s) {
  for (const [side, area] of [[32000, 200e6], [16000, 16e6]]) {
    const r = await renderPNG(list, byKey, s, side, area);
    if (r) return r;
  }
  throw new Error(tr('Trình duyệt không tạo được PNG cho cây lớn như vậy — hãy dùng SVG.', 'The browser cannot make a PNG of a tree this large — use SVG instead.'));
}

function renderPNG(list, byKey, s, maxSide, maxArea) {
  const { minY, bw, bh } = bounds(list);
  const W = bw + PAD * 2, H = bh + PAD * 2 + HEAD;
  const scale = Math.min(2, maxSide / W, maxSide / H, Math.sqrt(maxArea / (W * H)));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.floor(W * scale)); cv.height = Math.max(1, Math.floor(H * scale));
  const ctx = cv.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.scale(scale, scale);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  const [t1, t2] = headerText(s, list);
  ctx.font = `600 18px ${FONT}`; ctx.fillStyle = C.text; ctx.fillText(t1, PAD, PAD + 4);
  ctx.font = `13px ${FONT}`; ctx.fillStyle = C.muted; ctx.fillText(t2, PAD, PAD + 26);
  ctx.translate(PAD, PAD + HEAD - minY + NH / 2);
  for (const o of list) { o.cx = o.x; o.cy = o.y; }
  drawScene(ctx, list, byKey, { ...s, hoverKey: null }, { x0: -1e9, x1: 1e9, y0: -1e9, y1: 1e9, k: 1 }, makeTextFitter());
  return new Promise((res) => cv.toBlob((b) => res(b ? { blob: b, scale } : null), 'image/png'));
}

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clipText = (str, px, size) => { const n = Math.floor(px / (size * 0.58)); return str.length > n ? str.slice(0, Math.max(1, n - 1)) + '…' : str; };

/** Full expanded tree → standalone SVG string (vector, scales for reports/slides). */
export function exportTreeSVG(list, byKey, s) {
  const { minY, bw, bh } = bounds(list);
  const W = bw + PAD * 2, H = bh + PAD * 2 + HEAD;
  const oy = PAD + HEAD - minY + NH / 2;
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Inter, system-ui, sans-serif">`);
  out.push(`<rect width="100%" height="100%" fill="${C.bg}"/>`);
  const [t1, t2] = headerText(s, list);
  out.push(`<text x="${PAD}" y="${PAD + 4}" font-size="18" font-weight="600" fill="${C.text}">${esc(t1)}</text>`);
  out.push(`<text x="${PAD}" y="${PAD + 26}" font-size="13" fill="${C.muted}">${esc(t2)}</text>`);
  out.push(`<g transform="translate(${PAD},${oy})">`);
  const norm = [], hot = [];
  for (const o of list) {
    if (!o.pk) continue;
    const p = byKey.get(o.pk);
    const sx = p.x + NW, sy = p.y, tx = o.x, ty = o.y, mx = (sx + tx) / 2;
    (s.hl && s.hl.has(o.n.key) ? hot : norm).push(`M${sx} ${sy}C${mx} ${sy} ${mx} ${ty} ${tx} ${ty}`);
  }
  out.push(`<path d="${norm.join('')}" fill="none" stroke="${s.hl ? C.linkDim : C.link}" stroke-width="1.2"/>`);
  if (hot.length) out.push(`<path d="${hot.join('')}" fill="none" stroke="${C.path}" stroke-width="2.5"/>`);
  for (const o of list) {
    const st = nodeStyle(o.n, { ...s, hoverKey: null });
    const x = o.x, y = o.y - NH / 2;
    out.push(`<g transform="translate(${x},${y})"${st.alpha < 1 ? ` opacity="${st.alpha}"` : ''}>`);
    out.push(`<rect width="${NW}" height="${NH}" rx="${R}" fill="${st.fill}" stroke="${st.stroke}" stroke-width="${st.lw}"${st.dashed ? ' stroke-dasharray="4 3"' : ''}/>`);
    if (st.isTarget) out.push(`<rect x="-4" y="-4" width="${NW + 8}" height="${NH + 8}" rx="${R + 3}" fill="none" stroke="${C.targetRing}"/>`);
    out.push(`<circle cx="14" cy="14" r="3.5" fill="${st.dot}"/>`);
    let chipW = 0;
    if (st.chip) {
      chipW = st.chip.length * 6.4 + 14;
      const cx = NW - 8 - chipW;
      out.push(`<rect x="${cx}" y="${NH / 2 - 9}" width="${chipW}" height="18" rx="9" fill="${st.chipBg}"/><text x="${cx + 7}" y="${NH / 2 + 4}" font-size="11" font-weight="600" fill="${st.chipFg}">${esc(st.chip)}</text>`);
    }
    if (st.expanded) out.push(`<circle cx="${NW}" cy="${NH / 2}" r="3.5" fill="${st.onPath ? C.path : C.knob}"/>`);
    const tw = NW - 26 - (chipW ? chipW + 14 : 12);
    out.push(`<text x="24" y="19" font-size="13" font-weight="${st.bold ? 600 : 500}" fill="${C.text}">${esc(clipText(st.name, tw, 13))}</text>`);
    out.push(`<text x="24" y="34" font-size="11" font-family='"JetBrains Mono", ui-monospace, monospace' fill="${C.muted}">${esc(clipText(st.sub, tw, 11))}</text>`);
    if (st.vuln) out.push(`<circle cx="${NW - 2}" cy="2" r="9" fill="${C.vuln}" stroke="${C.bg}" stroke-width="2" opacity="1"/><text x="${NW - 2}" y="6" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${st.vuln > 9 ? '9+' : st.vuln}</text>`);
    out.push('</g>');
  }
  out.push('</g></svg>');
  return out.join('');
}
