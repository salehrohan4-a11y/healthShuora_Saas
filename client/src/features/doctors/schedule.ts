import { addDays } from 'date-fns';
import { computeSlots } from '@/features/appointments/availability';
import type { Appointment } from '@/features/appointments/types';
import { dateKey, parseLocal, toMinutes } from '@/features/appointments/utils';
import type { BookableDoctor, DoctorException, Session } from './mock';

export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first, as the clinic week is read
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MAX_SESSIONS_PER_DAY = 2;
export const MAX_LEAVE_DAYS = 60;

/** null when the sessions are valid; otherwise the message to show. */
export function validateSessions(sessions: Session[]): string | null {
  if (sessions.length > MAX_SESSIONS_PER_DAY) return 'A day can have at most two sessions.';
  const sorted = [...sessions].sort((a, b) => a.start.localeCompare(b.start));
  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    if (!/^\d{2}:\d{2}$/.test(s.start) || !/^\d{2}:\d{2}$/.test(s.end)) return 'Enter a start and an end time.';
    if (toMinutes(s.end) <= toMinutes(s.start)) return 'A session must end after it starts.';
    if (i > 0 && toMinutes(s.start) < toMinutes(sorted[i - 1].end)) return 'Sessions on the same day cannot overlap.';
  }
  return null;
}

/** Slots a day of these sessions yields: one whenever a full slot fits before the session ends (blueprint 20.2.1 step 4). */
export function slotsInSessions(sessions: Session[], slot: number, buffer: number): number {
  return sessions.reduce((n, s) => { const len = toMinutes(s.end) - toMinutes(s.start); return n + (len >= slot ? 1 + Math.floor((len - slot) / (slot + buffer)) : 0); }, 0);
}

export function expandDates(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = parseLocal(from); dateKey(d) <= to; d = addDays(d, 1)) out.push(dateKey(d));
  return out;
}

/** Exceptions are stored per date; adding for a date replaces whatever was there. */
export function mergeExceptions(current: DoctorException[], add: DoctorException[]): DoctorException[] {
  const dates = new Set(add.map((e) => e.date));
  return [...current.filter((e) => !dates.has(e.date)), ...add].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Upcoming scheduled/confirmed appointments that would no longer fit if `candidate` became the doctor's schedule.
 * Leave is never applied silently over booked patients (blueprint 20.2.2): the caller must make an explicit choice.
 */
export function conflictsFor(candidate: BookableDoctor, appointments: Appointment[], today: string): Appointment[] {
  const cache = new Map<string, Set<string>>();
  const starts = (date: string) => { if (!cache.has(date)) cache.set(date, new Set(computeSlots({ ...candidate, isActive: true }, date, []).map((s) => s.start))); return cache.get(date) as Set<string>; };
  return appointments.filter((a) => a.doctorId === candidate.id && a.time && a.localDate >= today && (a.status === 'scheduled' || a.status === 'confirmed') && !starts(a.localDate).has(a.time))
    .sort((a, b) => a.localDate.localeCompare(b.localDate) || (a.time as string).localeCompare(b.time as string));
}
