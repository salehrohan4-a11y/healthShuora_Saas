import { useCallback, useEffect, useRef, useState } from 'react';

export interface NoticeState { type: 'success' | 'error'; text: string }

export function useNotice(ms = 4000) {
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((type: 'success' | 'error', text: string) => {
    if (!text) return;
    setNotice({ type, text });
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => setNotice(null), ms);
  }, [ms]);
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);
  return { notice, show, clear: () => setNotice(null) };
}
