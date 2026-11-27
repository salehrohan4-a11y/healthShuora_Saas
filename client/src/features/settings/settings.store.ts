import { create } from 'zustand';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { todayStr } from '@/features/appointments/utils';
import { useBillingStore } from '@/features/billing/billing.store';
import { CLINIC } from '@/features/billing/money';
import { bookableDoctors } from '@/features/doctors/mock';
import { conflictsFor } from '@/features/doctors/schedule';
import { hasPermission } from '@/lib/permissions';
import { clinicHours, withClinicHours, type ClinicHoursState } from './clinicHours';
import { defaultNotifications, validateNotifications, type NotificationSettings } from './notifications';
import { RX_LAYOUT, type RxLayout } from './prescription';
import { CURRENCIES, validateBilling, validateClinic, validateHours, validatePrescription, type BillingInput, type ClinicInput } from './validation';

/**
 * Settings "server". Each save validates, then mutates the live configuration that billing, printing and booking read.
 * Rule of thumb (blueprint 31.2): a setting changes what happens from now on; anything already issued keeps what it was issued with.
 */
export type SettingsResult<T> = { ok: true; data: T } | { ok: false; code: 'VALIDATION' | 'FORBIDDEN'; error: string; fields?: Record<string, string> };
export interface Actor { id: string; name: string; role: string; permissions: string[] }
const fail = (code: 'VALIDATION' | 'FORBIDDEN', error: string, fields?: Record<string, string>): SettingsResult<never> => ({ ok: false, code, error, fields });
const ok = <T,>(data: T): SettingsResult<T> => ({ ok: true, data });
const need = (a: Actor, perm: string) => (hasPermission(a.permissions, perm) ? null : fail('FORBIDDEN', `You need the ${perm} permission to change this.`));

export interface ClinicProfile extends ClinicInput { clinicCode: string }
export interface BillingSettings extends Omit<BillingInput, 'taxRateBp'> { taxRateBp: number }
export type SettingsSection = 'clinic' | 'hours' | 'billing' | 'prescription' | 'notifications' | 'departments' | 'services';

const composeAddress = (a: ClinicInput['address']) => [a.line1, a.line2, a.city, a.postalCode].map((x) => x.trim()).filter(Boolean).join(', ');

interface State {
  clinic: ClinicProfile; billing: BillingSettings; prescription: RxLayout; notifications: NotificationSettings; hours: ClinicHoursState;
  changed: Partial<Record<SettingsSection, { at: number; by: string }>>;
  touch: (s: SettingsSection, by: string) => void;
  saveClinic: (i: ClinicInput, a: Actor) => SettingsResult<ClinicProfile>;
  saveBilling: (i: BillingInput, a: Actor) => SettingsResult<BillingSettings>;
  savePrescription: (i: RxLayout, a: Actor) => SettingsResult<RxLayout>;
  saveNotifications: (i: NotificationSettings, a: Actor) => SettingsResult<NotificationSettings>;
  saveHours: (i: ClinicHoursState, a: Actor) => SettingsResult<ClinicHoursState>;
}

export const issuedInvoiceCount = () => useBillingStore.getState().invoices.filter((i) => !!i.number && i.status !== 'draft' && i.status !== 'void' && !i.creditNoteFor).length;

