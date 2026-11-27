import { differenceInYears } from 'date-fns';
import { create } from 'zustand';
import { mulberry32, pick } from '@/lib/prng';
import { formatMoney } from '@/lib/format';
import { normalizeName } from './duplicates';
import type { Allergy, Patient, PatientGender, PatientInput, PatientResult } from './types';

export type { Patient } from './types';

/**
 * MOCK patient directory ("server"). Actions mirror POST/PATCH/DELETE /patients.
 * The MRN counter only ever goes up, so a soft-deleted patient's number is never reused.
 */
const CLINIC_CODE = 'KHI001';
const mrnOf = (n: number) => `HS-${CLINIC_CODE}-${String(n).padStart(5, '0')}`;
const ACTOR = 'You';

export const ageFromDob = (dob: string) => {
  const [y, m, d] = dob.split('-').map(Number);
  return Math.max(0, differenceInYears(new Date(), new Date(y, m - 1, d)));
};

const year = new Date().getFullYear();
const raw: [string, number, PatientGender, string][] = [
  ['Zubair Hassan', 52, 'male', 'Karachi'], ['Maryam Noor', 29, 'female', 'Karachi'], ['Adeel Raza', 37, 'male', 'Hyderabad'],
  ['Ayesha Khan', 34, 'female', 'Karachi'], ['Bilal Ahmed', 41, 'male', 'Karachi'], ['Hina Raza', 26, 'female', 'Sakrand'],
  ['Usman Ali', 63, 'male', 'Hyderabad'], ['Tariq Mehmood', 47, 'male', 'Karachi'], ['Saba Iqbal', 31, 'female', 'Karachi'],
  ['Noman Sheikh', 22, 'male', 'Nawabshah'], ['Kashif Mirza', 39, 'male', 'Karachi'], ['Nida Anwar', 33, 'female', 'Hyderabad'],
  ['Farhan Siddiqui', 28, 'male', 'Karachi'], ['Rabia Shaikh', 24, 'female', 'Sakrand'], ['Sara Malik', 36, 'female', 'Karachi'],
  ['Hamid Ali', 45, 'male', 'Karachi'], ['Zainab (child)', 4, 'female', 'Karachi'], ['Hamza (child)', 7, 'male', 'Hyderabad'],
  ['Areeba (child)', 2, 'female', 'Karachi'], ['Daniyal (child)', 9, 'male', 'Karachi'], ['Mahnoor (child)', 5, 'female', 'Sakrand'],
  ['Ibrahim (child)', 6, 'male', 'Karachi'], ['Shahid Latif', 44, 'male', 'Nawabshah'], ['Iqra Fatima', 27, 'female', 'Karachi'],
  ['Waqar Ahmed', 50, 'male', 'Hyderabad'],
];
const at = (substance: string, reaction: string, severity: Allergy['severity']): Allergy => ({ substance, reaction, severity, notedAt: Date.now() - 40 * 86_400_000, notedBy: 'Dr. Imran Qureshi' });
const seedAllergies: Record<string, Allergy[]> = {
  'Ayesha Khan': [at('Sulfa drugs', 'Skin rash', 'moderate'), at('Dust', 'Sneezing', 'mild')],
  'Bilal Ahmed': [at('Aspirin', 'Stomach irritation', 'moderate')],
  'Rabia Shaikh': [at('Penicillin', 'Hives', 'severe')],
  'Mahnoor (child)': [at('Amoxicillin', 'Rash', 'severe')],
};
const groups = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'unknown'] as const;

