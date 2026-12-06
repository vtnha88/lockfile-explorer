/**
 * Run `fn` over `items` with at most `limit` calls in flight.
 * Stops early when `isLive()` turns false; a rejection aborts the whole run (callers decide
 * which errors are fatal by catching inside `fn`).
 */
export async function mapLimit(items, limit, fn, { onProgress = () => {}, isLive = () => true, every = 1 } = {}) {
  let next = 0, done = 0;
  const worker = async () => {
    while (next < items.length && isLive()) {
      const k = next++;
      await fn(items[k], k);
      done++;
      if (done % every === 0 || done === items.length) onProgress(done, items.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}
