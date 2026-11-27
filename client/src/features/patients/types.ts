export type PatientGender = 'male' | 'female' | 'other' | 'undisclosed';
export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'unknown';
export type MaritalStatus = 'single' | 'married' | 'divorced' | 'widowed' | 'undisclosed';
export type AllergySeverity = 'mild' | 'moderate' | 'severe' | 'unknown';
export type ConditionStatus = 'active' | 'resolved' | 'in_remission';

export interface Allergy { substance: string; reaction?: string; severity: AllergySeverity; notedAt: number; notedBy: string }
export interface Condition { name: string; icd10Code?: string; since?: string; status: ConditionStatus; notes?: string }
export interface Address { line1?: string; line2?: string; city?: string; state?: string; postalCode?: string }
export interface EmergencyContact { name?: string; relation?: string; phone?: string }

export interface Patient {
  id: string;
  mrn: string; // HS-{CLINIC_CODE}-{SEQUENCE}, immutable, never reused (blueprint 19.2.1)
  name: string; // single fullName field, never split
  nameNormalized: string;
  gender: PatientGender;
  dateOfBirth: string; // yyyy-MM-dd
  dobIsApproximate: boolean; // true when derived from an entered age
  age: number; // derived from dateOfBirth at write time
  bloodGroup: BloodGroup;
  maritalStatus: MaritalStatus;
  nationalId?: string;
  occupation?: string;
  phone: string; // E.164
  phoneAlt?: string;
  email?: string;
  address: Address;
  emergencyContact: EmergencyContact;
  allergies: Allergy[];
  conditions: Condition[];
  notes?: string;
  isDeleted: boolean;
  deletedAt?: number;
  noShowCount: number;
  outstandingBalance: number; // minor units
  createdAt: number;
  updatedAt: number;
}

export interface AllergyInput { substance: string; reaction?: string; severity: AllergySeverity }

export interface PatientInput {
  name: string; phone: string; gender: PatientGender;
  dateOfBirth?: string; age?: number;
  bloodGroup?: BloodGroup; maritalStatus?: MaritalStatus; nationalId?: string; occupation?: string;
  phoneAlt?: string; email?: string; address?: Address; emergencyContact?: EmergencyContact;
  allergies?: AllergyInput[]; conditions?: Condition[]; notes?: string;
}

export type PatientResult = { ok: true; data: Patient } | { ok: false; code: 'NOT_FOUND' | 'HAS_BALANCE'; error: string };
