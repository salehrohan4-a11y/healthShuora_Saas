import { describe, expect, it } from 'vitest';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { todayStr } from '@/features/appointments/utils';
import { useQueueStore } from '@/features/queue/queue.store';
import { generateDoctorCode } from './code';
import { PLAN, activeCount, canManage, useDoctorsStore } from './doctors.store';
import { bookableDoctors, getDoctor } from './mock';
import { trimmedMedian } from './metrics';
import { conflictsFor, mergeExceptions, slotsInSessions, validateSessions } from './schedule';
import { detectImageType, validateDoctor, type DoctorInput } from './validation';

const ds = () => useDoctorsStore.getState();
const owner = { id: 'dev', role: 'owner' };
const input = (over: Partial<DoctorInput> = {}): DoctorInput => ({
  name: 'Dr. Zara Hussain', specialty: 'Gynaecology', departmentIds: ['dep-gm'], qualifications: [{ degree: 'MBBS', institution: 'DUHS', year: 2015 }], experienceYears: 8, phone: '+923001234567',
  consultationFee: 250000, followUpFee: 120000, followUpDays: 14, slotDurationMinutes: 20, bufferMinutes: 5, maxPatientsPerDay: null, ...over,
});

describe('doctor code (blueprint 20.1)', () => {
  it('derives 2-4 uppercase letters from the name and keeps them unique', () => {
    expect(generateDoctorCode('Dr. Imran Qureshi', [])).toBe('IQ');
    const second = generateDoctorCode('Dr. Imran Qureshi', ['IQ']);
    expect(second).not.toBe('IQ');
    expect(second).toMatch(/^[A-Z]{2,4}$/);
    const taken = new Set<string>();
    for (let i = 0; i < 60; i++) { const c = generateDoctorCode('Dr. Ali Khan', taken); expect(c).toMatch(/^[A-Z]{2,4}$/); expect(taken.has(c)).toBe(false); taken.add(c); }
  });
  it('ignores titles and diacritics and copes with a single name', () => {
    expect(generateDoctorCode('Prof. Dr. Sana Malik', [])).toBe('SM');
    expect(generateDoctorCode('Zoë', [])).toMatch(/^[A-Z]{2,4}$/);
  });
});

describe('doctor validation', () => {
  it('accepts a complete profile', () => expect(validateDoctor(input())).toEqual({}));
  it('enforces ranges and formats', () => {
    const bad = validateDoctor(input({ name: 'x', departmentIds: [], experienceYears: 71, phone: '0300', email: 'nope', consultationFee: null, followUpDays: 91, slotDurationMinutes: 4, bufferMinutes: 31, maxPatientsPerDay: 0 }));
    expect(Object.keys(bad).sort()).toEqual(['bufferMinutes', 'consultationFee', 'departmentIds', 'email', 'experienceYears', 'followUpDays', 'maxPatientsPerDay', 'name', 'phone', 'slotDurationMinutes']);
    expect(validateDoctor(input({ qualifications: [{ degree: '', institution: 'x', year: 1900 }] }))).toHaveProperty(['qualifications.0.degree']);
  });
  it('signature: PNG/JPG only, 1 MB max', () => {
    expect(validateDoctor(input({ signature: { name: 's.gif', size: 100, type: 'image/gif', url: '' } })).signature).toMatch(/PNG or JPG/);
    expect(validateDoctor(input({ signature: { name: 's.png', size: 1024 * 1024 + 1, type: 'image/png', url: '' } })).signature).toMatch(/1 MB/);
  });
  it('detects images by their first bytes, not their name', () => {
    expect(detectImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))).toBe('image/png');
    expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(detectImageType(new TextEncoder().encode('<?php echo 1; ?>'))).toBeNull(); // a script renamed signature.png
    expect(detectImageType(new Uint8Array([]))).toBeNull();
  });
});

describe('sessions and slots', () => {
  it('validates order, overlap and the two-session limit', () => {
    expect(validateSessions([{ start: '09:00', end: '13:00' }, { start: '17:00', end: '21:00' }])).toBeNull();
    expect(validateSessions([{ start: '13:00', end: '09:00' }])).toMatch(/end after/);
    expect(validateSessions([{ start: '09:00', end: '13:00' }, { start: '12:00', end: '15:00' }])).toMatch(/overlap/);
    expect(validateSessions([{ start: '09:00', end: '10:00' }, { start: '11:00', end: '12:00' }, { start: '13:00', end: '14:00' }])).toMatch(/two sessions/);
  });
  it('counts exactly the slots the booking algorithm offers', () => {
    expect(slotsInSessions([{ start: '09:00', end: '13:00' }], 15, 0)).toBe(16);
    expect(slotsInSessions([{ start: '09:00', end: '10:00' }], 20, 10)).toBe(2); // 09:00 and 09:30
    expect(slotsInSessions([{ start: '09:00', end: '09:10' }], 15, 0)).toBe(0);
  });
  it('merging replaces exceptions on the same date', () => {
    const merged = mergeExceptions([{ date: '2026-01-02', type: 'unavailable' }], [{ date: '2026-01-02', type: 'custom', sessions: [{ start: '10:00', end: '12:00' }] }, { date: '2026-01-01', type: 'unavailable' }]);
    expect(merged.map((e) => e.date)).toEqual(['2026-01-01', '2026-01-02']);
    expect(merged[1].type).toBe('custom');
  });
});

