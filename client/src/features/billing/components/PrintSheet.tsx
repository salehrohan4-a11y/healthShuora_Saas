import { format } from 'date-fns';
import { Printer } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { getDoctor } from '@/features/doctors/mock';
import { usePatientsStore } from '@/features/patients/patients.store';
import { CLINIC, discountLabel, fmt } from '../money';
import { methodLabel } from '../billing.store';
import type { Invoice, Payment } from '../types';

export interface Sheet { kind: 'invoice' | 'receipt'; invoice: Invoice; payment?: Payment }

function Header({ invoice, title, no }: { invoice: Invoice; title: string; no?: string }) {
  const c = invoice.clinicSnapshot ?? { name: CLINIC.name, address: CLINIC.address, phone: CLINIC.phone }; // printed documents keep the clinic details they were issued with
  return (
    <div className="flex items-start justify-between border-b border-slate-300 pb-3">
      <div><div className="text-lg font-bold">{c.name}</div><div className="text-xs text-slate-600">{c.address} · {c.phone}</div></div>
      <div className="text-right"><div className="text-sm font-semibold uppercase tracking-wide">{title}</div><div className="font-mono text-xs">{no ?? 'DRAFT'}</div><div className="text-xs text-slate-600">{format(new Date(invoice.issuedAt ?? invoice.createdAt), 'd MMM yyyy')}</div></div>
    </div>
  );
}

/** Print preview for an invoice or a payment receipt. Only the sheet prints (see .print-area in globals.css). */
export function PrintSheet({ sheet, onClose }: { sheet: Sheet | null; onClose: () => void }) {
  const patient = usePatientsStore((s) => s.patients.find((p) => p.id === sheet?.invoice.patientId));
  return (
    <Modal open={!!sheet} onClose={onClose} title={sheet?.kind === 'receipt' ? 'Print receipt' : 'Print invoice'} className="max-w-3xl">
      {sheet && (
        <>
          <div className="print-area rounded-lg border border-border bg-white p-6 text-sm text-slate-900">
            <Header invoice={sheet.invoice} title={sheet.kind === 'receipt' ? 'Payment receipt' : sheet.invoice.creditNoteFor ? 'Credit note' : 'Invoice'} no={sheet.kind === 'receipt' ? sheet.payment?.receiptNumber : sheet.invoice.number} />
            <div className="grid grid-cols-2 gap-1 py-3 text-xs">
              <div><span className="text-slate-500">Patient: </span><span className="font-semibold">{patient?.name}</span></div><div><span className="text-slate-500">MRN: </span>{patient?.mrn}</div>
              {sheet.invoice.doctorId && <div><span className="text-slate-500">Doctor: </span>{getDoctor(sheet.invoice.doctorId)?.name}</div>}
              {sheet.kind === 'receipt' && <div><span className="text-slate-500">Invoice: </span>{sheet.invoice.number}</div>}
            </div>
            {sheet.kind === 'invoice' ? (
              <>
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-slate-300 text-left text-slate-500"><th className="py-1.5">#</th><th>Description</th><th className="text-right">Qty</th><th className="text-right">Price</th><th className="text-right">Amount</th></tr></thead>
                  <tbody>{sheet.invoice.items.map((i, n) => <tr key={i.id} className="border-b border-slate-200"><td className="py-1.5">{n + 1}</td><td>{i.description}</td><td className="text-right">{i.quantity}</td><td className="text-right">{fmt(i.unitPrice)}</td><td className="text-right">{fmt(i.lineTotal)}</td></tr>)}</tbody>
                </table>
                <dl className="ml-auto mt-3 w-60 space-y-1 text-xs">
                  <div className="flex justify-between"><dt>Subtotal</dt><dd>{fmt(sheet.invoice.subtotal)}</dd></div>
                  {sheet.invoice.discount && <div className="flex justify-between"><dt>Discount ({discountLabel(sheet.invoice.discount)})</dt><dd>{fmt(-Math.abs(sheet.invoice.discount.amount))}</dd></div>}
                  {sheet.invoice.taxAmount !== 0 && <div className="flex justify-between"><dt>{sheet.invoice.taxName ?? CLINIC.taxName} ({sheet.invoice.taxRate / 100}%)</dt><dd>{fmt(sheet.invoice.taxAmount)}</dd></div>}
                  <div className="flex justify-between border-t border-slate-300 pt-1 text-sm font-bold"><dt>Total</dt><dd>{fmt(sheet.invoice.total)}</dd></div>
                  {!sheet.invoice.creditNoteFor && <><div className="flex justify-between"><dt>Paid</dt><dd>{fmt(sheet.invoice.amountPaid)}</dd></div><div className="flex justify-between font-semibold"><dt>Balance</dt><dd>{fmt(sheet.invoice.balance)}</dd></div></>}
                </dl>
                {sheet.invoice.notes && <p className="mt-4 text-xs text-slate-600">{sheet.invoice.notes}</p>}
              </>
            ) : (
              <dl className="space-y-1.5 border-t border-slate-300 pt-3 text-xs">
                <div className="flex justify-between"><dt>Received</dt><dd className="text-base font-bold">{fmt(sheet.payment?.amount ?? 0)}</dd></div>
                <div className="flex justify-between"><dt>Method</dt><dd>{sheet.payment && methodLabel[sheet.payment.method]}{sheet.payment?.reference && ` (${sheet.payment.reference})`}</dd></div>
                <div className="flex justify-between"><dt>Date</dt><dd>{sheet.payment && format(new Date(sheet.payment.receivedAt), 'd MMM yyyy, h:mm a')}</dd></div>
                <div className="flex justify-between"><dt>Invoice balance after payment</dt><dd>{fmt(sheet.invoice.balance)}</dd></div>
              </dl>
            )}
            <p className="mt-8 text-center text-[11px] text-slate-500">Thank you. This document was generated by HealthShoura.</p>
          </div>
          <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Close</Button><Button onClick={() => window.print()}><Printer className="size-4" />Print</Button></div>
        </>
      )}
    </Modal>
  );
}
