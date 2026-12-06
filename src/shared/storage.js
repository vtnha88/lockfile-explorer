// localStorage that never throws: storage can be missing (worker, Node tests), disabled or full.
const store = (() => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
})();

export function readStore(key) {
  try { return store ? store.getItem(key) : null; } catch { return null; }
}

/** Returns false when the value could not be written (quota, privacy mode). */
export function writeStore(key, value) {
  try { if (!store) return false; store.setItem(key, value); return true; } catch { return false; }
}
