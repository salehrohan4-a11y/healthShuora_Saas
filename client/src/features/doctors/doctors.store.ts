import { create } from 'zustand';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { useQueueStore } from '@/features/queue/queue.store';
import { todayStr } from '@/features/appointments/utils';
import { generateDoctorCode } from './code';
import { bookableDoctors, emptyWeek, syncLive, type BookableDoctor, type DoctorException, type Session } from './mock';
import { MAX_SESSIONS_PER_DAY, validateSessions } from './schedule';
import { validateDoctor, type DoctorInput } from './validation';

/**
 * Doctors "server". Mirrors POST/PATCH/DELETE /doctors and PUT /doctors/:id/availability (blueprint ch. 20 and 39.3).
 * The live `bookableDoctors` array is kept in sync so booking, calendar, reports and the queue see every change.
 */
export const PLAN = { name: 'Starter', doctorLimit: 6 }; // mock subscription: POST /doctors enforces the plan's doctor limit

export type DoctorErrorCode = 'VALIDATION' | 'NOT_FOUND' | 'FORBIDDEN' | 'PLAN_LIMIT';
export type DoctorResult<T = BookableDoctor> = { ok: true; data: T } | { ok: false; code: DoctorErrorCode; error: string; fields?: Record<string, string> };
export interface Actor { id: string; role: string }
const fail = (code: DoctorErrorCode, error: string, fields?: Record<string, string>): DoctorResult<never> => ({ ok: false, code, error, fields });
const ok = <T,>(data: T): DoctorResult<T> => ({ ok: true, data });

/** A doctor may change only their own profile and availability; an owner may change anyone's. */
export const canManage = (d: BookableDoctor, a: Actor) => a.role !== 'doctor' || d.userId === a.id;
export const activeCount = (list: BookableDoctor[]) => list.filter((d) => d.isActive).length;

export interface SchedulePatch { weekly?: Record<number, Session[]>; slotDurationMinutes?: number; bufferMinutes?: number; maxPatientsPerDay?: number | null; exceptions?: DoctorException[] }

interface State {
  doctors: BookableDoctor[];
  create: (input: DoctorInput, actor: Actor) => DoctorResult;
  update: (id: string, input: DoctorInput, actor: Actor) => DoctorResult;
  setActive: (id: string, active: boolean, actor: Actor) => DoctorResult;
  applySchedule: (id: string, patch: SchedulePatch, actor: Actor) => DoctorResult;
}

const sync = (next: BookableDoctor[]) => { syncLive(next); return next; };
const clean = (s?: string) => s?.trim() || undefined;

/** Queue doctors are a separate list; keep them aligned so a new doctor can be given tokens straight away. */
function mirrorToQueue(d: BookableDoctor) {
  useQueueStore.setState((s) => {
    const row = { id: d.id, name: d.name, code: d.code, specialty: d.specialty, room: d.room || '-', slotDurationMinutes: d.slotDurationMinutes, availableToday: d.isActive };
    return s.doctors.some((x) => x.id === d.id)
      ? { doctors: s.doctors.map((x) => (x.id === d.id ? { ...x, ...row } : x)) }
      : { doctors: [...s.doctors, { ...row, sessionStarted: false }] };
  });
}

