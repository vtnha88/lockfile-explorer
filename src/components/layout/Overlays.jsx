// Messages and layers drawn over the main area.
import { AlertTriangle, X, Loader2, ShieldAlert, Download, Upload } from 'lucide-react';
import { tr } from '../../shared/i18n.js';

/** Amber banner at the top of the view (errors, notices, node-limit warning). */
export function NoticeBanner({ text, onDismiss }) {
  if (!text) return null;
  return (
    <div className="absolute left-1/2 top-3 z-20 flex w-[min(560px,calc(100%-24px))] -translate-x-1/2 items-start gap-2 rounded-md border border-amber-500/30 bg-neutral-950/95 px-3 py-2 text-[13px] text-amber-100 shadow-xl" role="status">
      <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
      <span className="flex-1">{text}</span>
      <button onClick={onDismiss} className="text-neutral-400 hover:text-neutral-100" aria-label={tr('Đóng thông báo', 'Dismiss')}><X size={14} /></button>
    </div>
  );
}

export function BusyOverlay({ progress }) {
  return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-black/60">
      <span className="flex items-center gap-2 rounded-md border border-neutral-800 bg-neutral-950 px-4 py-2 text-[14px]"><Loader2 size={16} className="animate-spin text-blue-400" />{progress || tr('Đang xử lý…', 'Processing…')}</span>
    </div>
  );
}

/** Full-window drop target shown while a file is dragged over an already-loaded app. */
export function DropOverlay({ onDrop, onLeave }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm"
      onDragOver={(e) => e.preventDefault()} onDragLeave={onLeave}
      onDrop={(e) => { e.preventDefault(); onLeave(); if (e.dataTransfer.files.length) onDrop([...e.dataTransfer.files]); }}>
      <div className="pointer-events-none rounded-xl border border-dashed border-blue-500 px-10 py-8 text-center">
        <Upload className="mx-auto text-blue-400" />
        <p className="mt-2 text-[16px] text-neutral-100">{tr('Thả lockfile để thay dữ liệu hiện tại', 'Drop a lockfile to replace the current data')}</p>
      </div>
    </div>
  );
}

/** OSV scan failed: explain why (blocked network vs. API error) and offer the way out. */
export function ScanAlert({ osv, onSaveStandalone }) {
  const { status, msg } = osv.scan;
  if (!osv.on || (status !== 'blocked' && status !== 'error')) return null;
  return (
    <div className="absolute bottom-16 left-1/2 z-20 w-[min(560px,calc(100%-24px))] -translate-x-1/2 rounded-md border border-red-500/30 bg-neutral-950/95 px-3 py-2.5 text-[13px] text-neutral-200 shadow-xl" role="alert">
      <p className="flex items-start gap-2"><ShieldAlert size={15} className="mt-0.5 shrink-0 text-red-400" />
        {status === 'blocked'
          ? <span>{tr('Không kết nối được tới api.osv.dev. Bên trong khung artifact của Claude, trình duyệt chặn mọi kết nối ra ngoài, nên hãy tải bản HTML độc lập và mở nó trực tiếp trên máy để quét.', 'Could not reach api.osv.dev. Inside Claude’s artifact frame the browser blocks all outbound requests, so download the standalone HTML and open it directly on your machine to scan.')}</span>
          : <span>{tr('OSV.dev báo lỗi', 'OSV.dev error')}: {msg}. {tr('Thử lại sau ít phút.', 'Try again in a few minutes.')}</span>}
      </p>
      <div className="mt-2 flex flex-wrap gap-2 pl-6">
        {status === 'blocked' && <button onClick={onSaveStandalone} className="flex h-8 items-center gap-1.5 rounded bg-neutral-100 px-3 text-[13px] font-medium text-neutral-950 hover:bg-neutral-200"><Download size={14} />{tr('Tải bản standalone (.html)', 'Download standalone (.html)')}</button>}
        <button onClick={osv.retry} className="h-8 rounded border border-neutral-700 px-3 text-neutral-300 hover:border-neutral-500">{tr('Thử lại', 'Retry')}</button>
        <button onClick={osv.toggle} className="h-8 rounded px-3 text-neutral-400 hover:text-neutral-100">{tr('Tắt quét', 'Stop scanning')}</button>
      </div>
    </div>
  );
}
