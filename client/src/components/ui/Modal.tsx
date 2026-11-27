import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

interface Props { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; className?: string }

/** Popup dialog. Long content scrolls inside the panel so the header stays reachable on small screens. */
export function Modal({ open, onClose, title, description, children, className }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className={cn('relative max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto rounded-xl border border-border bg-surface p-6 shadow-card', className)}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <div><h2 className="text-lg font-semibold leading-tight">{title}</h2>{description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}</div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-ink-muted hover:bg-accent-soft hover:text-ink"><X className="size-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
