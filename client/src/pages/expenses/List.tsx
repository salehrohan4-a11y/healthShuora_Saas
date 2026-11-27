import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { endOfMonth, format, startOfMonth, subDays, subMonths } from 'date-fns';
import { Download, Eye, Paperclip, Pencil, Plus, Receipt, Search, Trash2, TrendingDown, X } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { Can } from '@/components/Can';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useCan } from '@/hooks/useCan';
import { useDebounce } from '@/hooks/useDebounce';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { hasPermission } from '@/lib/permissions';
import { useAuthStore } from '@/stores/auth.store';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { fmt } from '@/features/billing/money';
import { fmtShortDate } from '@/features/appointments/utils';
import { useExpensesStore, deleteBlocked, editBlocked, fresh, type Actor } from '@/features/expenses/expenses.store';
import { CATEGORIES, METHODS, categoryLabel, methodLabel } from '@/features/expenses/reference';
import { summarize } from '@/features/expenses/summary';
import type { Expense, ExpenseCategory, ExpenseMethod } from '@/features/expenses/types';
import { DeleteExpenseModal, ExpenseFormModal, ExpenseViewModal } from '@/features/expenses/components/ExpenseModals';

const RANGES = [['month', 'This month'], ['last', 'Last month'], ['30d', 'Last 30 days'], ['90d', 'Last 90 days'], ['all', 'All time']] as const;
type Range = (typeof RANGES)[number][0];
const dayKey = (d: Date) => format(d, 'yyyy-MM-dd');

