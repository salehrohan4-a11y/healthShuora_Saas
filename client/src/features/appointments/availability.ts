import { addDays } from 'date-fns';
import type { BookableDoctor, Session } from '@/features/doctors/mock';
import type { Appointment, Slot } from './types';
import { clinicSessionsOn, intersect, isHoliday } from '@/features/settings/clinicHours';
import { BOOKING_HORIZON_DAYS, dateKey, fromMinutes, parseLocal, slotInstant, toMinutes, todayStr } from './utils';

/** Sessions for a date: dated exception first, otherwise the weekly rule (blueprint 20.2). */
export function sessionsFor(doctor: BookableDoctor, date: string): Session[] {
  const ex = doctor.exceptions.find((e) => e.date === date);
  if (ex) return ex.type === 'unavailable' ? [] : ex.sessions ?? []; // a doctor's own custom hours override clinic hours and holidays
  if (isHoliday(date)) return [];
  return intersect(doctor.weekly[parseLocal(date).getDay()] ?? [], clinicSessionsOn(date));
}

/** Slots are computed on demand and never stored (ADR-07, blueprint 20.2.1). */
export function computeSlots(doctor: BookableDoctor, date: string, appointments: Appointment[], now = Date.now()): Slot[] {
  const sessions = sessionsFor(doctor, date);
  if (!doctor.isActive || sessions.length === 0) return [];
  const step = doctor.slotDurationMinutes + doctor.bufferMinutes;
  const held = appointments.filter((a) => a.doctorId === doctor.id && a.localDate === date && a.status !== 'cancelled' && a.status !== 'no_show');
  const takenTimes = new Set(held.map((a) => a.time).filter(Boolean));
  const capReached = doctor.maxPatientsPerDay !== null && held.length >= doctor.maxPatientsPerDay;
  const isToday = date === todayStr();
  const slots: Slot[] = [];
  for (const s of sessions) {
    for (let t = toMinutes(s.start); t + doctor.slotDurationMinutes <= toMinutes(s.end); t += step) {
      const start = fromMinutes(t);
      const slot: Slot = { start, end: fromMinutes(t + doctor.slotDurationMinutes), available: true };
      if (takenTimes.has(start)) { slot.available = false; slot.reason = 'taken'; }
      else if (isToday && slotInstant(date, start) < now) { slot.available = false; slot.reason = 'past'; }
      else if (capReached) { slot.available = false; slot.reason = 'daily_limit_reached'; }
      slots.push(slot);
    }
  }
  return slots;
}

export interface SlotRef { date: string; time: string }

/** Next free slots for a doctor, used for bulk-reschedule suggestions. */
export function nextAvailableSlots(doctor: BookableDoctor, fromDate: string, appointments: Appointment[], limit: number): SlotRef[] {
  const out: SlotRef[] = [];
  for (let i = 0; i <= BOOKING_HORIZON_DAYS && out.length < limit; i++) {
    const date = dateKey(addDays(parseLocal(fromDate), i));
    for (const s of computeSlots(doctor, date, appointments)) {
      if (s.available && out.length < limit) out.push({ date, time: s.start });
    }
  }
  return out;
}

/** True when the appointment no longer fits the doctor's working hours (leave / custom hours). */
export function isAffectedByLeave(doctor: BookableDoctor, a: Appointment) {
  if (!a.time) return false;
  const start = toMinutes(a.time);
  return !sessionsFor(doctor, a.localDate).some((s) => toMinutes(s.start) <= start && start + a.durationMinutes <= toMinutes(s.end));
}
