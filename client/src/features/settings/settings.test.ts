import { addDays, format } from 'date-fns';
import { describe, expect, it } from 'vitest';
import { computeSlots } from '@/features/appointments/availability';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { todayStr } from '@/features/appointments/utils';
import { useBillingStore } from '@/features/billing/billing.store';
import { CLINIC } from '@/features/billing/money';
import { formatInvoiceNumber, periodKey } from '@/features/billing/numbering';
import { searchServices } from '@/features/billing/services';
import { useConsultationsStore, blankItem } from '@/features/consultations/consultations.store';
import { bookableDoctors, getDoctor } from '@/features/doctors/mock';
import { conflictsFor } from '@/features/doctors/schedule';
import { useCatalogStore } from './catalog.store';
import { clinicHours, isHoliday, withClinicHours } from './clinicHours';
import { DEFAULT_TEMPLATES, defaultNotifications, smsSegments, validateNotifications, validateTemplate } from './notifications';
import { RX_LAYOUT } from './prescription';
import { hoursConflicts, issuedInvoiceCount, useSettingsStore } from './settings.store';
import { validateClinic } from './validation';

const day = (o: number) => format(addDays(new Date(), o), 'yyyy-MM-dd');
const A = { id: 'dev', name: 'Dev Owner', role: 'owner', permissions: ['*'] };
const NOBODY = { id: 'x', name: 'Reception', role: 'reception', permissions: ['patient:read'] };
const ss = () => useSettingsStore.getState();
const bs = () => useBillingStore.getState();
const cat = () => useCatalogStore.getState();
const billingInput = (over = {}) => ({ ...ss().billing, ...over });
const issue = (price = 100000, taxable = false) => {
  const d = bs().createDraft({ patientId: 'p5', items: [{ description: 'Test service', quantity: 1, unitPrice: price, lineDiscount: 0, taxable }] });
  if (!d.ok) throw new Error(d.error);
  const r = bs().issue(d.data.id);
  if (!r.ok) throw new Error(r.error);
  return r.data;
};

describe('invoice numbering (settings: prefix and reset period)', () => {
  it('formats never / yearly / monthly numbers', () => {
    const d = new Date(2026, 9, 5);
    expect(formatInvoiceNumber('INV', 'never', d, 7)).toBe('INV-00007');
    expect(formatInvoiceNumber('INV', 'yearly', d, 7)).toBe('INV-2026-00007');
    expect(formatInvoiceNumber('CLN', 'monthly', d, 7)).toBe('CLN-2026-10-00007');
    expect([periodKey('never', d), periodKey('yearly', d), periodKey('monthly', d)]).toEqual(['all', '2026', '2026-10']);
  });

  it('uses the configured prefix and reset period, and each period counts from one', () => {
    expect(ss().saveBilling(billingInput({ invoicePrefix: 'CLN', invoiceReset: 'monthly' }), A).ok).toBe(true);
    expect(issue().number).toBe(formatInvoiceNumber('CLN', 'monthly', new Date(), 1));
    expect(issue().number).toBe(formatInvoiceNumber('CLN', 'monthly', new Date(), 2));
    expect(ss().saveBilling(billingInput({ invoicePrefix: 'INV', invoiceReset: 'yearly' }), A).ok).toBe(true);
  });

  it('the counter can only be raised, never lowered', () => {
    const next = (bs().invoiceCounters[periodKey(CLINIC.invoiceReset, new Date())] ?? 0) + 1;
    expect(bs().raiseInvoiceCounter(next).ok).toBe(false);
    expect(bs().raiseInvoiceCounter(next - 1).ok).toBe(false);
    expect(bs().raiseInvoiceCounter(next + 100).ok).toBe(true);
    expect(issue().number).toContain(String(next + 100).padStart(5, '0'));
  });
});

