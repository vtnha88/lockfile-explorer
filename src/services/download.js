// Save a generated file. Inside a claude.ai artifact the frame cannot download directly,
import { tr } from '../shared/i18n.js';
// so we go through the "downloads" capability; opened as a plain HTML file we use <a download>.
let dl = null;

export function initDownloads() {
  if (!dl) dl = window.claude?.use ? Promise.resolve(window.claude.use('downloads')).catch(() => null) : Promise.resolve(null);
  return dl;
}

export async function saveFile(filename, data) {
  const cap = await initDownloads();
  if (cap) {
    try { await cap.save({ filename, data }); return true; }
    catch (e) { if (e && e.code === 'declined') return false; throw new Error(e?.message || tr('Không lưu được file', 'Could not save the file')); }
  }
  if (window.claude) throw new Error(tr('Khung này không cho phép tải file xuống.', 'This frame does not allow downloads.'));
  const blob = data instanceof Blob ? data : new Blob([data]);
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

/** Snapshot of this page's own HTML (taken before React renders), for the standalone download. */
export const PAGE_HTML = typeof document !== 'undefined' ? captureHtml() : '';
function captureHtml() {
  const doc = document.documentElement.cloneNode(true);
  doc.querySelectorAll('script:not([data-app]), meta[http-equiv]').forEach((s) => s.remove());
  return '<!DOCTYPE html>\n' + doc.outerHTML;
}

/** Serialize an on-screen <svg> (treemap) with a solid background so it reads outside the app. */
export function svgElementToString(el, bg = '#0a0a0a') {
  const clone = el.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('font-family', 'Inter, system-ui, sans-serif');
  clone.removeAttribute('class');
  const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  r.setAttribute('width', '100%'); r.setAttribute('height', '100%'); r.setAttribute('fill', bg);
  clone.insertBefore(r, clone.firstChild);
  return new XMLSerializer().serializeToString(clone);
}

export function svgStringToPng(svg, w, h, scale = 2) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
      const ctx = cv.getContext('2d');
      ctx.scale(scale, scale); ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      cv.toBlob((b) => (b ? resolve(b) : reject(new Error(tr('Không tạo được PNG', 'Could not create PNG')))), 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(tr('Không render được SVG', 'Could not render SVG'))); };
    img.src = url;
  });
}
