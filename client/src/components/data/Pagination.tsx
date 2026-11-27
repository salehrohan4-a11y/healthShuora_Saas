import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Select } from '@/components/ui/Select';

interface Props { page: number; pageSize: number; total: number; onPage: (p: number) => void; onPageSize?: (n: number) => void; sizes?: number[] }

function pageList(page: number, pages: number): (number | '…')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  return sorted.flatMap((n, i) => (i > 0 && n - sorted[i - 1] > 1 ? ['…' as const, n] : [n]));
}

export function Pagination({ page, pageSize, total, onPage, onPageSize, sizes = [10, 25, 50, 100] }: Props) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const cur = Math.min(page, pages);
  const from = total === 0 ? 0 : (cur - 1) * pageSize + 1;
  const to = Math.min(cur * pageSize, total);
  const btn = 'grid size-8 place-items-center rounded-md border text-sm transition disabled:pointer-events-none disabled:opacity-40';
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-canvas px-4 py-3 text-sm">
      <div className="flex items-center gap-3 text-ink-muted">
        <span>Showing <span className="font-medium text-ink">{from}–{to}</span> of <span className="font-medium text-ink">{total}</span></span>
        {onPageSize && <Select aria-label="Rows per page" className="h-8 text-xs" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))}>{sizes.map((n) => <option key={n} value={n}>{n} / page</option>)}</Select>}
      </div>
      <nav className="flex items-center gap-1" aria-label="Pagination">
        <button type="button" className={cn(btn, 'border-border bg-surface hover:bg-accent-soft')} disabled={cur <= 1} onClick={() => onPage(cur - 1)} aria-label="Previous page"><ChevronLeft className="size-4" /></button>
        {pageList(cur, pages).map((p, i) => p === '…'
          ? <span key={`e${i}`} className="px-1 text-ink-muted">…</span>
          : <button key={p} type="button" aria-current={p === cur ? 'page' : undefined} onClick={() => onPage(p)}
              className={cn(btn, p === cur ? 'border-primary bg-primary font-semibold text-primary-fg' : 'border-border bg-surface hover:bg-accent-soft')}>{p}</button>)}
        <button type="button" className={cn(btn, 'border-border bg-surface hover:bg-accent-soft')} disabled={cur >= pages} onClick={() => onPage(cur + 1)} aria-label="Next page"><ChevronRight className="size-4" /></button>
      </nav>
    </div>
  );
}
