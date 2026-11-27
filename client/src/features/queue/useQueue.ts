import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueueStore } from './queue.store';
import { useNow } from '@/hooks/useNow';

export type ConnectionStatus = 'live' | 'refreshing' | 'reconnecting';
const POLL_MS = 15_000;

/**
 * Single transport boundary for the queue (blueprint 22.6). Today it polls a mock store;
 * Release 2.0 swaps the internals for WebSockets without touching any screen.
 *  - polls every 15 s
 *  - pauses while the tab is hidden, refreshes immediately on focus
 *  - on failure keeps the last known board and flips to 'reconnecting'
 */
export function useQueue({ date, doctorId }: { date: string; doctorId?: string }) {
  const allDoctors = useQueueStore((s) => s.doctors);
  const allTokens = useQueueStore((s) => s.tokens);
  const now = useNow(5000);
  const [lastUpdated, setLastUpdated] = useState(() => Date.now());
  const [status, setStatus] = useState<ConnectionStatus>('live');
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    setStatus((s) => (s === 'reconnecting' ? s : 'refreshing'));
    try {
      await new Promise((r) => setTimeout(r, 350)); // stands in for GET /api/v1/queue?date=
      setLastUpdated(Date.now());
      setStatus('live');
    } catch {
      setStatus('reconnecting'); // keep showing last known data
    }
  }, []);

  useEffect(() => {
    const stop = () => { if (timer.current) clearInterval(timer.current); timer.current = null; };
    const start = () => { stop(); timer.current = setInterval(() => void refresh(), POLL_MS); };
    const onVisibility = () => { if (document.hidden) stop(); else { void refresh(); start(); } };
    const onFocus = () => { void refresh(); start(); };
    start();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    return () => { stop(); document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('focus', onFocus); };
  }, [refresh]);

  const doctors = useMemo(
    () => allDoctors.filter((d) => d.availableToday && (!doctorId || d.id === doctorId)),
    [allDoctors, doctorId],
  );
  const tokens = useMemo(
    () => allTokens.filter((t) => t.localDate === date && (!doctorId || t.doctorId === doctorId)),
    [allTokens, date, doctorId],
  );

  return { doctors, tokens, now, status, lastUpdated, refresh };
}
