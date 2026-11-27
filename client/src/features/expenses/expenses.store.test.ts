import { addDays, format } from 'date-fns';
import { describe, expect, it } from 'vitest';
import { deleteBlocked, editBlocked, useExpensesStore, type Actor } from './expenses.store';
import { summarize } from './summary';
import { validateExpense } from './validation';
import type { ExpenseInput } from './types';

const es = () => useExpensesStore.getState();
const owner: Actor = { id: 'dev', name: 'Dev Owner', role: 'owner' };
const accountant: Actor = { id: 'acct', name: 'Sana (Accountant)', role: 'accountant' };
const other: Actor = { id: 'x', name: 'Someone', role: 'accountant' };
const today = format(new Date(), 'yyyy-MM-dd');
const input = (over: Partial<ExpenseInput> = {}): ExpenseInput => ({ date: today, category: 'utilities', amount: 125000, paymentMethod: 'cash', description: 'Generator fuel', ...over });

describe('expense validation (blueprint 28.1)', () => {
  it('requires a past-or-today date, a category, a positive amount and a 2-300 character description', () => {
    const bad = validateExpense({ date: format(addDays(new Date(), 1), 'yyyy-MM-dd'), category: '', amount: 0, paymentMethod: 'cash', description: 'x' });
    expect(Object.keys(bad).sort()).toEqual(['amount', 'category', 'date', 'description']);
    expect(validateExpense(input())).toEqual({});
    expect(validateExpense(input({ amount: null })).amount).toBeDefined();
    expect(validateExpense(input({ amount: 10.5 })).amount).toBeDefined(); // minor units are integers
    expect(validateExpense(input({ description: 'a'.repeat(301) })).description).toBeDefined();
  });

  it('limits subcategory (60), payee (120) and receipts (PDF/JPG/PNG, 5 MB)', () => {
    expect(validateExpense(input({ subcategory: 'x'.repeat(61) })).subcategory).toBeDefined();
    expect(validateExpense(input({ payee: 'x'.repeat(121) })).payee).toBeDefined();
    const r = (type: string, size: number) => ({ name: 'r', type, size, url: '' });
    expect(validateExpense(input({ receipt: r('application/pdf', 1000) }))).toEqual({});
    expect(validateExpense(input({ receipt: r('image/gif', 1000) })).receipt).toMatch(/PDF, JPG or PNG/);
    expect(validateExpense(input({ receipt: r('image/png', 5 * 1024 * 1024 + 1) })).receipt).toMatch(/5 MB/);
  });
});

describe('who can edit and delete (blueprint 28.3)', () => {
  it('records the creator from the session, never from the request', () => {
    const r = es().create(input(), accountant);
    expect(r.ok && r.data.createdBy).toEqual({ id: 'acct', name: 'Sana (Accountant)' });
  });

  it('the creator may edit and delete within 24 hours', () => {
    const r = es().create(input({ description: 'Fresh expense' }), accountant);
    if (!r.ok) throw new Error('setup');
    expect(editBlocked(r.data, accountant)).toBeUndefined();
    expect(deleteBlocked(r.data, accountant)).toBeUndefined();
    expect(editBlocked(r.data, other)).toBeDefined(); // not the creator, not an owner
  });

  it('after 24 hours only an owner can edit, and nobody but the creator-within-24h can delete', () => {
    const old = es().expenses.find((e) => e.createdBy.id === 'dev' && Date.now() - e.createdAt > 86_400_000);
    if (!old) throw new Error('seed');
    expect(editBlocked(old, owner)).toBeUndefined();
    expect(editBlocked(old, { ...owner, role: 'accountant', id: 'dev' })).toMatch(/owner/); // creator, but too late
    expect(deleteBlocked(old, owner)).toMatch(/24 hours/);
    expect(es().remove(old.id, owner).ok).toBe(false);
    expect(es().expenses.some((e) => e.id === old.id)).toBe(true);
  });

  it('the store enforces the same rules, so a hidden button is never the only guard', () => {
    const r = es().create(input({ description: 'Mine only' }), accountant);
    if (!r.ok) throw new Error('setup');
    const sneaky = es().update(r.data.id, input({ description: 'Changed by someone else' }), other);
    expect(!sneaky.ok && sneaky.code).toBe('FORBIDDEN');
    expect(es().remove(r.data.id, other).ok).toBe(false);
    expect(es().remove(r.data.id, accountant).ok).toBe(true);
  });

  it('every edit is audited with what changed; a late owner edit is flagged', () => {
    const old = es().expenses.find((e) => e.createdBy.id === 'dev' && Date.now() - e.createdAt > 86_400_000);
    if (!old) throw new Error('seed');
    const r = es().update(old.id, { date: old.date, category: old.category, amount: old.amount + 50000, paymentMethod: old.paymentMethod, description: old.description }, owner);
    expect(r.ok).toBe(true);
    const last = es().expenses.find((e) => e.id === old.id)?.audit.at(-1);
    expect(last?.text).toMatch(/after 24 hours \(owner\)/);
    expect(last?.text).toMatch(/amount/);
    expect(es().expenses.find((e) => e.id === old.id)?.audit.length).toBe(old.audit.length + 1);
  });
});

describe('summary', () => {
  it('totals, cash and categories sorted by spend', () => {
    const s = summarize(es().expenses);
    expect(s.total).toBe(es().expenses.reduce((n, e) => n + e.amount, 0));
    expect(s.byCategory[0].amount).toBeGreaterThanOrEqual(s.byCategory[s.byCategory.length - 1].amount);
    expect(s.byCategory.reduce((n, c) => n + c.count, 0)).toBe(s.count);
    expect(s.cash).toBeLessThan(s.total);
  });
});
