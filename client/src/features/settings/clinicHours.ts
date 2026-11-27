import { addDays, format } from 'date-fns';
import type { Session } from '@/features/doctors/mock';
import { fromMinutes, parseLocal, toMinutes } from '@/features/appointments/utils';

export interface Holiday { id: string; date: string; name: string; kind: 'holiday' | 'closure' }
export interface ClinicHoursState { weekly: Record<number, Session[]>; holidays: Holiday[] }

const day = (o: number) => format(addDays(new Date(), o), 'yyyy-MM-dd');
const open = (): Session[] => [{ start: '08:00', end: '22:00' }];

/**
 * LIVE clinic-level hours and closures (blueprint FR-022/023). A doctor's slots are their own hours INTERSECTED with these,
 * and a clinic holiday blocks every doctor unless that doctor has a custom-hours entry for the date.
 */
export const clinicHours: ClinicHoursState = {
  weekly: { 0: [], 1: open(), 2: open(), 3: open(), 4: open(), 5: open(), 6: open() },
  holidays: [
    { id: 'hol-1', date: day(12), name: 'Public holiday', kind: 'holiday' },
    { id: 'hol-2', date: day(26), name: 'Clinic maintenance', kind: 'closure' },
  ],
};

export const isHoliday = (date: string) => clinicHours.holidays.some((h) => h.date === date);

/** Overlap of two lists of sessions. */
export function intersect(a: Session[], b: Session[]): Session[] {
  const out: Session[] = [];
  for (const x of a) for (const y of b) {
    const s = Math.max(toMinutes(x.start), toMinutes(y.start)), e = Math.min(toMinutes(x.end), toMinutes(y.end));
    if (e > s) out.push({ start: fromMinutes(s), end: fromMinutes(e) });
  }
  return out.sort((p, q) => p.start.localeCompare(q.start));
}

export const clinicSessionsOn = (date: string): Session[] => clinicHours.weekly[parseLocal(date).getDay()] ?? [];

/** Evaluate something as if these clinic hours were already saved, then put the real ones back. */
export function withClinicHours<T>(candidate: ClinicHoursState, fn: () => T): T {
  const prev = { weekly: clinicHours.weekly, holidays: clinicHours.holidays };
  clinicHours.weekly = candidate.weekly; clinicHours.holidays = candidate.holidays;
  try { return fn(); } finally { clinicHours.weekly = prev.weekly; clinicHours.holidays = prev.holidays; }
}
