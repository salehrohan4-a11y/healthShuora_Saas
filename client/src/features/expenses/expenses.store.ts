import { addDays, format } from 'date-fns';
import { create } from 'zustand';
import { CLINIC, fmt } from '@/features/billing/money';
import { categoryLabel, EDIT_WINDOW_MS, methodLabel } from './reference';
import { validateExpense } from './validation';
import type { Expense, ExpenseCategory, ExpenseInput, ExpenseMethod, ExpenseResult, Person } from './types';

/**
 * MOCK "server" for expenses. Mirrors POST/PATCH/DELETE /expenses (blueprint 28.3):
 *  - creator may edit within 24 h; after that only an owner may, and every edit is audited
 *  - only the creator may delete, and only within 24 h
 * The role checks run here as well as in the UI, so a hidden button is never the only protection.
 */
export interface Actor extends Person { role: string }
const fail = (code: 'VALIDATION' | 'NOT_FOUND' | 'FORBIDDEN', error: string, fields?: Record<string, string>): ExpenseResult<never> => ({ ok: false, code, error, fields });
const ok = <T,>(data: T): ExpenseResult<T> => ({ ok: true, data });
let uid = 0;

export const fresh = (e: Expense, now = Date.now()) => now - e.createdAt < EDIT_WINDOW_MS;

/** undefined means allowed; otherwise the reason, used as the tooltip on the disabled action. */
export function editBlocked(e: Expense, who: Actor, now = Date.now()): string | undefined {
  if (who.role === 'owner') return undefined; // owners can always edit, and it is audited
  if (e.createdBy.id === who.id && fresh(e, now)) return undefined;
  return e.createdBy.id === who.id ? 'Older than 24 hours: only an owner can edit this expense.' : 'Only the person who recorded it (within 24 hours) or an owner can edit this expense.';
}
export function deleteBlocked(e: Expense, who: Actor, now = Date.now()): string | undefined {
  if (e.createdBy.id !== who.id) return 'Only the person who recorded it can delete an expense.';
  if (!fresh(e, now)) return 'Expenses can only be deleted within 24 hours of being recorded.';
  return undefined;
}

// ---------- seed ----------
const YOU: Person = { id: 'dev', name: 'Dev Owner' };
const SANA: Person = { id: 'acct', name: 'Sana (Accountant)' };

function seed(): Expense[] {
  const out: Expense[] = [];
  const at = (offset: number, hoursAgo?: number) => (hoursAgo !== undefined ? Date.now() - hoursAgo * 3_600_000 : new Date(addDays(new Date(), offset).setHours(10, 0, 0, 0)).getTime());
  const add = (offset: number, category: ExpenseCategory, amount: number, description: string, method: ExpenseMethod, extra: { sub?: string; payee?: string; by?: Person; hoursAgo?: number } = {}) => {
    const created = at(offset, extra.hoursAgo);
    out.push({
      id: `exp-${out.length + 1}`, date: format(addDays(new Date(), offset), 'yyyy-MM-dd'), category, subcategory: extra.sub, amount, currency: CLINIC.currency, paymentMethod: method,
      payee: extra.payee, description, isRecurring: false, createdBy: extra.by ?? YOU, createdAt: created, updatedAt: created, audit: [{ at: created, by: (extra.by ?? YOU).name, text: 'Recorded' }],
    });
  };
  add(0, 'other', 230000, 'Tea and refreshments for the waiting area', 'cash', { hoursAgo: 2 }); // within 24 h, yours
  add(0, 'transport', 120000, 'Courier for lab samples', 'cash', { sub: 'Sample transport', payee: 'TCS', by: SANA, hoursAgo: 4 }); // within 24 h, someone else's
  add(-1, 'utilities', 750000, 'Generator fuel (diesel)', 'cash', { sub: 'Generator fuel', hoursAgo: 20 });
  add(-2, 'rent', 8500000, 'Clinic rent for the month', 'bank_transfer', { payee: 'Al-Noor Properties' });
  add(-3, 'salaries', 24000000, 'Staff salaries', 'bank_transfer', { sub: 'Monthly payroll' });
  add(-4, 'medical_supplies', 1240000, 'Gloves, syringes and cotton', 'cash', { payee: 'City Medical Store' });
  add(-5, 'utilities', 1850000, 'Electricity bill', 'bank_transfer', { sub: 'Electricity', payee: 'K-Electric' });
  add(-6, 'utilities', 400000, 'Internet connection', 'card', { sub: 'Internet', payee: 'StormFiber' });
  add(-7, 'software', 990000, 'HealthShoura subscription', 'card', { payee: 'DevShuora Solutions' });
  add(-8, 'equipment', 350000, 'BP monitor calibration', 'cash', { sub: 'Calibration' });
  add(-10, 'maintenance', 550000, 'AC servicing', 'cash', { payee: 'CoolCare Services' });
  add(-12, 'medical_supplies', 580000, 'Dressings and bandages', 'cash', { payee: 'City Medical Store' });
  add(-15, 'marketing', 600000, 'Signage printing', 'card', { sub: 'Printing' });
  add(-18, 'professional_fees', 1500000, 'Accountant monthly fee', 'bank_transfer', { payee: 'Raza & Co.' });
  add(-20, 'medical_supplies', 960000, 'Rapid test kits', 'bank_transfer', { sub: 'Test kits', payee: 'LabSupply Pakistan' });
  add(-25, 'tax', 2200000, 'Income tax instalment', 'bank_transfer');
  add(-32, 'rent', 8500000, 'Clinic rent for last month', 'bank_transfer', { payee: 'Al-Noor Properties' });
  add(-33, 'salaries', 24000000, 'Staff salaries (last month)', 'bank_transfer', { sub: 'Monthly payroll' });
  return out;
}

