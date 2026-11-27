import { addDays, format } from 'date-fns';
import { create } from 'zustand';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { useQueueStore } from '@/features/queue/queue.store';
import { CLINIC } from '@/features/billing/money';
import { RX_LAYOUT } from '@/features/settings/prescription';
import { MEDICINES, VITAL_KEYS } from './reference';
import { completionErrors, itemBlank } from './validation';
import type {
  ConsultResult, Consultation, ConsultationContent, Diagnosis, FavouriteSet, Medicine, Prescription, PrescriptionItem, VitalKey,
} from './types';

/**
 * MOCK "server" for consultations and prescriptions. Actions mirror
 * POST /consultations, PATCH /consultations/:id (autosave), POST /:id/complete, POST /:id/amend.
 * Sample clinical content below is invented demo data, not medical guidance.
 */
const ACTOR = 'You';
const CLINIC_CODE = 'KHI001';
const rxNumber = (n: number) => `RX-${CLINIC_CODE}-${String(n).padStart(6, '0')}`;
const fail = (code: Extract<ConsultResult, { ok: false }>['code'], error: string, extra: { details?: string[]; current?: Consultation } = {}): ConsultResult<never> => ({ ok: false, code, error, ...extra });
const ok = <T,>(data: T): ConsultResult<T> => ({ ok: true, data });

let uid = 0;
export const newItemId = () => `it-${Date.now().toString(36)}-${++uid}`;
export const blankItem = (): PrescriptionItem => ({ id: newItemId(), medicineName: '', strength: '', form: '', dosage: '', frequency: '', duration: '', route: 'oral', timing: 'any', instructions: '', quantity: '' });
export const blankVitals = (): Record<VitalKey, string> => Object.fromEntries(VITAL_KEYS.map((k) => [k, ''])) as Record<VitalKey, string>;
export const blankContent = (): ConsultationContent => ({
  chiefComplaint: '', historyOfPresentIllness: '', symptoms: [], vitals: blankVitals(), examination: '', diagnoses: [], clinicalNotes: '', treatmentPlan: '',
  testsAdvised: [], followUp: { date: '', afterDays: '', instructions: '' }, items: [], generalInstructions: '',
});
export const pickContent = (c: ConsultationContent): ConsultationContent => ({
  chiefComplaint: c.chiefComplaint, historyOfPresentIllness: c.historyOfPresentIllness, symptoms: c.symptoms, vitals: c.vitals, examination: c.examination,
  diagnoses: c.diagnoses, clinicalNotes: c.clinicalNotes, treatmentPlan: c.treatmentPlan, testsAdvised: c.testsAdvised, followUp: c.followUp,
  items: c.items, generalInstructions: c.generalInstructions,
});

// ---------- seed ----------
const dx = (name: string, icd10Code: string, type: Diagnosis['type'] = 'primary'): Diagnosis => ({ name, icd10Code, type });
const rx = (medicineName: string, strength: string, form: string, dosage: string, frequency: string, duration: string, timing = 'any', route = 'oral'): PrescriptionItem =>
  ({ id: newItemId(), medicineName, strength, form, dosage, frequency, duration, route, timing, instructions: '', quantity: '' });
const vit = (v: Partial<Record<VitalKey, string>>) => ({ ...blankVitals(), ...v });

