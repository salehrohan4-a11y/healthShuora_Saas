import type { InvoiceDiscount, PaymentMethod } from './types';

export interface ClinicConfig {
  name: string; legalName: string; address: string; phone: string; email: string; website: string;
  currency: string; symbol: string;
  taxEnabled: boolean; taxName: string; taxRateBp: number; taxRegistration: string; // taxRateBp is the EFFECTIVE rate (0 when tax is off); frozen onto each invoice at issue
  invoicePrefix: string; invoiceReset: 'never' | 'yearly' | 'monthly';
  maxDiscountBp: number; // above this a discount needs an owner
  paymentMethods: PaymentMethod[]; // methods the clinic accepts (an adjustment is always available to authorised users)
}

/** LIVE clinic configuration. Settings pages mutate it in place, so billing, printing and validation read current values at call time. */
export const CLINIC: ClinicConfig = {
  name: 'HealthShoura Clinic', legalName: 'HealthShoura Clinic (Pvt) Ltd', address: 'Main Boulevard, Karachi', phone: '+92 21 1234567', email: 'info@clinic.example', website: '',
  currency: 'PKR', symbol: 'Rs', taxEnabled: true, taxName: 'Sales tax', taxRateBp: 500, taxRegistration: '',
  invoicePrefix: 'INV', invoiceReset: 'yearly', maxDiscountBp: 2000, paymentMethods: ['cash', 'card', 'bank_transfer', 'online', 'cheque'],
};

/** Half-up integer division for non-negative integers (blueprint 26.1: no floating point anywhere). */
export const roundDiv = (n: number, d: number) => (d === 0 ? 0 : Math.floor((2 * n + d) / (2 * d)));

export interface TotalsInput { quantity: number; unitPrice: number; lineDiscount: number; taxable: boolean }
export interface Totals { lineTotals: number[]; subtotal: number; discountAmount: number; taxAmount: number; total: number }

/** Blueprint 26.3. The discount reduces the taxable base proportionally, so tax is never charged on money that was not charged. */
export function computeTotals(items: TotalsInput[], discount: { type: 'fixed' | 'percent'; value: number } | null, taxRateBp: number): Totals {
  const lineTotals = items.map((i) => Math.max(0, i.quantity * i.unitPrice - i.lineDiscount));
  const subtotal = lineTotals.reduce((a, b) => a + b, 0);
  const taxableSub = lineTotals.reduce((a, b, i) => a + (items[i].taxable ? b : 0), 0);
  const discountAmount = !discount ? 0 : discount.type === 'fixed' ? Math.min(discount.value, subtotal) : roundDiv(subtotal * discount.value, 10000);
  const taxableAfter = subtotal === 0 ? 0 : taxableSub - roundDiv(discountAmount * taxableSub, subtotal);
  const taxAmount = roundDiv(taxableAfter * taxRateBp, 10000);
  return { lineTotals, subtotal, discountAmount, taxAmount, total: subtotal - discountAmount + taxAmount };
}

/** "Rs 1,500" for whole amounts, "Rs 1,500.50" otherwise. Negative amounts (credit notes) keep their sign. */
export function fmt(minor: number, symbol = CLINIC.symbol) {
  const neg = minor < 0; const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100); const cents = abs % 100;
  return `${neg ? '-' : ''}${symbol} ${whole.toLocaleString('en-US')}${cents ? `.${String(cents).padStart(2, '0')}` : ''}`;
}

/** Parse a typed decimal ("1500", "1500.5") into minor units without touching floats. Returns null when invalid. */
export function parseMoney(input: string): number | null {
  const t = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return t === '' ? 0 : null;
  const [w, c = ''] = t.split('.');
  return Number(w) * 100 + Number(c.padEnd(2, '0'));
}
/** Percent text ("7.5") to basis points (750). */
export function parseBp(input: string): number | null {
  const t = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [w, c = ''] = t.split('.');
  return Number(w) * 100 + Number(c.padEnd(2, '0'));
}
export const moneyToInput = (minor: number) => (minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2));
export const bpToInput = (bp: number) => (bp % 100 === 0 ? String(bp / 100) : (bp / 100).toFixed(2));
export const discountLabel = (d: InvoiceDiscount) => (d.type === 'percent' ? `${bpToInput(d.value)}%` : fmt(d.value));
