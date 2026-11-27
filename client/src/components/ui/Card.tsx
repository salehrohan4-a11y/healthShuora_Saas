import { cn } from '@/lib/cn';

export const Card = ({ className, ...rest }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('rounded-xl border border-border bg-surface shadow-card', className)} {...rest} />
);
