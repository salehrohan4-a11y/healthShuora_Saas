import { CheckCircle2, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { NoticeState } from '../useNotice';

export function Notice({ notice }: { notice: NoticeState | null }) {
  return (
    <div aria-live="polite" className="min-h-0">
      {notice && (
        <div className={cn('mb-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm',
          notice.type === 'success'
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
            : 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400')}>
          {notice.type === 'success' ? <CheckCircle2 className="size-4" /> : <AlertCircle className="size-4" />}
          {notice.text}
        </div>
      )}
    </div>
  );
}
