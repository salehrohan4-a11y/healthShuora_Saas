import { differenceInYears } from 'date-fns';
import { z } from 'zod';
import { parseLocal } from '@/features/appointments/utils';

export const E164 = /^\+[1-9]\d{7,14}$/;
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}\s'’.()-]*$/u; // letters (incl. Arabic/Urdu), spaces, hyphens, apostrophes
const text = (max: number) => z.string().trim().max(max, `Maximum ${max} characters`);
const optPhone = (label: string) => z.string().trim().refine((v) => v === '' || E164.test(v), `${label}: use international format, e.g. +923001234567`);

export const BLOOD_GROUPS = ['unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export const MARITAL = ['undisclosed', 'single', 'married', 'divorced', 'widowed'] as const;

export const patientSchema = z.object({
  name: z.string().trim().min(2, 'Name must be 2-100 characters').max(100, 'Name must be 2-100 characters').regex(NAME_RE, 'Use letters, spaces, hyphens and apostrophes only'),
  phone: z.string().trim().regex(E164, 'Use international format, e.g. +923001234567'),
  gender: z.enum(['male', 'female', 'other', 'undisclosed']),
  ageMode: z.enum(['age', 'dob']),
  age: z.string().trim(),
  dateOfBirth: z.string().trim(),
  bloodGroup: z.enum(BLOOD_GROUPS),
  maritalStatus: z.enum(MARITAL),
  nationalId: text(30), occupation: text(80),
  phoneAlt: optPhone('Alternate phone'),
  email: z.string().trim().refine((v) => v === '' || z.string().email().safeParse(v).success, 'Enter a valid email'),
  line1: text(160), line2: text(160), city: text(80), state: text(80), postalCode: text(16),
  ecName: text(100), ecRelation: text(40), ecPhone: optPhone('Emergency contact phone'),
  allergies: z.array(z.object({ substance: z.string().trim(), reaction: text(160), severity: z.enum(['unknown', 'mild', 'moderate', 'severe']) })),
  conditions: z.array(z.object({ name: z.string().trim(), icd10Code: text(10), since: z.string().trim(), status: z.enum(['active', 'resolved', 'in_remission']), notes: text(300) })),
  notes: text(2000),
}).superRefine((v, ctx) => {
  const bad = (path: (string | number)[], message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
  if (v.ageMode === 'age') {
    const n = Number(v.age);
    if (v.age === '') bad(['age'], 'Enter age, or switch to date of birth');
    else if (!Number.isInteger(n) || n < 0 || n > 130) bad(['age'], 'Age must be a whole number from 0 to 130');
  } else if (v.dateOfBirth === '') bad(['dateOfBirth'], 'Enter date of birth');
  else {
    const d = parseLocal(v.dateOfBirth);
    if (d > new Date()) bad(['dateOfBirth'], 'Date of birth cannot be in the future');
    else if (differenceInYears(new Date(), d) > 130) bad(['dateOfBirth'], 'Date of birth implies an age above 130');
  }
  v.allergies.forEach((a, i) => { if ((a.substance || a.reaction) && (a.substance.length < 2 || a.substance.length > 80)) bad(['allergies', i, 'substance'], 'Substance is required (2-80 characters)'); });
  v.conditions.forEach((c, i) => { if ((c.name || c.icd10Code || c.since || c.notes) && !c.name) bad(['conditions', i, 'name'], 'Condition name is required'); });
});

export type PatientFormValues = z.infer<typeof patientSchema>;
