import { describe, expect, it } from 'vitest';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useBillingStore } from './billing.store';
import { computeTotals, fmt, parseBp, parseMoney, roundDiv } from './money';
import { validateInvoice } from './validation';
import type { InvoiceInput } from './types';

const bs = () => useBillingStore.getState();
const line = (over: Partial<InvoiceInput['items'][number]> = {}) => ({ description: 'Consultation', quantity: 1, unitPrice: 100000, lineDiscount: 0, taxable: false, ...over });
const draft = (items = [line()], discount: InvoiceInput['discount'] = null) => bs().createDraft({ patientId: 'p5', items, discount });

describe('money maths (blueprint 26)', () => {
  it('rounds half-up in integers and parses without floats', () => {
    expect(roundDiv(5, 10)).toBe(1); expect(roundDiv(4, 10)).toBe(0); expect(roundDiv(15, 10)).toBe(2);
    expect(parseMoney('1500')).toBe(150000); expect(parseMoney('1500.5')).toBe(150050); expect(parseMoney('0.07')).toBe(7);
    expect(parseMoney('15.555')).toBeNull(); expect(parseMoney('-5')).toBeNull(); expect(parseMoney('abc')).toBeNull();
    expect(parseBp('7.5')).toBe(750);
    expect(fmt(150000)).toBe('Rs 1,500'); expect(fmt(150050)).toBe('Rs 1,500.50'); expect(fmt(-120000)).toBe('-Rs 1,200');
  });

  it('taxes only the taxable portion, after the discount', () => {
    const items = [{ quantity: 1, unitPrice: 150000, lineDiscount: 0, taxable: false }, { quantity: 1, unitPrice: 80000, lineDiscount: 0, taxable: true }];
    const none = computeTotals(items, null, 500);
    expect(none).toMatchObject({ subtotal: 230000, discountAmount: 0, taxAmount: 4000, total: 234000 });
    const tenPct = computeTotals(items, { type: 'percent', value: 1000 }, 500);
    expect(tenPct).toMatchObject({ discountAmount: 23000, taxAmount: 3600, total: 210600 }); // seed invoice for Nida Anwar
  });

  it('fixed discount can never exceed the subtotal; line discounts reduce the line', () => {
    const items = [{ quantity: 2, unitPrice: 50000, lineDiscount: 10000, taxable: false }];
    expect(computeTotals(items, null, 0).subtotal).toBe(90000);
    expect(computeTotals(items, { type: 'fixed', value: 999999 }, 0).discountAmount).toBe(90000);
  });
});

describe('invoice rules', () => {
  it('validates lines, discount reason and the issue-needs-a-line rule', () => {
    const bad = validateInvoice({ patientId: '', items: [line({ description: 'x', quantity: 0, unitPrice: -1 })], discount: { type: 'percent', value: 500, reason: 'no' } }, { forIssue: true, actorIsOwner: true });
    expect(Object.keys(bad)).toEqual(expect.arrayContaining(['patient', 'items.0.description', 'items.0.quantity', 'items.0.unitPrice', 'discount.reason']));
    expect(validateInvoice({ patientId: 'p1', items: [] }, { forIssue: true, actorIsOwner: true }).items).toBeDefined();
    expect(validateInvoice({ patientId: 'p1', items: [] }, { forIssue: false, actorIsOwner: true })).toEqual({});
    const big = validateInvoice({ patientId: 'p1', items: [line()], discount: { type: 'percent', value: 3000, reason: 'Goodwill' } }, { forIssue: false, actorIsOwner: false });
    expect(big['discount.value']).toMatch(/owner/);
  });

  it('a draft has no number; numbers are assigned at issue and never leave a gap', () => {
    const a = draft(); const discarded = draft();
    if (!a.ok || !discarded.ok) throw new Error('setup');
    expect(a.data.number).toBeUndefined();
    expect(bs().voidDraft(discarded.data.id).ok).toBe(true); // discarding a draft must not burn a number
    const before = bs().invoiceSeq;
    const issued = bs().issue(a.data.id);
    expect(issued.ok && issued.data.number).toBe(`INV-${new Date().getFullYear()}-${String(before + 1).padStart(5, '0')}`);
    expect(bs().invoiceSeq).toBe(before + 1);
  });

  it('issued invoices are immutable; only drafts can be voided', () => {
    const d = draft(); if (!d.ok) throw new Error('setup');
    bs().issue(d.data.id);
    const edit = bs().updateDraft(d.data.id, { patientId: 'p5', items: [line()] });
    expect(!edit.ok && edit.code).toBe('IMMUTABLE');
    const v = bs().voidDraft(d.data.id);
    expect(!v.ok && v.code).toBe('INVALID_STATE');
  });

  it('server totals ignore anything the screen claims: they are recomputed on save', () => {
    const d = draft([line({ unitPrice: 123450, taxable: true })]);
    expect(d.ok && d.data.total).toBe(123450 + Math.floor((123450 * 500 * 2 + 10000) / 20000));
  });
});

