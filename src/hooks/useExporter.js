import { useState } from 'react';
import { tr } from '../shared/i18n.js';
import { slug } from '../shared/format.js';
import { packageRows, toCSV, toJSON } from '../core/report.js';
import { saveFile, svgElementToString, svgStringToPng } from '../services/download.js';

export const TREEMAP_SVG_ID = 'treemap-svg';

/**
 * Picture export of the current tab (tree: whole expanded tree via the TreeCanvas ref; treemap:
 * the on-screen SVG) and the CSV/JSON report. Errors and notices go to onError / notify.
 *   report extras: { pkgData, vulns, cmp } — whatever is loaded is included.
 */
export function useExporter({ g, bfs, tab, treeRef, extras, onError, notify }) {
  const [exporting, setExporting] = useState(false);
  const base = () => slug(g.name[0]);

  const exportImage = async (kind) => {
    if (tab === 'list') { notify(tr('Tab Danh sách không có hình để xuất — dùng Báo cáo CSV/JSON.', 'The List tab has no picture to export — use the CSV/JSON report.')); return; }
    setExporting(true);
    try {
      if (tab === 'graph') {
        const name = base() + '-dependency-tree';
        if (kind === 'svg') await saveFile(name + '.svg', new Blob([treeRef.current.exportSVG()], { type: 'image/svg+xml' }));
        else {
          const { blob, scale } = await treeRef.current.exportPNG();
          if (scale < 1) notify(tr(`Cây đang mở quá lớn nên PNG chỉ xuất ở ${Math.round(scale * 100)}% — dùng SVG để giữ nét.`, `The open tree is too large, so the PNG was exported at ${Math.round(scale * 100)}% — use SVG for full sharpness.`));
          await saveFile(name + '.png', blob);
        }
      } else {
        const el = document.getElementById(TREEMAP_SVG_ID);
        if (!el) throw new Error(tr('Chưa có treemap để xuất — hãy chọn nguồn dung lượng trước.', 'No treemap to export yet — pick a size source first.'));
        const str = svgElementToString(el), name = base() + '-treemap';
        if (kind === 'svg') await saveFile(name + '.svg', new Blob([str], { type: 'image/svg+xml' }));
        else await saveFile(name + '.png', await svgStringToPng(str, el.width.baseVal.value, el.height.baseVal.value, 2));
      }
    } catch (e) {
      onError(e.message || String(e));
    } finally {
      setExporting(false);
    }
  };

  const exportReport = async (kind) => {
    const name = base() + '-dependencies';
    try {
      // BOM so Excel opens UTF-8 (Vietnamese, scoped names) correctly
      if (kind === 'csv') await saveFile(name + '.csv', new Blob(['﻿' + toCSV(packageRows(g, bfs, extras))], { type: 'text/csv' }));
      else await saveFile(name + '.json', new Blob([toJSON(g, bfs, extras)], { type: 'application/json' }));
    } catch (e) { onError(e.message || String(e)); }
  };

  return { exporting, exportImage, exportReport };
}
