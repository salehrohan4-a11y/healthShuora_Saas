import { VITAL_KEYS, VITAL_META } from './reference';
import type { ConsultationContent, PrescriptionItem, VitalKey } from './types';

export const SYMPTOM_MAX = 20;

/** Out-of-range readings warn but are stored exactly as entered. A genuinely critical patient has genuinely extreme readings. */
export function vitalWarnings(vitals: Record<VitalKey, string>) {
  const out: { key: VitalKey; message: string }[] = [];
  for (const key of VITAL_KEYS) {
    const raw = vitals[key];
    if (raw === '' || raw === undefined) continue;
    const n = Number(raw);
    const m = VITAL_META[key];
    if (Number.isFinite(n) && (n < m.min || n > m.max)) out.push({ key, message: `${m.label} ${raw} ${m.unit} is outside the usual range (${m.min}–${m.max}). Kept as entered.` });
  }
  return out;
}

/** Only physically impossible input is rejected: negatives and non-numbers. */
export const isValidVitalInput = (v: string) => /^\d*\.?\d*$/.test(v);

export function computeBmi(vitals: Record<VitalKey, string>) {
  const w = Number(vitals.weight), h = Number(vitals.height) / 100;
  if (!(w > 0) || !(h > 0)) return null;
  return Math.round((w / (h * h)) * 10) / 10;
}

export const itemIncomplete = (i: PrescriptionItem) => i.medicineName.trim().length < 2 || !i.dosage.trim() || !i.frequency.trim() || !i.duration.trim();
export const itemBlank = (i: PrescriptionItem) => !i.medicineName.trim() && !i.dosage.trim() && !i.frequency.trim() && !i.duration.trim() && !i.instructions.trim();

/** Rules for Complete (blueprint 23.4). Drafts can be saved without any of these. */
export function completionErrors(c: ConsultationContent): { field: 'chiefComplaint' | 'diagnoses' | 'items'; message: string }[] {
  const errs: { field: 'chiefComplaint' | 'diagnoses' | 'items'; message: string }[] = [];
  const cc = c.chiefComplaint.trim();
  if (cc.length < 2 || cc.length > 300) errs.push({ field: 'chiefComplaint', message: 'Chief complaint is required (2-300 characters).' });
  if (c.diagnoses.length < 1) errs.push({ field: 'diagnoses', message: 'Add at least one diagnosis.' });
  c.items.filter((i) => !itemBlank(i)).forEach((i, n) => {
    if (itemIncomplete(i)) errs.push({ field: 'items', message: `Medicine ${n + 1}: name, dosage, frequency and duration are all required.` });
  });
  return errs;
}
