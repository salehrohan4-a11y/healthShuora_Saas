import { addDays, format } from 'date-fns';
import { create } from 'zustand';
import { bookableDoctors, getDoctor, type BookableDoctor } from '@/features/doctors/mock';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useQueueStore } from '@/features/queue/queue.store';
import type { QueueToken } from '@/features/queue/types';
import { mulberry32, pick } from '@/lib/prng';
import { computeSlots } from './availability';
import type { Appointment, AppointmentStatus, AppointmentType, CancelReasonKey, ErrorCode, Result } from './types';
import { BOOKING_HORIZON_DAYS, dateKey, slotInstant, statusLabel, todayStr } from './utils';

/**
 * MOCK "server" for appointments. Every action mirrors a future endpoint
 * (POST /appointments, PATCH /:id/status, /reschedule, POST /:id/cancel, /checkin).
 * Check-in issues a real token in the queue store, and queue progress flows back
 * into the appointment status, so Appointments and Queue stay consistent.
 */
const ACTOR = 'You';
const fail = (code: ErrorCode, error: string): Result<never> => ({ ok: false, code, error });
const ok = <T,>(data: T): Result<T> => ({ ok: true, data });

function checkSlot(all: Appointment[], doctor: BookableDoctor, date: string, time: string, opts: { ignoreId?: string; allowPast?: boolean } = {}): Result<null> {
  if (!opts.allowPast && date < todayStr()) return fail('PAST_BOOKING', 'Booking in the past is not allowed.');
  if (date > dateKey(addDays(new Date(), BOOKING_HORIZON_DAYS))) return fail('BEYOND_HORIZON', `Bookings open up to ${BOOKING_HORIZON_DAYS} days ahead.`);
  const slot = computeSlots(doctor, date, all.filter((a) => a.id !== opts.ignoreId)).find((s) => s.start === time);
  if (!slot) return fail('SLOT_UNAVAILABLE', 'That time is not an available slot for this doctor.');
  if (slot.available) return ok(null);
  if (slot.reason === 'past') return opts.allowPast ? ok(null) : fail('PAST_BOOKING', 'That time has already passed.');
  if (slot.reason === 'daily_limit_reached') return fail('DAILY_LIMIT', 'The doctor has reached the daily patient limit.');
  return fail('SLOT_UNAVAILABLE', 'That slot was just taken by another booking.');
}

interface BookInput {
  patientId: string; doctorId: string; date: string; time?: string; type: AppointmentType;
  reason?: string; notes?: string; checkIn?: boolean; allowOverCap?: boolean;
}

interface State {
  appointments: Appointment[];
  book: (i: BookInput) => Result;
  confirm: (id: string) => Result;
  checkIn: (id: string) => Result;
  startConsultation: (id: string) => Result;
  cancel: (id: string, reason: CancelReasonKey | '', note?: string) => Result;
  noShow: (id: string) => Result;
  undoNoShow: (id: string) => Result;
  reschedule: (id: string, date: string, time: string, reason?: string) => Result;
  bulkReschedule: (moves: { id: string; date: string; time: string }[]) => Result<number>;
  updateDetails: (id: string, d: { reason?: string; notes?: string }) => Result;
}

// ---------- seed ----------
let counter = 1000;
const day = (off: number) => format(addDays(new Date(), off), 'yyyy-MM-dd');
const pat = () => usePatientsStore.getState().patients;
const tok = (d: string, n: number) => ({ tokenId: `${d}-${n}`, tokenCode: `${getDoctor(d)?.code}-${String(n).padStart(2, '0')}` });

