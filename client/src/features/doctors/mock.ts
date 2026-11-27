import { addDays, format } from 'date-fns';

// Doctor and availability data (blueprint ch. 20). `bookableDoctors` is a LIVE array: the doctors store keeps it in sync,
// so every screen that reads it (booking, calendar, reports, queue) sees edits without importing the store.
export interface Session { start: string; end: string } // wall-clock "HH:mm" in the clinic timezone
export interface DoctorException { date: string; type: 'unavailable' | 'custom'; reason?: string; sessions?: Session[] }
export interface Qualification { degree: string; institution: string; year: number | null }
export interface DoctorSignature { name: string; size: number; type: string; url: string }

export interface BookableDoctor {
  id: string; name: string; code: string; specialty: string; room: string;
  departmentId: string; // primary department (first of departmentIds)
  departmentIds: string[];
  qualifications: Qualification[]; registrationNumber?: string; experienceYears: number | null;
  phone?: string; email?: string;
  consultationFee: number; followUpFee: number | null; followUpDays: number; // fees are integer minor units
  signature: DoctorSignature | null;
  userId: string | null; // a doctor may exist without a login (a visiting consultant)
  slotDurationMinutes: number; bufferMinutes: number; maxPatientsPerDay: number | null; isActive: boolean;
  weekly: Record<number, Session[]>; // 0 = Sunday ... 6 = Saturday
  exceptions: DoctorException[];
  createdAt: number; deactivatedAt?: number;
}

export interface Department { id: string; name: string; active: boolean; order: number; createdAt: number }
const seedDeps: [string, string, boolean][] = [['dep-gm', 'General Medicine', true], ['dep-derm', 'Dermatology', true], ['dep-ped', 'Pediatrics', true], ['dep-ent', 'ENT', true], ['dep-card', 'Cardiology', true]];
/** Every department, including deactivated ones (history keeps pointing at them). */
export const allDepartments: Department[] = seedDeps.map(([id, name, active], i) => ({ id, name, active, order: i, createdAt: Date.now() - 300 * 86_400_000 }));
/** LIVE list of ACTIVE departments, in display order: what every picker and filter offers. */
export const departments: { id: string; name: string }[] = allDepartments.filter((d) => d.active).map(({ id, name }) => ({ id, name }));
export function syncDepartments(next: Department[]) {
  allDepartments.splice(0, allDepartments.length, ...next);
  departments.splice(0, departments.length, ...[...next].filter((d) => d.active).sort((a, b) => a.order - b.order).map(({ id, name }) => ({ id, name })));
}

export const SPECIALIZATIONS = ['General Physician', 'Internal Medicine', 'Pediatrics', 'Dermatology', 'ENT', 'Cardiology', 'Gynaecology', 'Orthopaedics', 'Ophthalmology', 'Psychiatry', 'Neurology', 'Urology', 'Dentistry'];

const day = (offset: number) => format(addDays(new Date(), offset), 'yyyy-MM-dd');
export const emptyWeek = (): Record<number, Session[]> => ({ 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] });
const week = (days: number[], sessions: Session[]): Record<number, Session[]> =>
  Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, days.includes(d) ? sessions : []]));
const q = (degree: string, institution: string, year: number): Qualification => ({ degree, institution, year });
const base = { signature: null, userId: null, followUpDays: 14, createdAt: Date.now() - 200 * 86_400_000 };

