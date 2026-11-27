import { format } from 'date-fns';
import type { Gender, QueueDoctor, QueueToken, TokenStatus } from './types';

export const todayKey = () => format(new Date(), 'yyyy-MM-dd');
export const ACTIVE_STATUSES: TokenStatus[] = ['called', 'in_consultation'];
export const isActive = (t: QueueToken) => ACTIVE_STATUSES.includes(t.status);
export const genderShort: Record<Gender, string> = { male: 'M', female: 'F', other: 'O' };

export const minutesSince = (ts: number, now: number) => Math.max(0, Math.floor((now - ts) / 60000));
export const clock = (ts: number) => format(new Date(ts), 'h:mm a');
export const elapsed = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Blueprint 22.7: median of last 50 completed, trimmed 5% each end; fall back to slot length under 10 samples. */
export function medianDuration(doctor: QueueDoctor, tokens: QueueToken[]) {
  const samples = tokens
    .filter((t) => t.doctorId === doctor.id && t.status === 'completed' && t.startedAt && t.completedAt)
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
    .slice(0, 50)
    .map((t) => ((t.completedAt as number) - (t.startedAt as number)) / 60000);
  if (samples.length < 10) return doctor.slotDurationMinutes;
  const k = Math.floor(samples.length * 0.05);
  return median([...samples].sort((a, b) => a - b).slice(k, samples.length - k));
}

export type WaitEstimate = { kind: 'none' } | { kind: 'no_wait' } | { kind: 'range'; low: number; high: number };

/**
 * Blueprint 22.7: positionInQueue * medianDuration, rounded to 5 min, shown as a range,
 * never below 5, suppressed until the doctor has started their session.
 */
export function estimateWait(doctor: QueueDoctor, tokens: QueueToken[]): WaitEstimate {
  if (!doctor.sessionStarted) return { kind: 'none' };
  const mine = tokens.filter((t) => t.doctorId === doctor.id);
  const ahead = mine.filter((t) => t.status === 'waiting' || t.status === 'skipped' || isActive(t)).length;
  if (ahead === 0) return { kind: 'no_wait' };
  const low = Math.max(5, Math.round((ahead * medianDuration(doctor, tokens)) / 5) * 5);
  return { kind: 'range', low, high: low + 5 };
}

export const waitText = (e: WaitEstimate) =>
  e.kind === 'none' ? 'Session not started' : e.kind === 'no_wait' ? 'No wait' : `about ${e.low}–${e.high} min`;
