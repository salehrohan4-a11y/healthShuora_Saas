import { departments, type BookableDoctor, type DoctorSignature, type Qualification } from './mock';

export const SIGNATURE_MAX_BYTES = 1024 * 1024;
export const E164 = /^\+[1-9]\d{7,14}$/;

export interface DoctorInput {
  name: string; specialty: string; departmentIds: string[]; room?: string; qualifications: Qualification[]; registrationNumber?: string; experienceYears: number | null;
  phone?: string; email?: string; consultationFee: number | null; followUpFee: number | null; followUpDays: number | null;
  slotDurationMinutes: number | null; bufferMinutes: number | null; maxPatientsPerDay: number | null; signature?: DoctorSignature | null;
}

const int = (v: number | null, lo: number, hi: number) => v !== null && Number.isInteger(v) && v >= lo && v <= hi;

/** One validator for the form and the store (blueprint 20.1). */
export function validateDoctor(i: DoctorInput): Record<string, string> {
  const e: Record<string, string> = {};
  const n = i.name.trim();
  if (n.length < 2 || n.length > 100) e.name = 'Name must be 2-100 characters.';
  if (i.specialty.trim().length < 2 || i.specialty.trim().length > 80) e.specialty = 'Choose or enter a specialization.';
  if (i.departmentIds.length < 1) e.departmentIds = 'Choose at least one department.';
  else if (i.departmentIds.some((d) => !departments.some((x) => x.id === d))) e.departmentIds = 'Unknown department.';
  if ((i.room ?? '').length > 30) e.room = 'Room can be at most 30 characters.';
  if ((i.registrationNumber ?? '').length > 40) e.registrationNumber = 'Registration number can be at most 40 characters.';
  if (i.experienceYears !== null && !int(i.experienceYears, 0, 70)) e.experienceYears = 'Experience must be a whole number from 0 to 70.';
  if (i.phone && !E164.test(i.phone)) e.phone = 'Use international format, e.g. +923001234567';
  if (i.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email)) e.email = 'Enter a valid email.';
  if (!int(i.consultationFee, 0, 1_000_000_000)) e.consultationFee = 'Enter the consultation fee (zero or more).';
  if (i.followUpFee !== null && !int(i.followUpFee, 0, 1_000_000_000)) e.followUpFee = 'Follow-up fee cannot be negative.';
  if (!int(i.followUpDays, 0, 90)) e.followUpDays = 'Follow-up window must be 0-90 days.';
  if (!int(i.slotDurationMinutes, 5, 120)) e.slotDurationMinutes = 'Slot length must be 5-120 minutes.';
  if (!int(i.bufferMinutes, 0, 30)) e.bufferMinutes = 'Buffer must be 0-30 minutes.';
  if (i.maxPatientsPerDay !== null && !int(i.maxPatientsPerDay, 1, 200)) e.maxPatientsPerDay = 'Daily cap must be 1-200, or left empty.';
  const year = new Date().getFullYear();
  i.qualifications.forEach((q, k) => {
    if (!q.degree.trim()) e[`qualifications.${k}.degree`] = 'Degree is required.';
    if (q.year !== null && !int(q.year, 1950, year)) e[`qualifications.${k}.year`] = `Year must be 1950-${year}.`;
  });
  if (i.signature) {
    if (!['image/png', 'image/jpeg'].includes(i.signature.type)) e.signature = 'A signature must be a PNG or JPG image.';
    else if (i.signature.size > SIGNATURE_MAX_BYTES) e.signature = 'A signature can be at most 1 MB.';
  }
  return e;
}

/** What the file's first bytes say it is, regardless of its name or declared type (blueprint 20.4: magic bytes, not extension). */
export function detectImageType(bytes: Uint8Array): 'image/png' | 'image/jpeg' | null {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= 8 && png.every((b, k) => bytes[k] === b)) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  return null;
}

export async function checkSignatureFile(file: File): Promise<{ ok: true; signature: DoctorSignature } | { ok: false; error: string }> {
  if (file.size > SIGNATURE_MAX_BYTES) return { ok: false, error: 'A signature can be at most 1 MB.' };
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const real = detectImageType(head);
  if (!real) return { ok: false, error: 'That file is not a PNG or JPG image, whatever its name says.' };
  if (file.type && file.type !== real) return { ok: false, error: `The file says ${file.type} but its contents are ${real}. Upload a genuine PNG or JPG.` };
  return { ok: true, signature: { name: file.name, size: file.size, type: real, url: URL.createObjectURL(file) } };
}

export const toInput = (d: BookableDoctor): DoctorInput => ({
  name: d.name, specialty: d.specialty, departmentIds: d.departmentIds, room: d.room, qualifications: d.qualifications, registrationNumber: d.registrationNumber, experienceYears: d.experienceYears,
  phone: d.phone, email: d.email, consultationFee: d.consultationFee, followUpFee: d.followUpFee, followUpDays: d.followUpDays, slotDurationMinutes: d.slotDurationMinutes,
  bufferMinutes: d.bufferMinutes, maxPatientsPerDay: d.maxPatientsPerDay, signature: d.signature,
});
