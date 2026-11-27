import { Check, CloudOff, Loader2, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/cn';
import { format } from 'date-fns';
import type { SaveStatus } from '../useAutosave';

export function SaveIndicator({ status, savedAt, readOnly }: { status: SaveStatus; savedAt: number | null; readOnly?: boolean }) {
  if (readOnly) return <span className="text-xs text-ink-muted">Read-only</span>;
  const amber = status === 'error' || status === 'offline' || status === 'conflict';
  const text = status === 'saving' ? 'Saving…' : status === 'error' ? 'Not saved - retrying' : status === 'offline' ? 'Offline - saved on this device' : status === 'conflict' ? 'Conflict - choose how to continue' : savedAt ? `Saved ${format(new Date(savedAt), 'h:mm a')}` : 'Draft';
  return (
    <span role="status" aria-live="polite" className={cn('inline-flex items-center gap-1.5 text-xs', amber ? 'font-medium text-amber-600 dark:text-amber-400' : 'text-ink-muted')}>
      {status === 'saving' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : status === 'offline' ? <CloudOff className="size-3.5" aria-hidden /> : amber ? <TriangleAlert className="size-3.5" aria-hidden /> : <Check className="size-3.5" aria-hidden />}
      {text}
    </span>
  );
}
