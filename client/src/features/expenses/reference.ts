import type { ExpenseCategory, ExpenseMethod } from './types';

/** Fixed enum so reports are comparable across clinics and periods (blueprint 28.2). */
export const CATEGORIES: { key: ExpenseCategory; label: string; hint: string }[] = [
  { key: 'rent', label: 'Rent', hint: 'Premises rent, service charges' },
  { key: 'salaries', label: 'Salaries', hint: 'Staff salaries, locum fees, bonuses' },
  { key: 'utilities', label: 'Utilities', hint: 'Electricity, gas, water, internet, generator fuel' },
  { key: 'medical_supplies', label: 'Medical supplies', hint: 'Consumables, dressings, syringes, gloves, test kits' },
  { key: 'equipment', label: 'Equipment', hint: 'Purchase, lease, maintenance and calibration' },
  { key: 'marketing', label: 'Marketing', hint: 'Signage, printing, digital advertising' },
  { key: 'maintenance', label: 'Maintenance', hint: 'Repairs, cleaning, pest control' },
  { key: 'professional_fees', label: 'Professional fees', hint: 'Accounting, legal, licensing, registration renewals' },
  { key: 'software', label: 'Software', hint: 'HealthShoura subscription and other software' },
  { key: 'transport', label: 'Transport', hint: 'Fuel, courier, sample transport' },
  { key: 'tax', label: 'Tax', hint: 'Taxes and government levies' },
  { key: 'other', label: 'Other', hint: 'Anything not covered above' },
];
export const categoryLabel = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label])) as Record<ExpenseCategory, string>;

export const METHODS: { key: ExpenseMethod; label: string }[] = [
  { key: 'cash', label: 'Cash' }, { key: 'card', label: 'Card' }, { key: 'bank_transfer', label: 'Bank transfer' }, { key: 'cheque', label: 'Cheque' },
];
export const methodLabel = Object.fromEntries(METHODS.map((m) => [m.key, m.label])) as Record<ExpenseMethod, string>;

export const RECEIPT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
export const EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;
