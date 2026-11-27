import { create } from 'zustand';
import type { ActionResult, CancelReason, Gender, QueueDoctor, QueueToken } from './types';
import { isActive, todayKey } from './utils';

/**
 * MOCK "server" for the queue. Every action here maps 1:1 to a future API call
 * (POST /queue/token, PATCH /queue/:tokenId/status). Screens never touch this
 * directly - they go through useQueue / useTokenActions - so swapping in the
 * real API later changes these modules only.
 */

const MIN = 60_000;
const doctors: QueueDoctor[] = [
  { id: 'd1', name: 'Dr. Imran Qureshi', code: 'GP', specialty: 'General Physician', room: 'Room 1', slotDurationMinutes: 15, sessionStarted: true, availableToday: true },
  { id: 'd2', name: 'Dr. Sana Malik', code: 'DERM', specialty: 'Dermatology', room: 'Room 2', slotDurationMinutes: 20, sessionStarted: true, availableToday: true },
  { id: 'd3', name: 'Dr. Farah Siddiqui', code: 'PED', specialty: 'Pediatrics', room: 'Room 3', slotDurationMinutes: 15, sessionStarted: true, availableToday: true },
  { id: 'd4', name: 'Dr. Kamran Ali', code: 'ENT', specialty: 'ENT', room: 'Room 4', slotDurationMinutes: 10, sessionStarted: false, availableToday: true },
];

function seed(): QueueToken[] {
  const now = Date.now();
  const date = todayKey();
  const docById = Object.fromEntries(doctors.map((d) => [d.id, d]));
  const mk = (
    doctorId: string, number: number, patientName: string, age: number, gender: Gender,
    status: QueueToken['status'], issuedAgo: number, extra: Partial<QueueToken> = {},
  ): QueueToken => ({
    id: `${doctorId}-${number}`, doctorId, number,
    code: `${docById[doctorId].code}-${String(number).padStart(2, '0')}`,
    localDate: date, patientName, age, gender, allergies: [], status,
    issuedAt: now - issuedAgo * MIN, ...extra,
  });
  const done = (calledAgo: number, startedAgo: number, completedAgo: number) => ({
    calledAt: now - calledAgo * MIN, startedAt: now - startedAgo * MIN, completedAt: now - completedAgo * MIN,
  });
  return [
    mk('d1', 1, 'Zubair Hassan', 52, 'male', 'completed', 95, { reason: 'Follow-up: blood pressure', ...done(86, 85, 70) }),
    mk('d1', 2, 'Maryam Noor', 29, 'female', 'completed', 88, { reason: 'Fever and sore throat', ...done(69, 68, 55) }),
    mk('d1', 3, 'Adeel Raza', 37, 'male', 'completed', 80, { reason: 'Back pain', ...done(54, 53, 38) }),
    mk('d1', 4, 'Ayesha Khan', 34, 'female', 'in_consultation', 50, { reason: 'Persistent cough, 2 weeks', allergies: ['Sulfa drugs', 'Dust'], calledAt: now - 8 * MIN, startedAt: now - 6 * MIN }),
    mk('d1', 5, 'Bilal Ahmed', 41, 'male', 'waiting', 35, { reason: 'Headache and dizziness', allergies: ['Aspirin'] }),
    mk('d1', 6, 'Hina Raza', 26, 'female', 'waiting', 28, { reason: 'Stomach ache' }),
    mk('d1', 7, 'Usman Ali', 63, 'male', 'waiting', 20, { reason: 'Diabetes review' }),
    mk('d1', 8, 'Tariq Mehmood', 47, 'male', 'skipped', 40, { reason: 'Skin rash', skippedAt: now - 15 * MIN, calledAt: now - 16 * MIN }),
    mk('d1', 9, 'Saba Iqbal', 31, 'female', 'waiting', 8, { reason: 'General check-up' }),
    mk('d1', 10, 'Noman Sheikh', 22, 'male', 'cancelled', 60, { cancelReason: 'left' }),
    mk('d2', 1, 'Farhan Siddiqui', 28, 'male', 'completed', 70, { reason: 'Acne treatment review', ...done(50, 49, 30) }),
    mk('d2', 2, 'Rabia Shaikh', 24, 'female', 'called', 30, { reason: 'Eczema flare-up', allergies: ['Penicillin'], calledAt: now - 2 * MIN }),
    mk('d2', 3, 'Kashif Mirza', 39, 'male', 'waiting', 18, { reason: 'Hair loss consultation' }),
    mk('d2', 4, 'Nida Anwar', 33, 'female', 'waiting', 6, { reason: 'Skin allergy' }),
    mk('d3', 1, 'Zainab (child)', 4, 'female', 'completed', 75, { reason: 'Vaccination', ...done(60, 59, 48) }),
    mk('d3', 2, 'Hamza (child)', 7, 'male', 'completed', 62, { reason: 'Cold and cough', ...done(46, 45, 33) }),
    mk('d3', 3, 'Areeba (child)', 2, 'female', 'waiting', 22, { reason: 'Fever since last night' }),
    mk('d3', 4, 'Daniyal (child)', 9, 'male', 'waiting', 14, { reason: 'Growth check' }),
    mk('d3', 5, 'Mahnoor (child)', 5, 'female', 'waiting', 5, { reason: 'Ear pain', allergies: ['Amoxicillin'] }),
    mk('d4', 1, 'Shahid Latif', 44, 'male', 'waiting', 12, { reason: 'Ear blockage' }),
    mk('d4', 2, 'Iqra Fatima', 27, 'female', 'waiting', 4, { reason: 'Sinus pain' }),
  ];
}