interface SeedDef { patient: string; doctorId: string; off: number; time: string; content: Partial<ConsultationContent> }
const seedDefs: SeedDef[] = [
  { patient: 'Zubair Hassan', doctorId: 'd1', off: 0, time: '09:00', content: { chiefComplaint: 'Follow-up: blood pressure', vitals: vit({ bloodPressureSystolic: '138', bloodPressureDiastolic: '88', pulse: '76', weight: '82', height: '172' }),
    diagnoses: [dx('Essential (primary) hypertension', 'I10')], treatmentPlan: 'Continue current medication. Home BP log.', items: [rx('Amlodipine', '5mg', 'tablet', '1 tablet', 'OD', 'continuous')], followUp: { date: format(addDays(new Date(), 30), 'yyyy-MM-dd'), afterDays: '30', instructions: 'Bring the BP log' } } },
  { patient: 'Maryam Noor', doctorId: 'd1', off: 0, time: '09:15', content: { chiefComplaint: 'Fever and sore throat', symptoms: ['fever', 'sore throat'], vitals: vit({ temperature: '38.4', pulse: '96', oxygenSaturation: '98' }),
    diagnoses: [dx('Acute pharyngitis, unspecified', 'J02.9')], items: [rx('Paracetamol', '500mg', 'tablet', '1 tablet', 'TDS', '3 days', 'after_food'), rx('Cetirizine', '10mg', 'tablet', '1 tablet', 'HS', '5 days')], generalInstructions: 'Plenty of fluids and rest.' } },
  { patient: 'Adeel Raza', doctorId: 'd1', off: 0, time: '09:30', content: { chiefComplaint: 'Back pain', symptoms: ['back pain'], diagnoses: [dx('Low back pain', 'M54.5')],
    items: [rx('Ibuprofen', '400mg', 'tablet', '1 tablet', 'BD', '5 days', 'after_food')], testsAdvised: [{ name: 'X-ray lumbar spine', category: 'Imaging', urgency: 'routine' }] } },
  { patient: 'Farhan Siddiqui', doctorId: 'd2', off: 0, time: '10:00', content: { chiefComplaint: 'Acne treatment review', diagnoses: [dx('Acne vulgaris', 'L70.0')], items: [rx('Adapalene', '0.1%', 'cream', 'Thin layer', 'HS', '8 weeks', 'any', 'topical')] } },
  { patient: 'Zainab (child)', doctorId: 'd3', off: 0, time: '09:00', content: { chiefComplaint: 'Scheduled vaccination', diagnoses: [dx('Encounter for immunization', 'Z23')] } },
  { patient: 'Hamza (child)', doctorId: 'd3', off: 0, time: '09:15', content: { chiefComplaint: 'Cold and cough', symptoms: ['cough', 'runny nose'], diagnoses: [dx('Acute nasopharyngitis (common cold)', 'J00')],
    items: [rx('Paracetamol', '120mg/5ml', 'syrup', '5 ml', 'TDS', '3 days'), rx('Saline nasal drops', '0.9%', 'drops', '2 drops each nostril', 'TDS', '5 days', 'any', 'nasal')] } },
  { patient: 'Farhan Siddiqui', doctorId: 'd1', off: -1, time: '09:00', content: { chiefComplaint: 'Cold', symptoms: ['runny nose', 'sneezing'], diagnoses: [dx('Acute upper respiratory infection', 'J06.9')],
    items: [rx('Paracetamol', '500mg', 'tablet', '1 tablet', 'TDS', '3 days', 'after_food')] } },
  { patient: 'Nida Anwar', doctorId: 'd1', off: -1, time: '09:15', content: { chiefComplaint: 'Routine check-up', diagnoses: [dx('General adult medical examination', 'Z00.00')], vitals: vit({ bloodPressureSystolic: '118', bloodPressureDiastolic: '76', pulse: '72', weight: '61', height: '160' }) } },
];

interface State {
  consultations: Consultation[]; prescriptions: Prescription[]; favourites: FavouriteSet[]; clinicMedicines: Medicine[]; rxSeq: number;
  startFromAppointment: (appointmentId: string) => ConsultResult;
  patch: (id: string, changes: Partial<ConsultationContent>, version: number) => ConsultResult;
  complete: (id: string) => ConsultResult<{ consultation: Consultation; prescription?: Prescription }>;
  completeAndCallNext: (id: string) => ConsultResult<{ completed: Consultation; next?: Consultation; calledTokenCode?: string }>;
  amend: (id: string, reason: string) => ConsultResult;
  finishAmend: (id: string) => ConsultResult;
  saveFavourite: (name: string, doctorId: string, items: PrescriptionItem[]) => FavouriteSet;
  markPrinted: (prescriptionId: string) => void;
}

function seed() {
  const appts = useAppointmentsStore.getState().appointments;
  const day = (o: number) => format(addDays(new Date(), o), 'yyyy-MM-dd');
  const out: { consultations: Consultation[]; prescriptions: Prescription[]; rxSeq: number } = { consultations: [], prescriptions: [], rxSeq: 0 };
  let n = 0;
  const make = (a: (typeof appts)[number], content: ConsultationContent, status: Consultation['status']) => {
    const id = `con-${++n}`;
    const c: Consultation = {
      ...content, id, appointmentId: a.id, patientId: a.patientId, doctorId: a.doctorId, tokenCode: a.tokenCode, status, startedAt: a.startedAt ?? a.scheduledAt ?? Date.now(),
      completedAt: status === 'completed' ? a.completedAt : undefined, updatedAt: a.completedAt ?? Date.now(), version: 1, amending: false, amendments: [],
    };
    if (status === 'completed' && content.items.length > 0) {
      const p: Prescription = {
        id: `rx-${out.rxSeq + 1}`, number: rxNumber(++out.rxSeq), consultationId: id, patientId: a.patientId, doctorId: a.doctorId, items: content.items,
        diagnosisSummary: content.diagnoses[0]?.name ?? '', generalInstructions: content.generalInstructions, followUpDate: content.followUp.date || undefined, issuedAt: c.completedAt ?? Date.now(), printCount: 0, version: 1,
      };
      c.prescriptionId = p.id; out.prescriptions.push(p);
    }
    out.consultations.push(c);
  };
  // oldest first so prescription numbers are gapless and chronological
  for (const d of [...seedDefs].sort((x, y) => x.off - y.off)) {
    const a = appts.find((x) => x.doctorId === d.doctorId && x.localDate === day(d.off) && x.time === d.time && x.status === 'completed');
    if (a) make(a, { ...blankContent(), ...d.content }, 'completed');
  }
  const live = appts.find((a) => a.status === 'in_consultation' && a.doctorId === 'd1' && a.localDate === day(0));
  if (live) make(live, { ...blankContent(), chiefComplaint: 'Persistent cough, 2 weeks', symptoms: ['cough'], vitals: vit({ temperature: '37.1', pulse: '82' }) }, 'draft');
  return out;
}

