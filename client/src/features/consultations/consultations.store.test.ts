import { describe, expect, it } from 'vitest';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { useQueueStore } from '@/features/queue/queue.store';
import { dateKey } from '@/features/appointments/utils';
import { useConsultationsStore, blankItem } from './consultations.store';
import { MEDICINES, searchMedicines, searchIcd } from './reference';
import { completionErrors, computeBmi, isValidVitalInput, vitalWarnings } from './validation';
import type { Consultation } from './types';

const cs = () => useConsultationsStore.getState();
const today = dateKey(new Date());
const apptOf = (name: string) => useAppointmentsStore.getState().appointments.find((a) => a.localDate === today && a.tokenCode === name);
const draftOf = (apptId: string) => cs().consultations.find((c) => c.appointmentId === apptId) as Consultation;
const fill = (c: Consultation) => cs().patch(c.id, {
  chiefComplaint: 'Headache and dizziness', diagnoses: [{ name: 'Headache', icd10Code: 'R51', type: 'primary' }],
  items: [{ ...blankItem(), medicineName: 'Paracetamol', dosage: '1 tablet', frequency: 'TDS', duration: '3 days' }],
}, c.version);

describe('consultation rules (blueprint 23)', () => {
  it('a live draft exists for the patient already in consultation', () => {
    const live = apptOf('GP-04');
    expect(draftOf(live?.id ?? '').status).toBe('draft');
  });

  it('can only start from a checked-in appointment, and only one consultation per appointment', () => {
    const scheduled = useAppointmentsStore.getState().appointments.find((a) => a.status === 'scheduled' && a.localDate === today);
    const r = cs().startFromAppointment(scheduled?.id ?? '');
    expect(!r.ok && r.code).toBe('NOT_CHECKED_IN');
    const live = apptOf('GP-04');
    const again = cs().startFromAppointment(live?.id ?? '');
    expect(again.ok && again.data.id).toBe(draftOf(live?.id ?? '').id);
    expect(cs().consultations.filter((c) => c.appointmentId === live?.id)).toHaveLength(1);
  });

  it('completion needs a complaint and a diagnosis; vitals never block it', () => {
    const c = draftOf(apptOf('GP-04')?.id ?? '');
    const r = cs().complete(c.id);
    expect(!r.ok && r.code).toBe('VALIDATION');
    expect(completionErrors({ ...c, chiefComplaint: '' }).map((e) => e.field)).toEqual(['chiefComplaint', 'diagnoses']);
    const withVitals = cs().patch(c.id, { vitals: { ...c.vitals, bloodPressureSystolic: '280' } }, c.version);
    expect(withVitals.ok).toBe(true); // stored exactly as entered
  });

  it('every prescribed medicine needs name, dosage, frequency and duration', () => {
    const c = draftOf(apptOf('GP-04')?.id ?? '');
    cs().patch(c.id, { chiefComplaint: 'Cough', diagnoses: [{ name: 'Cough', icd10Code: 'R05', type: 'primary' }], items: [{ ...blankItem(), medicineName: 'Cetirizine' }] }, c.version);
    const r = cs().complete(c.id);
    expect(!r.ok && r.details?.[0]).toMatch(/Medicine 1/);
  });

  it('completing moves the appointment and queue token to completed and issues a gapless RX number', () => {
    const before = cs().rxSeq;
    const live = apptOf('GP-04');
    const c = draftOf(live?.id ?? '');
    fill(draftOf(live?.id ?? ''));
    const r = cs().complete(c.id);
    expect(r.ok).toBe(true);
    expect(useAppointmentsStore.getState().appointments.find((a) => a.id === live?.id)?.status).toBe('completed');
    expect(useQueueStore.getState().tokens.find((t) => t.id === live?.tokenId)?.status).toBe('completed');
    if (r.ok) expect(r.data.prescription?.number).toBe(`RX-KHI001-${String(before + 1).padStart(6, '0')}`);
    expect(cs().rxSeq).toBe(before + 1);
  });

  it('a completed consultation is immutable except by amendment, which needs a reason and keeps the original', () => {
    const c = draftOf(apptOf('GP-04')?.id ?? '');
    const edit = cs().patch(c.id, { clinicalNotes: 'x' }, c.version);
    expect(!edit.ok && edit.code).toBe('IMMUTABLE');
    const short = cs().amend(c.id, 'too short');
    expect(!short.ok && short.code).toBe('REASON_REQUIRED');
    const a = cs().amend(c.id, 'Corrected the dosage frequency');
    expect(a.ok && a.data.version).toBe(c.version + 1);
    expect(a.ok && a.data.amendments[0].snapshot.chiefComplaint).toBe('Headache and dizziness');
    const stale = cs().patch(c.id, { clinicalNotes: 'late' }, c.version);
    expect(!stale.ok && stale.code).toBe('VERSION_CONFLICT'); // never silently overwrites
    const rxVersion = cs().prescriptions.find((p) => p.id === c.prescriptionId)?.version ?? 0;
    const fresh = cs().patch(c.id, { items: [{ ...blankItem(), medicineName: 'Ibuprofen', dosage: '1 tablet', frequency: 'BD', duration: '2 days' }] }, c.version + 1);
    expect(fresh.ok).toBe(true);
    expect(cs().prescriptions.find((p) => p.id === c.prescriptionId)?.items[0].medicineName).toBe('Ibuprofen');
    expect(cs().prescriptions.find((p) => p.id === c.prescriptionId)?.version).toBe(rxVersion + 1);
    cs().finishAmend(c.id);
    expect(cs().patch(c.id, { clinicalNotes: 'y' }, c.version + 1).ok).toBe(false);
  });

  it('complete & call next advances to the next checked-in patient in one action', () => {
    const bilal = apptOf('GP-05');
    const first = cs().startFromAppointment(bilal?.id ?? '');
    expect(first.ok).toBe(true); // the doctor is free again, so a waiting token can start
    if (!first.ok) return;
    fill(first.data);
    const r = cs().completeAndCallNext(first.data.id);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.completed.status).toBe('completed');
      expect(r.data.calledTokenCode).toBeDefined();
      expect(r.data.next?.status).toBe('draft');
    }
  });
});

