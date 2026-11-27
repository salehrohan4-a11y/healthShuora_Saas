import type { Expense, ExpenseCategory } from './types';

export interface ExpenseSummary { total: number; count: number; cash: number; byCategory: { category: ExpenseCategory; amount: number; count: number }[] }

export function summarize(list: Expense[]): ExpenseSummary {
  const map = new Map<ExpenseCategory, { amount: number; count: number }>();
  let total = 0, cash = 0;
  for (const e of list) {
    total += e.amount;
    if (e.paymentMethod === 'cash') cash += e.amount;
    const c = map.get(e.category) ?? { amount: 0, count: 0 };
    map.set(e.category, { amount: c.amount + e.amount, count: c.count + 1 });
  }
  const byCategory = [...map.entries()].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.amount - a.amount);
  return { total, count: list.length, cash, byCategory };
}
