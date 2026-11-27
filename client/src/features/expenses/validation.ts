import { CATEGORIES, RECEIPT_MAX_BYTES, RECEIPT_TYPES } from './reference';
import type { ExpenseInput } from './types';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** One validator for the form and the store (blueprint 28.1). */
export function validateExpense(i: ExpenseInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date)) e.date = 'Choose the date the expense was incurred.';
  else if (i.date > today()) e.date = 'An expense cannot be dated in the future.';
  if (!CATEGORIES.some((c) => c.key === i.category)) e.category = 'Choose a category.';
  if ((i.subcategory ?? '').length > 60) e.subcategory = 'Subcategory can be at most 60 characters.';
  if (i.amount === null || !Number.isInteger(i.amount) || i.amount <= 0) e.amount = 'Enter an amount greater than zero.';
  if ((i.payee ?? '').length > 120) e.payee = 'Payee can be at most 120 characters.';
  const d = i.description.trim();
  if (d.length < 2 || d.length > 300) e.description = 'Description must be 2-300 characters.';
  if (i.receipt) {
    if (!RECEIPT_TYPES.includes(i.receipt.type)) e.receipt = 'A receipt must be a PDF, JPG or PNG file.';
    else if (i.receipt.size > RECEIPT_MAX_BYTES) e.receipt = 'A receipt can be at most 5 MB.';
  }
  return e;
}
