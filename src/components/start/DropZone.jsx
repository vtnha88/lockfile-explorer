import { useRef, useState } from 'react';
import { Upload, FlaskConical, ShieldCheck, Loader2, AlertTriangle, FileJson } from 'lucide-react';
import { tr } from '../../shared/i18n.js';

const FORMATS = ['package-lock.json v1–v3', 'yarn.lock v1', 'Yarn Berry', 'pnpm-lock.yaml v5–v9', 'bun.lock'];

/** Start screen: drop or pick a lockfile (+ optional package.json), or load the sample. */
export default function DropZone({ onFiles, onSample, busy, progress, error }) {
  const [over, setOver] = useState(false);
  const inputRef = useRef(null);
  const drop = (e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]); };

  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-1 flex-col justify-center px-4 py-10 sm:px-6">
      <h1 className="text-[32px] font-semibold leading-[1.08] tracking-[-0.02em] text-neutral-50 sm:text-[40px]" style={{ textWrap: 'balance' }}>
        {tr('Xem cây phụ thuộc của dự án từ lockfile', 'See your project’s dependency tree from its lockfile')}
      </h1>
      <p className="mt-3 max-w-[620px] text-[16px] text-neutral-400">
        {tr('Thả file vào đây để xem gói nào kéo theo gói nào, truy vết một gói tới root và tìm nhánh làm phình', 'Drop a file here to see which package pulls in which, trace any package back to the root and find the branches that bloat')} <code className="rounded bg-neutral-900 px-1 font-mono text-[14px] text-neutral-300">node_modules</code>.
      </p>

      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={`mt-8 flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors ${over ? 'border-blue-500 bg-blue-500/5' : 'border-neutral-700 bg-neutral-950'}`}
      >
        {busy ? (
          <div className="flex flex-col items-center gap-3 text-neutral-300" role="status">
            <Loader2 size={30} className="animate-spin text-blue-400" />
            <p className="text-[15px]">{progress || tr('Đang xử lý…', 'Processing…')}</p>
            <p className="text-[13px] text-neutral-500">{tr('Chạy trong Web Worker — giao diện không bị khoá.', 'Runs in a Web Worker — the UI stays responsive.')}</p>
          </div>
        ) : (
          <>
            <div className="grid h-12 w-12 place-items-center rounded-full border border-neutral-700 bg-neutral-900 text-neutral-300"><Upload size={20} /></div>
            <p className="mt-4 text-[16px] text-neutral-200">{tr('Kéo thả', 'Drop')} <b className="font-semibold">package-lock.json</b>, <b className="font-semibold">yarn.lock</b> {tr('hoặc', 'or')} <b className="font-semibold">pnpm-lock.yaml</b></p>
            <p className="mt-1 text-[13px] text-neutral-500">{tr('Có thể thả kèm package.json để biết chính xác devDependencies của yarn.lock', 'Add package.json alongside to get exact devDependencies for yarn.lock')}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <button onClick={onSample} className="flex h-11 items-center gap-2 rounded-md bg-neutral-50 px-4 text-[14px] font-medium text-neutral-950 hover:bg-neutral-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">
                <FlaskConical size={16} />{tr('Load Sample Data (~500 gói)', 'Load Sample Data (~500 packages)')}
              </button>
              <button onClick={() => inputRef.current.click()} className="flex h-11 items-center gap-2 rounded-md border border-neutral-700 px-4 text-[14px] text-neutral-200 hover:border-neutral-500 hover:bg-neutral-900">
                <FileJson size={16} />{tr('Chọn file…', 'Choose files…')}
              </button>
              <input ref={inputRef} id="file-input" type="file" multiple accept=".json,.lock,.yaml,.yml,application/json,text/plain" className="hidden"
                onChange={(e) => { if (e.target.files.length) onFiles([...e.target.files]); e.target.value = ''; }} />
            </div>
          </>
        )}
        {error && !busy && (
          <p className="mt-6 flex max-w-[560px] items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-left text-[13px] text-red-200" role="alert">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />{error}
          </p>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[13px] text-neutral-500">
        <span className="flex items-center gap-1.5"><ShieldCheck size={15} className="text-green-500" />{tr('Xử lý 100% trong trình duyệt — file không rời khỏi máy bạn.', 'Processed 100% in your browser — files never leave your machine.')}</span>
        <span className="flex flex-wrap gap-1.5">
          {FORMATS.map((f) => <span key={f} className="rounded-full border border-neutral-800 px-2 py-0.5 text-neutral-400">{f}</span>)}
        </span>
      </div>
    </div>
  );
}