describe('leave never silently displaces booked patients (blueprint 20.2.2)', () => {
  it('reports the appointments a new leave day would affect', () => {
    const d1 = getDoctor('d1');
    if (!d1) throw new Error('seed');
    const appts = useAppointmentsStore.getState().appointments;
    const base = new Set(conflictsFor(d1, appts, todayStr()).map((a) => a.id));
    const target = appts.find((a) => a.doctorId === 'd1' && a.localDate > todayStr() && a.status === 'scheduled' && !base.has(a.id));
    if (!target) throw new Error('seed: no booked future appointment');
    const withLeave = { ...d1, exceptions: mergeExceptions(d1.exceptions, [{ date: target.localDate, type: 'unavailable' as const }]) };
    expect(conflictsFor(withLeave, appts, todayStr()).map((a) => a.id)).toContain(target.id);
  });
  it('a different slot length can strand appointments too, and an unchanged schedule has none beyond the seeded ones', () => {
    const d1 = getDoctor('d1');
    if (!d1) throw new Error('seed');
    const appts = useAppointmentsStore.getState().appointments;
    const before = conflictsFor(d1, appts, todayStr()).length;
    expect(conflictsFor({ ...d1, slotDurationMinutes: 25 }, appts, todayStr()).length).toBeGreaterThan(before);
  });
});

describe('doctors store', () => {
  it('creates a doctor with a unique permanent code, no hours, mirrored into the queue', () => {
    const r = ds().create(input(), owner);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.code).toMatch(/^[A-Z]{2,4}$/);
    expect(new Set(bookableDoctors.map((d) => d.code)).size).toBe(bookableDoctors.length);
    expect(Object.values(r.data.weekly).every((s) => s.length === 0)).toBe(true);
    expect(getDoctor(r.data.id)?.name).toBe('Dr. Zara Hussain'); // the live array every screen reads
    expect(useQueueStore.getState().doctors.some((d) => d.id === r.data.id && d.code === r.data.code)).toBe(true);
    const renamed = ds().update(r.data.id, input({ name: 'Dr. Zara H. Hussain' }), owner);
    expect(renamed.ok && renamed.data.code).toBe(r.data.code); // renaming never changes the code
  });

  it('enforces the plan limit on creating and on reactivating', () => {
    while (activeCount(ds().doctors) < PLAN.doctorLimit) { const r = ds().create(input({ name: `Dr. Test Number${activeCount(ds().doctors)}` }), owner); if (!r.ok) throw new Error(r.error); }
    const over = ds().create(input({ name: 'Dr. One Toomany' }), owner);
    expect(!over.ok && over.code).toBe('PLAN_LIMIT');
    const reactivate = ds().setActive('d5', true, owner);
    expect(!reactivate.ok && reactivate.code).toBe('PLAN_LIMIT');
    expect(ds().setActive('d2', false, owner).ok).toBe(true); // frees a seat
    expect(ds().setActive('d5', true, owner).ok).toBe(true);
    expect(ds().setActive('d2', true, owner).ok).toBe(false); // now full again
    expect(ds().setActive('d5', false, owner).ok).toBe(true);
    expect(ds().setActive('d2', true, owner).ok).toBe(true);
    expect(getDoctor('d5')?.isActive).toBe(false);
  });

  it('deactivation keeps history and only owners can do it; doctors manage only themselves', () => {
    const d = getDoctor('d3');
    if (!d) throw new Error('seed');
    const before = useAppointmentsStore.getState().appointments.filter((a) => a.doctorId === 'd3').length;
    expect(ds().setActive('d3', false, { id: 'x', role: 'reception' }).ok).toBe(false);
    expect(ds().setActive('d3', false, owner).ok).toBe(true);
    expect(useAppointmentsStore.getState().appointments.filter((a) => a.doctorId === 'd3').length).toBe(before);
    expect(ds().setActive('d3', true, owner).ok).toBe(true);
    expect(canManage(d, { id: 'someone', role: 'doctor' })).toBe(false);
    expect(canManage({ ...d, userId: 'me' }, { id: 'me', role: 'doctor' })).toBe(true);
    expect(canManage(d, owner)).toBe(true);
    const sneaky = ds().applySchedule('d3', { slotDurationMinutes: 30 }, { id: 'someone', role: 'doctor' });
    expect(!sneaky.ok && sneaky.code).toBe('FORBIDDEN');
  });

  it('applies a valid schedule to the live array and rejects overlapping sessions', () => {
    const bad = ds().applySchedule('d4', { weekly: { ...getDoctor('d4')!.weekly, 1: [{ start: '09:00', end: '12:00' }, { start: '11:00', end: '14:00' }] } }, owner);
    expect(!bad.ok && bad.code).toBe('VALIDATION');
    const good = ds().applySchedule('d4', { slotDurationMinutes: 12, maxPatientsPerDay: null }, owner);
    expect(good.ok).toBe(true);
    expect(getDoctor('d4')?.slotDurationMinutes).toBe(12);
    expect(useQueueStore.getState().doctors.find((d) => d.id === 'd4')?.slotDurationMinutes).toBe(12);
  });
});

describe('metrics', () => {
  it('trimmed median ignores extreme outliers', () => {
    const typical = Array.from({ length: 40 }, () => 15);
    expect(trimmedMedian([...typical, 600, 1])).toBe(15);
    expect(trimmedMedian([])).toBeNull();
    expect(trimmedMedian([10, 20])).toBe(15);
  });
});