export const bookableDoctors: BookableDoctor[] = [
  { ...base, id: 'd1', name: 'Dr. Imran Qureshi', code: 'GP', specialty: 'General Physician', departmentId: 'dep-gm', departmentIds: ['dep-gm'], room: 'Room 1',
    qualifications: [q('MBBS', 'Dow Medical College', 2008), q('FCPS (Medicine)', 'CPSP', 2014)], registrationNumber: 'PMDC-48213', experienceYears: 14, phone: '+923001110001', email: 'imran@clinic.example',
    consultationFee: 150000, followUpFee: 80000, slotDurationMinutes: 15, bufferMinutes: 0, maxPatientsPerDay: null, isActive: true,
    weekly: week([1, 2, 3, 4, 5, 6], [{ start: '09:00', end: '13:00' }, { start: '17:00', end: '21:00' }]), exceptions: [] },
  { ...base, id: 'd2', name: 'Dr. Sana Malik', code: 'DERM', specialty: 'Dermatology', departmentId: 'dep-derm', departmentIds: ['dep-derm'], room: 'Room 2',
    qualifications: [q('MBBS', 'Liaquat University', 2011), q('FCPS (Dermatology)', 'CPSP', 2017)], registrationNumber: 'PMDC-61577', experienceYears: 11, phone: '+923001110002', email: 'sana@clinic.example',
    consultationFee: 200000, followUpFee: 100000, slotDurationMinutes: 20, bufferMinutes: 0, maxPatientsPerDay: null, isActive: true,
    weekly: { ...week([1, 2, 3, 4, 5], [{ start: '10:00', end: '14:00' }]), 6: [{ start: '10:00', end: '13:00' }] },
    exceptions: [
      { date: day(3), type: 'unavailable', reason: 'Conference' },
      { date: day(5), type: 'custom', sessions: [{ start: '10:00', end: '12:00' }] },
    ] },
  { ...base, id: 'd3', name: 'Dr. Farah Siddiqui', code: 'PED', specialty: 'Pediatrics', departmentId: 'dep-ped', departmentIds: ['dep-ped'], room: 'Room 3',
    qualifications: [q('MBBS', 'Aga Khan University', 2013), q('DCH', 'CPSP', 2016)], registrationNumber: 'PMDC-70342', experienceYears: 9, phone: '+923001110003',
    consultationFee: 150000, followUpFee: 80000, slotDurationMinutes: 15, bufferMinutes: 0, maxPatientsPerDay: null, isActive: true,
    weekly: week([1, 2, 3, 4, 5, 6], [{ start: '09:00', end: '13:00' }, { start: '16:00', end: '19:00' }]), exceptions: [] },
  { ...base, id: 'd4', name: 'Dr. Kamran Ali', code: 'ENT', specialty: 'ENT', departmentId: 'dep-ent', departmentIds: ['dep-ent'], room: 'Room 4',
    qualifications: [q('MBBS', 'Jinnah Sindh Medical University', 2006), q('FCPS (ENT)', 'CPSP', 2013)], registrationNumber: 'PMDC-39980', experienceYears: 16, phone: '+923001110004', email: 'kamran@clinic.example',
    consultationFee: 180000, followUpFee: 90000, slotDurationMinutes: 10, bufferMinutes: 0, maxPatientsPerDay: 3, isActive: true,
    weekly: week([1, 2, 3, 4, 5], [{ start: '11:00', end: '15:00' }]), exceptions: [] },
  // a visiting consultant: no login, no hours, deactivated - kept so history and the inactive filter have a real example
  { ...base, id: 'd5', name: 'Dr. Naveed Anwar', code: 'NA', specialty: 'Cardiology', departmentId: 'dep-card', departmentIds: ['dep-card'], room: '',
    qualifications: [q('MBBS', 'King Edward Medical University', 2002), q('FCPS (Cardiology)', 'CPSP', 2010)], experienceYears: 22,
    consultationFee: 300000, followUpFee: null, slotDurationMinutes: 20, bufferMinutes: 0, maxPatientsPerDay: null, isActive: false, weekly: emptyWeek(), exceptions: [], deactivatedAt: Date.now() - 40 * 86_400_000 },
];

export const getDoctor = (id: string) => bookableDoctors.find((d) => d.id === id);
export const getDepartment = (id: string) => allDepartments.find((d) => d.id === id);

/** Replace the live array's contents in place (every importer keeps the same reference). */
export function syncLive(next: BookableDoctor[]) { bookableDoctors.splice(0, bookableDoctors.length, ...next); }