export const useDoctorsStore = create<State>((set, get) => ({
  doctors: bookableDoctors.slice(),

  create: (input, actor) => {
    if (actor.role === 'doctor' || actor.role === 'reception') return fail('FORBIDDEN', 'Only an owner can add a doctor.');
    const errs = validateDoctor(input);
    if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
    if (activeCount(get().doctors) >= PLAN.doctorLimit) return fail('PLAN_LIMIT', `The ${PLAN.name} plan allows ${PLAN.doctorLimit} active doctors. Upgrade the plan or deactivate a doctor first.`);
    const id = `d${get().doctors.reduce((n, d) => Math.max(n, Number(d.id.slice(1)) || 0), 0) + 1}`;
    const doctor: BookableDoctor = {
      id, name: input.name.trim(), code: generateDoctorCode(input.name, get().doctors.map((d) => d.code)), specialty: input.specialty.trim(), room: clean(input.room) ?? '',
      departmentId: input.departmentIds[0], departmentIds: input.departmentIds, qualifications: input.qualifications.filter((q) => q.degree.trim()).map((q) => ({ ...q, degree: q.degree.trim(), institution: q.institution.trim() })),
      registrationNumber: clean(input.registrationNumber), experienceYears: input.experienceYears, phone: clean(input.phone), email: clean(input.email),
      consultationFee: input.consultationFee as number, followUpFee: input.followUpFee, followUpDays: input.followUpDays as number, signature: input.signature ?? null, userId: null,
      slotDurationMinutes: input.slotDurationMinutes as number, bufferMinutes: input.bufferMinutes as number, maxPatientsPerDay: input.maxPatientsPerDay, isActive: true,
      weekly: emptyWeek(), exceptions: [], createdAt: Date.now(), // no hours yet, so not bookable until availability is set
    };
    set({ doctors: sync([...get().doctors, doctor]) });
    mirrorToQueue(doctor);
    return ok(doctor);
  },

  update: (id, input, actor) => {
    const d = get().doctors.find((x) => x.id === id);
    if (!d) return fail('NOT_FOUND', 'Doctor not found.');
    if (!canManage(d, actor)) return fail('FORBIDDEN', 'You can only change your own profile.');
    const errs = validateDoctor(input);
    if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
    // the code is permanent: tokens and printed documents already carry it
    const next: BookableDoctor = {
      ...d, name: input.name.trim(), specialty: input.specialty.trim(), room: clean(input.room) ?? '', departmentId: input.departmentIds[0], departmentIds: input.departmentIds,
      qualifications: input.qualifications.filter((q) => q.degree.trim()).map((q) => ({ ...q, degree: q.degree.trim(), institution: q.institution.trim() })), registrationNumber: clean(input.registrationNumber),
      experienceYears: input.experienceYears, phone: clean(input.phone), email: clean(input.email), consultationFee: input.consultationFee as number, followUpFee: input.followUpFee,
      followUpDays: input.followUpDays as number, signature: input.signature ?? null,
    };
    set({ doctors: sync(get().doctors.map((x) => (x.id === id ? next : x))) });
    mirrorToQueue(next);
    return ok(next);
  },

  setActive: (id, active, actor) => {
    const d = get().doctors.find((x) => x.id === id);
    if (!d) return fail('NOT_FOUND', 'Doctor not found.');
    if (actor.role !== 'owner') return fail('FORBIDDEN', 'Only an owner can activate or deactivate a doctor.');
    if (active && !d.isActive && activeCount(get().doctors) >= PLAN.doctorLimit) return fail('PLAN_LIMIT', `The ${PLAN.name} plan allows ${PLAN.doctorLimit} active doctors.`);
    // soft: blocks future booking, keeps every appointment, consultation and invoice
    const next = { ...d, isActive: active, deactivatedAt: active ? undefined : Date.now() };
    set({ doctors: sync(get().doctors.map((x) => (x.id === id ? next : x))) });
    mirrorToQueue(next);
    return ok(next);
  },

  applySchedule: (id, patch, actor) => {
    const d = get().doctors.find((x) => x.id === id);
    if (!d) return fail('NOT_FOUND', 'Doctor not found.');
    if (!canManage(d, actor)) return fail('FORBIDDEN', 'You can only change your own availability.');
    const e: Record<string, string> = {};
    if (patch.slotDurationMinutes !== undefined && !(Number.isInteger(patch.slotDurationMinutes) && patch.slotDurationMinutes >= 5 && patch.slotDurationMinutes <= 120)) e.slotDurationMinutes = 'Slot length must be 5-120 minutes.';
    if (patch.bufferMinutes !== undefined && !(Number.isInteger(patch.bufferMinutes) && patch.bufferMinutes >= 0 && patch.bufferMinutes <= 30)) e.bufferMinutes = 'Buffer must be 0-30 minutes.';
    if (patch.maxPatientsPerDay != null && !(Number.isInteger(patch.maxPatientsPerDay) && patch.maxPatientsPerDay >= 1 && patch.maxPatientsPerDay <= 200)) e.maxPatientsPerDay = 'Daily cap must be 1-200, or empty.';
    for (const [day, sessions] of Object.entries(patch.weekly ?? {})) { const m = validateSessions(sessions); if (m) e[`weekly.${day}`] = m; if (sessions.length > MAX_SESSIONS_PER_DAY) e[`weekly.${day}`] = 'At most two sessions a day.'; }
    for (const x of patch.exceptions ?? []) { if (x.type === 'custom') { const m = validateSessions(x.sessions ?? []); if (m || !(x.sessions ?? []).length) e[`exception.${x.date}`] = m ?? 'Custom hours need at least one session.'; } }
    if (Object.keys(e).length) return fail('VALIDATION', Object.values(e)[0], e);
    const next: BookableDoctor = { ...d, ...(patch.weekly ? { weekly: patch.weekly } : {}), ...(patch.exceptions ? { exceptions: patch.exceptions } : {}),
      ...(patch.slotDurationMinutes !== undefined ? { slotDurationMinutes: patch.slotDurationMinutes } : {}), ...(patch.bufferMinutes !== undefined ? { bufferMinutes: patch.bufferMinutes } : {}),
      ...(patch.maxPatientsPerDay !== undefined ? { maxPatientsPerDay: patch.maxPatientsPerDay } : {}) };
    set({ doctors: sync(get().doctors.map((x) => (x.id === id ? next : x))) });
    mirrorToQueue(next);
    return ok(next);
  },
}));

/** Upcoming live appointments a doctor still has (used to warn before deactivating). */
export const upcomingFor = (doctorId: string) => useAppointmentsStore.getState().appointments.filter((a) => a.doctorId === doctorId && a.localDate >= todayStr() && ['scheduled', 'confirmed', 'checked_in'].includes(a.status));
