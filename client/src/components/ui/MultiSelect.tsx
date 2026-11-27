import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

interface Props { label: string; allLabel: string; options: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; disabled?: boolean; title?: string }

/** A filter dropdown that allows several choices; empty means "all". */
export function MultiSelect({ label, allLabel, options, value, onChange, disabled, title }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const summary = value.length === 0 ? allLabel : value.length === 1 ? options.find((o) => o.value === value[0])?.label ?? value[0] : `${value.length} selected`;
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={label} disabled={disabled} title={title} onClick={() => setOpen((o) => !o)}
        className={cn('inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm outline-none hover:bg-accent-soft focus:border-accent focus:ring-2 focus:ring-accent/40 disabled:opacity-50', value.length > 0 && 'border-accent')}>
        <span className="max-w-40 truncate">{summary}</span><ChevronDown className="size-4 text-ink-muted" aria-hidden />
      </button>
      {open && (
        <div role="listbox" aria-multiselectable aria-label={label} className="absolute z-30 mt-1 min-w-52 rounded-lg border border-border bg-surface py-1 shadow-card">
          {options.map((o) => {
            const on = value.includes(o.value);
            return (
              <button key={o.value} type="button" role="option" aria-selected={on} onClick={() => toggle(o.value)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent-soft">
                <span className={cn('grid size-4 place-items-center rounded border', on ? 'border-primary bg-primary text-primary-fg' : 'border-border')}>{on && <Check className="size-3" aria-hidden />}</span>{o.label}
              </button>
            );
          })}
          {value.length > 0 && <button type="button" onClick={() => onChange([])} className="mt-1 w-full border-t border-border px-3 py-2 text-left text-xs text-ink-muted hover:text-ink">Clear selection</button>}
        </div>
      )}
    </div>
  );
}