export const useSettingsStore = create<State>((set, get) => ({
  clinic: {
    clinicCode: 'KHI001', name: CLINIC.name, legalName: CLINIC.legalName, registrationNumber: 'SECP-0123456', phone: CLINIC.phone.replace(/\s/g, ''), email: CLINIC.email, website: CLINIC.website,
    address: { line1: 'Main Boulevard', line2: 'Block 5, Clifton', city: 'Karachi', state: 'Sindh', postalCode: '75600', country: 'Pakistan' }, logo: null,
  },
  billing: { currency: CLINIC.currency, taxEnabled: CLINIC.taxEnabled, taxName: CLINIC.taxName, taxRateBp: CLINIC.taxRateBp, taxRegistration: CLINIC.taxRegistration, invoicePrefix: CLINIC.invoicePrefix, invoiceReset: CLINIC.invoiceReset, maxDiscountBp: CLINIC.maxDiscountBp, paymentMethods: [...CLINIC.paymentMethods] },
  prescription: { ...RX_LAYOUT }, notifications: defaultNotifications(), hours: { weekly: clinicHours.weekly, holidays: clinicHours.holidays }, changed: {},
  touch: (s, by) => set((st) => ({ changed: { ...st.changed, [s]: { at: Date.now(), by } } })),

  saveClinic: (i, a) => {
    const f = need(a, 'settings:clinic'); if (f) return f;
    const errs = validateClinic(i);
    if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
    const next: ClinicProfile = { ...i, clinicCode: get().clinic.clinicCode, name: i.name.trim(), phone: i.phone.replace(/\s/g, '') }; // the clinic code is permanent
    Object.assign(CLINIC, { name: next.name, legalName: next.legalName.trim(), address: composeAddress(next.address), phone: next.phone, email: next.email.trim(), website: next.website.trim() });
    set({ clinic: next }); get().touch('clinic', a.name);
    return ok(next);
  },

  saveBilling: (i, a) => {
    const f = need(a, 'settings:tax'); if (f) return f;
    const errs = validateBilling(i, { currentCurrency: CLINIC.currency, issuedInvoices: issuedInvoiceCount() });
    if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
    // applies to invoices issued from now on: tax rate, name and numbering are frozen onto each invoice when it is issued
    Object.assign(CLINIC, {
      currency: i.currency, symbol: CURRENCIES[i.currency], taxEnabled: i.taxEnabled, taxName: i.taxName.trim() || 'Tax', taxRateBp: i.taxEnabled ? (i.taxRateBp as number) : 0, taxRegistration: i.taxRegistration.trim(),
      invoicePrefix: i.invoicePrefix, invoiceReset: i.invoiceReset, maxDiscountBp: i.maxDiscountBp as number, paymentMethods: [...i.paymentMethods],
    });
    const next: BillingSettings = { ...i, taxRateBp: i.taxRateBp ?? 0, taxName: i.taxName.trim(), taxRegistration: i.taxRegistration.trim() };
    set({ billing: next }); get().touch('billing', a.name);
    return ok(next);
  },

  savePrescription: (i, a) => {
    const f = need(a, 'settings:clinic'); if (f) return f;
    const errs = validatePrescription(i);
    if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
    Object.assign(RX_LAYOUT, i); // prescriptions already issued keep the layout they were issued with
    set({ prescription: { ...i } }); get().touch('prescription', a.name);
    return ok({ ...i });
  },

  saveNotifications: (i, a) => {
    const f = need(a, 'settings:clinic'); if (f) return f;
    const errs = validateNotifications(i);
    if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
    set({ notifications: i }); get().touch('notifications', a.name);
    return ok(i);
  },

  saveHours: (i, a) => {
    const f = need(a, 'settings:clinic'); if (f) return f;
    const errs = validateHours(i.weekly, i.holidays);
    if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
    clinicHours.weekly = i.weekly; clinicHours.holidays = i.holidays; // every doctor's bookable slots are recomputed from these on demand
    set({ hours: { weekly: i.weekly, holidays: i.holidays } }); get().touch('hours', a.name);
    return ok(i);
  },
}));

/**
 * Booked appointments that would stop fitting if these clinic hours or holidays were saved.
 * Appointments that already did not fit before the change are not blamed on it.
 */
export function hoursConflicts(candidate: ClinicHoursState) {
  const appts = useAppointmentsStore.getState().appointments;
  const today = todayStr();
  const before = new Set(bookableDoctors.flatMap((d) => conflictsFor(d, appts, today)).map((a) => a.id));
  return withClinicHours(candidate, () => bookableDoctors.flatMap((d) => conflictsFor(d, appts, today))).filter((a) => !before.has(a.id));
}