const seed: Patient[] = raw.map(([name, age, gender, city], i) => {
  const exact = i % 2 === 0;
  const dob = `${year - age}-01-0${exact ? 2 : 1}`;
  const first = name.split(' ')[0].toLowerCase();
  return {
    id: `p${i + 1}`, mrn: mrnOf(i + 1), name, nameNormalized: normalizeName(name), gender,
    dateOfBirth: dob, dobIsApproximate: !exact, age: ageFromDob(dob),
    bloodGroup: groups[i % groups.length], maritalStatus: age >= 25 ? 'married' : age >= 18 ? 'single' : 'undisclosed',
    phone: `+92300${1234501 + i}`, email: i % 3 === 0 && age >= 18 ? `${first}@example.com` : undefined,
    address: { line1: `House ${10 + i}, Block ${(i % 5) + 1}`, city }, emergencyContact: {},
    allergies: seedAllergies[name] ?? [],
    conditions: name === 'Usman Ali' ? [{ name: 'Type 2 diabetes mellitus', icd10Code: 'E11', since: '2016-05-01', status: 'active' }]
      : name === 'Zubair Hassan' ? [{ name: 'Hypertension', icd10Code: 'I10', since: '2019-01-01', status: 'active' }]
      : name === 'Maryam Noor' ? [{ name: 'Asthma', icd10Code: 'J45', since: '2012-01-01', status: 'in_remission' }] : [],
    isDeleted: false, noShowCount: name === 'Kashif Mirza' ? 1 : 0,
    outstandingBalance: name === 'Hamid Ali' ? 250_000 : name === 'Kashif Mirza' ? 120_000 : 0,
    createdAt: Date.now() - (60 - i * 2) * 86_400_000, updatedAt: Date.now() - (60 - i * 2) * 86_400_000,
  };
});

// extra demo patients (deterministic) so reports and lists have a realistic volume
const MALE = ['Ali', 'Hassan', 'Usman', 'Imran', 'Faisal', 'Kamran', 'Bilal', 'Tariq', 'Asad', 'Danish', 'Junaid', 'Omar', 'Salman', 'Zeeshan', 'Naveed'];
const FEMALE = ['Ayesha', 'Fatima', 'Sana', 'Hira', 'Mehwish', 'Amna', 'Sidra', 'Rabia', 'Nimra', 'Zara', 'Kinza', 'Maha', 'Laiba', 'Anum', 'Iqra'];
const LAST = ['Khan', 'Ahmed', 'Siddiqui', 'Qureshi', 'Shaikh', 'Memon', 'Mirza', 'Ansari', 'Chaudhry', 'Baloch', 'Rajput', 'Soomro', 'Abro', 'Jatoi', 'Lashari'];
const CITIES = ['Karachi', 'Hyderabad', 'Sakrand', 'Nawabshah'];
(() => {
  const rand = mulberry32(7);
  const taken = new Set(seed.map((p) => p.name));
  let n = seed.length;
  while (seed.length < 145) {
    const gender: PatientGender = rand() < 0.5 ? 'male' : 'female';
    const name = `${pick(rand, gender === 'male' ? MALE : FEMALE)} ${pick(rand, LAST)}`;
    if (taken.has(name)) continue;
    taken.add(name);
    n += 1;
    const age = 1 + Math.floor(rand() * 78);
    const dob = `${year - age}-01-01`;
    const created = Date.now() - Math.floor(rand() * 90) * 86_400_000;
    seed.push({
      id: `p${n}`, mrn: mrnOf(n), name, nameNormalized: normalizeName(name), gender, dateOfBirth: dob, dobIsApproximate: true, age: ageFromDob(dob),
      bloodGroup: pick(rand, groups), maritalStatus: age >= 25 ? 'married' : 'undisclosed', phone: `+92301${String(1000000 + Math.floor(rand() * 8999999))}`,
      address: { city: pick(rand, CITIES) }, emergencyContact: {}, allergies: [], conditions: [], isDeleted: false, noShowCount: 0, outstandingBalance: 0, createdAt: created, updatedAt: created,
    });
  }
})();