describe('billing settings', () => {
  it('validates prefix, tax, methods and permission', () => {
    expect(ss().saveBilling(billingInput({ invoicePrefix: 'bad prefix' }), A).ok).toBe(false);
    expect(ss().saveBilling(billingInput({ invoicePrefix: 'ABCDEFGHIJK' }), A).ok).toBe(false);
    expect(ss().saveBilling(billingInput({ taxRateBp: 10001 }), A).ok).toBe(false);
    expect(ss().saveBilling(billingInput({ paymentMethods: [] }), A).ok).toBe(false);
    expect(ss().saveBilling(billingInput(), NOBODY).ok).toBe(false);
  });

  it('a tax change applies to new invoices only: issued invoices keep their frozen rate and name', () => {
    expect(ss().saveBilling(billingInput({ taxEnabled: true, taxRateBp: 500, taxName: 'GST' }), A).ok).toBe(true);
    const before = issue(100000, true);
    expect(before.taxRate).toBe(500);
    expect(before.taxName).toBe('GST');
    expect(before.taxAmount).toBe(5000);
    expect(ss().saveBilling(billingInput({ taxEnabled: true, taxRateBp: 1600, taxName: 'Sales tax' }), A).ok).toBe(true);
    expect(issue(100000, true).taxAmount).toBe(16000);
    const again = bs().invoices.find((i) => i.id === before.id);
    expect(again?.taxRate).toBe(500);
    expect(again?.taxAmount).toBe(5000);
    expect(ss().saveBilling(billingInput({ taxEnabled: false }), A).ok).toBe(true);
    expect(issue(100000, true).taxAmount).toBe(0);
    expect(ss().saveBilling(billingInput({ taxEnabled: true, taxRateBp: 500, taxName: 'Sales tax' }), A).ok).toBe(true);
  });

  it('the currency is locked once an invoice has been issued', () => {
    expect(issuedInvoiceCount()).toBeGreaterThan(0);
    const r = ss().saveBilling(billingInput({ currency: 'USD' }), A);
    expect(!r.ok && r.fields?.currency).toMatch(/locked/);
    expect(CLINIC.currency).toBe('PKR');
  });

  it('the maximum discount follows the setting', () => {
    expect(ss().saveBilling(billingInput({ maxDiscountBp: 500 }), A).ok).toBe(true);
    const r = bs().createDraft({ patientId: 'p5', items: [{ description: 'Service', quantity: 1, unitPrice: 100000, lineDiscount: 0, taxable: false }], discount: { type: 'percent', value: 1000, reason: 'Goodwill' } }, false);
    expect(!r.ok && r.fields?.['discount.value']).toMatch(/owner/);
    expect(ss().saveBilling(billingInput({ maxDiscountBp: 2000 }), A).ok).toBe(true);
  });

  it('printed clinic details are copied at issue time', () => {
    const inv = issue();
    const oldName = CLINIC.name;
    const cl = ss().clinic;
    expect(ss().saveClinic({ ...cl, name: 'Renamed Clinic' }, A).ok).toBe(true);
    expect(CLINIC.name).toBe('Renamed Clinic');
    expect(bs().invoices.find((i) => i.id === inv.id)?.clinicSnapshot?.name).toBe(oldName);
    expect(ss().saveClinic({ ...cl, name: oldName }, A).ok).toBe(true);
  });
});

describe('clinic profile validation', () => {
  it('requires a name, an international phone, an address and a sane website', () => {
    const cl = ss().clinic;
    expect(validateClinic(cl)).toEqual({});
    const bad = validateClinic({ ...cl, name: 'x', phone: '021', website: 'clinic.com', address: { ...cl.address, line1: '', city: '' }, email: 'no' });
    expect(Object.keys(bad).sort()).toEqual(['city', 'email', 'line1', 'name', 'phone', 'website']);
    const saved = ss().saveClinic({ ...cl, name: cl.name }, A);
    expect(saved.ok && saved.data.clinicCode).toBe('KHI001');
  });
});

