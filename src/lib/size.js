// Package install size from the npm registry (dist.unpackedSize = bytes on disk after extraction).
// Lockfiles don't record sizes, so this asks registry.npmjs.org for name + version only, on demand.
const REG = 'https://registry.npmjs.org';
const cache = new Map(); // "name@version" -> Promise<{ bytes, files } | null>

export class RegistryBlockedError extends Error {}

const skip = (v) => !v || /^(workspace|link:|file:|git|https?:)/.test(v);

export function pkgSize(name, version) {
  const key = `${name}@${version}`;
  if (skip(version)) return Promise.resolve(null);
  if (!cache.has(key)) {
    const url = `${REG}/${name.replace('/', '%2f')}/${encodeURIComponent(version)}`;
    const p = fetch(url)
      .catch((e) => { throw new RegistryBlockedError(e.message); })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j?.dist?.unpackedSize != null ? { bytes: j.dist.unpackedSize, files: j.dist.fileCount || 0 } : null));
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return cache.get(key);
}

/** Sum of own sizes over a set of package indices, with limited concurrency. */
export async function totalSize(g, indices, onProgress = () => {}, isLive = () => true) {
  let bytes = 0, known = 0, unknown = 0, done = 0, next = 0;
  const work = async () => {
    while (next < indices.length && isLive()) {
      const i = indices[next++];
      const s = await pkgSize(g.name[i], g.version[i]);
      if (s) { bytes += s.bytes; known++; } else unknown++;
      onProgress(++done, indices.length);
    }
  };
  await Promise.all(Array.from({ length: 8 }, work));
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

export function fmtBytes(b) {
  if (b < 1024) return `${b} B`;
  const u = ['KB', 'MB', 'GB'];
  let i = -1;
  do { b /= 1024; i++; } while (b >= 1024 && i < u.length - 1);
  return `${b.toFixed(b < 10 ? 2 : 1)} ${u[i]}`;
}
