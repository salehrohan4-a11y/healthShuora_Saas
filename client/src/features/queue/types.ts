export type TokenStatus = 'waiting' | 'called' | 'in_consultation' | 'completed' | 'skipped' | 'cancelled';
export type Gender = 'male' | 'female' | 'other';
export type CancelReason = 'left' | 'no_show';

export interface QueueDoctor {
  id: string;
  name: string;
  code: string; // 2-4 chars, used in the token (GP-07)
  specialty: string;
  room: string;
  slotDurationMinutes: number;
  sessionStarted: boolean;
  availableToday: boolean;
}

export interface QueueToken {
  id: string;
  doctorId: string;
  number: number; // sequence per doctor per day, never reused
  code: string; // GP-07
  localDate: string; // yyyy-MM-dd
  patientName: string;
  age: number;
  gender: Gender;
  reason?: string;
  allergies: string[];
  status: TokenStatus;
  issuedAt: number;
  calledAt?: number;
  startedAt?: number;
  completedAt?: number;
  skippedAt?: number;
  cancelReason?: CancelReason;
}

export type ActionResult = { ok: true; token?: QueueToken } | { ok: false; error: string };
export type TokenAction = 'start' | 'complete' | 'skip' | 'recall' | 'cancel' | 'no_show';