describe('clinic hours and holidays reach the booking engine', () => {
  it('a clinic holiday blocks every doctor, unless that doctor has custom hours that day', () => {
    const d1 = getDoctor('d1');
    if (!d1) throw new Error('seed');
    const holiday = clinicHours.holidays[0].date;
    expect(isHoliday(holiday)).toBe(true);
    expect(computeSlots(d1, holiday, []).length).toBe(0);
    const custom = { ...d1, exceptions: [{ date: holiday, type: 'custom' as const, sessions: [{ start: '10:00', end: '12:00' }] }] };
    expect(computeSlots(custom, holiday, []).length).toBeGreaterThan(0);
  });

  it("slots are the doctor's hours intersected with the clinic's", () => {
    const d1 = getDoctor('d1');
    if (!d1) throw new Error('seed');
    let workday = '';
    for (let i = 1; i < 14 && !workday; i++) { const d = day(i); if (!isHoliday(d) && computeSlots(d1, d, []).length) workday = d; }
    const full = computeSlots(d1, workday, []).length;
    const narrow = { weekly: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((k) => [k, [{ start: '09:00', end: '11:00' }]])), holidays: [] };
    const cut = withClinicHours(narrow, () => computeSlots(d1, workday, []).length);
    expect(cut).toBe(8);
    expect(cut).toBeLessThan(full);
    expect(computeSlots(d1, workday, []).length).toBe(full);
  });

  it('a new holiday on a day with booked patients is reported, never applied silently', () => {
    const appts = useAppointmentsStore.getState().appointments;
    // pick an appointment that fits today's schedule, so the test does not depend on which weekday the seed lands on
    const already = new Set(bookableDoctors.flatMap((d) => conflictsFor(d, appts, todayStr())).map((a) => a.id));
    const target = appts.find((a) => a.localDate > todayStr() && a.status === 'scheduled' && !isHoliday(a.localDate) && a.time && !already.has(a.id));
    if (!target) throw new Error('seed');
    const base = { weekly: clinicHours.weekly, holidays: clinicHours.holidays };
    expect(hoursConflicts(base)).toEqual([]);
    const hit = hoursConflicts({ ...base, holidays: [...base.holidays, { id: 'x', date: target.localDate, name: 'Extra holiday', kind: 'holiday' }] });
    expect(hit.map((a) => a.id)).toContain(target.id);
    expect(isHoliday(target.localDate)).toBe(false);
  });

  it('saving validates the hours and the holiday list', () => {
    const w = { ...clinicHours.weekly, 1: [{ start: '13:00', end: '09:00' }] };
    expect(ss().saveHours({ weekly: w, holidays: clinicHours.holidays }, A).ok).toBe(false);
    const dup = [{ id: 'a', date: day(40), name: 'One', kind: 'holiday' as const }, { id: 'b', date: day(40), name: 'Two', kind: 'holiday' as const }];
    expect(ss().saveHours({ weekly: clinicHours.weekly, holidays: dup }, A).ok).toBe(false);
  });
});

describe('departments', () => {
  it('create, rename and reorder; names are unique', () => {
    const r = cat().createDepartment('Gynaecology', A);
    if (!r.ok) throw new Error(r.error);
    expect(cat().createDepartment('gynaecology', A).ok).toBe(false);
    expect(cat().renameDepartment(r.data.id, 'Obstetrics and Gynaecology', A).ok).toBe(true);
    expect(cat().createDepartment('x', A).ok).toBe(false);
    const order = () => cat().departments.slice().sort((a, b) => a.order - b.order).map((d) => d.id);
    const before = order();
    cat().moveDepartment(r.data.id, -1, A);
    expect(order().indexOf(r.data.id)).toBe(before.indexOf(r.data.id) - 1);
    expect(cat().departments.find((d) => d.id === r.data.id)?.name).toBe('Obstetrics and Gynaecology');
  });

  it('cannot be deactivated while active doctors belong to it, and cannot be deleted while history uses it', () => {
    const inUse = cat().setDepartmentActive('dep-gm', false, A);
    expect(!inUse.ok && inUse.code).toBe('IN_USE');
    const del = cat().removeDepartment('dep-gm', A);
    expect(!del.ok && del.error).toMatch(/Deactivate it instead/);
    const fresh = cat().createDepartment('Temporary', A);
    if (!fresh.ok) throw new Error('setup');
    expect(cat().setDepartmentActive(fresh.data.id, false, A).ok).toBe(true);
    expect(cat().removeDepartment(fresh.data.id, A).ok).toBe(true);
    expect(cat().createDepartment('Blocked', NOBODY).ok).toBe(false);
  });
});

describe('services', () => {
  const input = (over = {}) => ({ name: 'Physiotherapy session', category: 'Procedures', price: 250000, taxable: true, departmentId: null, ...over });

  it('create, validate and keep names unique', () => {
    const r = cat().createService(input(), A);
    if (!r.ok) throw new Error(r.error);
    expect(searchServices('physio').map((s) => s.id)).toContain(r.data.id);
    expect(cat().createService(input({ name: 'physiotherapy SESSION' }), A).ok).toBe(false);
    expect(cat().createService(input({ name: 'Bad price', price: -1 }), A).ok).toBe(false);
    expect(cat().createService(input({ name: 'Bad dept', departmentId: 'nope' }), A).ok).toBe(false);
  });

  it('a deactivated service disappears from new invoices; a used service cannot be deleted', () => {
    const r = cat().createService(input({ name: 'Short-lived service' }), A);
    if (!r.ok) throw new Error('setup');
    cat().setServiceActive(r.data.id, false, A);
    expect(searchServices('short-lived').length).toBe(0);
    expect(cat().removeService(r.data.id, A).ok).toBe(true);
    const used = cat().removeService('svc-gp', A);
    expect(!used.ok && used.code).toBe('IN_USE');
  });

  it('a price change is prospective: existing invoice lines keep their price', () => {
    const before = bs().invoices.find((i) => i.items.some((l) => l.serviceId === 'svc-cbc'));
    const line = before?.items.find((l) => l.serviceId === 'svc-cbc');
    if (!before || !line) throw new Error('seed');
    const svc = cat().services.find((s) => s.id === 'svc-cbc');
    if (!svc) throw new Error('seed');
    expect(cat().updateService('svc-cbc', { name: svc.name, category: svc.category, price: 999900, taxable: svc.taxable, departmentId: svc.departmentId }, A).ok).toBe(true);
    expect(bs().invoices.find((i) => i.id === before.id)?.items.find((l) => l.serviceId === 'svc-cbc')?.unitPrice).toBe(line.unitPrice);
  });
});

