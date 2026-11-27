import { useCallback, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { useBillingStore } from './billing.store';
import { fmt } from './money';
import type { Invoice, Payment } from './types';
import { CreditNoteModal, IssueConfirmModal, RecordPaymentModal, ReversePaymentModal, VoidModal } from './components/BillingDialogs';
import { InvoiceFormBody } from './components/InvoiceFormBody';
import { PrintSheet, type Sheet } from './components/PrintSheet';

export type InvoiceAction = 'payment' | 'void' | 'credit_note' | 'issue' | 'edit' | 'print';
type Notify = (type: 'success' | 'error', text: string) => void;

/** Runs every invoice action as a popup so the list, the detail page and the view dialog behave identically. */
export function useInvoiceFlows(notify: Notify) {
  const [pay, setPay] = useState<Invoice | null>(null);
  const [reverse, setReverse] = useState<Payment | null>(null);
  const [voiding, setVoiding] = useState<Invoice | null>(null);
  const [credit, setCredit] = useState<Invoice | null>(null);
  const [issuing, setIssuing] = useState<Invoice | null>(null);
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);

  const act = useCallback((action: InvoiceAction, inv: Invoice) => {
    if (action === 'payment') setPay(inv);
    else if (action === 'void') setVoiding(inv);
    else if (action === 'credit_note') setCredit(inv);
    else if (action === 'issue') setIssuing(inv);
    else if (action === 'edit') setEditing(inv);
    else setSheet({ kind: 'invoice', invoice: inv });
  }, []);
  const reversePayment = useCallback((p: Payment) => setReverse(p), []);
  const printReceipt = useCallback((invoice: Invoice, payment: Payment) => setSheet({ kind: 'receipt', invoice, payment }), []);

  const dialogs = (
    <>
      <RecordPaymentModal invoice={pay} onClose={() => setPay(null)} onSubmit={(inv, p) => {
        const r = useBillingStore.getState().recordPayment(inv.id, p);
        if (r.ok) { notify('success', `${fmt(r.data.payment.amount)} received. Receipt ${r.data.payment.receiptNumber}.`); setSheet({ kind: 'receipt', invoice: r.data.invoice, payment: r.data.payment }); }
        return r;
      }} />
      <ReversePaymentModal payment={reverse} onClose={() => setReverse(null)} onSubmit={(p, reason) => {
        const r = useBillingStore.getState().reversePayment(p.id, reason);
        if (r.ok) notify('success', `${p.receiptNumber} reversed. The invoice balance was recalculated.`);
        return r;
      }} />
      <VoidModal invoice={voiding} onClose={() => setVoiding(null)} onConfirm={(i) => { const r = useBillingStore.getState().voidDraft(i.id); notify(r.ok ? 'success' : 'error', r.ok ? 'Draft voided.' : r.error); }} />
      <CreditNoteModal invoice={credit} onClose={() => setCredit(null)} onSubmit={(i, reason) => {
        const r = useBillingStore.getState().issueCreditNote(i.id, reason);
        if (r.ok) notify('success', `Credit note ${r.data.creditNote.number} issued.`);
        return r;
      }} />
      <IssueConfirmModal open={!!issuing} total={issuing?.total ?? 0} onClose={() => setIssuing(null)} onConfirm={() => {
        const r = issuing ? useBillingStore.getState().issue(issuing.id) : null;
        notify(r?.ok ? 'success' : 'error', r?.ok ? `Issued as ${r.data.number}.` : r ? r.error : 'Not found');
        setIssuing(null);
      }} />
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit draft invoice" description="Only drafts can be edited. After issuing, corrections use a credit note." className="max-w-4xl">
        {editing && <InvoiceFormBody key={editing.id} mode="edit" invoice={editing} variant="modal" onCancel={() => setEditing(null)} onDone={(inv, issued) => { setEditing(null); notify('success', issued ? `Issued as ${inv.number}.` : 'Draft saved.'); }} />}
      </Modal>
      <PrintSheet sheet={sheet} onClose={() => setSheet(null)} />
    </>
  );
  return { act, reversePayment, printReceipt, dialogs };
}