interface IssueInput { doctorId: string; patientName: string; age: number; gender: Gender; reason?: string }

interface QueueState {
  doctors: QueueDoctor[];
  tokens: QueueToken[];
  issueToken: (input: IssueInput) => ActionResult;
  callNext: (doctorId: string) => ActionResult;
  startConsultation: (tokenId: string) => ActionResult;
  completeConsultation: (tokenId: string) => ActionResult;
  skip: (tokenId: string) => ActionResult;
  recall: (tokenId: string) => ActionResult;
  cancel: (tokenId: string, reason: CancelReason) => ActionResult;
  saveAndCallNext: (doctorId: string) => ActionResult;
  /** Start a consultation straight from a token (used by the appointment screens). */
  forceStart: (tokenId: string) => ActionResult;
}

const fail = (error: string): ActionResult => ({ ok: false, error });

export const useQueueStore = create<QueueState>((set, get) => {
  const patch = (id: string, changes: Partial<QueueToken>) =>
    set((s) => ({ tokens: s.tokens.map((t) => (t.id === id ? { ...t, ...changes } : t)) }));
  const find = (id: string) => get().tokens.find((t) => t.id === id);
  const doctorBusy = (doctorId: string) => get().tokens.some((t) => t.doctorId === doctorId && isActive(t));

  return {
    doctors,
    tokens: seed(),

    issueToken: (input) => {
      const doctor = get().doctors.find((d) => d.id === input.doctorId);
      if (!doctor || !doctor.availableToday) return fail('This doctor has no availability today.');
      const date = todayKey();
      // never reuse a number within a doctor-day, even if that token was cancelled
      const seq = Math.max(0, ...get().tokens.filter((t) => t.doctorId === doctor.id && t.localDate === date).map((t) => t.number)) + 1;
      const token: QueueToken = {
        id: `${doctor.id}-${seq}`, doctorId: doctor.id, number: seq,
        code: `${doctor.code}-${String(seq).padStart(2, '0')}`, localDate: date,
        patientName: input.patientName, age: input.age, gender: input.gender,
        reason: input.reason, allergies: [], status: 'waiting', issuedAt: Date.now(),
      };
      set((s) => ({ tokens: [...s.tokens, token] }));
      return { ok: true, token };
    },

    callNext: (doctorId) => {
      if (doctorBusy(doctorId)) return fail('Finish or skip the current patient first.');
      const mine = get().tokens.filter((t) => t.doctorId === doctorId && t.localDate === todayKey());
      // longest-waiting first; skipped tokens only come back after everyone waiting has been called
      const next =
        mine.filter((t) => t.status === 'waiting').sort((a, b) => a.issuedAt - b.issuedAt)[0] ??
        mine.filter((t) => t.status === 'skipped').sort((a, b) => (a.skippedAt ?? 0) - (b.skippedAt ?? 0))[0];
      if (!next) return fail('No patients waiting.');
      patch(next.id, { status: 'called', calledAt: Date.now() });
      set((s) => ({ doctors: s.doctors.map((d) => (d.id === doctorId ? { ...d, sessionStarted: true } : d)) }));
      return { ok: true, token: find(next.id) };
    },

    startConsultation: (id) => {
      const t = find(id);
      if (!t || t.status !== 'called') return fail('Only a called token can start a consultation.');
      patch(id, { status: 'in_consultation', startedAt: Date.now() });
      return { ok: true, token: find(id) };
    },

    completeConsultation: (id) => {
      const t = find(id);
      if (!t || t.status !== 'in_consultation') return fail('This token is not in consultation.');
      patch(id, { status: 'completed', completedAt: Date.now() });
      return { ok: true, token: find(id) };
    },

    skip: (id) => {
      const t = find(id);
      if (!t || t.status !== 'called') return fail('Only a called token can be skipped.');
      patch(id, { status: 'skipped', skippedAt: Date.now() }); // keeps its number
      return { ok: true, token: find(id) };
    },

    recall: (id) => {
      const t = find(id);
      if (!t || t.status !== 'skipped') return fail('Only a skipped token can be recalled.');
      if (doctorBusy(t.doctorId)) return fail('Finish or skip the current patient first.');
      patch(id, { status: 'called', calledAt: Date.now() });
      return { ok: true, token: find(id) };
    },

    cancel: (id, reason) => {
      const t = find(id);
      if (!t || !['waiting', 'skipped', 'called'].includes(t.status)) return fail('This token can no longer be cancelled.');
      patch(id, { status: 'cancelled', cancelReason: reason });
      return { ok: true, token: find(id) };
    },

    forceStart: (id) => {
      const t = find(id);
      if (!t || !['waiting', 'called', 'skipped'].includes(t.status)) return fail('This token cannot be started.');
      if (t.status !== 'called' && doctorBusy(t.doctorId)) return fail('The doctor is with another patient.');
      patch(id, { status: 'in_consultation', calledAt: t.calledAt ?? Date.now(), startedAt: Date.now() });
      set((s) => ({ doctors: s.doctors.map((d) => (d.id === t.doctorId ? { ...d, sessionStarted: true } : d)) }));
      return { ok: true, token: find(id) };
    },

    saveAndCallNext: (doctorId) => {
      const current = get().tokens.find((t) => t.doctorId === doctorId && t.status === 'in_consultation');
      if (current) get().completeConsultation(current.id);
      return get().callNext(doctorId);
    },
  };
});
