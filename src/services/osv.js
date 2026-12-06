// OSV.dev vulnerability lookup (https://google.github.io/osv.dev/api/).
import { tr } from '../shared/i18n.js';
// Only package name + version are sent, and only when the user turns the scan on.
const API = 'https://api.osv.dev/v1';
const ids = new Map();     // "name@version" -> string[] of advisory ids
const details = new Map(); // id -> { id, summary, aliases, severity, published }

export class OsvBlockedError extends Error {}

async function post(url, body) {
  // application/json first; if the browser refuses the preflight, retry as a CORS "simple" request.
  try {
    return await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  } catch {
    try { return await fetch(url, { method: 'POST', body }); }
    catch (e) { throw new OsvBlockedError(e.message); }
  }
}

/** pkgs: [{key, name, version}] → resolves when all are cached. Calls onProgress(done, total). */
export async function scanPackages(pkgs, onProgress = () => {}) {
  const todo = pkgs.filter((p) => !ids.has(p.key) && p.version && !/^(workspace|link:|file:)/.test(p.version));
  for (let i = 0; i < todo.length; i += 400) {
    const chunk = todo.slice(i, i + 400);
    const res = await post(`${API}/querybatch`, JSON.stringify({
      queries: chunk.map((p) => ({ package: { name: p.name, ecosystem: 'npm' }, version: p.version })),
    }));
    if (!res.ok) throw new Error(`${tr('OSV trả về', 'OSV returned')} HTTP ${res.status}`);
    const json = await res.json();
    chunk.forEach((p, k) => ids.set(p.key, (json.results?.[k]?.vulns || []).map((v) => v.id)));
    onProgress(Math.min(i + 400, todo.length), todo.length);
  }
}

export const idsFor = (key) => ids.get(key);
export const scanned = (key) => ids.has(key);

export async function vulnDetails(id) {
  if (details.has(id)) return details.get(id);
  let res;
  try { res = await fetch(`${API}/vulns/${encodeURIComponent(id)}`); } catch (e) { throw new OsvBlockedError(e.message); }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const v = await res.json();
  const d = {
    id: v.id,
    summary: v.summary || (v.details || '').split('\n')[0].slice(0, 200),
    aliases: (v.aliases || []).filter((a) => a.startsWith('CVE-')),
    severity: (v.database_specific?.severity || '').toUpperCase(),
    published: v.published ? v.published.slice(0, 10) : '',
  };
  details.set(id, d);
  return d;
}
