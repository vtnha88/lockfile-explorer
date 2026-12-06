import { useEffect, useRef, useState } from 'react';
import { X, Copy, Check, ChevronRight, Crosshair, RefreshCw, ArrowUpRight, ShieldAlert, ShieldCheck } from 'lucide-react';
import { vulnDetails } from '../lib/osv.js';
import { pkgSize, totalSize, closureOf, fmtBytes, RegistryBlockedError } from '../lib/size.js';
import { HardDrive, Loader2 } from 'lucide-react';
import { childrenOf, dependentsOf, pathTo, fmt, label } from '../lib/graph.js';
import { tr } from '../lib/i18n.js';

const KIND_LABEL = ['', 'dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'workspace'];

export default function Inspector({ g, sel, bfs, hideDev, onClose, onReveal, vulnIds, scanOn }) {
  const [copied, setCopied] = useState(false);
  if (!sel) return null;
  const i = sel.idx;
  const path = sel.key ? sel.key.split('>').map(Number) : pathTo(bfs, i) || [i];
  const deps = childrenOf(g, i, false);
  const dependents = dependentsOf(g, i);
  const copy = async () => {
    try { await navigator.clipboard.writeText(label(g, i)); setCopied(true); setTimeout(() => setCopied(false), 1400); } catch { /* clipboard refused */ }
  };
  const badges = [];
  if (i === 0) badges.push(['root', 'border-blue-500/40 text-blue-300']);
  if (g.rootKind[i]) badges.push([`direct · ${KIND_LABEL[g.rootKind[i]]}`, 'border-blue-500/40 text-blue-300']);
  if (g.dev[i]) badges.push(['dev', 'border-violet-500/40 text-violet-300']);
  if (g.optional[i]) badges.push(['optional', 'border-neutral-600 text-neutral-300']);
  if (g.inCycle[i]) badges.push([tr('nằm trong vòng lặp', 'in a cycle'), 'border-red-500/40 text-red-300']);
  if (g.dupCount[i] > 1) badges.push([tr(`${g.dupCount[i]} phiên bản trong dự án`, `${g.dupCount[i]} versions in project`), 'border-amber-500/40 text-amber-300']);
  if (vulnIds && vulnIds.length) badges.push([tr(`${vulnIds.length} lỗ hổng`, `${vulnIds.length} vulnerabilities`), 'border-red-500/50 bg-red-500/10 text-red-300']);

  const stats = [
    [tr('Phụ thuộc trực tiếp', 'Direct dependencies'), deps.length],
    [tr('Transitive (duy nhất)', 'Transitive (unique)'), g.transitive[i] >= 0 ? g.transitive[i] : '—'],
    [tr('Bị phụ thuộc bởi', 'Depended on by'), dependents.length],
    [tr('Độ sâu ngắn nhất', 'Shortest depth'), bfs.dist[i] >= 0 ? bfs.dist[i] : tr('ẩn', 'hidden')],
  ];

  return (
    <aside className="fixed inset-x-0 bottom-0 z-30 flex max-h-[62%] flex-col border-t border-neutral-800 bg-neutral-950 shadow-2xl md:static md:z-auto md:max-h-none md:w-[360px] md:shrink-0 md:border-l md:border-t-0 md:shadow-none"
      aria-label={tr('Chi tiết gói', 'Package details')}>
      <header className="flex items-start gap-2 border-b border-neutral-800 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-[17px] font-semibold leading-tight tracking-tight text-neutral-50">{g.name[i]}</h2>
          <p className="mt-0.5 font-mono text-[13px] text-neutral-400">{g.version[i] || tr('không có version', 'no version')}</p>
        </div>
        <button onClick={copy} className="grid h-9 w-9 place-items-center rounded-md text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100" title="Copy name@version" aria-label="Copy name@version">
          {copied ? <Check size={16} className="text-green-400" /> : <Copy size={16} />}
        </button>
        <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-md text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100" aria-label={tr('Đóng', 'Close')}>
          <X size={17} />
        </button>
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 text-[13px]">
        {badges.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {badges.map(([t, c]) => <span key={t} className={`rounded-full border px-2 py-0.5 text-[12px] ${c}`}>{t}</span>)}
          </div>
        )}

        <dl className="grid grid-cols-2 gap-2">
          {stats.map(([k, v]) => (
            <div key={k} className="rounded-md border border-neutral-800 bg-neutral-900/50 px-3 py-2">
              <dt className="text-[12px] text-neutral-500">{k}</dt>
              <dd className="font-mono text-[18px] tabular-nums text-neutral-100">{typeof v === 'number' ? fmt(v) : v}</dd>
            </div>
          ))}
        </dl>

        <dl className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          <dt className="text-neutral-500">License</dt>
          <dd className="text-neutral-200">{g.license[i] || <span className="text-neutral-500">{tr('không ghi trong lockfile', 'not recorded in lockfile')}</span>}</dd>
          {g.resolved[i] && (<>
            <dt className="text-neutral-500">Resolved</dt>
            <dd className="break-all font-mono text-[12px] text-neutral-400">{g.resolved[i]}</dd>
          </>)}
        </dl>

        {i !== 0 && <SizeBox g={g} i={i} />}

        {i !== 0 && scanOn && <VulnList ids={vulnIds} />}

        <section>
          <h3 className="mb-2 flex items-center justify-between text-[12px] font-medium text-neutral-400">
            <span>{tr('Đường dẫn từ root', 'Path from root')}{sel.key ? '' : tr(' (ngắn nhất)', ' (shortest)')}</span>
            {i !== 0 && <button onClick={() => onReveal(i)} className="flex items-center gap-1 rounded px-1.5 py-0.5 text-blue-400 hover:bg-neutral-800"><Crosshair size={13} />{tr('Hiện trên sơ đồ', 'Show on tree')}</button>}
          </h3>
          <ol className="flex flex-wrap items-center gap-1">
            {path.map((p, k) => (
              <li key={k} className="flex items-center gap-1">
                {k > 0 && <ChevronRight size={12} className="text-neutral-600" />}
                <button onClick={() => onReveal(p)} className={`rounded border px-1.5 py-0.5 ${p === i ? 'border-blue-500/50 bg-blue-500/10 text-blue-200' : 'border-neutral-800 text-neutral-300 hover:border-neutral-600'}`}>{g.name[p]}</button>
              </li>
            ))}
          </ol>
        </section>

        <PkgList title={tr('Dependents — gói phụ thuộc trực tiếp vào nó', 'Dependents — packages that depend on it directly')} items={dependents} g={g} onPick={onReveal} hideDev={hideDev} />
        <PkgList title={tr('Dependencies trực tiếp', 'Direct dependencies')} items={deps} g={g} onPick={onReveal} hideDev={hideDev} />
      </div>
    </aside>
  );
}

