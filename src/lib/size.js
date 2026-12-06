// Package metadata from an npm-compatible registry: install size (dist.unpackedSize = bytes on disk
// after extraction), file count and license. Lockfiles don't record these, so we ask the registry for
// name + version only, on demand. Results are cached in memory and in localStorage per registry.
const DEFAULT_REGISTRY = 'https://registry.npmjs.org';
const REG_KEY = 'lockfile-explorer:registry';
const CACHE_KEY = 'lockfile-explorer:pkg-cache:v1';
const CACHE_MAX = 20000;

export class RegistryBlockedError extends Error {}
export class OfflineError extends Error {}

const store = typeof localStorage !== 'undefined' ? localStorage : null;
const read = (k) => { try { return store && store.getItem(k); } catch { return null; } };
const write = (k, v) => { try { store && store.setItem(k, v); return true; } catch { return false; } };

let registry = normalizeRegistry(read(REG_KEY)) || DEFAULT_REGISTRY;
export const getRegistry = () => registry;
export const isDefaultRegistry = () => registry === DEFAULT_REGISTRY;
export function normalizeRegistry(url) {
  if (!url) return null;
  let u = String(url).trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  try { return new URL(u).href.replace(/\/+$/, ''); } catch { return null; }
}
/** Returns false for an invalid URL. Empty input resets to the public registry. */
export function setRegistry(url) {
  const n = url ? normalizeRegistry(url) : DEFAULT_REGISTRY;
  if (!n) return false;
  registry = n;
  write(REG_KEY, n === DEFAULT_REGISTRY ? '' : n);
  return true;
}

// persistent cache: { "<registry> name@version": [bytes|null, files, license] }  (null entry = registry has no data)
let disk = {};
try { disk = JSON.parse(read(CACHE_KEY) || '{}') || {}; } catch { disk = {}; }
let saveTimer = 0;
function persist() {
  if (saveTimer || !store) return;
  saveTimer = setTimeout(() => {
    saveTimer = 0;
    const keys = Object.keys(disk);
    if (keys.length > CACHE_MAX) for (const k of keys.slice(0, keys.length - CACHE_MAX)) delete disk[k];
    if (!write(CACHE_KEY, JSON.stringify(disk))) { disk = {}; write(CACHE_KEY, '{}'); } // quota: start over
  }, 800);
}
export function clearCache() { disk = {}; mem.clear(); write(CACHE_KEY, '{}'); }
export const cacheSize = () => Object.keys(disk).length;

const mem = new Map(); // key -> Promise<info|null>
const skip = (v) => !v || /^(workspace|link:|file:|git|https?:)/.test(v);
const licenseOf = (l) => (typeof l === 'string' ? l : Array.isArray(l) ? l.map(licenseOf).filter(Boolean).join(' OR ') : l && typeof l === 'object' ? l.type || '' : '');

/** { bytes, files, license } | null when the registry has no data for this version. */
export function pkgInfo(name, version) {
  if (skip(version)) return Promise.resolve(null);
  const key = `${registry} ${name}@${version}`;
  if (mem.has(key)) return mem.get(key);
  if (key in disk) {
    const d = disk[key];
    const v = d ? { bytes: d[0], files: d[1], license: d[2] || '' } : null;
    mem.set(key, Promise.resolve(v));
    return mem.get(key);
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
      const license = licenseOf(j?.license ?? j?.licenses);
      const v = j?.dist?.unpackedSize != null ? { bytes: j.dist.unpackedSize, files: j.dist.fileCount || 0, license }
        : j ? { bytes: null, files: 0, license } : null;
      disk[key] = v ? [v.bytes, v.files, v.license] : null;
      persist();
      return v;
    });
  p.catch(() => mem.delete(key));
  mem.set(key, p);
  return p;
}
/** Back-compat: size only (null when unknown). */
export const pkgSize = (name, version) => pkgInfo(name, version).then((v) => (v && v.bytes != null ? v : null));

/** Sum of own sizes over a set of package indices, with limited concurrency. */
export async function totalSize(g, indices, onProgress = () => {}, isLive = () => true) {
  let bytes = 0, known = 0, unknown = 0, done = 0, next = 0, fatal = null;
  const work = async () => {
    while (next < indices.length && isLive() && !fatal) {
      const i = indices[next++];
      try {
        const s = await pkgSize(g.name[i], g.version[i]);
        if (s) { bytes += s.bytes; known++; } else unknown++;
      } catch (e) {
        if (e instanceof RegistryBlockedError || e instanceof OfflineError) fatal = e; else unknown++;
      }
      onProgress(++done, indices.length);
    }
  };
  await Promise.all(Array.from({ length: 8 }, work));
  if (fatal) throw fatal;
  return { bytes, known, unknown };
}

/** All unique packages reachable from i (excluding i). */
export function closureOf(g, i) {
  const seen = new Uint8Array(g.name.length);
  seen[i] = 1;
  const out = [], stack = [i];
  while (stack.length) {
    const n = stack.pop();
    for (let k = g.depOff[n]; k < g.depOff[n + 1]; k++) {
      const c = g.depTgt[k];
      if (!seen[c]) { seen[c] = 1; out.push(c); stack.push(c); }
    }
  }
  return out;
}

/** Licenses worth a second look: strong/network copyleft, or nothing declared. */
export function licenseFlag(license) {
  if (!license) return 'none';
  if (/\b(AGPL|GPL|SSPL|EUPL|OSL|CC-BY-NC)/i.test(license)) return 'copyleft';
  if (/\b(LGPL|MPL|EPL|CDDL)\b/i.test(license)) return 'weak';
  if (/UNLICENSED|SEE LICENSE/i.test(license)) return 'custom';
  return null;
}

export function fmtBytes(b) {
  if (b < 1024) return `${b} B`;
  const u = ['KB', 'MB', 'GB'];
  let i = -1;
  do { b /= 1024; i++; } while (b >= 1024 && i < u.length - 1);
  return `${b.toFixed(b < 10 ? 2 : 1)} ${u[i]}`;
}