function build(input: PatientInput, base?: Patient): Omit<Patient, 'id' | 'mrn' | 'createdAt' | 'noShowCount' | 'outstandingBalance' | 'isDeleted' | 'deletedAt'> {
  // an entered age becomes an approximate DOB of 1 January of the implied year (blueprint 19.3.1)
  const dob = input.dateOfBirth ?? `${year - (input.age ?? 0)}-01-01`;
  const approx = input.dateOfBirth ? false : true;
  const clean = (s?: string) => s?.trim() || undefined;
  return {
    name: input.name.trim(), nameNormalized: normalizeName(input.name), gender: input.gender,
    dateOfBirth: dob, dobIsApproximate: approx, age: ageFromDob(dob),
    bloodGroup: input.bloodGroup ?? base?.bloodGroup ?? 'unknown', maritalStatus: input.maritalStatus ?? base?.maritalStatus ?? 'undisclosed',
    nationalId: clean(input.nationalId), occupation: clean(input.occupation), phone: input.phone.replace(/\s/g, ''),
    phoneAlt: clean(input.phoneAlt), email: clean(input.email),
    address: { line1: clean(input.address?.line1), line2: clean(input.address?.line2), city: clean(input.address?.city), state: clean(input.address?.state), postalCode: clean(input.address?.postalCode) },
    emergencyContact: { name: clean(input.emergencyContact?.name), relation: clean(input.emergencyContact?.relation), phone: clean(input.emergencyContact?.phone) },
    allergies: (input.allergies ?? []).filter((a) => a.substance.trim()).map((a) => {
      const prev = base?.allergies.find((x) => x.substance.toLowerCase() === a.substance.trim().toLowerCase());
      return { substance: a.substance.trim(), reaction: clean(a.reaction), severity: a.severity, notedAt: prev?.notedAt ?? Date.now(), notedBy: prev?.notedBy ?? ACTOR };
    }),
    conditions: input.conditions ?? [], notes: clean(input.notes), updatedAt: Date.now(),
  };
}

interface PatientsState {
  patients: Patient[];
  seq: number; // clinic.counters.patientSeq - only ever increases
  create: (input: PatientInput) => Patient;
  update: (id: string, input: PatientInput) => PatientResult;
  softDelete: (id: string) => PatientResult;
  /** Quick register used by the appointment screens. */
  addPatient: (p: { name: string; phone: string; gender: PatientGender; age: number }) => Patient;
  addNoShow: (id: string, delta: number) => void;
}

export const usePatientsStore = create<PatientsState>((set, get) => ({
  patients: seed,
  seq: seed.length,

  create: (input) => {
    const seq = get().seq + 1;
    const patient: Patient = { ...build(input), id: `p${seq}`, mrn: mrnOf(seq), isDeleted: false, noShowCount: 0, outstandingBalance: 0, createdAt: Date.now() };
    set((s) => ({ patients: [...s.patients, patient], seq }));
    return patient;
  },

  update: (id, input) => {
    const p = get().patients.find((x) => x.id === id);
    if (!p || p.isDeleted) return { ok: false, code: 'NOT_FOUND', error: 'Patient not found.' };
    const next: Patient = { ...p, ...build(input, p) }; // MRN, id and system counters stay untouched
    set((s) => ({ patients: s.patients.map((x) => (x.id === id ? next : x)) }));
    return { ok: true, data: next };
  },

  softDelete: (id) => {
    const p = get().patients.find((x) => x.id === id);
    if (!p || p.isDeleted) return { ok: false, code: 'NOT_FOUND', error: 'Patient not found.' };
    if (p.outstandingBalance > 0) return { ok: false, code: 'HAS_BALANCE', error: `${p.name} has an unpaid balance of ${formatMoney(p.outstandingBalance)}. Settle the outstanding invoices before deleting.` };
    // nothing is removed: history stays reportable, only the flag changes
    const next = { ...p, isDeleted: true, deletedAt: Date.now() };
    set((s) => ({ patients: s.patients.map((x) => (x.id === id ? next : x)) }));
    return { ok: true, data: next };
  },

  addPatient: (p) => get().create({ name: p.name, phone: p.phone, gender: p.gender, age: p.age }),

  addNoShow: (id, delta) =>
    set((s) => ({ patients: s.patients.map((p) => (p.id === id ? { ...p, noShowCount: Math.max(0, p.noShowCount + delta) } : p)) })),
}));
