import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { ActionMenu, type MenuItem } from '@/components/ui/ActionMenu';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { Pagination } from './Pagination';

export interface Column<T> {
  key: string; header: string; cell: (row: T) => ReactNode;
  sortable?: boolean; sortValue?: (row: T) => string | number;
  align?: 'left' | 'right' | 'center'; className?: string; hideBelow?: 'md' | 'lg' | 'xl';
}

export interface RowAction<T> {
  key: string; label: string; icon?: LucideIcon; onClick: (row: T) => void;
  tone?: 'default' | 'danger';
  inline?: boolean; // icon button in the row; everything else goes to the "more" menu
  hidden?: (row: T) => boolean;
  disabledReason?: (row: T) => string | undefined; // inline actions render disabled with this tooltip
}

export type SortState = { key: string; dir: 'asc' | 'desc' } | null;

interface Props<T> {
  data: T[]; columns: Column<T>[]; rowKey: (row: T) => string; label: string;
  title?: string; toolbar?: ReactNode;
  actions?: RowAction<T>[]; onRowClick?: (row: T) => void;
  loading?: boolean; empty?: ReactNode; compact?: boolean; maxHeight?: string;
  // sorting: controlled when `sort` is passed, otherwise handled here
  sort?: SortState; onSortChange?: (key: string) => void;
  // pagination: controlled when `pagination` is passed (data is already the page), otherwise handled here
  pagination?: { page: number; pageSize: number; total: number; onPage: (p: number) => void; onPageSize?: (n: number) => void };
  paginate?: boolean; pageSizes?: number[];
  selectable?: boolean; selected?: Set<string>; onSelectedChange?: (s: Set<string>) => void; bulkActions?: (keys: string[]) => ReactNode;
  groupBy?: (row: T) => string; renderGroup?: (key: string, count: number) => ReactNode; // groups show only while no sort is active
  mobileCard?: (row: T, actionsMenu: ReactNode) => ReactNode;
}