describe('notifications', () => {
  it('defaults validate cleanly', () => {
    expect(validateNotifications(defaultNotifications())).toEqual({});
    for (const k of Object.keys(DEFAULT_TEMPLATES) as (keyof typeof DEFAULT_TEMPLATES)[]) expect(validateTemplate(k, DEFAULT_TEMPLATES[k])).toBeNull();
  });

  it('rejects unknown placeholders, HTML, missing date/time and bad lengths', () => {
    expect(validateTemplate('appointment_reminder', 'Hello {{patientName}} see you {{date}} at {{time}} {{secret}}')).toMatch(/not available/);
    expect(validateTemplate('appointment_reminder', 'Hello <b>{{patientName}}</b> on {{date}} at {{time}}')).toMatch(/Plain text/);
    expect(validateTemplate('appointment_reminder', 'Hello {{patientName}}, see you soon at the clinic')).toMatch(/\{\{date\}\}/);
    expect(validateTemplate('appointment_booked', 'short')).toMatch(/10-600/);
    expect(validateTemplate('payment_receipt', 'Thanks {{patientName}}, received {{amount}} receipt {{receiptNumber}}')).toBeNull();
    expect(validateTemplate('payment_receipt', 'Thanks {{patientName}} on {{date}}')).toMatch(/not available/);
  });

  it('counts SMS segments, with Urdu text using the smaller unit', () => {
    expect(smsSegments('a'.repeat(160))).toMatchObject({ segments: 1, encoding: 'Standard' });
    expect(smsSegments('a'.repeat(161)).segments).toBe(2);
    expect(smsSegments('میں'.repeat(25))).toMatchObject({ segments: 2, encoding: 'Unicode' });
    expect(smsSegments('').segments).toBe(0);
  });

  it('validates quiet hours, per-event ranges and channels', () => {
    const n = defaultNotifications();
    expect(validateNotifications({ ...n, quiet: { enabled: true, start: '21:00', end: '21:00' } }).quiet).toBeDefined();
    expect(validateNotifications({ ...n, events: { ...n.events, appointment_reminder: { ...n.events.appointment_reminder, param: 500 } } })['param.appointment_reminder']).toBeDefined();
    expect(validateNotifications({ ...n, events: { ...n.events, daily_summary: { enabled: true, channels: [] } } })['channels.daily_summary']).toBeDefined();
    expect(ss().saveNotifications(n, A).ok).toBe(true);
  });
});

describe('prescription layout', () => {
  it('is validated, and an issued prescription keeps the layout it was issued with', () => {
    expect(ss().savePrescription({ ...RX_LAYOUT, footer: 'x'.repeat(201) }, A).ok).toBe(false);
    expect(ss().savePrescription({ ...RX_LAYOUT, paperSize: 'B5' as never }, A).ok).toBe(false);
    const live = useConsultationsStore.getState().consultations.find((c) => c.status === 'draft');
    if (!live) throw new Error('seed: a draft consultation');
    useConsultationsStore.getState().patch(live.id, { chiefComplaint: 'Cough', diagnoses: [{ name: 'Cough', icd10Code: 'R05', type: 'primary' }], items: [{ ...blankItem(), medicineName: 'Cetirizine', dosage: '1 tablet', frequency: 'OD', duration: '5 days' }] }, live.version);
    const original = { ...RX_LAYOUT };
    const done = useConsultationsStore.getState().complete(live.id);
    if (!done.ok || !done.data.prescription) throw new Error('complete failed');
    expect(done.data.prescription.layout?.footer).toBe(original.footer);
    expect(ss().savePrescription({ ...RX_LAYOUT, footer: 'A brand new footer', paperSize: 'A5' }, A).ok).toBe(true);
    const rx = useConsultationsStore.getState().prescriptions.find((p) => p.id === done.data.prescription?.id);
    expect(rx?.layout?.footer).toBe(original.footer);
    expect(rx?.layout?.paperSize).toBe('A4');
    expect(RX_LAYOUT.paperSize).toBe('A5');
  });
});
