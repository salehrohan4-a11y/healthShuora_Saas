import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { endOfDay, format, subDays } from 'date-fns';
import { Download, Eye, FilePlus2, FileText, Pencil, Plus, Trash2, X } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Card } from '@/components/ui/Card';
import { Can } from '@/components/Can';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useCan } from '@/hooks/useCan';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { cn } from '@/lib/cn';
import { hasPermission } from '@/lib/permissions';
import { useAuthStore } from '@/stores/auth.store';
import { bookableDoctors, getDoctor } from '@/features/doctors/mock';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { fmtDate, fmtShortDate } from '@/features/appointments/utils';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { useBillingStore, methodLabel } from '@/features/billing/billing.store';
import { fmt } from '@/features/billing/money';
import { useInvoiceFlows } from '@/features/billing/useInvoiceFlows';
import type { Invoice, InvoiceStatus, PaymentMethod } from '@/features/billing/types';
import { InvoiceFormBody } from '@/features/billing/components/InvoiceFormBody';
import { InvoiceStatusBadge } from '@/features/billing/components/InvoiceStatusBadge';
import { InvoiceView } from '@/features/billing/components/InvoiceView';
import type { Appointment } from '@/features/appointments/types';

const RANGES = [['today', 'Today'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['all', 'All time']] as const;
const STATUSES: InvoiceStatus[] = ['draft', 'issued', 'partially_paid', 'paid', 'void', 'refunded'];
const statusName: Record<InvoiceStatus, string> = { draft: 'Draft', issued: 'Issued', partially_paid: 'Partially paid', paid: 'Paid', void: 'Void', refunded: 'Refunded' };
const when = (i: Invoice) => i.issuedAt ?? i.createdAt;

export function Component() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const granted = useAuthStore((s) => s.user?.permissions ?? []);
  const canFinancial = useCan('report:financial');
  const invoices = useBillingStore((s) => s.invoices);
  const payments = useBillingStore((s) => s.payments);
  const patients = usePatientsStore((s) => s.patients);
  const appointments = useAppointmentsStore((s) => s.appointments);
  const { notice, show } = useNotice(6000);
  const { act, dialogs } = useInvoiceFlows(show);

  const [range, setRange] = useState<(typeof RANGES)[number][0]>('30d');
  // report drill-through arrives as ?from=&to=&doctor=&status=
  const [status, setStatus] = useState<InvoiceStatus | ''>(() => (STATUSES.includes(params.get('status') as InvoiceStatus) ? (params.get('status') as InvoiceStatus) : ''));
  const [doctor, setDoctor] = useState(params.get('doctor') ?? '');
  const fromP = params.get('from') ?? '';
  const toP = params.get('to') ?? '';
  const [method, setMethod] = useState<PaymentMethod | ''>('');
  const [unbilled, setUnbilled] = useState(false);
  const [creating, setCreating] = useState<{ patientId?: string; appointmentId?: string } | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const patientId = params.get('patientId') ?? '';
  const loading = useSimulatedLoad(`${range}|${status}|${doctor}|${method}|${unbilled}|${patientId}`, 300);
  const patientName = (id: string) => patients.find((p) => p.id === id)?.name ?? '—';

  const rows = useMemo(() => {
    const since = range === 'today' ? new Date().setHours(0, 0, 0, 0) : range === '7d' ? subDays(new Date(), 7).getTime() : range === '30d' ? subDays(new Date(), 30).getTime() : 0;
    const until = endOfDay(new Date()).getTime();
    return invoices.filter((i) => {
      const t = when(i);
      if (fromP || toP) { const d = format(new Date(t), 'yyyy-MM-dd'); if ((fromP && d < fromP) || (toP && d > toP)) return false; }
      else if (t < since || t > until) return false;
      if (patientId && i.patientId !== patientId) return false;
      if (status && i.status !== status) return false;
      if (doctor && i.doctorId !== doctor) return false;
      if (method && !payments.some((p) => p.invoiceId === i.id && p.method === method && p.status === 'completed')) return false;
      return true;
    }).sort((a, b) => when(b) - when(a));
  }, [invoices, payments, range, status, doctor, method, patientId, fromP, toP]);

  // summary strip: billed / collected / outstanding for the filtered period (credit notes reduce billed)
  const billed = rows.filter((i) => !['draft', 'void'].includes(i.status)).reduce((n, i) => n + i.total, 0);
  const collected = rows.reduce((n, i) => n + i.amountPaid, 0);
  const outstanding = rows.filter((i) => (i.status === 'issued' || i.status === 'partially_paid') && !i.creditedBy).reduce((n, i) => n + i.balance, 0);

  const unbilledVisits = useMemo(() => appointments.filter((a) => a.status === 'completed' && !invoices.some((i) => i.appointmentId === a.id && i.status !== 'void' && !i.creditNoteFor))
    .filter((a) => (!doctor || a.doctorId === doctor) && (!patientId || a.patientId === patientId)).sort((a, b) => b.localDate.localeCompare(a.localDate)), [appointments, invoices, doctor, patientId]);

  const exportCsv = (list: Invoice[]) => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [['Invoice', 'Date', 'Patient', 'Doctor', 'Total', 'Paid', 'Balance', 'Status'].map(esc).join(',')];
    list.forEach((i) => lines.push([i.number ?? 'Draft', new Date(when(i)).toISOString().slice(0, 10), patientName(i.patientId), i.doctorId ? getDoctor(i.doctorId)?.name ?? '' : '', (i.total / 100).toFixed(2), (i.amountPaid / 100).toFixed(2), (i.balance / 100).toFixed(2), i.status].map(esc).join(',')));
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = 'invoices.csv'; a.click(); URL.revokeObjectURL(url);
    show('success', `Exported ${list.length} invoice${list.length === 1 ? '' : 's'}`);
  };

  const columns: Column<Invoice>[] = [
    { key: 'number', header: 'Invoice', sortable: true, sortValue: (i) => i.number ?? 'ZZZ', className: 'whitespace-nowrap', cell: (i) => <span className={cn('font-mono text-xs', !i.number && 'text-ink-muted')}>{i.number ?? 'Draft'}</span> },
    { key: 'date', header: 'Date', sortable: true, sortValue: when, className: 'whitespace-nowrap', cell: (i) => fmtShortDate(new Date(when(i)).toISOString().slice(0, 10)) },
    { key: 'patient', header: 'Patient', sortable: true, sortValue: (i) => patientName(i.patientId), cell: (i) => <span className="font-medium">{patientName(i.patientId)}</span> },
    { key: 'doctor', header: 'Doctor', hideBelow: 'lg', sortable: true, sortValue: (i) => (i.doctorId ? getDoctor(i.doctorId)?.name ?? '' : ''), cell: (i) => (i.doctorId ? getDoctor(i.doctorId)?.name : <span className="text-ink-muted">—</span>) },
    { key: 'total', header: 'Total', align: 'right', sortable: true, sortValue: (i) => i.total, className: 'whitespace-nowrap', cell: (i) => <span className={cn(i.total < 0 && 'text-red-600 dark:text-red-400')}>{fmt(i.total)}</span> },
    { key: 'paid', header: 'Paid', align: 'right', hideBelow: 'xl', sortable: true, sortValue: (i) => i.amountPaid, className: 'whitespace-nowrap', cell: (i) => (i.creditNoteFor ? <span className="text-ink-muted">—</span> : fmt(i.amountPaid)) },
    { key: 'balance', header: 'Balance', align: 'right', sortable: true, sortValue: (i) => i.balance, className: 'whitespace-nowrap', cell: (i) => (i.creditNoteFor || i.status === 'draft' || i.status === 'void' ? <span className="text-ink-muted">—</span> : i.balance > 0 && !i.creditedBy && i.status !== 'refunded' ? <span className="font-medium text-amber-600 dark:text-amber-400">{fmt(i.balance)}</span> : <span className="text-ink-muted">{fmt(0)}</span>) },
    { key: 'status', header: 'Status', sortable: true, sortValue: (i) => i.status, cell: (i) => <InvoiceStatusBadge invoice={i} /> },
  ];

  const can = (p: string) => hasPermission(granted, p);
  const isLive = (i: Invoice) => (i.status === 'issued' || i.status === 'partially_paid') && !i.creditedBy;
  const actions: RowAction<Invoice>[] = [
    { key: 'view', label: 'View', icon: Eye, inline: true, onClick: (i) => setViewingId(i.id) },
    { key: 'edit', label: 'Edit draft', icon: Pencil, inline: true, onClick: (i) => act('edit', i), hidden: () => !can('billing:invoice_update'), disabledReason: (i) => (i.status !== 'draft' ? "Issued invoices can't be edited. Issue a credit note instead." : undefined) },
    { key: 'void', label: 'Void draft', icon: Trash2, tone: 'danger', inline: true, onClick: (i) => act('void', i), hidden: () => !can('billing:void'), disabledReason: (i) => (i.status !== 'draft' ? "Issued invoices can't be deleted. Reverse them with a credit note." : undefined) },
    { key: 'pay', label: 'Record payment', onClick: (i) => act('payment', i), hidden: (i) => !isLive(i) || !can('payment:create') },
    { key: 'issue', label: 'Issue invoice', onClick: (i) => act('issue', i), hidden: (i) => i.status !== 'draft' || !can('billing:invoice_update') },
    { key: 'print', label: 'Print', onClick: (i) => act('print', i), hidden: (i) => i.status === 'void' },
    { key: 'credit', label: 'Issue credit note', tone: 'danger', onClick: (i) => act('credit_note', i), hidden: (i) => !['issued', 'partially_paid', 'paid'].includes(i.status) || !!i.creditedBy || !!i.creditNoteFor || !can('billing:invoice_update') },
    { key: 'page', label: 'Open full page', onClick: (i) => navigate(`/invoices/${i.id}`) },
  ];

  const unbilledColumns: Column<Appointment>[] = [
    { key: 'date', header: 'Visit date', sortable: true, sortValue: (a) => a.localDate, className: 'whitespace-nowrap', cell: (a) => fmtDate(a.localDate) },
    { key: 'patient', header: 'Patient', sortable: true, sortValue: (a) => patientName(a.patientId), cell: (a) => <span className="font-medium">{patientName(a.patientId)}</span> },
    { key: 'doctor', header: 'Doctor', cell: (a) => getDoctor(a.doctorId)?.name, hideBelow: 'lg' },
    { key: 'reason', header: 'Reason', cell: (a) => a.reason ?? <span className="text-ink-muted">—</span>, hideBelow: 'xl' },
  ];

  const filtered = !!(status || doctor || method || patientId || range !== '30d');
  const clear = () => { setStatus(''); setDoctor(''); setMethod(''); setRange('30d'); setParams(new URLSearchParams(), { replace: true }); };
  const viewing = invoices.find((i) => i.id === viewingId);

  return (
    <>
      <PageHeader title="Invoices" description="Track what has been billed, what has been paid and what is outstanding."
        actions={<Can permission="billing:invoice_create"><Button onClick={() => setCreating({})}><Plus className="size-4" />Create invoice</Button></Can>} />

      {canFinancial && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3" aria-label="Summary for the filtered period">
          {[['Billed', billed, ''], ['Collected', collected, 'text-emerald-600 dark:text-emerald-400'], ['Outstanding', outstanding, outstanding > 0 ? 'text-amber-600 dark:text-amber-400' : '']].map(([label, value, tone]) => (
            <Card key={label as string} className="p-4"><div className="text-xs text-ink-muted">{label}</div>
              {loading ? <div className="mt-2 h-7 w-28 animate-pulse rounded bg-border" /> : <div className={cn('mt-1 text-2xl font-semibold tracking-tight', tone as string)}>{fmt(value as number)}</div>}</Card>
          ))}
        </div>
      )}

      <div className="sticky -top-6 z-10 -mx-6 mb-4 flex flex-wrap items-center gap-2 border-b border-border bg-canvas px-6 py-3">
        <Select aria-label="Date range" value={range} onChange={(e) => setRange(e.target.value as typeof range)}>{RANGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as InvoiceStatus | '')} disabled={unbilled}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{statusName[s]}</option>)}</Select>
        <Select aria-label="Doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)}><option value="">All doctors</option>{bookableDoctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
        <Select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod | '')} disabled={unbilled}><option value="">All methods</option>{(Object.keys(methodLabel) as PaymentMethod[]).map((m) => <option key={m} value={m}>{methodLabel[m]}</option>)}</Select>
        <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm"><input type="checkbox" className="size-4 accent-[var(--accent)]" checked={unbilled} onChange={(e) => { setUnbilled(e.target.checked); setSelected(new Set()); }} />Unbilled visits <span className="rounded-full bg-accent-soft px-1.5 text-xs text-accent-ink">{unbilledVisits.length}</span></label>
        {(fromP || toP) && <span className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent-soft px-3 text-sm">Dates: <b>{fromP || '…'} to {toP || '…'}</b><button type="button" aria-label="Clear date filter" onClick={() => { const n = new URLSearchParams(params); n.delete('from'); n.delete('to'); setParams(n, { replace: true }); }}><X className="size-3.5" /></button></span>}
        {patientId && <span className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent-soft px-3 text-sm">Patient: <b>{patientName(patientId)}</b><button type="button" aria-label="Clear patient filter" onClick={() => setParams(new URLSearchParams(), { replace: true })}><X className="size-3.5" /></button></span>}
        {filtered && !patientId && <Button variant="ghost" size="sm" onClick={clear}><X className="size-4" />Clear</Button>}
      </div>

      <Notice notice={notice} />

      {unbilled ? (
        <DataTable<Appointment> label="Unbilled visits" title="Completed visits without an invoice" data={unbilledVisits} rowKey={(a) => a.id} columns={unbilledColumns} loading={loading} paginate pageSizes={[10, 25]}
          actions={[
            { key: 'create', label: 'Create invoice', icon: FilePlus2, inline: true, onClick: (a) => setCreating({ appointmentId: a.id }), hidden: () => !can('billing:invoice_create') },
            { key: 'appt', label: 'Open appointment', onClick: (a) => navigate(`/appointments/${a.id}`) },
          ]}
          empty={<EmptyState icon={FileText} title="Every completed visit has been billed." hint="New completed visits without an invoice will appear here." />} />
      ) : (
        <DataTable<Invoice> label="Invoices" title="Invoices" data={rows} rowKey={(i) => i.id} columns={columns} actions={actions} loading={loading} paginate pageSizes={[10, 25, 50]} onRowClick={(i) => setViewingId(i.id)}
          selectable selected={selected} onSelectedChange={setSelected}
          bulkActions={(keys) => <Button size="sm" variant="secondary" onClick={() => exportCsv(rows.filter((i) => keys.includes(i.id)))}><Download className="size-4" />Export selected</Button>}
          toolbar={<Button size="sm" variant="secondary" disabled={rows.length === 0} onClick={() => exportCsv(rows)}><Download className="size-4" />Export CSV</Button>}
          empty={<EmptyState icon={FileText} title="No invoices for this period" hint="Try a wider date range, or create an invoice." action={<Can permission="billing:invoice_create"><Button onClick={() => setCreating({})}><Plus className="size-4" />Create invoice</Button></Can>} />}
          mobileCard={(i, menu) => (
            <div><div className="flex items-start justify-between gap-2"><button type="button" className="min-w-0 text-left" onClick={() => setViewingId(i.id)}><div className="font-medium">{patientName(i.patientId)}</div><div className="font-mono text-xs text-ink-muted">{i.number ?? 'Draft'} · {fmtShortDate(new Date(when(i)).toISOString().slice(0, 10))}</div></button>{menu}</div>
              <div className="mt-2 flex items-center justify-between"><InvoiceStatusBadge invoice={i} /><span className="text-sm font-semibold">{fmt(i.total)}</span></div></div>)} />
      )}

      {/* Create */}
      <Modal open={!!creating} onClose={() => setCreating(null)} title="Create invoice" description={creating?.appointmentId ? 'Pre-filled from the completed visit.' : 'Add the services billed, then save a draft or issue the invoice.'} className="max-w-4xl">
        {creating && <InvoiceFormBody mode="create" variant="modal" initial={creating} onCancel={() => setCreating(null)}
          onDone={(inv, issued) => { setCreating(null); setViewingId(inv.id); show('success', issued ? `Issued as ${inv.number}. You can record payment now.` : 'Draft saved.'); }} />}
      </Modal>
      {/* Read */}
      <Modal open={!!viewing} onClose={() => setViewingId(null)} title={viewing ? viewing.number ?? 'Draft invoice' : ''} description={viewing ? patientName(viewing.patientId) : undefined} className="max-w-6xl">
        {viewing && <InvoiceView invoiceId={viewing.id} variant="modal" />}
      </Modal>
      {dialogs}
    </>
  );
}
