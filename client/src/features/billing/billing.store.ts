import { addDays, format } from 'date-fns';
import { create } from 'zustand';
import { mulberry32, pick } from '@/lib/prng';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { useConsultationsStore } from '@/features/consultations/consultations.store';
import { usePatientsStore } from '@/features/patients/patients.store';
import { CLINIC, computeTotals, fmt } from './money';
import { doctorFeeServiceId, getService } from './services';
import { localDateOf } from './reconciliation';
import { validateInvoice } from './validation';
import { expectedCash } from './reconciliation';
import { formatInvoiceNumber, periodKey } from './numbering';
import type { ActivityEntry, BillResult, Invoice, InvoiceInput, InvoiceItem, Payment, PaymentMethod, Reconciliation } from './types';

/**
 * MOCK "server" for billing. Every action mirrors an endpoint: POST/PATCH /invoices, POST /invoices/:id/issue,
 * POST /payments, POST /payments/:id/reverse, POST /invoices/:id/credit-note. Totals are always recomputed here;
 * nothing the screen sends as a total is trusted (blueprint 26.3).
 */
const ACTOR = 'You';
const fail = (code: Extract<BillResult, { ok: false }>['code'], error: string, fields?: Record<string, string>): BillResult<never> => ({ ok: false, code, error, fields });
const ok = <T,>(data: T): BillResult<T> => ({ ok: true, data });
const pad = (n: number) => String(n).padStart(5, '0');
const today = () => format(new Date(), 'yyyy-MM-dd');
let uid = 0;
const nid = (p: string) => `${p}-${Date.now().toString(36)}${++uid}`;

const REF_REQUIRED: PaymentMethod[] = ['card', 'bank_transfer', 'cheque', 'online'];
export const methodLabel: Record<PaymentMethod, string> = { cash: 'Cash', card: 'Card', bank_transfer: 'Bank transfer', online: 'Online', cheque: 'Cheque', adjustment: 'Adjustment' };
export const refLabel: Partial<Record<PaymentMethod, string>> = { card: 'Terminal reference or last 4 digits', bank_transfer: 'Transaction reference', cheque: 'Cheque number', online: 'Gateway reference' };

function priceItems(items: InvoiceInput['items'], discount: InvoiceInput['discount'], taxRate: number) {
  const t = computeTotals(items, discount ? { type: discount.type, value: discount.value } : null, taxRate);
  const full: InvoiceItem[] = items.map((i, n) => ({ id: nid('line'), serviceId: i.serviceId, description: i.description.trim(), quantity: i.quantity, unitPrice: i.unitPrice, lineDiscount: i.lineDiscount, taxable: i.taxable, lineTotal: t.lineTotals[n] }));
  return { t, full };
}

function recompute(inv: Invoice): Invoice {
  const balance = inv.total - inv.amountPaid;
  return { ...inv, balance };
}

interface State {
  invoices: Invoice[]; payments: Payment[]; reconciliations: Reconciliation[]; invoiceSeq: number; creditSeq: number; receiptSeq: number;
  invoiceCounters: Record<string, number>; // last number used in each numbering period (settings: prefix and reset period)
  createDraft: (input: InvoiceInput, actorIsOwner?: boolean) => BillResult;
  updateDraft: (id: string, input: InvoiceInput, actorIsOwner?: boolean) => BillResult;
  issue: (id: string) => BillResult;
  voidDraft: (id: string) => BillResult;
  recordPayment: (invoiceId: string, p: { amount: number; method: PaymentMethod; reference?: string; notes?: string }) => BillResult<{ invoice: Invoice; payment: Payment }>;
  reversePayment: (paymentId: string, reason: string) => BillResult<Invoice>;
  issueCreditNote: (invoiceId: string, reason: string) => BillResult<{ creditNote: Invoice; original: Invoice }>;
  recordReconciliation: (input: { date: string; counted: number; reason?: string }) => BillResult<Reconciliation>;
  /** The counter can only be raised, never lowered, so a number is never issued twice (blueprint 31.1). */
  raiseInvoiceCounter: (nextNumber: number) => BillResult<{ next: number }>;
}

