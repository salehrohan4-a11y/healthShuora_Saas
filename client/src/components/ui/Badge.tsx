import { cn } from '@/lib/cn';

export type Tone = 'neutral' | 'info' | 'warn' | 'success' | 'danger' | 'accent';

const tones: Record<Tone, string> = {
  neutral: 'bg-slate-500/10 text-ink-muted',
  info: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  warn: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  success: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  danger: 'bg-red-500/10 text-red-600 dark:text-red-400',
  accent: 'bg-accent-soft text-accent-ink',
};

export const Badge = ({ tone = 'neutral', className, ...rest }: React.HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) => (
  <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', tones[tone], className)} {...rest} />
);