interface State {
  expenses: Expense[];
  create: (input: ExpenseInput, who: Actor) => ExpenseResult;
  update: (id: string, input: ExpenseInput, who: Actor) => ExpenseResult;
  remove: (id: string, who: Actor) => ExpenseResult<{ id: string }>;
}

const describeChanges = (a: Expense, i: ExpenseInput) => {
  const c: string[] = [];
  if (a.date !== i.date) c.push(`date ${a.date} → ${i.date}`);
  if (a.category !== i.category) c.push(`category ${categoryLabel[a.category]} → ${categoryLabel[i.category as ExpenseCategory]}`);
  if ((a.subcategory ?? '') !== (i.subcategory ?? '').trim()) c.push('subcategory changed');
  if (a.amount !== i.amount) c.push(`amount ${fmt(a.amount)} → ${fmt(i.amount ?? 0)}`);
  if (a.paymentMethod !== i.paymentMethod) c.push(`method ${methodLabel[a.paymentMethod]} → ${methodLabel[i.paymentMethod]}`);
  if ((a.payee ?? '') !== (i.payee ?? '').trim()) c.push('payee changed');
  if (a.description !== i.description.trim()) c.push('description changed');
  if ((a.receipt?.name ?? '') !== (i.receipt?.name ?? '')) c.push(i.receipt ? 'receipt replaced' : 'receipt removed');
  return c;
};

export const useExpensesStore = create<State>((set, get) => ({
  expenses: seed(),

  create: (input, who) => {
    const errs = validateExpense(input);
    if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
    const now = Date.now();
    const e: Expense = {
      id: `exp-${Date.now().toString(36)}${++uid}`, date: input.date, category: input.category as ExpenseCategory, subcategory: input.subcategory?.trim() || undefined, amount: input.amount as number,
      currency: CLINIC.currency, paymentMethod: input.paymentMethod, payee: input.payee?.trim() || undefined, description: input.description.trim(), receipt: input.receipt ?? undefined,
      isRecurring: false, createdBy: { id: who.id, name: who.name }, createdAt: now, updatedAt: now, audit: [{ at: now, by: who.name, text: 'Recorded' }], // attribution is never client-supplied
    };
    set((s) => ({ expenses: [e, ...s.expenses] }));
    return ok(e);
  },

  update: (id, input, who) => {
    const a = get().expenses.find((x) => x.id === id);
    if (!a) return fail('NOT_FOUND', 'Expense not found.');
    const blocked = editBlocked(a, who);
    if (blocked) return fail('FORBIDDEN', blocked);
    const errs = validateExpense(input);
    if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
    const changes = describeChanges(a, input);
    const late = !fresh(a); // an owner editing after the 24-hour window is called out in the audit trail
    const next: Expense = {
      ...a, date: input.date, category: input.category as ExpenseCategory, subcategory: input.subcategory?.trim() || undefined, amount: input.amount as number, paymentMethod: input.paymentMethod,
      payee: input.payee?.trim() || undefined, description: input.description.trim(), receipt: input.receipt ?? undefined, updatedAt: Date.now(),
      audit: [...a.audit, { at: Date.now(), by: who.name, text: `Edited${late ? ' after 24 hours (owner)' : ''}: ${changes.length ? changes.join('; ') : 'no field changed'}` }],
    };
    set((s) => ({ expenses: s.expenses.map((x) => (x.id === id ? next : x)) }));
    return ok(next);
  },

  remove: (id, who) => {
    const a = get().expenses.find((x) => x.id === id);
    if (!a) return fail('NOT_FOUND', 'Expense not found.');
    const blocked = deleteBlocked(a, who);
    if (blocked) return fail('FORBIDDEN', blocked);
    set((s) => ({ expenses: s.expenses.filter((x) => x.id !== id) }));
    return ok({ id });
  },
}));
