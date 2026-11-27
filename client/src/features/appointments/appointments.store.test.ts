import { addDays } from 'date-fns';
import { describe, expect, it } from 'vitest';
import { bookableDoctors } from '@/features/doctors/mock';
import { useAppointmentsStore } from './appointments.store';
import { computeSlots } from './availability';
import { dateKey } from './utils';

const s = () => useAppointmentsStore.getState();
const d1 = bookableDoctors[0];
const d4 = bookableDoctors[3];

// first future date on which Dr. Imran works (keeps the tests independent of the weekday they run on)
const workday = (() => {
  for (let i = 1; i < 14; i++) { const d = dateKey(addDays(new Date(), i)); if (computeSlots(d1, d, []).length) return d; }
  throw new Error('no workday');
})();

const book = (time: string, patientId = 'p1') => s().book({ patientId, doctorId: 'd1', date: workday, time, type: 'scheduled' });

describe('appointment rules (blueprint 21)', () => {
  it('a booked slot cannot be booked twice (SLOT_UNAVAILABLE)', () => {
    expect(book('11:00').ok).toBe(true);
    const second = book('11:00', 'p2');
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.code).toBe('SLOT_UNAVAILABLE');
  });

  it('rejects past and beyond-horizon dates', () => {
    const past = s().book({ patientId: 'p1', doctorId: 'd1', date: dateKey(addDays(new Date(), -1)), time: '09:00', type: 'scheduled' });
    expect(!past.ok && past.code).toBe('PAST_BOOKING');
    const far = s().book({ patientId: 'p1', doctorId: 'd1', date: dateKey(addDays(new Date(), 400)), time: '09:00', type: 'scheduled' });
    expect(!far.ok && far.code).toBe('BEYOND_HORIZON');
  });

  it('cancellation needs a reason and frees the slot', () => {
    const a = book('11:15');
    if (!a.ok) throw new Error('setup');
    const noReason = s().cancel(a.data.id, '');
    expect(!noReason.ok && noReason.code).toBe('REASON_REQUIRED');
    expect(s().cancel(a.data.id, 'patient_request').ok).toBe(true);
    expect(book('11:15', 'p3').ok).toBe(true);
  });

  it('reschedule keeps the id and appends history', () => {
    const a = book('11:30');
    if (!a.ok) throw new Error('setup');
    const moved = s().reschedule(a.data.id, workday, '11:45', 'Patient asked');
    expect(moved.ok && moved.data.id).toBe(a.data.id);
    expect(moved.ok && moved.data.rescheduleHistory.length).toBe(1);
    expect(moved.ok && moved.data.time).toBe('11:45');
  });

  it('no-show is refused before the scheduled time', () => {
    const a = book('12:00');
    if (!a.ok) throw new Error('setup');
    const r = s().noShow(a.data.id);
    expect(!r.ok && r.code).toBe('NO_SHOW_TOO_EARLY');
  });

  it('completed appointments cannot change status', () => {
    const done = s().appointments.find((a) => a.status === 'completed');
    expect(done).toBeDefined();
    const r = s().cancel(done?.id ?? '', 'other', 'x');
    expect(!r.ok && r.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('check-in issues a queue token and walk-ins skip the slot', () => {
    const sched = s().appointments.find((a) => a.status === 'scheduled' && a.localDate === dateKey(new Date()) && a.doctorId === 'd1');
    const r = s().checkIn(sched?.id ?? '');
    expect(r.ok && r.data.tokenCode).toMatch(/^GP-\d+$/);
    const walk = s().book({ patientId: 'p5', doctorId: 'd1', date: dateKey(new Date()), type: 'walk_in' });
    expect(walk.ok && walk.data.status).toBe('checked_in');
    expect(walk.ok && walk.data.time).toBeNull();
  });

  it('daily limit blocks walk-ins unless explicitly allowed', () => {
    const today = dateKey(new Date());
    const blocked = s().book({ patientId: 'p6', doctorId: d4.id, date: today, type: 'walk_in' });
    expect(!blocked.ok && blocked.code).toBe('DAILY_LIMIT');
    expect(s().book({ patientId: 'p6', doctorId: d4.id, date: today, type: 'walk_in', allowOverCap: true }).ok).toBe(true);
  });

  it('bulk reschedule is atomic: one clash commits nothing', () => {
    const affected = s().appointments.filter((a) => a.doctorId === 'd2' && a.localDate === dateKey(addDays(new Date(), 3)));
    expect(affected.length).toBeGreaterThanOrEqual(2);
    const slot = computeSlots(bookableDoctors[1], dateKey(addDays(new Date(), 4)), s().appointments).find((x) => x.available);
    const date = dateKey(addDays(new Date(), 4));
    const before = s().appointments.map((a) => a.localDate + a.time).join();
    const r = s().bulkReschedule(affected.map((a) => ({ id: a.id, date, time: slot?.start ?? '10:00' })));
    expect(r.ok).toBe(false);
    expect(s().appointments.map((a) => a.localDate + a.time).join()).toBe(before);
  });
});