// ---------- seed ----------
function seed() {
  const appts = useAppointmentsStore.getState().appointments;
  const cons = useConsultationsStore.getState().consultations;
  const patients = usePatientsStore.getState().patients;
  const day = (o: number) => format(addDays(new Date(), o), 'yyyy-MM-dd');
  const out = { invoices: [] as Invoice[], payments: [] as Payment[], reconciliations: [] as Reconciliation[], invoiceSeq: 0, creditSeq: 0, receiptSeq: 0 };
  const log = (at: number, text: string): ActivityEntry => ({ at, by: ACTOR, text });

  // ---- ~6 weeks of billing history, one invoice per completed past visit (oldest first, so numbers run in date order)
  {
    const rand = mulberry32(2026);
    const extras = ['svc-cbc', 'svc-ecg', 'svc-xray', 'svc-urine', 'svc-bs'];
    const reasons = ['Staff family member', 'Senior citizen concession', 'Repeat patient goodwill', 'Hardship case approved by owner'];
    const past = appts.filter((a) => a.status === 'completed' && a.localDate < day(-2) && a.scheduledAt).sort((a, b) => (a.scheduledAt as number) - (b.scheduledAt as number));
    for (const a of past) {
      const feeId = a.type === 'follow_up' ? 'svc-fu' : doctorFeeServiceId[a.doctorId];
      const lines: InvoiceInput['items'] = [{ serviceId: feeId, description: getService(feeId)?.name ?? 'Consultation', quantity: 1, unitPrice: getService(feeId)?.price ?? 0, lineDiscount: 0, taxable: false }];
      if (rand() < 0.22) { const x = getService(pick(rand, extras)); if (x) lines.push({ serviceId: x.id, description: x.name, quantity: 1, unitPrice: x.price, lineDiscount: 0, taxable: x.taxable }); }
      const discount = rand() < 0.07 ? { type: 'percent' as const, value: pick(rand, [500, 1000, 1500]), reason: pick(rand, reasons) } : null;
      const { t, full } = priceItems(lines, discount, CLINIC.taxRateBp);
      const issuedAt = (a.completedAt ?? (a.scheduledAt as number)) + 10 * 60_000;
      const grantedBy = rand() < 0.65 ? ACTOR : 'Sana (Accountant)';
      const inv: Invoice = {
        id: `inv-${out.invoices.length + 1}`, number: `INV-${new Date(issuedAt).getFullYear()}-${pad(++out.invoiceSeq)}`, patientId: a.patientId, doctorId: a.doctorId, appointmentId: a.id,
        items: full, subtotal: t.subtotal, taxRate: CLINIC.taxRateBp, taxAmount: t.taxAmount, total: t.total, amountPaid: 0, balance: t.total, currency: CLINIC.currency, status: 'issued', issuedAt,
        dueDate: localDateOf(issuedAt), discount: discount ? { ...discount, grantedBy, grantedAt: issuedAt, amount: t.discountAmount } : null, createdAt: issuedAt - 600_000, updatedAt: issuedAt,
        activity: [log(issuedAt, `Issued as INV-${new Date(issuedAt).getFullYear()}-${pad(out.invoiceSeq)}`)],
      };
      const r = rand();
      const payNow = r < 0.9 ? inv.total : r < 0.96 ? Math.round((inv.total * (40 + Math.floor(rand() * 30))) / 100 / 100) * 100 : 0;
      if (payNow > 0) {
        const method = pick(rand, ['cash', 'cash', 'cash', 'card', 'bank_transfer', 'online'] as const);
        const receivedAt = issuedAt + (30 + Math.floor(rand() * 60)) * 60_000;
        const ref = method === 'cash' ? undefined : method === 'card' ? String(1000 + Math.floor(rand() * 8999)) : `${method === 'online' ? 'ONL' : 'TRX'}-${10000 + Math.floor(rand() * 89999)}`;
        const pay: Payment = { id: `pay-${out.payments.length + 1}`, receiptNumber: `RCT-${pad(++out.receiptSeq)}`, invoiceId: inv.id, patientId: a.patientId, amount: payNow, currency: CLINIC.currency, method, reference: ref, receivedBy: ACTOR, receivedAt, localDate: localDateOf(receivedAt), status: 'completed' };
        inv.amountPaid = payNow; inv.balance = inv.total - payNow; inv.status = inv.balance === 0 ? 'paid' : 'partially_paid';
        if (inv.status === 'paid' && out.payments.length % 41 === 40) { // a handful of refunds, a day later
          pay.status = 'reversed'; pay.reversal = { reason: 'Refunded: the service was not provided', by: ACTOR, at: receivedAt + 86_400_000 };
          inv.amountPaid = 0; inv.balance = inv.total; inv.status = 'refunded';
        }
        out.payments.push(pay);
      }
      out.invoices.push(inv);
    }
    // old unpaid invoices so the ageing buckets beyond 45 days have data
    for (const [offset, name, price] of [[-62, 'Waqar Ahmed', 150000], [-78, 'Hamid Ali', 180000], [-121, 'Tariq Mehmood', 150000], [-190, 'Noman Sheikh', 80000]] as const) {
      const patient = patients.find((p) => p.name === name);
      if (!patient) continue;
      const issuedAt = new Date(addDays(new Date(), offset).setHours(11, 0, 0, 0)).getTime();
      const items: InvoiceInput['items'] = [{ description: 'Consultation', quantity: 1, unitPrice: price, lineDiscount: 0, taxable: false }];
      const { t, full } = priceItems(items, null, CLINIC.taxRateBp);
      const number = `INV-${new Date(issuedAt).getFullYear()}-${pad(++out.invoiceSeq)}`;
      out.invoices.push({ id: `inv-${out.invoices.length + 1}`, number, patientId: patient.id, doctorId: 'd1', items: full, subtotal: t.subtotal, taxRate: CLINIC.taxRateBp, taxAmount: 0, total: t.total, amountPaid: 0, balance: t.total, currency: CLINIC.currency,
        status: 'issued', issuedAt, dueDate: localDateOf(issuedAt), discount: null, createdAt: issuedAt - 600_000, updatedAt: issuedAt, activity: [log(issuedAt, `Issued as ${number}`)] });
    }
    // every past day with cash has been counted; most match, some are off by a little, a few by a lot
    const dates = [...new Set(out.payments.filter((p) => p.method === 'cash').map((p) => p.localDate))].sort();
    dates.filter((d) => d < day(-2)).forEach((d, i) => {
      const e = expectedCash(out.payments, d);
      const variance = i % 23 === 7 ? -80000 : i % 9 === 4 ? (i % 2 ? 15000 : -20000) : 0;
      out.reconciliations.push({ id: `rec-h${i}`, date: d, expected: e.expected, counted: e.expected + variance, variance, reason: variance ? 'Counted twice. Difference found and noted by the accountant' : undefined, paymentCount: e.lines.length, by: ACTOR, at: new Date(`${d}T20:30:00`).getTime() });
    });
  }

  const make = (patientName: string, doctorId: string | undefined, off: number, lines: { sid?: string; desc: string; qty?: number; price: number; taxable?: boolean; lineDiscount?: number }[],
    opts: { status: 'draft' | 'issued'; discount?: { type: 'fixed' | 'percent'; value: number; reason: string }; pay?: { amount: number; method: PaymentMethod; ref?: string }[]; apptTime?: string; ago?: number; tax?: number } ) => {
    const patient = patients.find((p) => p.name === patientName);
    if (!patient) return;
    const at = Date.now() - (opts.ago ?? 0) * 3_600_000 - Math.abs(off) * 86_400_000;
    const items: InvoiceInput['items'] = lines.map((l) => ({ serviceId: l.sid, description: l.desc, quantity: l.qty ?? 1, unitPrice: l.price, lineDiscount: l.lineDiscount ?? 0, taxable: l.taxable ?? false }));
    const taxRate = opts.tax ?? CLINIC.taxRateBp;
    const { t, full } = priceItems(items, opts.discount ?? null, taxRate);
    const appt = opts.apptTime ? appts.find((a) => a.patientId === patient.id && a.localDate === day(off) && a.time === opts.apptTime) : undefined;
    const con = appt ? cons.find((c) => c.appointmentId === appt.id) : undefined;
    const inv: Invoice = {
      id: `inv-${out.invoices.length + 1}`, patientId: patient.id, doctorId: appt?.doctorId ?? doctorId, appointmentId: appt?.id, consultationId: con?.id,
      items: full, subtotal: t.subtotal, taxRate: opts.status === 'draft' ? CLINIC.taxRateBp : taxRate, taxAmount: t.taxAmount, total: t.total, amountPaid: 0, balance: t.total,
      discount: opts.discount ? { ...opts.discount, grantedBy: ACTOR, grantedAt: at, amount: t.discountAmount } : null,
      currency: CLINIC.currency, status: 'draft', createdAt: at - 600_000, updatedAt: at, activity: [log(at - 600_000, 'Draft created')],
    };
    if (opts.status === 'issued') {
      inv.number = `INV-${new Date().getFullYear()}-${pad(++out.invoiceSeq)}`; inv.status = 'issued'; inv.issuedAt = at; inv.dueDate = format(new Date(at), 'yyyy-MM-dd');
      inv.activity.push(log(at, `Issued as ${inv.number}`));
      for (const p of opts.pay ?? []) {
        const pay: Payment = { id: `pay-${out.payments.length + 1}`, receiptNumber: `RCT-${pad(++out.receiptSeq)}`, invoiceId: inv.id, patientId: patient.id, amount: p.amount, currency: CLINIC.currency, method: p.method, reference: p.ref, receivedBy: ACTOR, receivedAt: at + 120_000, localDate: format(new Date(at), 'yyyy-MM-dd'), status: 'completed' };
        out.payments.push(pay); inv.amountPaid += p.amount; inv.activity.push(log(pay.receivedAt, `Payment ${fmt(p.amount)} by ${methodLabel[p.method]} (${pay.receiptNumber})`));
      }
      inv.balance = inv.total - inv.amountPaid;
      inv.status = inv.balance === 0 ? 'paid' : inv.amountPaid > 0 ? 'partially_paid' : 'issued';
    }
    out.invoices.push(inv);
  };

  const gp = (d: string) => ({ sid: doctorFeeServiceId[d], desc: getService(doctorFeeServiceId[d])?.name ?? 'Consultation', price: getService(doctorFeeServiceId[d])?.price ?? 0 });
  make('Zubair Hassan', 'd1', 0, [gp('d1')], { status: 'issued', apptTime: '09:00', pay: [{ amount: 150000, method: 'cash' }], ago: 3 });
  make('Maryam Noor', 'd1', 0, [gp('d1')], { status: 'issued', apptTime: '09:15', pay: [{ amount: 150000, method: 'card', ref: '4417' }], ago: 3 });
  make('Adeel Raza', 'd1', 0, [gp('d1'), { sid: 'svc-xray', desc: 'X-ray (single view)', price: 120000, taxable: true }], { status: 'issued', apptTime: '09:30', pay: [{ amount: 200000, method: 'cash' }], ago: 2 });
  make('Nida Anwar', 'd1', -1, [{ sid: 'svc-gp', desc: 'Consultation: General Physician', price: 150000 }, { sid: 'svc-cbc', desc: 'CBC', price: 80000, taxable: true }], { status: 'issued', apptTime: '09:15', discount: { type: 'percent', value: 1000, reason: 'Staff family member' }, pay: [{ amount: 210600, method: 'cash' }], ago: 4 });
  make('Hamid Ali', 'd1', -6, [{ sid: 'svc-gp', desc: 'Consultation: General Physician', price: 150000 }, { sid: 'svc-fu', desc: 'Follow-up consultation', price: 100000 }], { status: 'issued', ago: 2 }); // balance Rs 2,500 (matches patient record)
  make('Kashif Mirza', 'd1', -9, [{ sid: 'svc-fu', desc: 'Follow-up consultation', price: 120000 }], { status: 'issued', ago: 1 }); // balance Rs 1,200
  // earlier days, so the payment list and the reconciliation history have something to show
  make('Hina Raza', 'd1', -2, [gp('d1')], { status: 'issued', pay: [{ amount: 150000, method: 'cash' }], ago: 5 });
  make('Iqra Fatima', 'd4', -2, [{ sid: 'svc-ent', desc: 'Consultation: ENT', price: 180000 }, { sid: 'svc-ecg', desc: 'ECG', price: 100000, taxable: true }], { status: 'issued', pay: [{ amount: 285000, method: 'bank_transfer', ref: 'TRX-88231' }], ago: 4 });
  make('Farhan Siddiqui', 'd2', -1, [gp('d2')], { status: 'issued', pay: [{ amount: 200000, method: 'card', ref: '5521' }], ago: 6 });
  make('Saba Iqbal', 'd1', -1, [gp('d1')], { status: 'issued', pay: [{ amount: 100000, method: 'cash' }, { amount: 50000, method: 'cash' }], ago: 7 });
  make('Farhan Siddiqui', 'd2', 0, [gp('d2')], { status: 'draft', apptTime: '10:00', ago: 1 }); // completed visit, billing started
  make('Sara Malik', 'd1', -2, [{ desc: 'Dressing', price: 50000, taxable: true }], { status: 'draft', ago: 5 });

  // the day two days ago was counted: Rs 50 short, with a reason
  const dayMinus2 = format(addDays(new Date(), -2), 'yyyy-MM-dd');
  const e2 = expectedCash(out.payments, dayMinus2);
  out.reconciliations.push({ id: 'rec-1', date: dayMinus2, expected: e2.expected, counted: e2.expected - 5000, variance: -5000, reason: 'Change given to a patient was not written down', paymentCount: e2.lines.length, by: ACTOR, at: Date.now() - 2 * 86_400_000 + 3_600_000 * 18 });

  // patient outstanding balance is always derived from invoices
  const owed: Record<string, number> = {};
  out.invoices.filter((i) => i.status === 'issued' || i.status === 'partially_paid').forEach((i) => { owed[i.patientId] = (owed[i.patientId] ?? 0) + i.balance; });
  usePatientsStore.setState((s) => ({ patients: s.patients.map((p) => ({ ...p, outstandingBalance: owed[p.id] ?? 0 })) }));
  const counters: Record<string, number> = { [String(new Date().getFullYear())]: out.invoiceSeq };
  return { ...out, invoiceCounters: counters };
}

