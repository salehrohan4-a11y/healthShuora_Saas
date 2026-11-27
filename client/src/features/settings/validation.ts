import { PREFIX_RE } from '@/features/billing/numbering';
import type { PaymentMethod } from '@/features/billing/types';
import { validateSessions } from '@/features/doctors/schedule';
import type { Session } from '@/features/doctors/mock';
import type { Holiday } from './clinicHours';
import type { PaperSize, RxLayout } from './prescription';

export const E164 = /^\+[1-9]\d{7,14}$/;
export const CURRENCIES: Record<string, string> = { PKR: 'Rs', AED: 'AED', SAR: 'SAR', USD: '$', GBP: '£' };
export const CONFIGURABLE_METHODS: PaymentMethod[] = ['cash', 'card', 'bank_transfer', 'online', 'cheque'];
export const IMAGE_MAX_BYTES = 1024 * 1024;

export interface ClinicInput {
  name: string; legalName: string; registrationNumber: string; phone: string; email: string; website: string;
  address: { line1: string; line2: string; city: string; state: string; postalCode: string; country: string };
  logo: { name: string; size: number; type: string; url: string } | null;
}

export function validateClinic(i: ClinicInput): Record<string, string> {
  const e: Record<string, string> = {};
  const n = i.name.trim();
  if (n.length < 2 || n.length > 100) e.name = 'Clinic name must be 2-100 characters.';
  if (i.legalName.length > 150) e.legalName = 'Legal name can be at most 150 characters.';
  if (i.registrationNumber.length > 60) e.registrationNumber = 'Registration number can be at most 60 characters.';
  if (!E164.test(i.phone.replace(/\s/g, ''))) e.phone = 'Use international format, e.g. +922112345678';
  if (i.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email)) e.email = 'Enter a valid email.';
  if (i.website && !/^https?:\/\/[^\s]+\.[^\s]+$/.test(i.website)) e.website = 'Start with http:// or https://';
  if (i.website.length > 200) e.website = 'Website can be at most 200 characters.';
  if (!i.address.line1.trim()) e.line1 = 'Enter the street address.';
  if (!i.address.city.trim()) e.city = 'Enter the city.';
  for (const [k, max] of [['line1', 160], ['line2', 160], ['city', 80], ['state', 80], ['postalCode', 16], ['country', 80]] as const) if (i.address[k].length > max) e[k] = `At most ${max} characters.`;
  if (i.logo) {
    if (!['image/png', 'image/jpeg'].includes(i.logo.type)) e.logo = 'A logo must be a PNG or JPG image.';
    else if (i.logo.size > IMAGE_MAX_BYTES) e.logo = 'A logo can be at most 1 MB.';
  }
  return e;
}

export interface BillingInput {
  currency: string; taxEnabled: boolean; taxName: string; taxRateBp: number | null; taxRegistration: string;
  invoicePrefix: string; invoiceReset: 'never' | 'yearly' | 'monthly'; maxDiscountBp: number | null; paymentMethods: PaymentMethod[];
}

/** `issuedInvoices` > 0 locks the currency: changing it would silently re-denominate real documents (blueprint 31.2). */
export function validateBilling(i: BillingInput, ctx: { currentCurrency: string; issuedInvoices: number }): Record<string, string> {
  const e: Record<string, string> = {};
  if (!(i.currency in CURRENCIES)) e.currency = 'Choose a supported currency.';
  else if (i.currency !== ctx.currentCurrency && ctx.issuedInvoices > 0) e.currency = `The currency is locked because ${ctx.issuedInvoices} invoice${ctx.issuedInvoices === 1 ? ' has' : 's have'} been issued.`;
  if (i.taxEnabled) {
    if (i.taxName.trim().length < 1 || i.taxName.trim().length > 30) e.taxName = 'Name the tax (1-30 characters), e.g. GST.';
    if (i.taxRateBp === null || !Number.isInteger(i.taxRateBp) || i.taxRateBp < 0 || i.taxRateBp > 10000) e.taxRateBp = 'Enter a rate from 0 to 100%.';
  }
  if (i.taxRegistration.length > 40) e.taxRegistration = 'At most 40 characters.';
  if (!PREFIX_RE.test(i.invoicePrefix)) e.invoicePrefix = 'Use 1-10 capital letters or digits, e.g. INV.';
  if (!['never', 'yearly', 'monthly'].includes(i.invoiceReset)) e.invoiceReset = 'Choose when numbering restarts.';
  if (i.maxDiscountBp === null || !Number.isInteger(i.maxDiscountBp) || i.maxDiscountBp < 0 || i.maxDiscountBp > 10000) e.maxDiscountBp = 'Enter a limit from 0 to 100%.';
  if (i.paymentMethods.length < 1) e.paymentMethods = 'Accept at least one payment method.';
  else if (i.paymentMethods.some((m) => !CONFIGURABLE_METHODS.includes(m))) e.paymentMethods = 'Unknown payment method.';
  return e;
}

export function validatePrescription(i: RxLayout): Record<string, string> {
  const e: Record<string, string> = {};
  if (i.headerLine.length > 120) e.headerLine = 'At most 120 characters.';
  if (i.footer.length > 200) e.footer = 'At most 200 characters.';
  if (i.disclaimer.length > 300) e.disclaimer = 'At most 300 characters.';
  if (!(['A4', 'A5', 'Letter'] as PaperSize[]).includes(i.paperSize)) e.paperSize = 'Choose a paper size.';
  return e;
}

export function validateHours(weekly: Record<number, Session[]>, holidays: Holiday[]): Record<string, string> {
  const e: Record<string, string> = {};
  for (const [d, s] of Object.entries(weekly)) { const m = validateSessions(s); if (m) e[`weekly.${d}`] = m; }
  const seen = new Set<string>();
  for (const h of holidays) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(h.date)) e[`holiday.${h.id}`] = 'Choose a date.';
    else if (seen.has(h.date)) e[`holiday.${h.id}`] = `${h.date} is listed twice.`;
    seen.add(h.date);
    if (h.name.trim().length < 2 || h.name.length > 80) e[`holiday.${h.id}`] = 'Name must be 2-80 characters.';
  }
  return e;
}

export function validateDepartmentName(name: string, others: { id: string; name: string }[], selfId?: string): string | null {
  const t = name.trim();
  if (t.length < 2 || t.length > 60) return 'Name must be 2-60 characters.';
  if (others.some((o) => o.id !== selfId && o.name.trim().toLowerCase() === t.toLowerCase())) return 'A department with this name already exists.';
  return null;
}

export interface ServiceInput { name: string; category: string; price: number | null; taxable: boolean; departmentId: string | null }
export function validateService(i: ServiceInput, others: { id: string; name: string }[], departmentIds: string[], selfId?: string): Record<string, string> {
  const e: Record<string, string> = {};
  const n = i.name.trim();
  if (n.length < 2 || n.length > 120) e.name = 'Name must be 2-120 characters.';
  else if (others.some((o) => o.id !== selfId && o.name.trim().toLowerCase() === n.toLowerCase())) e.name = 'A service with this name already exists.';
  if (i.category.trim().length < 1 || i.category.trim().length > 60) e.category = 'Enter a category (up to 60 characters).';
  if (i.price === null || !Number.isInteger(i.price) || i.price < 0 || i.price > 1_000_000_000) e.price = 'Enter the price (zero or more).';
  if (i.departmentId !== null && !departmentIds.includes(i.departmentId)) e.departmentId = 'Unknown department.';
  return e;
}