function mk(patient: string, doctorId: string, off: number, time: string | null, status: AppointmentStatus, extra: Partial<Appointment> = {}): Appointment {
  const doc = getDoctor(doctorId) as BookableDoctor;
  const p = pat().find((x) => x.name === patient);
  const date = day(off);
  const id = ++counter;
  const at = time ? slotInstant(date, time) : null;
  const base = at ?? Date.now();
  const visited = ['checked_in', 'in_consultation', 'completed'].includes(status);
  return {
    id: `apt-${id}`, code: `APT-${id}`, patientId: p?.id ?? 'p1', doctorId, departmentId: doc.departmentId,
    localDate: date, time, scheduledAt: at, durationMinutes: doc.slotDurationMinutes, type: 'scheduled', status,
    rescheduleHistory: [], createdAt: Date.now() - 86_400_000,
    ...(visited ? { checkedInAt: base - 10 * 60000 } : {}),
    ...(status === 'in_consultation' || status === 'completed' ? { startedAt: base } : {}),
    ...(status === 'completed' ? { completedAt: base + doc.slotDurationMinutes * 60000 } : {}),
    ...extra,
  };
}

function seed(): Appointment[] {
  const handMade = [
    mk('Zubair Hassan', 'd1', 0, '09:00', 'completed', { ...tok('d1', 1), reason: 'Follow-up: blood pressure' }),
    mk('Maryam Noor', 'd1', 0, '09:15', 'completed', { ...tok('d1', 2), reason: 'Fever and sore throat' }),
    mk('Adeel Raza', 'd1', 0, '09:30', 'completed', { ...tok('d1', 3), reason: 'Back pain' }),
    mk('Ayesha Khan', 'd1', 0, '09:45', 'in_consultation', { ...tok('d1', 4), reason: 'Persistent cough, 2 weeks' }),
    mk('Bilal Ahmed', 'd1', 0, '10:00', 'checked_in', { ...tok('d1', 5), reason: 'Headache and dizziness' }),
    mk('Hina Raza', 'd1', 0, '10:15', 'checked_in', { ...tok('d1', 6), reason: 'Stomach ache' }),
    mk('Usman Ali', 'd1', 0, null, 'checked_in', { ...tok('d1', 7), type: 'walk_in', reason: 'Diabetes review', checkedInAt: Date.now() - 20 * 60000 }),
    mk('Tariq Mehmood', 'd1', 0, '10:45', 'checked_in', { ...tok('d1', 8), reason: 'Skin rash' }),
    mk('Saba Iqbal', 'd1', 0, '11:00', 'checked_in', { ...tok('d1', 9), reason: 'General check-up' }),
    mk('Noman Sheikh', 'd1', 0, '11:15', 'cancelled', { ...tok('d1', 10), cancellation: { reason: 'patient_request', cancelledBy: 'Reception', cancelledAt: Date.now() - 3600000 } }),
    mk('Kashif Mirza', 'd1', 0, '11:30', 'scheduled', { reason: 'Knee pain' }),
    mk('Nida Anwar', 'd1', 0, '11:45', 'confirmed', { reason: 'Routine check-up' }),
    mk('Hamid Ali', 'd1', 0, '17:30', 'scheduled', { reason: 'Blood pressure follow-up', type: 'follow_up' }),
    mk('Farhan Siddiqui', 'd2', 0, '10:00', 'completed', { ...tok('d2', 1), reason: 'Acne treatment review' }),
    mk('Rabia Shaikh', 'd2', 0, '10:20', 'checked_in', { ...tok('d2', 2), reason: 'Eczema flare-up' }),
    mk('Kashif Mirza', 'd2', 0, '11:00', 'checked_in', { ...tok('d2', 3), reason: 'Hair loss consultation' }),
    mk('Nida Anwar', 'd2', 0, '11:20', 'checked_in', { ...tok('d2', 4), reason: 'Skin allergy' }),
    mk('Sara Malik', 'd2', 0, '12:00', 'scheduled', { reason: 'Mole check' }),
    mk('Zainab (child)', 'd3', 0, '09:00', 'completed', { ...tok('d3', 1), reason: 'Vaccination' }),
    mk('Hamza (child)', 'd3', 0, '09:15', 'completed', { ...tok('d3', 2), reason: 'Cold and cough' }),
    mk('Areeba (child)', 'd3', 0, '09:30', 'checked_in', { ...tok('d3', 3), reason: 'Fever since last night' }),
    mk('Daniyal (child)', 'd3', 0, '09:45', 'checked_in', { ...tok('d3', 4), reason: 'Growth check' }),
    mk('Mahnoor (child)', 'd3', 0, '10:00', 'checked_in', { ...tok('d3', 5), reason: 'Ear pain' }),
    mk('Ibrahim (child)', 'd3', 0, '16:00', 'scheduled', { reason: 'Vaccination' }),
    mk('Shahid Latif', 'd4', 0, '11:00', 'checked_in', { ...tok('d4', 1), reason: 'Ear blockage' }),
    mk('Iqra Fatima', 'd4', 0, '11:10', 'checked_in', { ...tok('d4', 2), reason: 'Sinus pain' }),
    mk('Waqar Ahmed', 'd4', 0, '13:00', 'scheduled', { reason: 'Hearing test' }),
    // upcoming
    mk('Usman Ali', 'd1', 1, '09:00', 'scheduled', { type: 'follow_up', reason: 'Diabetes review follow-up' }),
    mk('Hina Raza', 'd1', 1, '09:30', 'confirmed', { reason: 'Stomach ache follow-up' }),
    mk('Bilal Ahmed', 'd1', 1, '17:30', 'scheduled', { reason: 'Headache review' }),
    mk('Rabia Shaikh', 'd2', 1, '10:00', 'scheduled', { type: 'follow_up', reason: 'Eczema follow-up' }),
    mk('Areeba (child)', 'd3', 1, '09:00', 'scheduled', { type: 'follow_up', reason: 'Fever follow-up' }),
    mk('Saba Iqbal', 'd1', 3, '10:00', 'scheduled', { reason: 'Lab results review' }),
    // booked before Dr. Sana's leave / custom hours were added -> shows the bulk-reschedule banner
    mk('Sara Malik', 'd2', 3, '10:00', 'scheduled', { reason: 'Skin consultation' }),
    mk('Farhan Siddiqui', 'd2', 3, '10:20', 'confirmed', { reason: 'Acne follow-up' }),
    mk('Hamid Ali', 'd2', 5, '12:20', 'scheduled', { reason: 'Rash review' }),
    // history
    mk('Farhan Siddiqui', 'd1', -1, '09:00', 'completed', { reason: 'Cold' }),
    mk('Nida Anwar', 'd1', -1, '09:15', 'completed', { reason: 'Check-up' }),
    mk('Kashif Mirza', 'd1', -1, '09:30', 'no_show', { reason: 'Knee pain' }),
    mk('Sara Malik', 'd2', -1, '10:00', 'cancelled', { cancellation: { reason: 'doctor_unavailable', cancelledBy: 'Reception', cancelledAt: Date.now() - 90_000_000 } }),
  ];
  return [...handMade, ...history()];
}

