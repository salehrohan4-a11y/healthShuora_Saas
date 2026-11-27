import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { ConnectionStatus } from '../useQueue';

interface Props { status: ConnectionStatus; lastUpdated: number; now: number; onRefresh: () => void }

export function RefreshIndicator({ status, lastUpdated, now, onRefresh }: Props) {
  const secs = Math.max(0, Math.round((now - lastUpdated) / 1000));
  const text = status === 'reconnecting' ? 'Reconnecting…' : status === 'refreshing' ? 'Refreshing…' : `Live · updated ${secs < 5 ? 'just now' : `${secs}s ago`}`;
  return (
    <button type="button" onClick={onRefresh} aria-live="polite" title="Refresh now"
      className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm text-ink-muted hover:bg-accent-soft">
      <span className={cn('size-2 rounded-full', status === 'live' && 'bg-emerald-500', status === 'refreshing' && 'animate-pulse bg-accent', status === 'reconnecting' && 'animate-pulse bg-amber-500')} aria-hidden />
      {text}
      <RefreshCw className={cn('size-3.5', status === 'refreshing' && 'animate-spin')} aria-hidden />
    </button>
  );
}