const hide = { md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' };
const alignCls = { left: 'text-left', right: 'text-right', center: 'text-center' };

export function DataTable<T>(p: Props<T>) {
  const { data, columns, rowKey, actions = [], loading, compact } = p;
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [innerSort, setInnerSort] = useState<SortState>(null);
  const [innerPage, setInnerPage] = useState(1);
  const [innerSize, setInnerSize] = useState(25);
  const sort = p.sort !== undefined ? p.sort : innerSort;
  const headRef = useRef<HTMLInputElement>(null);

  const toggleSort = (key: string) => {
    if (p.onSortChange) return p.onSortChange(key);
    setInnerSort((s) => (!s || s.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null));
  };

  const sorted = useMemo(() => {
    if (p.sort !== undefined || !innerSort) return data; // controlled data arrives already sorted
    const col = columns.find((c) => c.key === innerSort.key);
    if (!col?.sortValue) return data;
    const val = col.sortValue;
    return [...data].sort((a, b) => {
      const x = val(a), y = val(b);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return innerSort.dir === 'asc' ? c : -c;
    });
  }, [data, columns, innerSort, p.sort]);

  const pg = p.pagination ?? (p.paginate ? { page: innerPage, pageSize: innerSize, total: sorted.length, onPage: setInnerPage, onPageSize: (n: number) => { setInnerSize(n); setInnerPage(1); } } : null);
  const maxPage = pg ? Math.max(1, Math.ceil(pg.total / pg.pageSize)) : 1;
  const rows = p.pagination || !pg ? sorted : sorted.slice((Math.min(pg.page, maxPage) - 1) * pg.pageSize, Math.min(pg.page, maxPage) * pg.pageSize);

  const selected = p.selected ?? new Set<string>();
  const pageKeys = rows.map(rowKey);
  const allOn = pageKeys.length > 0 && pageKeys.every((k) => selected.has(k));
  const someOn = pageKeys.some((k) => selected.has(k));
  useEffect(() => { if (headRef.current) headRef.current.indeterminate = someOn && !allOn; }, [someOn, allOn]);
  const setSel = (next: Set<string>) => p.onSelectedChange?.(next);

  const visible = (row: T) => actions.filter((a) => !a.hidden?.(row));
  const menuFor = (row: T): MenuItem[] => visible(row).filter((a) => !a.inline).map((a) => ({ label: a.label, danger: a.tone === 'danger', onClick: () => a.onClick(row) }));
  const colCount = columns.length + (actions.length ? 1 : 0) + (p.selectable ? 1 : 0);
  const pad = compact ? 'px-4 py-2' : 'px-4 py-3';
  const cell = 'border-b border-r border-border last:border-r-0';

  const rowActions = (row: T) => {
    const inline = visible(row).filter((a) => a.inline);
    return (
      <div className="flex items-center justify-end gap-0.5">
        {inline.map((a) => {
          const reason = a.disabledReason?.(row);
          const Icon = a.icon;
          return (
            <button key={a.key} type="button" disabled={!!reason} title={reason ?? a.label} aria-label={`${a.label}${reason ? ` (unavailable: ${reason})` : ''}`} onClick={() => a.onClick(row)}
              className={cn('grid size-8 place-items-center rounded-md transition disabled:cursor-not-allowed disabled:opacity-35',
                a.tone === 'danger' ? 'text-ink-muted hover:bg-red-500/10 hover:text-red-600' : 'text-ink-muted hover:bg-accent-soft hover:text-ink')}>
              {Icon ? <Icon className="size-4" aria-hidden /> : a.label}
            </button>
          );
        })}
        <ActionMenu items={menuFor(row)} label="More actions" />
      </div>
    );
  };

  const groups = !sort && p.groupBy ? p.groupBy : undefined;
  const bulk = p.selectable && selected.size > 0 && p.bulkActions;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
      {(p.title || p.toolbar) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="font-semibold">{p.title}{pg && <span className="ml-2 text-sm font-normal text-ink-muted">{pg.total}</span>}</div>
          <div className="flex flex-wrap items-center gap-2">{p.toolbar}</div>
        </div>
      )}
      {bulk && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-accent-soft px-4 py-2 text-sm" role="status">
          <span className="font-medium">{selected.size} selected</span>
          <div className="flex items-center gap-2">{p.bulkActions?.([...selected])}<button type="button" className="text-xs text-ink-muted underline" onClick={() => setSel(new Set())}>Clear selection</button></div>
        </div>
      )}

      {loading ? (
        <div aria-busy aria-label={`Loading ${p.label}`}>
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="flex gap-4 border-b border-border px-4 py-4 last:border-b-0">{Array.from({ length: Math.min(columns.length, 6) }, (_, j) => <div key={j} className="h-4 flex-1 animate-pulse rounded bg-border" />)}</div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        p.empty ?? <div className="px-6 py-14 text-center text-sm text-ink-muted">Nothing to show</div>
      ) : !isDesktop && p.mobileCard ? (
        <ul className="divide-y divide-border">
          {rows.map((row) => <li key={rowKey(row)} className="p-3">{p.mobileCard?.(row, <ActionMenu items={visible(row).map((a) => ({ label: a.label, danger: a.tone === 'danger', onClick: () => a.onClick(row) }))} label="Actions" />)}</li>)}
        </ul>
      ) : (
        <div className="overflow-auto" style={p.maxHeight ? { maxHeight: p.maxHeight } : undefined}>
          <table className="w-full border-collapse text-sm" aria-label={p.label}>
            <thead className="sticky top-0 z-[1] bg-canvas">
              <tr>
                {p.selectable && (
                  <th scope="col" className={cn(cell, 'w-10 border-b-2 px-3 py-3')}>
                    <input ref={headRef} type="checkbox" className="size-4 accent-[var(--accent)]" aria-label="Select all rows on this page" checked={allOn}
                      onChange={() => { const n = new Set(selected); pageKeys.forEach((k) => (allOn ? n.delete(k) : n.add(k))); setSel(n); }} />
                  </th>
                )}
                {columns.map((c) => {
                  const active = sort?.key === c.key;
                  return (
                    <th key={c.key} scope="col" aria-sort={active ? (sort?.dir === 'asc' ? 'ascending' : 'descending') : c.sortable ? 'none' : undefined}
                      className={cn(cell, 'border-b-2 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-muted', alignCls[c.align ?? 'left'], c.hideBelow && hide[c.hideBelow])}>
                      {c.sortable ? (
                        <button type="button" onClick={() => toggleSort(c.key)} className={cn('inline-flex items-center gap-1 uppercase tracking-wide hover:text-ink', active && 'text-ink', c.align === 'right' && 'flex-row-reverse')}>
                          {c.header}{active ? (sort?.dir === 'asc' ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />) : <ChevronsUpDown className="size-3 opacity-40" aria-hidden />}
                        </button>
                      ) : c.header}
                    </th>
                  );
                })}
                {actions.length > 0 && <th scope="col" className={cn(cell, 'w-px whitespace-nowrap border-b-2 px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-ink-muted')}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => {
                const key = rowKey(row);
                const g = groups?.(row);
                const newGroup = groups && (i === 0 || groups(rows[i - 1]) !== g);
                return (
                  <Fragment key={key}>
                    {newGroup && g !== undefined && (
                      <tr><td colSpan={colCount} className="border-b border-border bg-canvas px-4 py-2 text-xs font-semibold text-ink-muted">{p.renderGroup?.(g, rows.filter((r) => groups?.(r) === g).length) ?? g}</td></tr>
                    )}
                    <tr onClick={p.onRowClick ? () => p.onRowClick?.(row) : undefined} className={cn('transition-colors hover:bg-accent-soft', p.onRowClick && 'cursor-pointer', selected.has(key) && 'bg-accent-soft')}>
                      {p.selectable && (
                        <td className={cn(cell, 'w-10 px-3')} onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" className="size-4 accent-[var(--accent)]" aria-label="Select row" checked={selected.has(key)} onChange={() => { const n = new Set(selected); if (n.has(key)) n.delete(key); else n.add(key); setSel(n); }} />
                        </td>
                      )}
                      {columns.map((c) => <td key={c.key} className={cn(cell, pad, alignCls[c.align ?? 'left'], c.hideBelow && hide[c.hideBelow], c.className)}>{c.cell(row)}</td>)}
                      {actions.length > 0 && <td className={cn(cell, 'whitespace-nowrap px-2 py-1.5')} onClick={(e) => e.stopPropagation()}>{rowActions(row)}</td>}
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pg && !loading && pg.total > 0 && <Pagination page={pg.page} pageSize={pg.pageSize} total={pg.total} onPage={pg.onPage} onPageSize={pg.onPageSize} sizes={p.pageSizes} />}
    </div>
  );
}
