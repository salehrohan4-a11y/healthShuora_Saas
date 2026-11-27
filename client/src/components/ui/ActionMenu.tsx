import { useEffect, useRef, useState } from 'react';
import { MoreVertical } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface MenuItem { label: string; onClick: () => void; danger?: boolean }

export function ActionMenu({ items, label = 'More actions' }: { items: MenuItem[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  if (!items.length) return null;
  return (
    <div ref={ref} className="relative" onClick={(e) => e.stopPropagation()}>
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className="rounded-md p-1 text-ink-muted hover:bg-accent-soft hover:text-ink">
        <MoreVertical className="size-4" />
      </button>
      {open && (
        <ul role="menu" className="absolute right-0 z-20 mt-1 w-40 rounded-lg border border-border bg-surface py-1 shadow-card">
          {items.map((i) => (
            <li key={i.label} role="none">
              <button type="button" role="menuitem" onClick={() => { setOpen(false); i.onClick(); }}
                className={cn('block w-full px-3 py-2 text-left text-sm hover:bg-accent-soft', i.danger && 'text-red-600 dark:text-red-400')}>
                {i.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