export const useConsultationsStore = create<State>((set, get) => {
  const s0 = seed();
  const find = (id: string) => get().consultations.find((c) => c.id === id);
  const replace = (c: Consultation) => set((s) => ({ consultations: s.consultations.map((x) => (x.id === c.id ? c : x)) }));

  const issueRx = (c: Consultation, at: number): Prescription => {
    const seq = get().rxSeq + 1;
    const p: Prescription = {
      id: `rx-${seq}`, number: rxNumber(seq), consultationId: c.id, patientId: c.patientId, doctorId: c.doctorId, items: c.items.filter((i) => !itemBlank(i)),
      diagnosisSummary: (c.diagnoses.find((d) => d.type === 'primary') ?? c.diagnoses[0])?.name ?? '', generalInstructions: c.generalInstructions,
      followUpDate: c.followUp.date || undefined, issuedAt: at, printCount: 0, version: 1,
      layout: { ...RX_LAYOUT, clinicName: CLINIC.name, clinicAddress: CLINIC.address, clinicPhone: CLINIC.phone },
    };
    set((s) => ({ prescriptions: [...s.prescriptions, p], rxSeq: seq }));
    return p;
  };
  // amended consultations regenerate their prescription so print and record never disagree
  const syncRx = (c: Consultation): Consultation => {
    const items = c.items.filter((i) => !itemBlank(i));
    if (c.prescriptionId) {
      set((s) => ({ prescriptions: s.prescriptions.map((p) => (p.id === c.prescriptionId ? { ...p, items, generalInstructions: c.generalInstructions, followUpDate: c.followUp.date || undefined, diagnosisSummary: (c.diagnoses.find((d) => d.type === 'primary') ?? c.diagnoses[0])?.name ?? p.diagnosisSummary, version: p.version + 1 } : p)) }));
      return c;
    }
    if (items.length > 0) return { ...c, prescriptionId: issueRx(c, Date.now()).id };
    return c;
  };

  return {
    ...s0, favourites: [
      { id: 'fav-1', name: 'URTI adult', doctorId: 'd1', items: [rx('Paracetamol', '500mg', 'tablet', '1 tablet', 'TDS', '3 days', 'after_food'), rx('Cetirizine', '10mg', 'tablet', '1 tablet', 'HS', '5 days')] },
      { id: 'fav-2', name: 'Gastritis', doctorId: 'd1', items: [rx('Omeprazole', '20mg', 'capsule', '1 capsule', 'OD', '14 days', 'before_food'), rx('Domperidone', '10mg', 'tablet', '1 tablet', 'TDS', '5 days', 'before_food')] },
    ], clinicMedicines: [],

    startFromAppointment: (appointmentId) => {
      const appts = useAppointmentsStore.getState();
      const a = appts.appointments.find((x) => x.id === appointmentId);
      if (!a) return fail('NOT_FOUND', 'Appointment not found.');
      const existing = get().consultations.find((c) => c.appointmentId === appointmentId); // one consultation per appointment
      if (existing) return ok(existing);
      if (a.status !== 'checked_in' && a.status !== 'in_consultation') return fail('NOT_CHECKED_IN', 'A consultation can only be started from a checked-in appointment.');
      if (a.status === 'checked_in') {
        const r = appts.startConsultation(a.id);
        if (!r.ok) return fail('DOCTOR_BUSY', r.error);
      }
      const c: Consultation = {
        ...blankContent(), id: `con-${get().consultations.length + 1}`, appointmentId: a.id, patientId: a.patientId, doctorId: a.doctorId, tokenCode: a.tokenCode,
        status: 'draft', startedAt: Date.now(), updatedAt: Date.now(), version: 1, amending: false, amendments: [],
      };
      set((s) => ({ consultations: [...s.consultations, c] }));
      return ok(c);
    },

    patch: (id, changes, version) => {
      const c = find(id);
      if (!c) return fail('NOT_FOUND', 'Consultation not found.');
      if (c.status !== 'draft' && !c.amending) return fail('IMMUTABLE', 'A completed consultation can only be changed by amendment.');
      if (version !== c.version) return fail('VERSION_CONFLICT', 'Another session changed this consultation.', { current: c });
      let next: Consultation = { ...c, ...changes, updatedAt: Date.now() };
      if (c.amending) next = syncRx(next);
      replace(next);
      return ok(next);
    },

    complete: (id) => {
      const c = find(id);
      if (!c) return fail('NOT_FOUND', 'Consultation not found.');
      if (c.status !== 'draft') return fail('IMMUTABLE', 'This consultation is already completed.');
      const errs = completionErrors(c);
      if (errs.length) return fail('VALIDATION', errs[0].message, { details: errs.map((e) => e.message) });
      const at = Date.now();
      let next: Consultation = { ...c, status: 'completed', completedAt: at, updatedAt: at };
      const prescription = c.items.some((i) => !itemBlank(i)) ? issueRx(c, at) : undefined;
      if (prescription) next.prescriptionId = prescription.id;
      replace(next);

      // the clinic catalogue learns free-text medicines, so they rank first next time
      const known = new Set([...MEDICINES, ...get().clinicMedicines].map((m) => m.name.toLowerCase()));
      const learned = c.items.filter((i) => !itemBlank(i) && !known.has(i.medicineName.trim().toLowerCase()));
      if (learned.length) set((s) => ({ clinicMedicines: [...s.clinicMedicines, ...learned.map((i, k) => ({ id: `clin-${s.clinicMedicines.length + k + 1}`, name: i.medicineName.trim(), strength: i.strength, form: i.form, frequency: 1 }))] }));

      // appointment moves to completed (queue first, so the board and the appointment agree)
      const appt = useAppointmentsStore.getState().appointments.find((a) => a.id === c.appointmentId);
      if (appt?.tokenId) {
        const q = useQueueStore.getState();
        if (q.tokens.find((t) => t.id === appt.tokenId)?.status === 'in_consultation') q.completeConsultation(appt.tokenId);
      }
      useAppointmentsStore.setState((s) => ({ appointments: s.appointments.map((a) => (a.id === c.appointmentId && a.status !== 'completed' ? { ...a, status: 'completed' as const, startedAt: a.startedAt ?? c.startedAt, completedAt: at } : a)) }));
      next = find(id) as Consultation;
      return ok({ consultation: next, prescription });
    },

    completeAndCallNext: (id) => {
      const r = get().complete(id);
      if (!r.ok) return r;
      const called = useQueueStore.getState().callNext(r.data.consultation.doctorId);
      if (!called.ok || !called.token) return ok({ completed: r.data.consultation });
      const appt = useAppointmentsStore.getState().appointments.find((a) => a.tokenId === called.token?.id);
      const next = appt ? get().startFromAppointment(appt.id) : null;
      return ok({ completed: r.data.consultation, next: next && next.ok ? next.data : undefined, calledTokenCode: called.token.code });
    },

    amend: (id, reason) => {
      const c = find(id);
      if (!c) return fail('NOT_FOUND', 'Consultation not found.');
      if (c.status === 'draft') return fail('IMMUTABLE', 'Drafts can simply be edited.');
      if (reason.trim().length < 10) return fail('REASON_REQUIRED', 'Give a reason of at least 10 characters.');
      // the original stays readable: the whole previous document is snapshotted, never overwritten
      const snapshot = { ...pickContent(c), version: c.version };
      const next: Consultation = { ...c, status: 'amended', amending: true, version: c.version + 1, updatedAt: Date.now(), amendments: [...c.amendments, { reason: reason.trim(), by: ACTOR, at: Date.now(), snapshot }] };
      replace(next);
      return ok(next);
    },

    finishAmend: (id) => {
      const c = find(id);
      if (!c) return fail('NOT_FOUND', 'Consultation not found.');
      const next = { ...c, amending: false };
      replace(next);
      return ok(next);
    },

    saveFavourite: (name, doctorId, items) => {
      const fav: FavouriteSet = { id: `fav-${get().favourites.length + 1}`, name: name.trim(), doctorId, items: items.filter((i) => !itemBlank(i)).map((i) => ({ ...i, id: newItemId() })) };
      set((s) => ({ favourites: [...s.favourites, fav] }));
      return fav;
    },

    markPrinted: (pid) => set((s) => ({ prescriptions: s.prescriptions.map((p) => (p.id === pid ? { ...p, printCount: p.printCount + 1 } : p)) })),
  };
});
