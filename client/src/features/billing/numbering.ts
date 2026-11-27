import type { ClinicConfig } from './money';

export const pad5 = (n: number) => String(n).padStart(5, '0');

/** One counter per numbering period: 'all' (never reset), '2026' (yearly) or '2026-10' (monthly). */
export const periodKey = (reset: ClinicConfig['invoiceReset'], d: Date) =>
  reset === 'never' ? 'all' : reset === 'yearly' ? String(d.getFullYear()) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export const formatInvoiceNumber = (prefix: string, reset: ClinicConfig['invoiceReset'], d: Date, n: number) =>
  reset === 'never' ? `${prefix}-${pad5(n)}` : reset === 'yearly' ? `${prefix}-${d.getFullYear()}-${pad5(n)}` : `${prefix}-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${pad5(n)}`;

export const PREFIX_RE = /^[A-Z0-9]{1,10}$/;
