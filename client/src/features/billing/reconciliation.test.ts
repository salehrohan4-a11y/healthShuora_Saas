import { addDays, format } from 'date-fns';
import { describe, expect, it } from 'vitest';
import { useBillingStore } from './billing.store';
import { CASH_TOLERANCE, expectedCash, varianceTone } from './reconciliation';
import type { Payment } from './types';

const bs = () => useBillingStore.getState();
const day = (o: number) => format(addDays(new Date(), o), 'yyyy-MM-dd');
const pay = (over: Partial<Payment>): Payment => ({ id: 'x', receiptNumber: 'RCT-X', invoiceId: 'i', patientId: 'p', amount: 1000, currency: 'PKR', method: 'cash', receivedBy: 'You', receivedAt: Date.now(), localDate: day(0), status: 'completed', ...over });

describe('expected cash (blueprint 27.5)', () => {
  it('counts only cash: cards, bank transfers and adjustments never reach the drawer', () => {
    const e = expectedCash([pay({ amount: 5000 }), pay({ id: 'c', method: 'card', amount: 9000 }), pay({ id: 'b', method: 'bank_transfer', amount: 7000 }), pay({ id: 'a', method: 'adjustment', amount: 100 })], day(0));
    expect(e.expected).toBe(5000);
    expect(e.lines).toHaveLength(1);
  });

  it('a refund reduces the day it happened on; the day the cash arrived is left alone', () => {
    const monday = pay({ id: 'm', amount: 8000, localDate: day(-1), receivedAt: Date.now() - 86_400_000, status: 'reversed', reversal: { reason: 'Service cancelled', by: 'You', at: Date.now() } });
    expect(expectedCash([monday], day(-1)).expected).toBe(8000); // counted in full on the day it was taken
    const today = expectedCash([monday, pay({ id: 't', amount: 3000 })], day(0));
    expect(today.refunds).toBe(-8000);
    expect(today.expected).toBe(3000 - 8000);
    expect(today.lines.map((l) => l.kind).sort()).toEqual(['received', 'refund']);
  });

  it('a payment taken and reversed on the same day nets to zero', () => {
    const p = pay({ amount: 4000, status: 'reversed', reversal: { reason: 'Entered twice by mistake', by: 'You', at: Date.now() } });
    expect(expectedCash([p], day(0)).expected).toBe(0);
  });

  it('variance colour: green at zero, amber within tolerance, red beyond', () => {
    expect(varianceTone(0)).toBe('match');
    expect(varianceTone(-CASH_TOLERANCE)).toBe('tolerable');
    expect(varianceTone(CASH_TOLERANCE)).toBe('tolerable');
    expect(varianceTone(-CASH_TOLERANCE - 1)).toBe('bad');
  });
});

describe('recording a reconciliation', () => {
  it('seeded history: the day two days ago was counted short with a reason', () => {
    const r = bs().reconciliations.find((x) => x.date === day(-2));
    expect(r?.variance).toBe(-5000);
    expect(r?.reason).toBeTruthy();
  });

  it('expected is always recomputed on the server: the screen cannot choose it', () => {
    const e = expectedCash(bs().payments, day(-1)).expected;
    const r = bs().recordReconciliation({ date: day(-1), counted: e });
    expect(r.ok && r.data.expected).toBe(e);
    expect(r.ok && r.data.variance).toBe(0);
    expect(r.ok && r.data.reason).toBeUndefined();
  });

  it('a second reconciliation for the same date is refused: it is immutable', () => {
    const again = bs().recordReconciliation({ date: day(-1), counted: 1 });
    expect(!again.ok && again.code).toBe('INVALID_STATE');
    const before = bs().reconciliations.filter((x) => x.date === day(-1));
    expect(before).toHaveLength(1);
  });

  it('a non-zero variance needs a reason of 10+ characters; the amount must be zero or more', () => {
    const e = expectedCash(bs().payments, day(0)).expected;
    const noReason = bs().recordReconciliation({ date: day(0), counted: e + 1000, reason: 'short' });
    expect(!noReason.ok && noReason.code).toBe('REASON_REQUIRED');
    const neg = bs().recordReconciliation({ date: day(0), counted: -1 });
    expect(!neg.ok && neg.code).toBe('VALIDATION');
    const future = bs().recordReconciliation({ date: day(1), counted: 0 });
    expect(!future.ok && future.code).toBe('VALIDATION');
    const ok = bs().recordReconciliation({ date: day(0), counted: e + 1000, reason: 'Drawer had a stray note' });
    expect(ok.ok && ok.data.variance).toBe(1000);
  });
});
