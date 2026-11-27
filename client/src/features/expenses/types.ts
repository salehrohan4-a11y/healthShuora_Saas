export type ExpenseCategory = 'rent' | 'salaries' | 'utilities' | 'medical_supplies' | 'equipment' | 'marketing' | 'maintenance' | 'professional_fees' | 'software' | 'transport' | 'tax' | 'other';
export type ExpenseMethod = 'cash' | 'card' | 'bank_transfer' | 'cheque';

export interface Receipt { name: string; size: number; type: string; url: string }
export interface ExpenseAudit { at: number; by: string; text: string }
export interface Person { id: string; name: string }

/** Money is an integer in minor units (150000 = Rs 1,500.00), as everywhere else. */
export interface Expense {
  id: string; date: string; // yyyy-MM-dd, the day it was incurred
  category: ExpenseCategory; subcategory?: string; amount: number; currency: string; paymentMethod: ExpenseMethod;
  payee?: string; description: string; receipt?: Receipt; isRecurring: boolean; // recurring templates arrive in Release 3.0
  createdBy: Person; createdAt: number; updatedAt: number; audit: ExpenseAudit[];
}

export interface ExpenseInput {
  date: string; category: ExpenseCategory | ''; subcategory?: string; amount: number | null; paymentMethod: ExpenseMethod;
  payee?: string; description: string; receipt?: Receipt | null;
}

export type ExpenseErrorCode = 'VALIDATION' | 'NOT_FOUND' | 'FORBIDDEN';
export type ExpenseResult<T = Expense> = { ok: true; data: T } | { ok: false; code: ExpenseErrorCode; error: string; fields?: Record<string, string> };
