import type { Medicine, VitalKey } from './types';

/**
 * Sample reference data. The real clinic catalogue (~4,000 medicines) and the ICD-10 list come from the API.
 * HealthShoura is a transcription and printing tool: nothing here checks interactions, doses or contraindications (blueprint 25.1).
 */
export const VITAL_META: Record<VitalKey, { label: string; unit: string; min: number; max: number; step: string }> = {
  bloodPressureSystolic: { label: 'BP systolic', unit: 'mmHg', min: 60, max: 260, step: '1' },
  bloodPressureDiastolic: { label: 'BP diastolic', unit: 'mmHg', min: 30, max: 160, step: '1' },
  pulse: { label: 'Pulse', unit: 'bpm', min: 30, max: 220, step: '1' },
  temperature: { label: 'Temp', unit: '°C', min: 30, max: 43, step: '0.1' },
  respiratoryRate: { label: 'Resp. rate', unit: '/min', min: 8, max: 60, step: '1' },
  oxygenSaturation: { label: 'SpO₂', unit: '%', min: 50, max: 100, step: '1' },
  weight: { label: 'Weight', unit: 'kg', min: 0.5, max: 400, step: '0.1' },
  height: { label: 'Height', unit: 'cm', min: 20, max: 250, step: '1' },
};
export const VITAL_KEYS = Object.keys(VITAL_META) as VitalKey[];

export const FREQUENCIES = ['OD', 'BD', 'TDS', 'QID', 'HS', 'SOS', 'STAT'];
export const FORMS = ['tablet', 'capsule', 'syrup', 'injection', 'drops', 'cream', 'ointment', 'inhaler', 'suppository', 'other'];
export const ROUTES = ['oral', 'topical', 'intravenous', 'intramuscular', 'subcutaneous', 'inhalation', 'ophthalmic', 'otic', 'nasal', 'rectal'];
export const TIMINGS = [['any', 'Any time'], ['before_food', 'Before food'], ['after_food', 'After food'], ['with_food', 'With food'], ['empty_stomach', 'Empty stomach']] as const;

const icd: [string, string][] = [
  ['J00', 'Acute nasopharyngitis (common cold)'], ['J02.9', 'Acute pharyngitis, unspecified'], ['J03.90', 'Acute tonsillitis, unspecified'], ['J06.9', 'Acute upper respiratory infection'],
  ['J20.9', 'Acute bronchitis, unspecified'], ['J18.9', 'Pneumonia, unspecified'], ['J45.909', 'Asthma, unspecified'], ['J30.9', 'Allergic rhinitis, unspecified'], ['J01.90', 'Acute sinusitis, unspecified'],
  ['R50.9', 'Fever, unspecified'], ['R05', 'Cough'], ['R51', 'Headache'], ['R42', 'Dizziness and giddiness'], ['G43.909', 'Migraine, unspecified'],
  ['I10', 'Essential (primary) hypertension'], ['E11.9', 'Type 2 diabetes mellitus without complications'], ['E78.5', 'Hyperlipidemia, unspecified'], ['E03.9', 'Hypothyroidism, unspecified'],
  ['K29.70', 'Gastritis, unspecified'], ['K21.9', 'Gastro-esophageal reflux disease'], ['K30', 'Functional dyspepsia'], ['K59.00', 'Constipation, unspecified'], ['A09', 'Gastroenteritis and colitis'], ['R10.9', 'Abdominal pain, unspecified'], ['R11.2', 'Nausea with vomiting'],
  ['M54.5', 'Low back pain'], ['M25.50', 'Pain in unspecified joint'], ['M79.1', 'Myalgia'], ['N39.0', 'Urinary tract infection, site not specified'],
  ['L20.9', 'Atopic dermatitis, unspecified'], ['L70.0', 'Acne vulgaris'], ['L30.9', 'Dermatitis, unspecified'], ['B35.9', 'Dermatophytosis, unspecified'],
  ['H66.90', 'Otitis media, unspecified'], ['H10.9', 'Conjunctivitis, unspecified'], ['D50.9', 'Iron deficiency anemia, unspecified'],
  ['F41.9', 'Anxiety disorder, unspecified'], ['G47.00', 'Insomnia, unspecified'], ['B34.9', 'Viral infection, unspecified'],
  ['Z00.00', 'General adult medical examination'], ['Z00.129', 'Routine child health examination'], ['Z23', 'Encounter for immunization'],
];
export const ICD10 = icd.map(([code, name]) => ({ code, name }));
export const COMMON_DIAGNOSES = ['J06.9', 'R50.9', 'I10', 'E11.9', 'K29.70', 'M54.5', 'J00', 'B34.9'].map((c) => ICD10.find((d) => d.code === c)).filter((d): d is { code: string; name: string } => !!d);

