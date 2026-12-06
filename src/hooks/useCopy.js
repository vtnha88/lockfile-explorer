import { useCallback, useEffect, useRef, useState } from 'react';

/** copy(text) puts text on the clipboard; `copied` is true for a moment afterwards (for a ✓ icon). */
export function useCopy(ms = 1400) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), ms);
    } catch { /* clipboard refused (permissions, sandboxed frame) */ }
  }, [ms]);
  return { copied, copy };
}
