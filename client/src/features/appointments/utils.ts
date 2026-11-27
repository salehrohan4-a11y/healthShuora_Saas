import { format } from 'date-fns';
import type { Tone } from '@/components/ui/Badge';
import type { Appointment, AppointmentStatus, AppointmentType, CancelReasonKey } from './types';

export const BOOKING_HORIZON_DAYS = 60;
export const LIVE_STATUSES: AppointmentStatus[] = ['scheduled', 'confirmed', 'checked_in', 'in_consultation'];

export const toMinutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const fromMinutes = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const parseLocal = (date: string) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d); };
export const slotInstant = (date: string, time: string) => parseLocal(date).getTime() + toMinutes(time) * 60000;
export const dateKey = (d: Date) => format(d, 'yyyy-MM-dd');
export const todayStr = () => dateKey(new Date());
export const minutesOfDay = (ts: number) => { const d = new Date(ts); return d.getHours() * 60 + d.getMinutes(); };

export const fmtTime = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
export const fmtDate = (d: string) => format(parseLocal(d), 'EEE, d MMM yyyy');
export const fmtShortDate = (d: string) => format(parseLocal(d), 'EEE d MMM');
export const timeLabel = (a: Appointment) => (a.time ? fmtTime(a.time) : 'Walk-in');
export const sortKey = (a: Appointment) => (a.time ? toMinutes(a.time) : minutesOfDay(a.checkedInAt ?? a.createdAt));

export const statusLabel: Record<AppointmentStatus, string> = {
  scheduled: 'Scheduled', confirmed: 'Confirmed', checked_in: 'Checked in', in_consultation: 'In consultation',
  completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show',
};
export const statusTone: Record<AppointmentStatus, Tone> = {
  scheduled: 'info', confirmed: 'accent', checked_in: 'warn', in_consultation: 'accent', completed: 'success', cancelled: 'neutral', no_show: 'danger',
};
export const statusBlock: Record<AppointmentStatus, string> = {
  scheduled: 'border-blue-500 bg-blue-500/15 text-blue-700 dark:text-blue-300',
  confirmed: 'border-accent bg-accent-soft text-accent-ink',
  checked_in: 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  in_consultation: 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-violet-300',
  completed: 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  cancelled: 'border-slate-400 bg-slate-500/10 text-ink-muted',
  no_show: 'border-red-500 bg-red-500/10 text-red-600 dark:text-red-400',
};
export const typeLabel: Record<AppointmentType, string> = { scheduled: 'Scheduled', walk_in: 'Walk-in', follow_up: 'Follow-up', online: 'Online' };
export const cancelReasonLabel: Record<CancelReasonKey, string> = {
  patient_request: 'Patient request', doctor_unavailable: 'Doctor unavailable', clinic_closed: 'Clinic closed', duplicate: 'Duplicate booking', other: 'Other',
};
