import { forwardRef } from 'react';
import { cn } from '@/lib/cn';

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...rest }, ref) => (
    <textarea ref={ref} rows={3}
      className={cn('w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/40', className)}
      {...rest} />
  ),
);
Textarea.displayName = 'Textarea';
