export type ConsultationStatus = 'draft' | 'completed' | 'amended';
export type DiagnosisType = 'primary' | 'secondary' | 'provisional' | 'differential';
export type VitalKey = 'bloodPressureSystolic' | 'bloodPressureDiastolic' | 'pulse' | 'temperature' | 'respiratoryRate' | 'oxygenSaturation' | 'weight' | 'height';

export interface Diagnosis { name: string; icd10Code?: string; type: DiagnosisType; notes?: string }
export interface TestAdvised { name: string; category?: string; notes?: string; urgency: 'routine' | 'urgent' }
export interface PrescriptionItem {
  id: string; // client-side key only
  medicineName: string; medicineId?: string; strength: string; form: string; dosage: string; frequency: string; duration: string;
  route: string; timing: string; instructions: string; quantity: string;
}

/** Everything the doctor edits. Vitals are kept exactly as typed (strings): out-of-range values are warned, never blocked. */
export interface ConsultationContent {
  chiefComplaint: string; historyOfPresentIllness: string; symptoms: string[];
  vitals: Record<VitalKey, string>;
  examination: string; diagnoses: Diagnosis[]; clinicalNotes: string; treatmentPlan: string; testsAdvised: TestAdvised[];
  followUp: { date: string; afterDays: string; instructions: string };
  items: PrescriptionItem[]; generalInstructions: string;
}

export interface Amendment { reason: string; by: string; at: number; snapshot: ConsultationContent & { version: number } }

export interface Consultation extends ConsultationContent {
  id: string; appointmentId: string; patientId: string; doctorId: string; tokenCode?: string;
  status: ConsultationStatus; startedAt: number; completedAt?: number; updatedAt: number;
  version: number; // incremented on amendment, used for optimistic concurrency
  amending: boolean; // true between "Amend" and "Finish amendment"
  prescriptionId?: string; amendments: Amendment[];
}

export interface Prescription {
  id: string; number: string; consultationId: string; patientId: string; doctorId: string;
  items: PrescriptionItem[]; diagnosisSummary: string; generalInstructions: string; followUpDate?: string;
  issuedAt: number; printCount: number; version: number;
  layout?: import('@/features/settings/prescription').RxSnapshot; // copied at issue time
}

export interface FavouriteSet { id: string; name: string; doctorId: string; items: PrescriptionItem[] }
export interface Medicine { id: string; name: string; generic?: string; strength?: string; form?: string; frequency: number }

export type ConsultErrorCode = 'NOT_FOUND' | 'NOT_CHECKED_IN' | 'DOCTOR_BUSY' | 'VALIDATION' | 'VERSION_CONFLICT' | 'IMMUTABLE' | 'REASON_REQUIRED';
export type ConsultResult<T = Consultation> =
  | { ok: true; data: T }
  | { ok: false; code: ConsultErrorCode; error: string; details?: string[]; current?: Consultation };