describe('payments', () => {
  const issued = (items = [line()]) => { const d = draft(items); if (!d.ok) throw new Error('setup'); const r = bs().issue(d.data.id); if (!r.ok) throw new Error('issue'); return r.data; };

  it('partial then full payment moves the status; overpayment is refused', () => {
    const inv = issued();
    const over = bs().recordPayment(inv.id, { amount: 100001, method: 'cash' });
    expect(!over.ok && over.code).toBe('OVERPAYMENT');
    const half = bs().recordPayment(inv.id, { amount: 40000, method: 'cash' });
    expect(half.ok && half.data.invoice.status).toBe('partially_paid');
    expect(half.ok && half.data.invoice.balance).toBe(60000);
    const rest = bs().recordPayment(inv.id, { amount: 60000, method: 'cash' });
    expect(rest.ok && rest.data.invoice.status).toBe('paid');
    const again = bs().recordPayment(inv.id, { amount: 100, method: 'cash' });
    expect(!again.ok && again.code).toBe('INVALID_STATE');
  });

  it('card, bank, cheque and online payments need a reference; adjustments need a reason', () => {
    const inv = issued();
    const noRef = bs().recordPayment(inv.id, { amount: 1000, method: 'card' });
    expect(!noRef.ok && noRef.fields?.reference).toBeDefined();
    expect(bs().recordPayment(inv.id, { amount: 1000, method: 'card', reference: '4417' }).ok).toBe(true);
    const adj = bs().recordPayment(inv.id, { amount: 1000, method: 'adjustment' });
    expect(!adj.ok && adj.code).toBe('REASON_REQUIRED');
    expect(bs().recordPayment(inv.id, { amount: 0, method: 'cash' }).ok).toBe(false);
  });

  it('receipt numbers are sequential and a reversed payment is kept, not deleted', () => {
    const inv = issued();
    const a = bs().recordPayment(inv.id, { amount: 30000, method: 'cash' });
    const b = bs().recordPayment(inv.id, { amount: 20000, method: 'cash' });
    if (!a.ok || !b.ok) throw new Error('setup');
    expect(Number(b.data.payment.receiptNumber.slice(-5))).toBe(Number(a.data.payment.receiptNumber.slice(-5)) + 1);
    const short = bs().reversePayment(a.data.payment.id, 'short');
    expect(!short.ok && short.code).toBe('REASON_REQUIRED');
    const rev = bs().reversePayment(a.data.payment.id, 'Patient was charged twice');
    expect(rev.ok && rev.data.amountPaid).toBe(20000);
    expect(bs().payments.find((p) => p.id === a.data.payment.id)?.status).toBe('reversed');
    const twice = bs().reversePayment(a.data.payment.id, 'Patient was charged twice');
    expect(!twice.ok && twice.code).toBe('INVALID_STATE');
  });

  it('reversing every payment on a paid invoice marks it refunded', () => {
    const inv = issued();
    const p = bs().recordPayment(inv.id, { amount: 100000, method: 'cash' });
    if (!p.ok) throw new Error('setup');
    const r = bs().reversePayment(p.data.payment.id, 'Service was cancelled');
    expect(r.ok && r.data.status).toBe('refunded');
  });

  it('credit note: needs a reason, needs payments reversed first, is negative and numbered separately', () => {
    const inv = issued();
    const paid = bs().recordPayment(inv.id, { amount: 100000, method: 'cash' });
    if (!paid.ok) throw new Error('setup');
    const blocked = bs().issueCreditNote(inv.id, 'Billed the wrong patient');
    expect(!blocked.ok && blocked.error).toMatch(/Reverse/);
    bs().reversePayment(paid.data.payment.id, 'Billed the wrong patient');
    expect((bs().issueCreditNote(inv.id, 'short')).ok).toBe(false);
    const cn = bs().issueCreditNote(inv.id, 'Billed the wrong patient');
    expect(cn.ok && cn.data.creditNote.total).toBe(-100000);
    expect(cn.ok && cn.data.creditNote.number).toMatch(/^CN-\d{4}-\d{5}$/);
    expect(cn.ok && cn.data.original.creditedBy).toBe(cn.ok ? cn.data.creditNote.id : '');
    expect(bs().issueCreditNote(inv.id, 'Billed the wrong patient').ok).toBe(false);
    expect(bs().recordPayment(inv.id, { amount: 100, method: 'cash' }).ok).toBe(false);
  });

  it("the patient's outstanding balance always follows the invoices", () => {
    const patient = () => usePatientsStore.getState().patients.find((p) => p.id === 'p5');
    const before = patient()?.outstandingBalance ?? 0;
    const inv = issued([line({ unitPrice: 77700 })]);
    expect(patient()?.outstandingBalance).toBe(before + 77700);
    bs().recordPayment(inv.id, { amount: 70000, method: 'cash' });
    expect(patient()?.outstandingBalance).toBe(before + 7700);
  });
});
