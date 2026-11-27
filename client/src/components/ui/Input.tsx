import { forwardRef } from 'react';
import { cn } from '@/lib/cn';

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...rest }, ref) => (
    <input ref={ref}
      className={cn('h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink placeholder:text-ink-muted outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/40', className)}
      {...rest} />
  ),
);
Input.displayName = 'Input';