export function Component() {
  const user = useAuthStore((s) => s.user);
  const allowed = useCan('expense:read');
  const canCreate = useCan('expense:create');
  const expenses = useExpensesStore((s) => s.expenses);
  const { notice, show } = useNotice(6000);
  const who: Actor = { id: user?.id ?? '', name: user?.name ?? '', role: user?.role ?? '' };

  const [params, setParams] = useSearchParams();
  const fromP = params.get('from') ?? '';
  const toP = params.get('to') ?? '';
  const [range, setRange] = useState<Range>('month');
  const [category, setCategory] = useState<ExpenseCategory | ''>(() => (CATEGORIES.some((c) => c.key === params.get('category')) ? (params.get('category') as ExpenseCategory) : ''));
  const [method, setMethod] = useState<ExpenseMethod | ''>('');
  const [qInput, setQInput] = useState('');
  const q = useDebounce(qInput, 250).trim().toLowerCase();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<Expense | null>(null);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const loading = useSimulatedLoad(`${range}|${category}|${method}|${q}`, 300);

  const rows = useMemo(() => {
    const now = new Date();
    const [from, to] = fromP && toP ? [fromP, toP] : range === 'month' ? [dayKey(startOfMonth(now)), dayKey(now)] : range === 'last' ? [dayKey(startOfMonth(subMonths(now, 1))), dayKey(endOfMonth(subMonths(now, 1)))]
      : range === '30d' ? [dayKey(subDays(now, 30)), dayKey(now)] : range === '90d' ? [dayKey(subDays(now, 90)), dayKey(now)] : ['0000-00-00', '9999-99-99'];
    return expenses.filter((e) => e.date >= from && e.date <= to && (!category || e.category === category) && (!method || e.paymentMethod === method)
      && (!q || e.description.toLowerCase().includes(q) || (e.payee ?? '').toLowerCase().includes(q) || (e.subcategory ?? '').toLowerCase().includes(q)))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [expenses, range, category, method, q, fromP, toP]);

  const sum = useMemo(() => summarize(rows), [rows]);
  const top = sum.byCategory[0];
  const filtered = !!(category || method || q || range !== 'month');
  const clear = () => { setCategory(''); setMethod(''); setQInput(''); setRange('month'); };

  const exportCsv = (list: Expense[]) => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [['Date', 'Category', 'Subcategory', 'Description', 'Payee', 'Method', 'Amount', 'Receipt', 'Recorded by'].map(esc).join(',')];
    list.forEach((e) => lines.push([e.date, categoryLabel[e.category], e.subcategory ?? '', e.description, e.payee ?? '', methodLabel[e.paymentMethod], (e.amount / 100).toFixed(2), e.receipt?.name ?? '', e.createdBy.name].map(esc).join(',')));
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = 'expenses.csv'; a.click(); URL.revokeObjectURL(url);
    show('success', `Exported ${list.length} expense${list.length === 1 ? '' : 's'}`);
  };

  const columns: Column<Expense>[] = [
    { key: 'date', header: 'Date', sortable: true, sortValue: (e) => e.date, className: 'whitespace-nowrap', cell: (e) => fmtShortDate(e.date) },
    { key: 'category', header: 'Category', sortable: true, sortValue: (e) => categoryLabel[e.category], cell: (e) => <div className="leading-tight"><Badge tone="neutral">{categoryLabel[e.category]}</Badge>{e.subcategory && <div className="mt-0.5 text-xs text-ink-muted">{e.subcategory}</div>}</div> },
    { key: 'description', header: 'Description', cell: (e) => <div className="max-w-xs leading-tight"><div className="truncate">{e.description}</div>{e.payee && <div className="truncate text-xs text-ink-muted">{e.payee}</div>}</div> },
    { key: 'method', header: 'Paid by', hideBelow: 'lg', sortable: true, sortValue: (e) => e.paymentMethod, cell: (e) => methodLabel[e.paymentMethod] },
    { key: 'amount', header: 'Amount', align: 'right', sortable: true, sortValue: (e) => e.amount, className: 'whitespace-nowrap font-medium', cell: (e) => fmt(e.amount) },
    { key: 'receipt', header: 'Receipt', align: 'center', hideBelow: 'xl', cell: (e) => (e.receipt ? <a href={e.receipt.url} target="_blank" rel="noopener noreferrer" aria-label={`Open receipt ${e.receipt.name}`} onClick={(ev) => ev.stopPropagation()} className="inline-grid size-8 place-items-center rounded-md text-accent-ink hover:bg-accent-soft"><Paperclip className="size-4" /></a> : <span className="text-ink-muted">—</span>) },
    { key: 'by', header: 'Recorded by', hideBelow: 'xl', cell: (e) => <div className="leading-tight"><div>{e.createdBy.name}</div>{fresh(e) && <div className="text-xs text-emerald-600 dark:text-emerald-400">Editable 24 h</div>}</div> },
  ];

  const actions: RowAction<Expense>[] = [
    { key: 'view', label: 'View', icon: Eye, inline: true, onClick: setViewing },
    { key: 'edit', label: 'Edit', icon: Pencil, inline: true, onClick: setEditing, hidden: () => !hasPermission(user?.permissions ?? [], 'expense:update'), disabledReason: (e) => editBlocked(e, who) },
    { key: 'delete', label: 'Delete', icon: Trash2, tone: 'danger', inline: true, onClick: setDeleting, hidden: () => !hasPermission(user?.permissions ?? [], 'expense:delete'), disabledReason: (e) => deleteBlocked(e, who) },
  ];

  if (!allowed) {
    return <Card className="mx-auto max-w-md p-10 text-center"><div className="font-medium">Expenses are restricted</div>
      <p className="mt-1 text-sm text-ink-muted">Only the owner and accountant can see the clinic&apos;s expenses. Ask the owner if you need access.</p><Link to="/dashboard"><Button className="mt-4">Back to dashboard</Button></Link></Card>;
  }

  return (
    <>
      <PageHeader title="Expenses" description="Record what the clinic spends, so revenue always has its counterpart."
        actions={<Can permission="expense:create"><Button onClick={() => setAdding(true)}><Plus className="size-4" />Add expense</Button></Can>} />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Summary for the filtered period">
        {[['Total spent', fmt(sum.total), ''], ['Entries', String(sum.count), ''], ['Largest category', top ? `${categoryLabel[top.category]}` : '—', ''], ['Paid in cash', fmt(sum.cash), '']].map(([label, value]) => (
          <Card key={label} className="p-4"><div className="text-xs text-ink-muted">{label}</div>{loading ? <div className="mt-2 h-7 w-28 animate-pulse rounded bg-border" /> : <div className="mt-1 truncate text-2xl font-semibold tracking-tight">{value}</div>}
            {label === 'Largest category' && top && !loading && <div className="text-xs text-ink-muted">{fmt(top.amount)}</div>}</Card>
        ))}
      </div>

      {!loading && sum.byCategory.length > 0 && (
        <Card className="mb-4 p-4">
          <h2 className="mb-3 text-sm font-semibold">By category</h2>
          <ul className="space-y-2">
            {sum.byCategory.slice(0, 6).map((c) => (
              <li key={c.category} className="grid grid-cols-[130px_1fr_110px] items-center gap-3 text-sm">
                <span className="truncate">{categoryLabel[c.category]}</span>
                <span className="h-2 overflow-hidden rounded-full bg-border" role="img" aria-label={`${Math.round((c.amount / sum.total) * 100)}% of spend`}><span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(2, (c.amount / sum.total) * 100)}%` }} /></span>
                <span className="text-right font-medium">{fmt(c.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="sticky -top-6 z-10 -mx-6 mb-4 flex flex-wrap items-center gap-2 border-b border-border bg-canvas px-6 py-3">
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input aria-label="Search expenses" placeholder="Description, payee or subcategory…" value={qInput} onChange={(e) => setQInput(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/40" />
        </div>
        <Select aria-label="Period" value={range} onChange={(e) => setRange(e.target.value as Range)}>{RANGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory | '')}><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select>
        <Select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value as ExpenseMethod | '')}><option value="">All methods</option>{METHODS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</Select>
        {fromP && toP && <span className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent-soft px-3 text-sm">Dates: <b>{fromP} to {toP}</b><button type="button" aria-label="Clear date filter" onClick={() => setParams(new URLSearchParams(), { replace: true })}><X className="size-3.5" /></button></span>}
        {filtered && <Button variant="ghost" size="sm" onClick={clear}><X className="size-4" />Clear</Button>}
      </div>

      <Notice notice={notice} />

      <DataTable<Expense> label="Expenses" title="Expense records" data={rows} rowKey={(e) => e.id} columns={columns} actions={actions} loading={loading} paginate pageSizes={[10, 25, 50]} onRowClick={setViewing}
        selectable selected={selected} onSelectedChange={setSelected}
        bulkActions={(keys) => <Button size="sm" variant="secondary" onClick={() => exportCsv(rows.filter((e) => keys.includes(e.id)))}><Download className="size-4" />Export selected</Button>}
        toolbar={<Button size="sm" variant="secondary" disabled={rows.length === 0} onClick={() => exportCsv(rows)}><Download className="size-4" />Export CSV</Button>}
        empty={<EmptyState icon={TrendingDown} title={filtered ? 'No expenses match these filters' : 'No expenses recorded yet'} hint={filtered ? 'Try a wider period, or clear the filters.' : 'Add the first expense to start tracking spend.'}
          action={canCreate ? <Button onClick={() => setAdding(true)}><Plus className="size-4" />Add expense</Button> : undefined} />}
        mobileCard={(e, menu) => (
          <div><div className="flex items-start justify-between gap-2"><button type="button" className="min-w-0 text-left" onClick={() => setViewing(e)}><div className="truncate font-medium">{e.description}</div><div className="text-xs text-ink-muted">{fmtShortDate(e.date)} · {categoryLabel[e.category]}</div></button>{menu}</div>
            <div className="mt-2 flex items-center justify-between"><Badge tone="neutral">{methodLabel[e.paymentMethod]}</Badge><span className="text-sm font-semibold">{fmt(e.amount)}</span></div></div>)} />

      <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-muted"><Receipt className="size-3.5" aria-hidden />Expenses never appear on patient documents. Cash expenses are tracked separately from the daily cash drawer.</p>

      <ExpenseFormModal open={adding} onClose={() => setAdding(false)} onSubmit={(input) => { const r = useExpensesStore.getState().create(input, who); if (r.ok) show('success', `${fmt(r.data.amount)} recorded under ${categoryLabel[r.data.category]}.`); return r; }} />
      <ExpenseFormModal open={!!editing} expense={editing ?? undefined} late={!!editing && !fresh(editing)} onClose={() => setEditing(null)}
        onSubmit={(input) => { const r = useExpensesStore.getState().update(editing?.id ?? '', input, who); if (r.ok) show('success', 'Expense updated. The change was added to its audit trail.'); return r; }} />
      <ExpenseViewModal expense={viewing ? expenses.find((e) => e.id === viewing.id) ?? viewing : null} onClose={() => setViewing(null)} onEdit={(e) => { setViewing(null); setEditing(e); }} editBlocked={viewing ? editBlocked(viewing, who) : undefined} />
      <DeleteExpenseModal expense={deleting} onClose={() => setDeleting(null)} onConfirm={(e) => { const r = useExpensesStore.getState().remove(e.id, who); show(r.ok ? 'success' : 'error', r.ok ? 'Expense deleted.' : r.error); setSelected(new Set()); }} />
    </>
  );
}