export function searchIcd(q: string, limit = 8) {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return [];
  return ICD10.filter((d) => d.name.toLowerCase().includes(t) || d.code.toLowerCase().startsWith(t)).slice(0, limit);
}

const med = (name: string, strength: string, form: string, frequency: number, generic?: string): Omit<Medicine, 'id'> => ({ name, strength, form, frequency, generic });
const catalogue: Omit<Medicine, 'id'>[] = [
  med('Paracetamol', '500mg', 'tablet', 100), med('Paracetamol', '120mg/5ml', 'syrup', 80), med('Ibuprofen', '400mg', 'tablet', 70), med('Diclofenac', '50mg', 'tablet', 60),
  med('Amoxicillin', '500mg', 'capsule', 75), med('Amoxicillin + Clavulanate', '625mg', 'tablet', 65), med('Azithromycin', '500mg', 'tablet', 70), med('Ciprofloxacin', '500mg', 'tablet', 55),
  med('Cefixime', '400mg', 'capsule', 50), med('Metronidazole', '400mg', 'tablet', 55), med('Omeprazole', '20mg', 'capsule', 85), med('Esomeprazole', '40mg', 'tablet', 60),
  med('Pantoprazole', '40mg', 'tablet', 55), med('Domperidone', '10mg', 'tablet', 55), med('Ondansetron', '4mg', 'tablet', 45), med('Loperamide', '2mg', 'capsule', 35),
  med('ORS', '1 sachet', 'other', 45), med('Cetirizine', '10mg', 'tablet', 80), med('Loratadine', '10mg', 'tablet', 50), med('Montelukast', '10mg', 'tablet', 55),
  med('Salbutamol', '100mcg', 'inhaler', 50), med('Amlodipine', '5mg', 'tablet', 70), med('Losartan', '50mg', 'tablet', 55), med('Atenolol', '50mg', 'tablet', 40),
  med('Metformin', '500mg', 'tablet', 70), med('Glimepiride', '2mg', 'tablet', 40), med('Atorvastatin', '20mg', 'tablet', 60), med('Aspirin', '75mg', 'tablet', 45),
  med('Levothyroxine', '50mcg', 'tablet', 35), med('Ferrous sulfate', '200mg', 'tablet', 40), med('Folic acid', '5mg', 'tablet', 30), med('Vitamin D3', '50000IU', 'capsule', 45),
  med('Multivitamin', '', 'tablet', 40), med('Prednisolone', '5mg', 'tablet', 35), med('Chlorpheniramine', '4mg', 'tablet', 35), med('Hydrocortisone', '1%', 'cream', 40),
  med('Adapalene', '0.1%', 'cream', 30), med('Clotrimazole', '1%', 'cream', 40), med('Mupirocin', '2%', 'ointment', 30), med('Saline nasal drops', '0.9%', 'drops', 35),
];
export const MEDICINES: Medicine[] = catalogue.map((m, i) => ({ ...m, id: `med-${i + 1}` }));

export interface MedicineSearchContext { clinic: Medicine[]; doctorUsage: Record<string, number>; clinicUsage: Record<string, number> }

/** Blueprint 25.2: min 2 chars, prefix + substring on name/generic, max 10, ranked doctor usage > clinic usage > global frequency. */
export function searchMedicines(q: string, ctx: MedicineSearchContext, limit = 10): Medicine[] {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return [];
  const key = (m: Medicine) => m.name.toLowerCase();
  return [...MEDICINES, ...ctx.clinic]
    .filter((m) => m.name.toLowerCase().includes(t) || (m.generic ?? '').toLowerCase().includes(t))
    .sort((a, b) =>
      (ctx.doctorUsage[key(b)] ?? 0) - (ctx.doctorUsage[key(a)] ?? 0) ||
      (ctx.clinicUsage[key(b)] ?? 0) - (ctx.clinicUsage[key(a)] ?? 0) ||
      Number(key(b).startsWith(t)) - Number(key(a).startsWith(t)) ||
      b.frequency - a.frequency)
    .slice(0, limit);
}
