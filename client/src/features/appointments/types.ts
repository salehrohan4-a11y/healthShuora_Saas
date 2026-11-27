export type AppointmentType = 'scheduled' | 'walk_in' | 'follow_up' | 'online';
export type AppointmentStatus = 'scheduled' | 'confirmed' | 'checked_in' | 'in_consultation' | 'completed' | 'cancelled' | 'no_show';
export type CancelReasonKey = 'patient_request' | 'doctor_unavailable' | 'clinic_closed' | 'duplicate' | 'other';
export type ErrorCode =
  | 'SLOT_UNAVAILABLE' | 'INVALID_STATUS_TRANSITION' | 'PAST_BOOKING' | 'BEYOND_HORIZON'
  | 'NO_SHOW_TOO_EARLY' | 'REASON_REQUIRED' | 'DAILY_LIMIT' | 'DOCTOR_BUSY' | 'VALIDATION' | 'NOT_FOUND';

export interface RescheduleEntry { fromDate: string; fromTime: string; toDate: string; toTime: string; reason?: string; by: string; at: number }

export interface Appointment {
  id: string; code: string; patientId: string; doctorId: string; departmentId: string;
  localDate: string; // yyyy-MM-dd, stored explicitly (blueprint 21.2)
  time: string | null; // "HH:mm" wall-clock; null for walk-ins
  scheduledAt: number | null;
  durationMinutes: number; // copied from the doctor at booking time
  type: AppointmentType; status: AppointmentStatus;
  reason?: string; notes?: string;
  tokenId?: string; tokenCode?: string;
  checkedInAt?: number; startedAt?: number; completedAt?: number;
  cancellation?: { reason: CancelReasonKey; note?: string; cancelledBy: string; cancelledAt: number };
  rescheduleHistory: RescheduleEntry[];
  consultationId?: string; invoiceId?: string; createdAt: number;
}

export type Result<T = Appointment> = { ok: true; data: T } | { ok: false; code: ErrorCode; error: string };

export interface Slot { start: string; end: string; available: boolean; reason?: 'taken' | 'past' | 'daily_limit_reached' }