describe('vitals, medicine search and ICD assist', () => {
  const v = { bloodPressureSystolic: '230', bloodPressureDiastolic: '', pulse: '25', temperature: '', respiratoryRate: '', oxygenSaturation: '', weight: '70', height: '175' };
  it('warns on out-of-range values, rejects negatives and letters, computes BMI', () => {
    expect(vitalWarnings(v).map((w) => w.key)).toEqual(['pulse']); // 230 mmHg is inside 60-260
    expect(vitalWarnings({ ...v, bloodPressureSystolic: '300' }).map((w) => w.key)).toContain('bloodPressureSystolic');
    expect(isValidVitalInput('-5')).toBe(false);
    expect(isValidVitalInput('12a')).toBe(false);
    expect(isValidVitalInput('36.6')).toBe(true);
    expect(computeBmi(v)).toBe(22.9);
    expect(computeBmi({ ...v, height: '' })).toBeNull();
  });

  it('medicine search: 2+ chars, max 10, ranked by this doctor, then clinic, then global frequency', () => {
    const ctx = { clinic: [], doctorUsage: {}, clinicUsage: {} };
    expect(searchMedicines('p', ctx)).toEqual([]);
    expect(searchMedicines('a', ctx)).toEqual([]);
    expect(searchMedicines('ol', ctx).length).toBeLessThanOrEqual(10);
    const base = searchMedicines('amox', ctx).map((m) => m.name);
    expect(base[0]).toBe('Amoxicillin');
    const withUsage = searchMedicines('ibu', { clinic: [], doctorUsage: { ibuprofen: 5 }, clinicUsage: {} });
    expect(withUsage[0].name).toBe('Ibuprofen');
    expect(MEDICINES.length).toBeGreaterThan(30);
  });

  it('ICD-10 assist matches by name or code prefix', () => {
    expect(searchIcd('hyperten').some((d) => d.code === 'I10')).toBe(true);
    expect(searchIcd('J02').some((d) => d.code === 'J02.9')).toBe(true);
    expect(searchIcd('x')).toEqual([]);
  });
});
