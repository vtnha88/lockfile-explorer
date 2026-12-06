// Size data source for the treemap: the picker (node_modules folder or npm registry) and the
// one-line summary shown once data is loaded. Data itself comes from services/packageData.js.
import { HardDrive, FolderOpen, CloudDownload, Loader2 } from 'lucide-react';
import { tr } from '../../shared/i18n.js';
import { fmt, fmtBytes } from '../../shared/format.js';

/** Where the size figures came from, coverage, and a way to switch source. */
export function SizeSourceLine({ data, onClear }) {
  const src = data.source === 'disk' ? tr('measured from node_modules') : 'npm registry';
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-neutral-500">
      <span className="flex items-center gap-1"><HardDrive size={12} />{tr('Source')}: {src}</span>
      <span>{tr('{0}/{1} packages have data', [fmt(data.known), fmt(data.total)])}</span>
      {data.source === 'disk' && <span>{tr('total on disk')} {fmtBytes(data.diskBytes)}</span>}
      {data.extraneous > 0 && <span className="text-amber-300/80">{tr('{0} packages on disk are not in the lockfile', [fmt(data.extraneous)])}</span>}
      <button onClick={onClear} className="text-blue-400 hover:underline">{tr('Change source')}</button>
    </p>
  );
}

/** Shown in Size mode before any data is loaded: pick node_modules or fetch from the registry. */
export function SizeSourcePicker({ state, onLoadRegistry, onPickFolder, packages }) {
  const busy = state.status === 'loading';
  return (
    <div className="absolute inset-0 grid place-items-center overflow-y-auto p-6">
      <div className="w-full max-w-[560px]">
        <h3 className="text-[16px] font-semibold text-neutral-100">{tr('Size data needed')}</h3>
        <p className="mt-1 text-[13px] text-neutral-400">{tr('Lockfiles do not record sizes. Pick a source:')}</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button disabled={busy} onClick={onPickFolder} className="rounded-lg border border-neutral-700 p-4 text-left hover:border-blue-500 disabled:opacity-50">
            <FolderOpen size={18} className="text-blue-400" />
            <div className="mt-2 text-[14px] font-medium text-neutral-100">{tr('Pick a node_modules folder')}</div>
            <p className="mt-1 text-[12px] text-neutral-500">{tr('Measures the real size, duplicates included. Read locally, nothing is uploaded.')}</p>
          </button>
          <button disabled={busy} onClick={onLoadRegistry} className="rounded-lg border border-neutral-700 p-4 text-left hover:border-blue-500 disabled:opacity-50">
            <CloudDownload size={18} className="text-blue-400" />
            <div className="mt-2 text-[14px] font-medium text-neutral-100">{tr('Fetch from the npm registry')}</div>
            <p className="mt-1 text-[12px] text-neutral-500">{tr('Sends name + version of {0} packages. Includes licenses. Uses the cache when available.', [fmt(packages)])}</p>
          </button>
        </div>
        {busy && (
          <p className="mt-4 flex items-center gap-2 text-[13px] text-neutral-300" role="status">
            <Loader2 size={14} className="animate-spin text-blue-400" />
            {state.phase === 'scan' ? tr('Scanning {0}/{1} files…', [fmt(state.done), fmt(state.total)])
              : state.phase === 'read' ? tr('Reading {0}/{1} package.json…', [fmt(state.done), fmt(state.total)])
              : tr('Fetching {0}/{1} packages…', [fmt(state.done || 0), fmt(state.total || packages)])}
          </p>
        )}
        {state.status === 'error' && <p className="mt-4 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-200" role="alert">{state.msg}</p>}
      </div>
    </div>
  );
}