function PkgList({ title, items, g, onPick, hideDev }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 40);
  return (
    <section>
      <h3 className="mb-1.5 text-[12px] font-medium text-neutral-400">{title} <span className="text-neutral-600">({fmt(items.length)})</span></h3>
      {items.length === 0 ? <p className="text-neutral-600">{tr('Không có.', 'None.')}</p> : (
        <ul className="divide-y divide-neutral-900 rounded-md border border-neutral-800">
          {shown.map((j) => (
            <li key={j}>
              <button onClick={() => onPick(j)} className={`group flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-neutral-900 ${hideDev && g.dev[j] ? 'opacity-50' : ''}`}>
                <i className={`h-1.5 w-1.5 shrink-0 rounded-full ${g.inCycle[j] ? 'bg-red-400' : g.dev[j] ? 'bg-violet-400' : j === 0 ? 'bg-blue-500' : 'bg-blue-400'}`} />
                <span className="min-w-0 flex-1 truncate text-neutral-200">{g.name[j]}</span>
                <span className="whitespace-nowrap font-mono text-[12px] text-neutral-500">{g.version[j]}</span>
                <ArrowUpRight size={13} className="text-neutral-700 group-hover:text-neutral-400" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.length > 40 && (
        <button onClick={() => setAll(!all)} className="mt-1.5 flex items-center gap-1 text-[12px] text-blue-400 hover:underline">
          <RefreshCw size={12} />{all ? tr('Thu gọn', 'Show less') : tr(`Xem tất cả ${fmt(items.length)}`, `Show all ${fmt(items.length)}`)}
        </button>
      )}
    </section>
  );
}

const SEV = { CRITICAL: 'bg-red-500 text-white', HIGH: 'bg-red-500/20 text-red-300', MODERATE: 'bg-orange-500/20 text-orange-300', MEDIUM: 'bg-orange-500/20 text-orange-300', LOW: 'bg-yellow-500/20 text-yellow-300' };

function VulnList({ ids }) {
  const [info, setInfo] = useState({});
  useEffect(() => {
    let live = true;
    setInfo({});
    (ids || []).slice(0, 20).forEach((id) => vulnDetails(id).then((d) => live && setInfo((m) => ({ ...m, [id]: d }))).catch(() => {}));
    return () => { live = false; };
  }, [ids]);
  if (!ids) return <p className="rounded-md border border-neutral-800 px-3 py-2 text-neutral-500">{tr('Chưa quét gói này — mở nó trên sơ đồ để quét.', 'Not scanned yet — open it on the tree to scan it.')}</p>;
  if (!ids.length) return <p className="flex items-center gap-1.5 rounded-md border border-green-500/20 bg-green-500/5 px-3 py-2 text-green-300"><ShieldCheck size={14} />{tr('OSV không ghi nhận lỗ hổng cho phiên bản này.', 'OSV lists no vulnerabilities for this version.')}</p>;
  return (
    <section>
      <h3 className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-red-300"><ShieldAlert size={14} />{tr('Lỗ hổng đã biết', 'Known vulnerabilities')} ({ids.length}) · {tr('nguồn', 'source')} OSV.dev</h3>
      <ul className="space-y-1.5">
        {ids.map((id) => {
          const d = info[id];
          return (
            <li key={id} className="rounded-md border border-red-500/25 bg-red-500/5 px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <a href={`https://osv.dev/vulnerability/${encodeURIComponent(id)}`} target="_blank" rel="noopener noreferrer" className="font-mono text-[12px] text-red-200 underline-offset-2 hover:underline">{id}</a>
                {d && d.aliases.map((a) => <span key={a} className="font-mono text-[12px] text-neutral-400">{a}</span>)}
                {d && d.severity && <span className={`rounded px-1.5 text-[11px] font-semibold ${SEV[d.severity] || 'bg-neutral-800 text-neutral-300'}`}>{d.severity}</span>}
              </div>
              <p className="mt-0.5 text-neutral-300">{d ? d.summary || tr('Không có mô tả.', 'No description.') : tr('Đang tải chi tiết…', 'Loading details…')}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SizeBox({ g, i }) {
  const [own, setOwn] = useState({ status: 'loading' });
  const [tot, setTot] = useState({ status: 'idle' });
  const run = useRef(0);
  useEffect(() => {
    run.current++;
    let live = true;
    setOwn({ status: 'loading' }); setTot({ status: 'idle' });
    pkgSize(g.name[i], g.version[i])
      .then((s) => live && setOwn(s ? { status: 'ok', ...s } : { status: 'none' }))
      .catch((e) => live && setOwn({ status: e instanceof RegistryBlockedError ? 'blocked' : 'error' }));
    return () => { live = false; };
  }, [g, i]);

  const deps = g.transitive[i] > 0 ? g.transitive[i] : closureOf(g, i).length;
  const calcTotal = async () => {
    const list = closureOf(g, i);
    const id = run.current;
    const live = () => run.current === id;
    setTot({ status: 'loading', done: 0, total: list.length });
    try {
      const r = await totalSize(g, list, (done, total) => live() && setTot({ status: 'loading', done, total }), live);
      if (live()) setTot({ status: 'ok', ...r });
    } catch (e) {
      if (live()) setTot({ status: e instanceof RegistryBlockedError ? 'blocked' : 'error' });
    }
  };

  const box = 'rounded-md border border-neutral-800 bg-neutral-900/50 px-3 py-2';
  const ownTxt = own.status === 'ok' ? fmtBytes(own.bytes)
    : own.status === 'loading' ? '…' : own.status === 'none' ? tr('không rõ', 'unknown') : '—';
  return (
    <section>
      <h3 className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-neutral-400"><HardDrive size={13} />{tr('Dung lượng trên đĩa · nguồn npm registry', 'Size on disk · source: npm registry')}</h3>
      <div className="grid grid-cols-2 gap-2">
        <div className={box}>
          <div className="text-[12px] text-neutral-500">{tr('Bản thân gói', 'Package itself')}</div>
          <div className="font-mono text-[18px] tabular-nums text-neutral-100">{ownTxt}</div>
          {own.status === 'ok' && own.files > 0 && <div className="text-[11px] text-neutral-500">{fmt(own.files)} {tr('file', 'files')}</div>}
        </div>
        <div className={box}>
          <div className="text-[12px] text-neutral-500">{tr(`Gồm ${fmt(deps)} phụ thuộc`, `With ${fmt(deps)} dependencies`)}</div>
          {tot.status === 'ok' ? (<>
            <div className="font-mono text-[18px] tabular-nums text-neutral-100">{fmtBytes(tot.bytes + (own.bytes || 0))}</div>
            {tot.unknown > 0 && <div className="text-[11px] text-amber-300/80">{tr(`${tot.unknown} gói không rõ size`, `${tot.unknown} packages with unknown size`)}</div>}
          </>) : tot.status === 'loading' ? (
            <div className="flex items-center gap-1.5 py-1 font-mono text-[13px] text-neutral-300"><Loader2 size={13} className="animate-spin" />{tot.done}/{tot.total}</div>
          ) : deps === 0 ? (
            <div className="font-mono text-[18px] tabular-nums text-neutral-100">{ownTxt}</div>
          ) : (
            <button onClick={calcTotal} disabled={own.status === 'blocked'} className="mt-1 text-[12px] text-blue-400 hover:underline disabled:opacity-40">{tr('Tính tổng', 'Calculate total')}</button>
          )}
        </div>
      </div>
      {(own.status === 'blocked' || tot.status === 'blocked') && <p className="mt-1.5 text-[12px] text-neutral-500">{tr('Không kết nối được registry.npmjs.org (trong khung artifact kết nối ra ngoài bị chặn — hãy mở bản HTML standalone).', 'Could not reach registry.npmjs.org (outbound requests are blocked inside the artifact frame — open the standalone HTML).')}</p>}
      {(own.status === 'error' || tot.status === 'error') && <p className="mt-1.5 text-[12px] text-red-300">{tr('Registry báo lỗi, thử lại sau.', 'The registry returned an error, try again later.')}</p>}
    </section>
  );
}