/** ~6 weeks of past appointments (days -45 to -3), deterministic, so reports have something real to aggregate. */
function history(): Appointment[] {
  const rand = mulberry32(42);
  const patients = pat();
  const doctors = bookableDoctors;
  const seen: string[] = patients.slice(0, 25).map((p) => p.id);
  const unseen: string[] = patients.slice(25).map((p) => p.id);
  const reasons = ['Fever', 'Cough and cold', 'Headache', 'Stomach ache', 'Skin rash', 'Back pain', 'Follow-up', 'General check-up', 'Ear pain', 'Blood pressure review'];
  const cancelReasons = ['patient_request', 'patient_request', 'doctor_unavailable', 'other'] as const;
  const out: Appointment[] = [];
  for (let off = -45; off <= -3; off++) {
    const date = day(off);
    for (const doc of doctors) {
      const slots = computeSlots(doc, date, []).filter((x) => x.available);
      if (slots.length === 0) continue;
      const want = doc.maxPatientsPerDay !== null ? Math.min(doc.maxPatientsPerDay, slots.length) : Math.min(slots.length, doc.id === 'd1' ? 8 + Math.floor(rand() * 5) : doc.id === 'd3' ? 6 + Math.floor(rand() * 4) : 4 + Math.floor(rand() * 3));
      const chosen = [...slots].sort(() => rand() - 0.5).slice(0, want).sort((a, b) => a.start.localeCompare(b.start));
      for (const sl of chosen) {
        const id = ++counter;
        const at = slotInstant(date, sl.start);
        const patientId = unseen.length && rand() < 0.3 ? (unseen.shift() as string) : pick(rand, seen);
        if (!seen.includes(patientId)) seen.push(patientId);
        const r = rand();
        const status: AppointmentStatus = r < 0.8 ? 'completed' : r < 0.9 ? 'cancelled' : r < 0.97 ? 'no_show' : 'completed';
        const dur = 8 + Math.floor(rand() * 18);
        const startedAt = at + Math.floor(rand() * 10) * 60_000;
        const base: Appointment = {
          id: `apt-${id}`, code: `APT-${id}`, patientId, doctorId: doc.id, departmentId: doc.departmentId, localDate: date, time: sl.start, scheduledAt: at,
          durationMinutes: doc.slotDurationMinutes, type: rand() < 0.15 ? 'follow_up' : 'scheduled', status, reason: pick(rand, reasons), rescheduleHistory: [], createdAt: at - 2 * 86_400_000,
        };
        if (status === 'completed') Object.assign(base, { checkedInAt: at - 8 * 60_000, startedAt, completedAt: startedAt + dur * 60_000 });
        if (status === 'cancelled') base.cancellation = { reason: pick(rand, cancelReasons), cancelledBy: 'Reception', cancelledAt: at - 2 * 3_600_000 };
        out.push(base);
      }
    }
  }
  return out;
}

