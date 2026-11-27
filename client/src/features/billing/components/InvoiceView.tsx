import { format } from 'date-fns';
import { Link } from 'react-router-dom';
import { Banknote, CreditCard, FilePenLine, Printer, Receipt, RotateCcw, Send, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Can } from '@/components/Can';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { getDoctor } from '@/features/doctors/mock';
import { usePatientsStore } from '@/features/patients/patients.store';
import { cn } from '@/lib/cn';
import { useBillingStore, methodLabel } from '../billing.store';
import { CLINIC, discountLabel, fmt } from '../money';
import { useInvoiceFlows } from '../useInvoiceFlows';
import { InvoiceStatusBadge } from './InvoiceStatusBadge';

const Cell = 'border-b border-r border-border px-3 py-2.5 last:border-r-0';

/** The invoice document, payment panel and activity trail: used by the detail page and by the popup on the list. */
export function InvoiceView({ invoiceId, variant }: { invoiceId: string; variant: 'page' | 'modal' }) {
  const invoice = useBillingStore((s) => s.invoices.find((i) => i.id === invoiceId));
  const payments = useBillingStore((s) => s.payments.filter((p) => p.invoiceId === invoiceId));
  const patient = usePatientsStore((s) => s.patients.find((p) => p.id === invoice?.patientId));
  const original = useBillingStore((s) => s.invoices.find((i) => i.id === invoice?.creditNoteFor));
  const credit = useBillingStore((s) => s.invoices.find((i) => i.id === invoice?.creditedBy));
  const { notice, show } = useNotice(6000);
  const { act, reversePayment, printReceipt, dialogs } = useInvoiceFlows(show);
  if (!invoice) return <p className="p-6 text-sm text-ink-muted">Invoice not found.</p>;

  const live = invoice.status === 'issued' || invoice.status === 'partially_paid';
  const isCN = !!invoice.creditNoteFor;
  const settled = !!invoice.creditedBy;
  const doctor = invoice.doctorId ? getDoctor(invoice.doctorId)?.name : undefined;

  const document_ = (
    <section className="rounded-xl border border-border bg-surface shadow-card lg:max-w-[760px]" aria-label="Invoice">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border p-5">
        <div><div className="text-lg font-semibold">{(invoice.clinicSnapshot ?? CLINIC).name}</div><div className="text-xs text-ink-muted">{(invoice.clinicSnapshot ?? CLINIC).address} · {(invoice.clinicSnapshot ?? CLINIC).phone}</div></div>
        <div className="text-right"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{isCN ? 'Credit note' : 'Invoice'}</div><div className="font-mono text-lg font-semibold">{invoice.number ?? 'DRAFT'}</div><div className="mt-1"><InvoiceStatusBadge invoice={invoice} /></div></div>
      </header>
      <div className="grid gap-4 border-b border-border p-5 text-sm sm:grid-cols-2">
        <div><div className="text-xs text-ink-muted">Billed to</div>
          <Link to={`/patients/${patient?.id}`} className="font-medium hover:text-accent-ink hover:underline">{patient?.name}</Link><div className="text-xs text-ink-muted">{patient?.mrn} · {patient?.phone}</div></div>
        <dl className="space-y-1 text-xs">
          <div className="flex justify-between gap-4"><dt className="text-ink-muted">{invoice.issuedAt ? 'Issued' : 'Created'}</dt><dd>{format(new Date(invoice.issuedAt ?? invoice.createdAt), 'd MMM yyyy')}</dd></div>
          {invoice.dueDate && <div className="flex justify-between gap-4"><dt className="text-ink-muted">Due</dt><dd>{format(new Date(invoice.dueDate), 'd MMM yyyy')}</dd></div>}
          {doctor && <div className="flex justify-between gap-4"><dt className="text-ink-muted">Doctor</dt><dd>{doctor}</dd></div>}
          {invoice.appointmentId && <div className="flex justify-between gap-4"><dt className="text-ink-muted">Visit</dt><dd><Link to={`/appointments/${invoice.appointmentId}`} className="text-accent-ink hover:underline">Appointment</Link>{invoice.consultationId && <> · <Link to={`/consultations/${invoice.consultationId}`} className="text-accent-ink hover:underline">Consultation</Link></>}</dd></div>}
          {original && <div className="flex justify-between gap-4"><dt className="text-ink-muted">Reverses</dt><dd className="font-mono">{original.number}</dd></div>}
          {credit && <div className="flex justify-between gap-4"><dt className="text-ink-muted">Credited by</dt><dd className="font-mono">{credit.number}</dd></div>}
        </dl>
      </div>
      <div className="overflow-x-auto p-5">
        <table className="w-full min-w-[520px] border-collapse overflow-hidden rounded-lg text-sm" style={{ border: '1px solid var(--border)' }}>
          <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-ink-muted"><tr>
            <th className={cn(Cell, 'w-8 font-semibold')}>#</th><th className={cn(Cell, 'font-semibold')}>Description</th><th className={cn(Cell, 'text-right font-semibold')}>Qty</th><th className={cn(Cell, 'text-right font-semibold')}>Price</th><th className={cn(Cell, 'text-right font-semibold')}>Discount</th><th className={cn(Cell, 'text-right font-semibold')}>Amount</th></tr></thead>
          <tbody>
            {invoice.items.length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-ink-muted">No line items yet</td></tr>}
            {invoice.items.map((i, n) => (
              <tr key={i.id}><td className={Cell}>{n + 1}</td><td className={Cell}>{i.description}{i.taxable && <span className="ml-2 text-[11px] text-ink-muted">taxable</span>}</td><td className={cn(Cell, 'text-right')}>{i.quantity}</td>
                <td className={cn(Cell, 'text-right')}>{fmt(i.unitPrice)}</td><td className={cn(Cell, 'text-right text-ink-muted')}>{i.lineDiscount ? fmt(i.lineDiscount) : '—'}</td><td className={cn(Cell, 'text-right font-medium')}>{fmt(isCN ? -i.lineTotal : i.lineTotal)}</td></tr>
            ))}
          </tbody>
        </table>
        <dl className="ml-auto mt-4 w-full max-w-xs space-y-1.5 text-sm">
          <div className="flex justify-between"><dt className="text-ink-muted">Subtotal</dt><dd>{fmt(invoice.subtotal)}</dd></div>
          {invoice.discount && <div className="flex justify-between"><dt className="text-ink-muted">Discount ({discountLabel(invoice.discount)})</dt><dd className="text-emerald-600 dark:text-emerald-400">{fmt(-Math.abs(invoice.discount.amount))}</dd></div>}
          {invoice.taxAmount !== 0 && <div className="flex justify-between"><dt className="text-ink-muted">{invoice.taxName ?? CLINIC.taxName} ({invoice.taxRate / 100}%)</dt><dd>{fmt(invoice.taxAmount)}</dd></div>}
          <div className="flex justify-between border-t border-border pt-2 text-base font-semibold"><dt>Total</dt><dd>{fmt(invoice.total)}</dd></div>
        </dl>
        {invoice.discount && <p className="mt-3 text-xs text-ink-muted">Discount reason: {invoice.discount.reason} · granted by {invoice.discount.grantedBy}, {format(new Date(invoice.discount.grantedAt), 'd MMM yyyy')}</p>}
        {invoice.notes && <p className="mt-3 rounded-lg bg-canvas p-3 text-xs text-ink-muted">{invoice.notes}</p>}
      </div>
    </section>
  );

  const panel = (
    <aside className={cn('space-y-4', variant === 'page' && 'lg:sticky lg:top-0 lg:self-start')} aria-label="Payment and activity">
      <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
        {!isCN && (
          <>
            <div className="text-xs text-ink-muted">Balance due</div>
            <div className={cn('text-3xl font-semibold tracking-tight', invoice.balance > 0 && live && !settled ? 'text-amber-600 dark:text-amber-400' : '')}>{invoice.status === 'refunded' || settled ? fmt(0) : fmt(invoice.balance)}</div>
            <dl className="mt-3 space-y-1 text-sm"><div className="flex justify-between"><dt className="text-ink-muted">Total</dt><dd>{fmt(invoice.total)}</dd></div><div className="flex justify-between"><dt className="text-ink-muted">Paid</dt><dd>{fmt(invoice.amountPaid)}</dd></div></dl>
          </>
        )}
        {isCN && <p className="text-sm text-ink-muted">A credit note is a negative invoice. It reduces revenue in reports rather than deleting the original.</p>}
        <div className="mt-4 flex flex-col gap-2">
          {live && !settled && <Can permission="payment:create"><Button onClick={() => act('payment', invoice)}><Banknote className="size-4" />Record payment</Button></Can>}
          {invoice.status === 'draft' && <><Can permission="billing:invoice_update"><Button onClick={() => act('issue', invoice)}><Send className="size-4" />Issue invoice</Button></Can><Can permission="billing:invoice_update"><Button variant="secondary" onClick={() => act('edit', invoice)}><FilePenLine className="size-4" />Edit draft</Button></Can></>}
          {invoice.status !== 'draft' && invoice.status !== 'void' && <Button variant="secondary" onClick={() => act('print', invoice)}><Printer className="size-4" />Print {isCN ? 'credit note' : 'invoice'}</Button>}
          {invoice.status === 'draft' && <Button variant="secondary" onClick={() => act('print', invoice)}><Printer className="size-4" />Preview</Button>}
          {['issued', 'partially_paid', 'paid'].includes(invoice.status) && !settled && !isCN && <Can permission="billing:invoice_update"><Button variant="secondary" onClick={() => act('credit_note', invoice)}><RotateCcw className="size-4" />Issue credit note</Button></Can>}
          {invoice.status === 'draft' && <Can permission="billing:void"><Button variant="ghost" className="text-red-600 dark:text-red-400" onClick={() => act('void', invoice)}><Trash2 className="size-4" />Void draft</Button></Can>}
        </div>
        {invoice.status !== 'draft' && invoice.status !== 'void' && !isCN && <p className="mt-3 text-xs text-ink-muted">An issued invoice is read-only. To correct it, reverse any payments and issue a credit note.</p>}
      </div>

      {!isCN && (
        <div className="rounded-xl border border-border bg-surface shadow-card">
          <h3 className="border-b border-border px-5 py-3 font-semibold">Payments</h3>
          {payments.length === 0 ? <p className="px-5 py-6 text-center text-sm text-ink-muted">No payments recorded yet</p> : (
            <ul className="divide-y divide-border">
              {payments.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 px-5 py-3 text-sm">
                  <div><div className={cn('font-medium', p.status === 'reversed' && 'text-ink-muted line-through')}>{fmt(p.amount)} <span className="font-normal text-ink-muted">· {methodLabel[p.method]}{p.reference && ` ${p.reference}`}</span></div>
                    <div className="text-xs text-ink-muted"><span className="font-mono">{p.receiptNumber}</span> · {format(new Date(p.receivedAt), 'd MMM, h:mm a')}</div>
                    {p.reversal && <Badge tone="danger" className="mt-1">Reversed: {p.reversal.reason}</Badge>}</div>
                  <div className="flex shrink-0 gap-0.5">
                    <button type="button" title="Print receipt" aria-label={`Print receipt ${p.receiptNumber}`} className="grid size-8 place-items-center rounded-md text-ink-muted hover:bg-accent-soft hover:text-ink" onClick={() => printReceipt(invoice, p)}><Receipt className="size-4" /></button>
                    {p.status === 'completed' && <Can permission="payment:refund"><button type="button" title="Refund (reverse this payment)" aria-label={`Refund ${p.receiptNumber}`} className="grid size-8 place-items-center rounded-md text-ink-muted hover:bg-red-500/10 hover:text-red-600" onClick={() => reversePayment(p)}><CreditCard className="size-4" /></button></Can>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="rounded-xl border border-border bg-surface shadow-card">
        <h3 className="border-b border-border px-5 py-3 font-semibold">Activity</h3>
        <ol className="space-y-3 px-5 py-4">
          {[...invoice.activity].reverse().map((a, i) => (
            <li key={`${a.at}-${i}`} className="relative border-l border-border pl-4 text-sm"><span className="absolute -left-[5px] top-1.5 size-2.5 rounded-full bg-accent" aria-hidden /><div>{a.text}</div><div className="text-xs text-ink-muted">{a.by} · {format(new Date(a.at), 'd MMM yyyy, h:mm a')}</div></li>
          ))}
        </ol>
      </div>
    </aside>
  );

  return (
    <div>
      <Notice notice={notice} />
      <div className={cn(variant === 'page' ? 'grid gap-6 lg:grid-cols-[minmax(0,760px)_340px]' : 'grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]')}>{document_}{panel}</div>
      {dialogs}
    </div>
  );
}