function syncOutstanding(invoices: Invoice[]) {
  const owed: Record<string, number> = {};
  invoices.filter((i) => !i.creditedBy && !i.creditNoteFor && (i.status === 'issued' || i.status === 'partially_paid')).forEach((i) => { owed[i.patientId] = (owed[i.patientId] ?? 0) + i.balance; });
  usePatientsStore.setState((s) => ({ patients: s.patients.map((p) => ({ ...p, outstandingBalance: owed[p.id] ?? 0 })) }));
}

export const useBillingStore = create<State>((set, get) => {
  const find = (id: string) => get().invoices.find((i) => i.id === id);
  const replace = (inv: Invoice) => set((s) => ({ invoices: s.invoices.map((i) => (i.id === inv.id ? inv : i)) }));
  const withLog = (inv: Invoice, text: string): Invoice => ({ ...inv, updatedAt: Date.now(), activity: [...inv.activity, { at: Date.now(), by: ACTOR, text }] });

  const build = (input: InvoiceInput, base?: Invoice): Invoice => {
    const { t, full } = priceItems(input.items, input.discount ?? null, CLINIC.taxRateBp);
    const discount = input.discount ? { type: input.discount.type, value: input.discount.value, reason: input.discount.reason.trim(), grantedBy: ACTOR, grantedAt: base?.discount?.grantedAt ?? Date.now(), amount: t.discountAmount } : null;
    const now = Date.now();
    return {
      id: base?.id ?? nid('inv'), patientId: input.patientId, doctorId: input.doctorId, consultationId: input.consultationId, appointmentId: input.appointmentId,
      items: full, subtotal: t.subtotal, discount, taxRate: CLINIC.taxRateBp, taxAmount: t.taxAmount, total: t.total, amountPaid: 0, balance: t.total,
      currency: CLINIC.currency, status: 'draft', dueDate: input.dueDate || undefined, notes: input.notes?.trim() || undefined,
      createdAt: base?.createdAt ?? now, updatedAt: now, activity: base?.activity ?? [{ at: now, by: ACTOR, text: 'Draft created' }],
    };
  };

  return {
    ...seed(),

    createDraft: (input, actorIsOwner = true) => {
      const errs = validateInvoice(input, { forIssue: false, actorIsOwner });
      if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
      const inv = build(input);
      set((s) => ({ invoices: [...s.invoices, inv] }));
      return ok(inv);
    },

    updateDraft: (id, input, actorIsOwner = true) => {
      const inv = find(id);
      if (!inv) return fail('NOT_FOUND', 'Invoice not found.');
      if (inv.status !== 'draft') return fail('IMMUTABLE', 'An issued invoice cannot be edited. Issue a credit note instead.');
      const errs = validateInvoice(input, { forIssue: false, actorIsOwner });
      if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
      const next = withLog(build(input, inv), 'Draft updated');
      replace(next);
      return ok(next);
    },

    issue: (id) => {
      const inv = find(id);
      if (!inv) return fail('NOT_FOUND', 'Invoice not found.');
      if (inv.status !== 'draft') return fail('INVALID_STATE', 'Only a draft can be issued.');
      const input: InvoiceInput = { patientId: inv.patientId, items: inv.items.map((i) => ({ ...i })), discount: inv.discount ? { type: inv.discount.type, value: inv.discount.value, reason: inv.discount.reason } : null };
      const errs = validateInvoice(input, { forIssue: true, actorIsOwner: true });
      if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
      // numbering is assigned here, atomically with the status change, so a discarded draft never creates a gap
      const seq = get().invoiceSeq + 1;
      const { t, full } = priceItems(input.items, input.discount, CLINIC.taxRateBp);
      const now = new Date();
      const key = periodKey(CLINIC.invoiceReset, now);
      const inPeriod = (get().invoiceCounters[key] ?? 0) + 1;
      const number = formatInvoiceNumber(CLINIC.invoicePrefix, CLINIC.invoiceReset, now, inPeriod);
      const next = withLog({ ...inv, items: full, subtotal: t.subtotal, taxAmount: t.taxAmount, total: t.total, balance: t.total, taxRate: CLINIC.taxRateBp, discount: inv.discount ? { ...inv.discount, amount: t.discountAmount } : null,
        number, status: 'issued', issuedAt: Date.now(), dueDate: inv.dueDate ?? today(), taxName: CLINIC.taxName, clinicSnapshot: { name: CLINIC.name, address: CLINIC.address, phone: CLINIC.phone } }, `Issued as ${number}`);
      set((s) => ({ invoiceSeq: seq, invoiceCounters: { ...s.invoiceCounters, [key]: inPeriod }, invoices: s.invoices.map((i) => (i.id === id ? next : i)) }));
      syncOutstanding(get().invoices);
      return ok(next);
    },

    voidDraft: (id) => {
      const inv = find(id);
      if (!inv) return fail('NOT_FOUND', 'Invoice not found.');
      if (inv.status !== 'draft') return fail('INVALID_STATE', 'Only a draft can be voided. Issued invoices are reversed with a credit note.');
      const next = withLog({ ...inv, status: 'void' }, 'Draft voided');
      replace(next);
      return ok(next);
    },

    recordPayment: (invoiceId, p) => {
      const inv = find(invoiceId);
      if (!inv) return fail('NOT_FOUND', 'Invoice not found.');
      if (inv.creditedBy || inv.creditNoteFor) return fail('INVALID_STATE', 'This invoice has been credited. No further payments can be taken.');
      if (inv.status !== 'issued' && inv.status !== 'partially_paid') return fail('INVALID_STATE', inv.status === 'paid' ? 'This invoice is already fully paid.' : 'Payments can only be recorded against an issued invoice.');
      if (!Number.isInteger(p.amount) || p.amount <= 0) return fail('VALIDATION', 'Enter an amount greater than zero.', { amount: 'Enter an amount greater than zero.' });
      if (p.amount > inv.balance) return fail('OVERPAYMENT', `The amount exceeds the current balance of ${fmt(inv.balance)}.`, { amount: `The balance is ${fmt(inv.balance)}.` });
      if (REF_REQUIRED.includes(p.method) && !p.reference?.trim()) return fail('VALIDATION', `${refLabel[p.method]} is required.`, { reference: `${refLabel[p.method]} is required.` });
      if (p.method === 'adjustment' && (p.notes ?? '').trim().length < 5) return fail('REASON_REQUIRED', 'An adjustment needs a reason.', { notes: 'An adjustment needs a reason.' });
      if ((p.notes ?? '').length > 300) return fail('VALIDATION', 'Notes can be at most 300 characters.', { notes: 'Notes can be at most 300 characters.' });
      const seq = get().receiptSeq + 1;
      const now = Date.now();
      const payment: Payment = { id: nid('pay'), receiptNumber: `RCT-${pad(seq)}`, invoiceId, patientId: inv.patientId, amount: p.amount, currency: inv.currency, method: p.method, reference: p.reference?.trim() || undefined, notes: p.notes?.trim() || undefined, receivedBy: ACTOR, receivedAt: now, localDate: today(), status: 'completed' };
      const paid = inv.amountPaid + p.amount;
      const base = recompute({ ...inv, amountPaid: paid });
      const next = withLog({ ...base, status: base.balance === 0 ? 'paid' : 'partially_paid' }, `Payment ${fmt(p.amount)} by ${methodLabel[p.method]} (${payment.receiptNumber})`);
      set((s) => ({ receiptSeq: seq, payments: [...s.payments, payment], invoices: s.invoices.map((i) => (i.id === invoiceId ? next : i)) }));
      syncOutstanding(get().invoices);
      return ok({ invoice: next, payment });
    },

    reversePayment: (paymentId, reason) => {
      const pay = get().payments.find((x) => x.id === paymentId);
      if (!pay) return fail('NOT_FOUND', 'Payment not found.');
      if (pay.status === 'reversed') return fail('INVALID_STATE', 'This payment was already reversed.');
      if (reason.trim().length < 10) return fail('REASON_REQUIRED', 'Give a reason of at least 10 characters.', { reason: 'Give a reason of at least 10 characters.' });
      const inv = find(pay.invoiceId) as Invoice;
      const paid = inv.amountPaid - pay.amount;
      const base = recompute({ ...inv, amountPaid: paid });
      // the payment is never deleted: it moves to reversed and the invoice recomputes from what is left
      const status = paid === 0 ? 'refunded' : base.balance === 0 ? 'paid' : 'partially_paid';
      const next = withLog({ ...base, status }, `Payment ${pay.receiptNumber} (${fmt(pay.amount)}) reversed: ${reason.trim()}`);
      set((s) => ({ payments: s.payments.map((x) => (x.id === paymentId ? { ...x, status: 'reversed' as const, reversal: { reason: reason.trim(), by: ACTOR, at: Date.now() } } : x)), invoices: s.invoices.map((i) => (i.id === inv.id ? next : i)) }));
      syncOutstanding(get().invoices);
      return ok(next);
    },

    recordReconciliation: ({ date, counted, reason }) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today()) return fail('VALIDATION', 'Choose a date that is today or earlier.', { date: 'Choose a date that is today or earlier.' });
      if (get().reconciliations.some((r) => r.date === date)) return fail('INVALID_STATE', 'A reconciliation is already recorded for this date and cannot be changed.');
      if (!Number.isInteger(counted) || counted < 0) return fail('VALIDATION', 'Enter the counted amount (zero or more).', { counted: 'Enter the counted amount (zero or more).' });
      const e = expectedCash(get().payments, date); // always recomputed here, never taken from the screen
      const variance = counted - e.expected;
      if (variance !== 0 && (reason ?? '').trim().length < 10) return fail('REASON_REQUIRED', 'A variance needs a reason of at least 10 characters.', { reason: 'A variance needs a reason of at least 10 characters.' });
      const rec: Reconciliation = { id: nid('rec'), date, expected: e.expected, counted, variance, reason: variance !== 0 ? (reason ?? '').trim() : undefined, paymentCount: e.lines.length, by: ACTOR, at: Date.now() };
      set((s) => ({ reconciliations: [...s.reconciliations, rec] }));
      return ok(rec);
    },

    raiseInvoiceCounter: (nextNumber) => {
      const key = periodKey(CLINIC.invoiceReset, new Date());
      const current = (get().invoiceCounters[key] ?? 0) + 1;
      if (!Number.isInteger(nextNumber) || nextNumber < 1 || nextNumber > 99_999_999) return fail('VALIDATION', 'Enter a whole number.', { next: 'Enter a whole number.' });
      if (nextNumber <= current) return fail('VALIDATION', `The next number is already ${current}. A counter can only be raised, never lowered.`, { next: `Must be higher than ${current}.` });
      set((s) => ({ invoiceCounters: { ...s.invoiceCounters, [key]: nextNumber - 1 } }));
      return ok({ next: nextNumber });
    },

    issueCreditNote: (invoiceId, reason) => {
      const inv = find(invoiceId);
      if (!inv) return fail('NOT_FOUND', 'Invoice not found.');
      if (inv.status === 'draft' || inv.status === 'void') return fail('INVALID_STATE', 'Drafts are voided, not credited.');
      if (inv.creditNoteFor) return fail('INVALID_STATE', 'A credit note cannot be credited again.');
      if (inv.creditedBy) return fail('INVALID_STATE', 'This invoice already has a credit note.');
      if (reason.trim().length < 10) return fail('REASON_REQUIRED', 'Give a reason of at least 10 characters.', { reason: 'Give a reason of at least 10 characters.' });
      if (inv.amountPaid > 0) return fail('INVALID_STATE', `Reverse the ${fmt(inv.amountPaid)} already paid first, then issue the credit note.`);
      const seq = get().creditSeq + 1;
      const now = Date.now();
      const number = `CN-${new Date().getFullYear()}-${pad(seq)}`;
      // a credit note is a negative invoice with its own number; the original stays in the record
      const cn: Invoice = { ...inv, id: nid('inv'), number, items: inv.items.map((i) => ({ ...i, id: nid('line') })), subtotal: -inv.subtotal, taxAmount: -inv.taxAmount, total: -inv.total,
        discount: inv.discount ? { ...inv.discount, amount: -inv.discount.amount } : null, amountPaid: 0, balance: 0, status: 'issued', issuedAt: now, creditNoteFor: inv.id, creditedBy: undefined,
        notes: `Credit note for ${inv.number}: ${reason.trim()}`, createdAt: now, updatedAt: now, activity: [{ at: now, by: ACTOR, text: `Credit note ${number} issued for ${inv.number}: ${reason.trim()}` }] };
      const original = withLog({ ...inv, creditedBy: cn.id }, `Credited by ${number}: ${reason.trim()}`);
      set((s) => ({ creditSeq: seq, invoices: [...s.invoices.map((i) => (i.id === inv.id ? original : i)), cn] }));
      syncOutstanding(get().invoices);
      return ok({ creditNote: cn, original });
    },
  };
});
