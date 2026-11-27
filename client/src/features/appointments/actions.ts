import { hasPermission } from '@/lib/permissions';
import type { Appointment } from './types';
import { todayStr } from './utils';

export type AppointmentAction = 'confirm' | 'check_in' | 'start' | 'reschedule' | 'cancel' | 'no_show' | 'undo_no_show' | 'invoice';
export interface ActionItem { action: AppointmentAction; label: string; danger?: boolean }

/** Which actions apply to an appointment right now (lifecycle table 21.3 + guards + permissions). */
export function actionsFor(a: Appointment, now: number, granted: string[]): ActionItem[] {
  const can = (p: string) => hasPermission(granted, p);
  const today = a.localDate === todayStr();
  const passed = !a.scheduledAt || a.scheduledAt <= now;
  const out: ActionItem[] = [];
  const upd = can('appointment:update');
  if (a.status === 'scheduled' && upd) out.push({ action: 'confirm', label: 'Confirm' });
  if ((a.status === 'scheduled' || a.status === 'confirmed') && today && can('appointment:checkin')) out.push({ action: 'check_in', label: 'Check in' });
  if (a.status === 'checked_in' && upd) out.push({ action: 'start', label: 'Start consultation' });
  if ((a.status === 'scheduled' || a.status === 'confirmed') && upd) out.push({ action: 'reschedule', label: 'Reschedule' });
  if (['scheduled', 'confirmed', 'checked_in'].includes(a.status) && passed && upd) out.push({ action: 'no_show', label: 'Mark no-show', danger: true });
  if (['scheduled', 'confirmed', 'checked_in'].includes(a.status) && can('appointment:cancel')) out.push({ action: 'cancel', label: 'Cancel appointment', danger: true });
  if (a.status === 'no_show' && today && upd) out.push({ action: 'undo_no_show', label: 'Undo no-show' });
  if (a.status === 'completed' && !a.invoiceId && can('billing:invoice_create')) out.push({ action: 'invoice', label: 'Create invoice' });
  return out;
}
