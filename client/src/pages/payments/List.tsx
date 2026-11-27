import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { endOfDay, subDays, format } from 'date-fns';
import { Banknote, Download, Eye, Pencil, Plus, RotateCcw, Scale, X } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { Can } from '@/components/Can';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useCan } from '@/hooks/useCan';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { cn } from '@/lib/cn';
import { hasPermission } from '@/lib/permissions';
import { useAuthStore } from '@/stores/auth.store';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { useBillingStore, methodLabel } from '@/features/billing/billing.store';
import { fmt } from '@/features/billing/money';
import { useInvoiceFlows } from '@/features/billing/useInvoiceFlows';
import type { Payment, PaymentMethod } from '@/features/billing/types';
import { InvoicePickerModal, PaymentViewModal } from '@/features/billing/components/PaymentModals';

const RANGES = [['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['all', 'All time']] as const;
type Range = (typeof RANGES)[number][0];
const day = (ts: number) => format(new Date(ts), 'yyyy-MM-dd');

export function Component() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const granted = useAuthStore((s) => s.user?.permissions ?? []);
  const canFinancial = useCan('report:financial');
  const payments = useBillingStore((s) => s.payments);
  const invoices = useBillingStore((s) => s.invoices);
  const patients = usePatientsStore((s) => s.patients);
  const { notice, show } = useNotice(6000);
  const { act, reversePayment, printReceipt, dialogs } = useInvoiceFlows(show);

  // `?date=today` is what the dashboard's revenue tile links to
  const [range, setRange] = useState<Range>(params.get('date') === 'today' ? 'today' : '30d');
  const [method, setMethod] = useState<PaymentMethod | ''>('');
  const [state, setState] = useState<'' | 'completed' | 'reversed'>(params.get('status') === 'reversed' ? 'reversed' : '');
  const fromP = params.get('from') ?? '';
  const toP = params.get('to') ?? '';
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [picking, setPicking] = useState(false);
  const [viewing, setViewing] = useState<Payment | null>(null);
  const invoiceId = params.get('invoiceId') ?? '';
  const loading = useSimulatedLoad(`${range}|${method}|${state}|${invoiceId}`, 300);

  const patientName = (id: string) => patients.find((p) => p.id === id)?.name ?? '—';
  const invoiceOf = (id: string) => invoices.find((i) => i.id === id);

  const rows = useMemo(() => {
    const t = day(Date.now());
    const y = day(Date.now() - 86_400_000);
    const since = range === '7d' ? subDays(new Date(), 7).getTime() : range === '30d' ? subDays(new Date(), 30).getTime() : 0;
    return payments.filter((p) => {
      if (fromP || toP) { if ((fromP && p.localDate < fromP) || (toP && p.localDate > toP)) return false; } // from a report's drill-through
      else {
        if (range === 'today' && p.localDate !== t) return false;
        if (range === 'yesterday' && p.localDate !== y) return false;
        if ((range === '7d' || range === '30d') && (p.receivedAt < since || p.receivedAt > endOfDay(new Date()).getTime())) return false;
      }
      return (!method || p.method === method) && (!state || p.status === state) && (!invoiceId || p.invoiceId === invoiceId);
    }).sort((a, b) => b.receivedAt - a.receivedAt);
  }, [payments, range, method, state, invoiceId, fromP, toP]);

  // tiles: refunds are their own line, never a silent reduction of what was received (blueprint 27.4)
  const received = rows.reduce((n, p) => n + p.amount, 0);
  const refunded = rows.filter((p) => p.status === 'reversed').reduce((n, p) => n + p.amount, 0);
  const byMethod = (Object.keys(methodLabel) as PaymentMethod[]).map((m) => [m, rows.filter((p) => p.method === m && p.status === 'completed').reduce((n, p) => n + p.amount, 0)] as const).filter(([, v]) => v > 0);

  const exportCsv = (list: Payment[]) => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [['Receipt', 'Date', 'Patient', 'Invoice', 'Method', 'Reference', 'Amount', 'Status', 'Received by'].map(esc).join(',')];
    list.forEach((p) => lines.push([p.receiptNumber, new Date(p.receivedAt).toISOString().slice(0, 16).replace('T', ' '), patientName(p.patientId), invoiceOf(p.invoiceId)?.number ?? '', methodLabel[p.method], p.reference ?? '', (p.amount / 100).toFixed(2), p.status, p.receivedBy].map(esc).join(',')));
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = 'payments.csv'; a.click(); URL.revokeObjectURL(url);
    show('success', `Exported ${list.length} payment${list.length === 1 ? '' : 's'}`);
  };

  const columns: Column<Payment>[] = [
    { key: 'receipt', header: 'Receipt', sortable: true, sortValue: (p) => p.receiptNumber, className: 'whitespace-nowrap', cell: (p) => <span className="font-mono text-xs">{p.receiptNumber}</span> },
    { key: 'when', header: 'Received', sortable: true, sortValue: (p) => p.receivedAt, className: 'whitespace-nowrap', cell: (p) => <div className="leading-tight"><div>{format(new Date(p.receivedAt), 'd MMM yyyy')}</div><div className="text-xs text-ink-muted">{format(new Date(p.receivedAt), 'h:mm a')}</div></div> },
    { key: 'patient', header: 'Patient', sortable: true, sortValue: (p) => patientName(p.patientId), cell: (p) => <span className="font-medium">{patientName(p.patientId)}</span> },
    { key: 'invoice', header: 'Invoice', hideBelow: 'lg', cell: (p) => <span className="font-mono text-xs">{invoiceOf(p.invoiceId)?.number ?? '—'}</span> },
    { key: 'method', header: 'Method', sortable: true, sortValue: (p) => p.method, cell: (p) => <div className="leading-tight"><div>{methodLabel[p.method]}</div>{p.reference && <div className="text-xs text-ink-muted">{p.reference}</div>}</div> },
    { key: 'amount', header: 'Amount', align: 'right', sortable: true, sortValue: (p) => p.amount, className: 'whitespace-nowrap', cell: (p) => <span className={cn('font-medium', p.status === 'reversed' && 'text-ink-muted line-through')}>{fmt(p.amount)}</span> },
    { key: 'by', header: 'Received by', hideBelow: 'xl', cell: (p) => p.receivedBy },
    { key: 'status', header: 'Status', sortable: true, sortValue: (p) => p.status, cell: (p) => (p.status === 'reversed' ? <Badge tone="danger" title={p.reversal?.reason}>Reversed</Badge> : <Badge tone="success">Completed</Badge>) },
  ];

  const can = (perm: string) => hasPermission(granted, perm);
  const actions: RowAction<Payment>[] = [
    { key: 'view', label: 'View', icon: Eye, inline: true, onClick: setViewing },
    // a payment is evidence of money received: it is never edited or deleted, only reversed
    { key: 'edit', label: 'Edit', icon: Pencil, inline: true, onClick: () => undefined, disabledReason: () => "Payments can't be edited. Reverse it and record a new one." },
    { key: 'refund', label: 'Refund (reverse payment)', icon: RotateCcw, tone: 'danger', inline: true, onClick: reversePayment, hidden: () => !can('payment:refund'), disabledReason: (p) => (p.status === 'reversed' ? 'This payment was already reversed.' : undefined) },
    { key: 'print', label: 'Print receipt', onClick: (p) => { const inv = invoiceOf(p.invoiceId); if (inv) printReceipt(inv, p); } },
    { key: 'invoice', label: 'Open invoice', onClick: (p) => navigate(`/invoices/${p.invoiceId}`) },
  ];

  const filtered = !!(method || state || invoiceId || range !== '30d');
  const clear = () => { setMethod(''); setState(''); setRange('30d'); setParams(new URLSearchParams(), { replace: true }); };

  return (
    <>
      <PageHeader title="Payments" description="Every payment received, with the receipt, method and who took it."
        actions={
          <>
            <Can permission="payment:reconcile"><Button variant="secondary" onClick={() => navigate('/payments/reconciliation')}><Scale className="size-4" />Cash reconciliation</Button></Can>
            <Can permission="payment:create"><Button onClick={() => setPicking(true)}><Plus className="size-4" />Record payment</Button></Can>
          </>
        } />

      {canFinancial && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Summary for the filtered period">
          {[['Received', received, ''], ['Refunded', -refunded, refunded > 0 ? 'text-red-600 dark:text-red-400' : ''], ['Net collected', received - refunded, 'text-emerald-600 dark:text-emerald-400'], ['Payments', rows.length, '']].map(([label, value, tone]) => (
            <Card key={label as string} className="p-4"><div className="text-xs text-ink-muted">{label}</div>
              {loading ? <div className="mt-2 h-7 w-24 animate-pulse rounded bg-border" /> : <div className={cn('mt-1 text-2xl font-semibold tracking-tight', tone as string)}>{label === 'Payments' ? String(value) : fmt(value as number)}</div>}</Card>
          ))}
        </div>
      )}
      {canFinancial && !loading && byMethod.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-ink-muted"><Banknote className="size-4" aria-hidden />By method:{byMethod.map(([m, v]) => <Badge key={m} tone="neutral">{methodLabel[m]} {fmt(v)}</Badge>)}</div>
      )}

      <div className="sticky -top-6 z-10 -mx-6 mb-4 flex flex-wrap items-center gap-2 border-b border-border bg-canvas px-6 py-3">
        <Select aria-label="Date range" value={range} onChange={(e) => setRange(e.target.value as Range)}>{RANGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        <Select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod | '')}><option value="">All methods</option>{(Object.keys(methodLabel) as PaymentMethod[]).map((m) => <option key={m} value={m}>{methodLabel[m]}</option>)}</Select>
        <Select aria-label="Status" value={state} onChange={(e) => setState(e.target.value as '' | 'completed' | 'reversed')}><option value="">All statuses</option><option value="completed">Completed</option><option value="reversed">Reversed</option></Select>
        {(fromP || toP) && <span className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent-soft px-3 text-sm">Dates: <b>{fromP || '…'} to {toP || '…'}</b><button type="button" aria-label="Clear date filter" onClick={() => { const n = new URLSearchParams(params); n.delete('from'); n.delete('to'); setParams(n, { replace: true }); }}><X className="size-3.5" /></button></span>}
        {invoiceId && <span className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent-soft px-3 text-sm">Invoice: <b className="font-mono">{invoiceOf(invoiceId)?.number}</b><button type="button" aria-label="Clear invoice filter" onClick={() => setParams(new URLSearchParams(), { replace: true })}><X className="size-3.5" /></button></span>}
        {filtered && <Button variant="ghost" size="sm" onClick={clear}><X className="size-4" />Clear</Button>}
      </div>

      <Notice notice={notice} />

      <DataTable<Payment> label="Payments" title="Payment records" data={rows} rowKey={(p) => p.id} columns={columns} actions={actions} loading={loading} paginate pageSizes={[10, 25, 50]} onRowClick={setViewing}
        selectable selected={selected} onSelectedChange={setSelected}
        bulkActions={(keys) => <Button size="sm" variant="secondary" onClick={() => exportCsv(rows.filter((p) => keys.includes(p.id)))}><Download className="size-4" />Export selected</Button>}
        toolbar={<Button size="sm" variant="secondary" disabled={rows.length === 0} onClick={() => exportCsv(rows)}><Download className="size-4" />Export CSV</Button>}
        empty={<EmptyState icon={Banknote} title={filtered ? 'No payments match these filters' : 'No payments yet'} hint="Payments appear here as soon as they are recorded against an invoice." action={<Can permission="payment:create"><Button onClick={() => setPicking(true)}><Plus className="size-4" />Record payment</Button></Can>} />}
        mobileCard={(p, menu) => (
          <div><div className="flex items-start justify-between gap-2"><button type="button" className="min-w-0 text-left" onClick={() => setViewing(p)}><div className="font-medium">{patientName(p.patientId)}</div><div className="font-mono text-xs text-ink-muted">{p.receiptNumber} · {methodLabel[p.method]}</div></button>{menu}</div>
            <div className="mt-2 flex items-center justify-between">{p.status === 'reversed' ? <Badge tone="danger">Reversed</Badge> : <Badge tone="success">Completed</Badge>}<span className="text-sm font-semibold">{fmt(p.amount)}</span></div></div>)} />

      <InvoicePickerModal open={picking} onClose={() => setPicking(false)} onPick={(inv) => act('payment', inv)} />
      <PaymentViewModal payment={viewing ? payments.find((p) => p.id === viewing.id) ?? viewing : null} onClose={() => setViewing(null)}
        onPrint={(p) => { const inv = invoiceOf(p.invoiceId); if (inv) printReceipt(inv, p); }} onRefund={reversePayment} />
      {dialogs}
    </>
  );
}
