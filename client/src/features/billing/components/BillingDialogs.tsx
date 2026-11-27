import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { CLINIC, fmt, moneyToInput, parseMoney } from '../money';
import { methodLabel, refLabel } from '../billing.store';
import type { BillResult, Invoice, Payment, PaymentMethod } from '../types';

type Submit<T = unknown> = (...a: never[]) => BillResult<T>;
const err = (m?: string) => (m ? <p className="mt-1 text-xs text-red-500">{m}</p> : null);
const lbl = 'mb-1.5 block text-sm font-medium';

// ---------- record payment ----------
function PaymentBody({ invoice, onClose, onSubmit }: { invoice: Invoice; onClose: () => void; onSubmit: (p: { amount: number; method: PaymentMethod; reference?: string; notes?: string }) => BillResult<unknown> }) {
  const [amount, setAmount] = useState(moneyToInput(invoice.balance));
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const minor = parseMoney(amount);

  // never recorded optimistically: the dialog waits for the "server" before it closes
  const submit = async () => {
    if (minor === null) return setErrors({ amount: 'Enter a valid amount, e.g. 1500 or 1500.50' });
    setBusy(true); await new Promise((r) => setTimeout(r, 250));
    const r = onSubmit({ amount: minor, method, reference, notes });
    setBusy(false);
    if (r.ok) return onClose();
    setErrors(r.fields ?? { amount: r.error });
    if (r.code === 'OVERPAYMENT') setAmount(moneyToInput(invoice.balance));
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-lg bg-canvas px-4 py-3 text-sm"><span className="text-ink-muted">Outstanding balance</span><span className="text-lg font-semibold">{fmt(invoice.balance)}</span></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label htmlFor="pay-amount" className={lbl}>Amount</label>
          <div className="flex gap-2"><Input id="pay-amount" inputMode="decimal" value={amount} aria-invalid={!!errors.amount} onChange={(e) => { setAmount(e.target.value); setErrors({}); }} />
            <Button type="button" variant="secondary" size="sm" className="h-10" onClick={() => setAmount(moneyToInput(invoice.balance))}>Full</Button></div>{err(errors.amount)}</div>
        <div><label htmlFor="pay-method" className={lbl}>Method</label>
          <Select id="pay-method" className="w-full" value={method} onChange={(e) => { setMethod(e.target.value as PaymentMethod); setErrors({}); }}>{(Object.keys(methodLabel) as PaymentMethod[]).filter((m) => m === 'adjustment' || CLINIC.paymentMethods.includes(m)).map((m) => <option key={m} value={m}>{methodLabel[m]}</option>)}</Select></div>
      </div>
      {refLabel[method] && <div><label htmlFor="pay-ref" className={lbl}>{refLabel[method]}</label><Input id="pay-ref" value={reference} aria-invalid={!!errors.reference} onChange={(e) => { setReference(e.target.value); setErrors({}); }} />{err(errors.reference)}</div>}
      <div><label htmlFor="pay-notes" className={lbl}>{method === 'adjustment' ? 'Reason for adjustment' : 'Notes (optional)'}</label><Textarea id="pay-notes" rows={2} maxLength={300} value={notes} onChange={(e) => { setNotes(e.target.value); setErrors({}); }} />{err(errors.notes)}</div>
      {minor !== null && minor > 0 && minor <= invoice.balance && <p className="text-xs text-ink-muted">After this payment the balance will be {fmt(invoice.balance - minor)}.</p>}
      <div className="flex justify-end gap-2 border-t border-border pt-4"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={() => void submit()}>Record payment</Button></div>
    </div>
  );
}
export function RecordPaymentModal({ invoice, onClose, onSubmit }: { invoice: Invoice | null; onClose: () => void; onSubmit: (invoice: Invoice, p: { amount: number; method: PaymentMethod; reference?: string; notes?: string }) => BillResult<unknown> }) {
  return <Modal open={!!invoice} onClose={onClose} title="Record payment" description={invoice?.number ? `Invoice ${invoice.number}` : undefined}>{invoice && <PaymentBody key={invoice.id} invoice={invoice} onClose={onClose} onSubmit={(p) => onSubmit(invoice, p)} />}</Modal>;
}

// ---------- reason dialogs (reverse a payment, credit note) ----------
function ReasonBody({ cta, tone, intro, onClose, onSubmit }: { cta: string; tone: 'danger' | 'primary'; intro: React.ReactNode; onClose: () => void; onSubmit: (reason: string) => BillResult<unknown> }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const go = () => { const r = onSubmit(reason); if (r.ok) onClose(); else setError(r.fields?.reason ?? r.error); };
  return (
    <div className="space-y-4">
      <div className="text-sm text-ink-muted">{intro}</div>
      <div><label htmlFor="reason" className={lbl}>Reason (at least 10 characters)</label><Textarea id="reason" rows={3} value={reason} aria-invalid={!!error} onChange={(e) => { setReason(e.target.value); setError(''); }} />{err(error)}</div>
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={go}>{cta}</Button></div>
    </div>
  );
}
export function ReversePaymentModal({ payment, onClose, onSubmit }: { payment: Payment | null; onClose: () => void; onSubmit: (p: Payment, reason: string) => BillResult<unknown> }) {
  return (
    <Modal open={!!payment} onClose={onClose} title="Refund payment" description={payment ? `${payment.receiptNumber} · ${fmt(payment.amount)} · ${methodLabel[payment.method]}` : undefined}>
      {payment && <ReasonBody key={payment.id} cta="Reverse payment" tone="danger" onClose={onClose} onSubmit={(r) => onSubmit(payment, r)}
        intro="The payment is marked reversed, never deleted, and the invoice balance is recalculated. A cash refund reduces that day's expected cash." />}
    </Modal>
  );
}
export function CreditNoteModal({ invoice, onClose, onSubmit }: { invoice: Invoice | null; onClose: () => void; onSubmit: (i: Invoice, reason: string) => BillResult<unknown> }) {
  return (
    <Modal open={!!invoice} onClose={onClose} title="Issue credit note" description={invoice?.number ? `Reverses ${invoice.number} (${fmt(invoice.total)})` : undefined}>
      {invoice && <ReasonBody key={invoice.id} cta="Issue credit note" tone="danger" onClose={onClose} onSubmit={(r) => onSubmit(invoice, r)}
        intro="Issued invoices are never edited or deleted. A credit note is a separate, negative document with its own number, and both stay in the record." />}
    </Modal>
  );
}

// ---------- confirm dialogs ----------
export function VoidModal({ invoice, onClose, onConfirm }: { invoice: Invoice | null; onClose: () => void; onConfirm: (i: Invoice) => void }) {
  return (
    <Modal open={!!invoice} onClose={onClose} title="Void this draft?" description="A draft has no invoice number, so voiding it never leaves a gap in the sequence.">
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Keep draft</Button><Button variant="danger" onClick={() => { if (invoice) onConfirm(invoice); onClose(); }}>Void draft</Button></div>
    </Modal>
  );
}
export function IssueConfirmModal({ open, total, onClose, onConfirm, busy }: { open: boolean; total: number; onClose: () => void; onConfirm: () => void; busy?: boolean }) {
  return (
    <Modal open={open} onClose={onClose} title="Issue this invoice?" description={`Total ${fmt(total)}. An invoice number is assigned and the invoice is locked.`}>
      <p className="text-sm text-ink-muted">After issuing, no line, price, discount or patient can change. Corrections are made with a credit note.</p>
      <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Keep editing</Button><Button loading={busy} onClick={onConfirm}>Issue invoice</Button></div>
    </Modal>
  );
}
export type { Submit };
