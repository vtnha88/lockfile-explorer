// npm-compatible registry client: install size (dist.unpackedSize = bytes after extraction),
// file count and license of one name@version. Lockfiles don't record these, so we ask the
// registry on demand, sending name + version only.
//
// Results are cached in memory and in localStorage, per registry URL. A registry entry that
// has no data is cached too (as null) so it is not asked again.
import { readStore, writeStore } from '../shared/storage.js';
import { normalizeLicense } from '../shared/license.js';
import { tr } from '../shared/i18n.js';

const DEFAULT_REGISTRY = 'https://registry.npmjs.org';
const REG_KEY = 'lockfile-explorer:registry';
const CACHE_KEY = 'lockfile-explorer:pkg-cache:v1';
const CACHE_MAX = 20000;

/** The request never reached the registry (CORS, sandboxed frame, DNS…). */
class RegistryBlockedError extends Error {}
/** The browser says it is offline; nothing was sent. */
export class OfflineError extends Error {}

/* ---------- registry URL ---------- */

export function normalizeRegistry(url) {
  if (!url) return null;
  let u = String(url).trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  try { return new URL(u).href.replace(/\/+$/, ''); } catch { return null; }
}

let registry = normalizeRegistry(readStore(REG_KEY)) || DEFAULT_REGISTRY;
export const getRegistry = () => registry;
export const registryHost = () => registry.replace(/^https?:\/\//, '');
export const isDefaultRegistry = () => registry === DEFAULT_REGISTRY;

/** Returns false for an invalid URL. Empty input resets to the public registry. */
export function setRegistry(url) {
  const n = url ? normalizeRegistry(url) : DEFAULT_REGISTRY;
  if (!n) return false;
  registry = n;
  writeStore(REG_KEY, n === DEFAULT_REGISTRY ? '' : n);
  return true;
}

/* ---------- cache ---------- */

// disk: { "<registry> name@version": [bytes|null, files, license] | null }
let disk = {};
try { disk = JSON.parse(readStore(CACHE_KEY) || '{}') || {}; } catch { disk = {}; }
const mem = new Map(); // same key -> Promise<info|null>
let saveTimer = 0;

function persist() {
  if (saveTimer || typeof setTimeout === 'undefined') return;
  saveTimer = setTimeout(() => {
    saveTimer = 0;
    const keys = Object.keys(disk);
    if (keys.length > CACHE_MAX) for (const k of keys.slice(0, keys.length - CACHE_MAX)) delete disk[k];
    if (!writeStore(CACHE_KEY, JSON.stringify(disk))) { disk = {}; writeStore(CACHE_KEY, '{}'); } // quota: start over
  }, 800);
}
export function clearCache() { disk = {}; mem.clear(); writeStore(CACHE_KEY, '{}'); }
export const cacheSize = () => Object.keys(disk).length;

/* ---------- lookup ---------- */

/** Versions that don't come from a registry (local paths, git, workspaces) are never looked up. */
const notOnRegistry = (v) => !v || /^(workspace|link:|file:|git|https?:)/.test(v);

/**
 * { bytes|null, files, license } for name@version, or null when the registry has no such version.
 * Rejects with OfflineError / RegistryBlockedError when the registry can't be reached.
 */
export function pkgInfo(name, version) {
  if (notOnRegistry(version)) return Promise.resolve(null);
  const key = `${registry} ${name}@${version}`;
  if (mem.has(key)) return mem.get(key);
  if (key in disk) {
    const d = disk[key];
    const p = Promise.resolve(d ? { bytes: d[0], files: d[1], license: d[2] || '' } : null);
    mem.set(key, p);
    return p;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.reject(new OfflineError('offline'));

  const url = `${registry}/${name.replace('/', '%2f')}/${encodeURIComponent(version)}`;
  const p = fetch(url)
    .catch((e) => { throw new RegistryBlockedError(e.message); })
    .then((r) => {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((j) => {
      const license = normalizeLicense(j?.license ?? j?.licenses);
      const v = !j ? null : { bytes: j.dist?.unpackedSize ?? null, files: j.dist?.fileCount || 0, license };
      disk[key] = v ? [v.bytes, v.files, v.license] : null;
      persist();
      return v;
    });
  p.catch(() => mem.delete(key)); // failures are retried next time
  mem.set(key, p);
  return p;
}

/* ---------- errors ---------- */

/** 'offline' | 'blocked' | 'error' */
export const networkErrorKind = (e) => (e instanceof OfflineError ? 'offline' : e instanceof RegistryBlockedError ? 'blocked' : 'error');
export const isNetworkDown = (e) => networkErrorKind(e) !== 'error';

/** One sentence for the user, in the current language. */
export function networkErrorText(e) {
  const kind = networkErrorKind(e);
  if (kind === 'offline') return tr('Đang offline — chỉ hiện được số liệu đã lưu trong cache.', 'Offline — only cached figures can be shown.');
  if (kind === 'blocked') return tr(
    `Không kết nối được ${registryHost()}. Trong khung artifact kết nối ra ngoài bị chặn — hãy mở bản HTML standalone. Registry riêng cần cho phép CORS.`,
    `Could not reach ${registryHost()}. Outbound requests are blocked inside the artifact frame — open the standalone HTML. A private registry must allow CORS.`);
  return tr('Registry báo lỗi, thử lại sau.', 'The registry returned an error, try again later.');
}