export const useAppointmentsStore = create<State>((set, get) => {
  const find = (id: string) => get().appointments.find((a) => a.id === id);
  const patch = (id: string, changes: Partial<Appointment>) => {
    set((s) => ({ appointments: s.appointments.map((a) => (a.id === id ? { ...a, ...changes } : a)) }));
    return find(id) as Appointment;
  };
  const doctorOf = (a: Appointment) => getDoctor(a.doctorId) as BookableDoctor;
  const patientOf = (a: Appointment) => pat().find((p) => p.id === a.patientId);
  const issueFor = (a: Appointment): Result<QueueToken> => {
    const p = patientOf(a);
    const r = useQueueStore.getState().issueToken({ doctorId: a.doctorId, patientName: p?.name ?? 'Patient', age: p?.age ?? 0, gender: p && p.gender !== 'undisclosed' ? p.gender : 'other', reason: a.reason });
    return r.ok && r.token ? ok(r.token) : fail('VALIDATION', r.ok ? 'Token could not be issued.' : r.error);
  };
  const illegal = (a: Appointment, to: string) => fail('INVALID_STATUS_TRANSITION', `Cannot ${to} an appointment that is ${statusLabel[a.status].toLowerCase()}.`);

  return {
    appointments: seed(),

    book: (i) => {
      const doctor = getDoctor(i.doctorId);
      const patient = pat().find((p) => p.id === i.patientId);
      if (!patient) return fail('VALIDATION', 'Select a patient.');
      if (!doctor || !doctor.isActive) return fail('VALIDATION', 'Select an active doctor.');
      const all = get().appointments;
      const walkIn = i.type === 'walk_in';
      let time: string | null = null;
      if (walkIn) {
        if (i.date !== todayStr()) return fail('VALIDATION', 'Walk-ins can only be created for today.');
        const n = all.filter((a) => a.doctorId === doctor.id && a.localDate === i.date && a.status !== 'cancelled' && a.status !== 'no_show').length;
        if (doctor.maxPatientsPerDay !== null && n >= doctor.maxPatientsPerDay && !i.allowOverCap) return fail('DAILY_LIMIT', `${doctor.name} has reached the daily patient limit.`);
      } else {
        if (!i.time) return fail('VALIDATION', 'Choose a slot.');
        const c = checkSlot(all, doctor, i.date, i.time);
        if (!c.ok) return c;
        time = i.time;
      }
      const id = ++counter;
      const appt: Appointment = {
        id: `apt-${id}`, code: `APT-${id}`, patientId: patient.id, doctorId: doctor.id, departmentId: doctor.departmentId,
        localDate: i.date, time, scheduledAt: time ? slotInstant(i.date, time) : null, durationMinutes: doctor.slotDurationMinutes,
        type: i.type, status: 'scheduled', reason: i.reason?.trim() || undefined, notes: i.notes?.trim() || undefined,
        rescheduleHistory: [], createdAt: Date.now(),
      };
      if (walkIn || i.checkIn) {
        if (i.date !== todayStr()) return fail('VALIDATION', 'Check-in is only possible on the day of the visit.');
        const t = issueFor(appt);
        if (!t.ok) return t;
        Object.assign(appt, { status: 'checked_in', checkedInAt: Date.now(), tokenId: t.data.id, tokenCode: t.data.code });
      }
      set((s) => ({ appointments: [...s.appointments, appt] }));
      return ok(appt);
    },

    confirm: (id) => {
      const a = find(id);
      if (!a) return fail('NOT_FOUND', 'Appointment not found.');
      if (a.status !== 'scheduled') return illegal(a, 'confirm');
      return ok(patch(id, { status: 'confirmed' }));
    },

    checkIn: (id) => {
      const a = find(id);
      if (!a) return fail('NOT_FOUND', 'Appointment not found.');
      if (a.status !== 'scheduled' && a.status !== 'confirmed') return illegal(a, 'check in');
      if (a.localDate !== todayStr()) return fail('VALIDATION', 'Check-in is only possible on the day of the visit.');
      const t = issueFor(a);
      if (!t.ok) return t;
      return ok(patch(id, { status: 'checked_in', checkedInAt: Date.now(), tokenId: t.data.id, tokenCode: t.data.code }));
    },

    startConsultation: (id) => {
      const a = find(id);
      if (!a) return fail('NOT_FOUND', 'Appointment not found.');
      if (a.status !== 'checked_in') return illegal(a, 'start a consultation for');
      if (!a.tokenId) return fail('INVALID_STATUS_TRANSITION', 'A token must be issued first.');
      const r = useQueueStore.getState().forceStart(a.tokenId);
      if (!r.ok) return fail('DOCTOR_BUSY', r.error);
      return ok(patch(id, { status: 'in_consultation', startedAt: Date.now() }));
    },

    cancel: (id, reason, note) => {
      const a = find(id);
      if (!a) return fail('NOT_FOUND', 'Appointment not found.');
      if (!['scheduled', 'confirmed', 'checked_in'].includes(a.status)) return illegal(a, 'cancel');
      if (!reason) return fail('REASON_REQUIRED', 'Choose a cancellation reason.');
      if (reason === 'other' && !note?.trim()) return fail('REASON_REQUIRED', 'Add a note when the reason is "Other".');
      const q = useQueueStore.getState();
      const t = a.tokenId ? q.tokens.find((x) => x.id === a.tokenId) : undefined;
      if (t && ['waiting', 'called', 'skipped'].includes(t.status)) q.cancel(t.id, 'left'); // releases the queue position too
      return ok(patch(id, { status: 'cancelled', cancellation: { reason, note: note?.trim() || undefined, cancelledBy: ACTOR, cancelledAt: Date.now() } }));
    },

    noShow: (id) => {
      const a = find(id);
      if (!a) return fail('NOT_FOUND', 'Appointment not found.');
      if (!['scheduled', 'confirmed', 'checked_in'].includes(a.status)) return illegal(a, 'mark as no-show');
      if (a.scheduledAt && a.scheduledAt > Date.now()) return fail('NO_SHOW_TOO_EARLY', 'No-show can only be set after the scheduled time has passed.');
      const q = useQueueStore.getState();
      const t = a.tokenId ? q.tokens.find((x) => x.id === a.tokenId) : undefined;
      if (t && ['waiting', 'called', 'skipped'].includes(t.status)) q.cancel(t.id, 'no_show');
      usePatientsStore.getState().addNoShow(a.patientId, 1);
      return ok(patch(id, { status: 'no_show' }));
    },

    undoNoShow: (id) => {
      const a = find(id);
      if (!a) return fail('NOT_FOUND', 'Appointment not found.');
      if (a.status !== 'no_show') return illegal(a, 'restore');
      if (a.localDate !== todayStr()) return fail('INVALID_STATUS_TRANSITION', 'A no-show can only be corrected on the same day.');
      if (a.time) {
        const c = checkSlot(get().appointments, doctorOf(a), a.localDate, a.time, { ignoreId: a.id, allowPast: true });
        if (!c.ok) return c;
      }
      usePatientsStore.getState().addNoShow(a.patientId, -1);
      return ok(patch(id, { status: 'scheduled', tokenId: undefined, tokenCode: undefined, checkedInAt: undefined }));
    },

    reschedule: (id, date, time, reason) => {
      const a = find(id);
      if (!a || !a.time) return fail('NOT_FOUND', 'Appointment not found.');
      if (a.status !== 'scheduled' && a.status !== 'confirmed') return fail('INVALID_STATUS_TRANSITION', 'Only scheduled or confirmed appointments can be rescheduled.');
      if (a.localDate === date && a.time === time) return fail('VALIDATION', 'Choose a different slot.');
      const c = checkSlot(get().appointments, doctorOf(a), date, time, { ignoreId: a.id });
      if (!c.ok) return c;
      return ok(patch(id, {
        localDate: date, time, scheduledAt: slotInstant(date, time), // same id: linked consultation/invoice stay attached
        rescheduleHistory: [...a.rescheduleHistory, { fromDate: a.localDate, fromTime: a.time, toDate: date, toTime: time, reason, by: ACTOR, at: Date.now() }],
      }));
    },

    bulkReschedule: (moves) => {
      // Atomic: validate every move against a working copy first, commit once.
      let work = get().appointments;
      for (const m of moves) {
        const a = work.find((x) => x.id === m.id);
        if (!a || !a.time || (a.status !== 'scheduled' && a.status !== 'confirmed')) return fail('INVALID_STATUS_TRANSITION', `${a?.code ?? 'An appointment'} can no longer be rescheduled.`);
        const c = checkSlot(work, doctorOf(a), m.date, m.time, { ignoreId: a.id });
        if (!c.ok) return fail(c.code, `${a.code}: ${c.error}`);
        work = work.map((x) => x.id === a.id ? {
          ...x, localDate: m.date, time: m.time, scheduledAt: slotInstant(m.date, m.time),
          rescheduleHistory: [...x.rescheduleHistory, { fromDate: x.localDate, fromTime: a.time as string, toDate: m.date, toTime: m.time, reason: 'Doctor unavailable (bulk reschedule)', by: ACTOR, at: Date.now() }],
        } : x);
      }
      set({ appointments: work });
      return ok(moves.length);
    },

    updateDetails: (id, d) => {
      const a = find(id);
      if (!a) return fail('NOT_FOUND', 'Appointment not found.');
      return ok(patch(id, { reason: d.reason?.trim() || undefined, notes: d.notes?.trim() || undefined }));
    },
  };
});

// Queue progress flows back into the appointment (blueprint 22.8: calling a token moves the appointment).
useQueueStore.subscribe((q) => {
  const byToken = new Map(q.tokens.map((t) => [t.id, t]));
  const current = useAppointmentsStore.getState().appointments;
  let changed = false;
  const next = current.map((a) => {
    const t = a.tokenId ? byToken.get(a.tokenId) : undefined;
    if (!t) return a;
    if (t.status === 'in_consultation' && a.status === 'checked_in') { changed = true; return { ...a, status: 'in_consultation' as const, startedAt: t.startedAt ?? Date.now() }; }
    if (t.status === 'completed' && (a.status === 'checked_in' || a.status === 'in_consultation')) {
      changed = true; return { ...a, status: 'completed' as const, startedAt: a.startedAt ?? t.startedAt, completedAt: t.completedAt ?? Date.now() };
    }
    return a;
  });
  if (changed) useAppointmentsStore.setState({ appointments: next });
});
