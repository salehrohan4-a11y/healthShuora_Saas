import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ExternalLink, Receipt, RotateCcw, Search } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Can } from '@/components/Can';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useBillingStore, methodLabel } from '../billing.store';
import { fmt } from '../money';
import type { Invoice, Payment } from '../types';

const Row = ({ label, children }: { label: string; children?: React.ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-border py-2 text-sm last:border-b-0"><dt className="text-ink-muted">{label}</dt><dd className="text-right font-medium">{children || '—'}</dd></div>
);

/** Read popup for one payment. Payments are never edited or deleted: the only way to undo one is a refund. */
export function PaymentViewModal({ payment: p, onClose, onPrint, onRefund }: { payment: Payment | null; onClose: () => void; onPrint: (p: Payment) => void; onRefund: (p: Payment) => void }) {
  const invoice = useBillingStore((s) => s.invoices.find((i) => i.id === p?.invoiceId));
  const patient = usePatientsStore((s) => s.patients.find((x) => x.id === p?.patientId));
  return (
    <Modal open={!!p} onClose={onClose} title={p ? p.receiptNumber : ''} description={p ? `${fmt(p.amount)} · ${methodLabel[p.method]}` : undefined} className="max-w-lg">
      {p && (
        <div className="space-y-5">
          <div className="flex items-center gap-2">{p.status === 'reversed' ? <Badge tone="danger">Reversed</Badge> : <Badge tone="success">Completed</Badge>}</div>
          <dl className="rounded-lg border border-border px-4">
            <Row label="Patient">{patient?.name}</Row>
            <Row label="Invoice"><span className="font-mono">{invoice?.number}</span></Row>
            <Row label="Method">{methodLabel[p.method]}</Row><Row label="Reference">{p.reference}</Row>
            <Row label="Received">{format(new Date(p.receivedAt), 'd MMM yyyy, h:mm a')}</Row><Row label="Received by">{p.receivedBy}</Row>
            <Row label="Notes">{p.notes}</Row>
            {p.reversal && <Row label="Reversed">{format(new Date(p.reversal.at), 'd MMM yyyy, h:mm a')} by {p.reversal.by}</Row>}
            {p.reversal && <Row label="Reason">{p.reversal.reason}</Row>}
          </dl>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <Link to={`/invoices/${p.invoiceId}`}><Button variant="ghost" size="sm"><ExternalLink className="size-4" />Open invoice</Button></Link>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => onPrint(p)}><Receipt className="size-4" />Print receipt</Button>
              {p.status === 'completed' && <Can permission="payment:refund"><Button variant="danger" size="sm" onClick={() => { onClose(); onRefund(p); }}><RotateCcw className="size-4" />Refund</Button></Can>}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Step one of "Record payment" from the payments list: choose which invoice the money is for. */
export function InvoicePickerModal({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (i: Invoice) => void }) {
  const invoices = useBillingStore((s) => s.invoices);
  const patients = usePatientsStore((s) => s.patients);
  const [q, setQ] = useState('');
  const owing = useMemo(() => invoices
    .filter((i) => (i.status === 'issued' || i.status === 'partially_paid') && !i.creditedBy && !i.creditNoteFor && i.balance > 0)
    .map((i) => ({ i, name: patients.find((p) => p.id === i.patientId)?.name ?? '' }))
    .filter(({ i, name }) => !q.trim() || name.toLowerCase().includes(q.trim().toLowerCase()) || (i.number ?? '').toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (b.i.issuedAt ?? 0) - (a.i.issuedAt ?? 0)), [invoices, patients, q]);
  return (
    <Modal open={open} onClose={onClose} title="Record payment" description="Choose the invoice this payment is for.">
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
        <Input aria-label="Search invoices" placeholder="Patient name or invoice number…" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></div>
      <ul className="mt-3 max-h-72 divide-y divide-border overflow-auto rounded-lg border border-border" role="listbox" aria-label="Invoices with a balance">
        {owing.length === 0 && <li className="px-4 py-8 text-center text-sm text-ink-muted">{q ? 'No matching invoice with a balance.' : 'No invoices are waiting for payment.'}</li>}
        {owing.slice(0, 20).map(({ i, name }) => (
          <li key={i.id} role="option" aria-selected={false}>
            <button type="button" onClick={() => { onClose(); onPick(i); }} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-accent-soft">
              <span><span className="block text-sm font-medium">{name}</span><span className="font-mono text-xs text-ink-muted">{i.number}</span></span>
              <span className="text-right"><span className="block text-sm font-semibold text-amber-600 dark:text-amber-400">{fmt(i.balance)}</span><span className="text-xs text-ink-muted">of {fmt(i.total)}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
