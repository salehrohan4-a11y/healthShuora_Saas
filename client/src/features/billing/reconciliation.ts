import { format } from 'date-fns';
import type { Payment } from './types';

/** Clinic setting (mock): a variance inside this is amber, beyond it is red. Rs 500. */
export const CASH_TOLERANCE = 50000;

export const localDateOf = (ts: number) => format(new Date(ts), 'yyyy-MM-dd');

export interface CashLine { payment: Payment; kind: 'received' | 'refund'; at: number; signed: number }

/**
 * Blueprint 27.5: expected cash for a day = cash received that day, minus cash refunded that day.
 * A payment taken on Monday and refunded on Tuesday counts in full on Monday and reduces Tuesday only,
 * so a reconciled day is never disturbed by what happens afterwards.
 */
export function expectedCash(payments: Payment[], date: string) {
  const lines: CashLine[] = [];
  for (const p of payments) {
    if (p.method !== 'cash') continue; // card, bank, cheque and adjustments are not in the drawer
    if (p.localDate === date) lines.push({ payment: p, kind: 'received', at: p.receivedAt, signed: p.amount });
    if (p.reversal && localDateOf(p.reversal.at) === date) lines.push({ payment: p, kind: 'refund', at: p.reversal.at, signed: -p.amount });
  }
  lines.sort((a, b) => a.at - b.at);
  const received = lines.filter((l) => l.kind === 'received').reduce((n, l) => n + l.signed, 0);
  const refunds = lines.filter((l) => l.kind === 'refund').reduce((n, l) => n + l.signed, 0);
  return { lines, received, refunds, expected: received + refunds };
}

export type VarianceTone = 'match' | 'tolerable' | 'bad';
export const varianceTone = (variance: number): VarianceTone => (variance === 0 ? 'match' : Math.abs(variance) <= CASH_TOLERANCE ? 'tolerable' : 'bad');
