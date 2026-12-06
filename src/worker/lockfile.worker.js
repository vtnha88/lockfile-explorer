// Background thread: reads + parses lockfiles so the UI never freezes on a 10 MB file.
import { detectAndParse, parseLockObject, transferList } from '../core/parsers/index.js';
import { makeSampleLock } from '../core/sample.js';
import { tr, setLang } from '../shared/i18n.js';

export async function processRequest(req, progress = () => {}) {
  const t0 = performance.now();
  let result;
  if (req.type === 'sample') {
    if (req.lang) setLang(req.lang, false);
    progress(tr('Đang sinh dữ liệu mẫu…', 'Generating sample data…'));
    result = parseLockObject(makeSampleLock(), null, 'sample/package-lock.json');
  } else {
    if (req.lang) setLang(req.lang, false);
    progress(tr('Đang đọc file…', 'Reading files…'));
    const texts = await Promise.all(req.files.map(async (f) => ({ name: f.name, text: await f.text() })));
    progress(tr('Đang phân tích cây phụ thuộc…', 'Analysing the dependency tree…'));
    result = detectAndParse(texts);
  }
  result.meta.parseMs = performance.now() - t0;
  return result;
}

if (typeof self !== 'undefined' && typeof window === 'undefined') {
  self.onmessage = async (ev) => {
    const { id } = ev.data;
    try {
      const result = await processRequest(ev.data, (p) => self.postMessage({ id, progress: p }));
      self.postMessage({ id, result }, transferList(result));
    } catch (e) {
      self.postMessage({ id, error: e && e.message ? e.message : String(e) });
    }
  };
}
