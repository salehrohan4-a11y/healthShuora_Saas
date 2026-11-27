/**
 * Notification preferences (blueprint ch. 30). Delivery of email/SMS/WhatsApp starts in later releases; the clinic's
 * choices are stored now so nothing has to be re-entered when a channel goes live.
 */
export type Channel = 'in_app' | 'email' | 'sms' | 'whatsapp';
export type Recipient = 'patient' | 'doctor' | 'owner';
export const CHANNELS: { key: Channel; label: string; live: boolean; note: string }[] = [
  { key: 'in_app', label: 'In-app', live: true, note: 'Always on for staff' }, { key: 'email', label: 'Email', live: false, note: 'Release 2.0' },
  { key: 'sms', label: 'SMS', live: false, note: 'Release 2.0' }, { key: 'whatsapp', label: 'WhatsApp', live: false, note: 'Release 3.0' },
];

export type EventKey =
  | 'appointment_booked' | 'appointment_reminder' | 'appointment_rescheduled' | 'appointment_cancelled' | 'payment_receipt' | 'follow_up_reminder'
  | 'patient_checked_in' | 'daily_schedule' | 'doctor_appointment_cancelled'
  | 'daily_summary' | 'large_discount' | 'overdue_invoices' | 'plan_limit_near' | 'trial_ending';

export interface EventDef { key: EventKey; recipient: Recipient; label: string; hint: string; channels: Channel[]; defaultOn: boolean; param?: { label: string; unit: string; min: number; max: number; default: number } }

export const EVENTS: EventDef[] = [
  { key: 'appointment_booked', recipient: 'patient', label: 'Appointment confirmation', hint: 'Sent when an appointment is booked.', channels: ['email', 'sms', 'whatsapp'], defaultOn: true },
  { key: 'appointment_reminder', recipient: 'patient', label: 'Appointment reminder', hint: 'Sent before the appointment.', channels: ['email', 'sms', 'whatsapp'], defaultOn: true, param: { label: 'Send', unit: 'hours before', min: 1, max: 168, default: 24 } },
  { key: 'appointment_rescheduled', recipient: 'patient', label: 'Appointment rescheduled', hint: 'Sent when the time or doctor changes.', channels: ['email', 'sms', 'whatsapp'], defaultOn: true },
  { key: 'appointment_cancelled', recipient: 'patient', label: 'Appointment cancelled', hint: 'Sent when the clinic cancels.', channels: ['email', 'sms', 'whatsapp'], defaultOn: true },
  { key: 'payment_receipt', recipient: 'patient', label: 'Payment receipt', hint: 'Sent after a payment is recorded.', channels: ['email', 'sms', 'whatsapp'], defaultOn: false },
  { key: 'follow_up_reminder', recipient: 'patient', label: 'Follow-up reminder', hint: 'Sent before the follow-up date a doctor set.', channels: ['email', 'sms', 'whatsapp'], defaultOn: false, param: { label: 'Send', unit: 'days before', min: 0, max: 30, default: 2 } },
  { key: 'patient_checked_in', recipient: 'doctor', label: 'Patient checked in', hint: 'Tells the doctor their next patient has arrived.', channels: ['in_app'], defaultOn: true },
  { key: 'daily_schedule', recipient: 'doctor', label: 'Morning schedule', hint: "Today's appointments, sent before the first session.", channels: ['in_app', 'email'], defaultOn: true },
  { key: 'doctor_appointment_cancelled', recipient: 'doctor', label: 'Appointment cancelled', hint: "When one of the doctor's appointments is cancelled.", channels: ['in_app', 'email'], defaultOn: true },
  { key: 'daily_summary', recipient: 'owner', label: 'End-of-day summary', hint: 'Visits, collections and cash to reconcile.', channels: ['in_app', 'email'], defaultOn: true },
  { key: 'large_discount', recipient: 'owner', label: 'Large discount granted', hint: 'When a discount above the threshold is applied.', channels: ['in_app', 'email'], defaultOn: true, param: { label: 'Above', unit: '% of subtotal', min: 1, max: 100, default: 20 } },
  { key: 'overdue_invoices', recipient: 'owner', label: 'Overdue invoices', hint: 'A weekly digest of unpaid invoices.', channels: ['in_app', 'email'], defaultOn: true, param: { label: 'Overdue by', unit: 'days', min: 1, max: 365, default: 30 } },
  { key: 'plan_limit_near', recipient: 'owner', label: 'Plan limit nearly reached', hint: 'Doctors or storage close to the plan limit.', channels: ['in_app', 'email'], defaultOn: true, param: { label: 'At', unit: '% of the limit', min: 50, max: 100, default: 80 } },
  { key: 'trial_ending', recipient: 'owner', label: 'Trial ending', hint: 'Before the free trial ends.', channels: ['in_app', 'email'], defaultOn: true, param: { label: 'Warn', unit: 'days before', min: 1, max: 14, default: 3 } },
];

export interface EventPref { enabled: boolean; channels: Channel[]; param?: number }
export type TemplateKey = 'appointment_booked' | 'appointment_reminder' | 'appointment_rescheduled' | 'appointment_cancelled' | 'payment_receipt';
export interface NotificationSettings { events: Record<EventKey, EventPref>; quiet: { enabled: boolean; start: string; end: string }; templates: Record<TemplateKey, string> }

export const TEMPLATE_KEYS: TemplateKey[] = ['appointment_booked', 'appointment_reminder', 'appointment_rescheduled', 'appointment_cancelled', 'payment_receipt'];
export const TEMPLATE_LABEL: Record<TemplateKey, string> = { appointment_booked: 'Appointment confirmation', appointment_reminder: 'Appointment reminder', appointment_rescheduled: 'Appointment rescheduled', appointment_cancelled: 'Appointment cancelled', payment_receipt: 'Payment receipt' };

const APPT = ['patientName', 'doctorName', 'date', 'time', 'clinicName', 'clinicPhone'];
export const TEMPLATE_PLACEHOLDERS: Record<TemplateKey, string[]> = {
  appointment_booked: APPT, appointment_reminder: APPT, appointment_rescheduled: APPT, appointment_cancelled: APPT, payment_receipt: ['patientName', 'amount', 'receiptNumber', 'clinicName'],
};
export const DEFAULT_TEMPLATES: Record<TemplateKey, string> = {
  appointment_booked: 'Dear {{patientName}}, your appointment with {{doctorName}} is booked for {{date}} at {{time}}. {{clinicName}}, {{clinicPhone}}',
  appointment_reminder: 'Reminder: {{patientName}}, you have an appointment with {{doctorName}} on {{date}} at {{time}}. Reply to this message or call {{clinicPhone}} to change it.',
  appointment_rescheduled: 'Dear {{patientName}}, your appointment with {{doctorName}} has moved to {{date}} at {{time}}. {{clinicName}}',
  appointment_cancelled: 'Dear {{patientName}}, your appointment with {{doctorName}} on {{date}} at {{time}} has been cancelled. Please call {{clinicPhone}} to rebook. {{clinicName}}',
  payment_receipt: 'Thank you {{patientName}}. We received {{amount}} (receipt {{receiptNumber}}). {{clinicName}}',
};
export const SAMPLE: Record<string, string> = { patientName: 'Ayesha Khan', doctorName: 'Dr. Imran Qureshi', date: 'Mon 12 Oct', time: '10:30 AM', clinicName: 'HealthShoura Clinic', clinicPhone: '+92 21 1234567', amount: 'Rs 1,500', receiptNumber: 'RCT-00042' };

export const defaultNotifications = (): NotificationSettings => ({
  events: Object.fromEntries(EVENTS.map((e) => [e.key, { enabled: e.defaultOn, channels: e.channels.includes('in_app') ? ['in_app' as Channel] : [e.channels[0]], param: e.param?.default }])) as Record<EventKey, EventPref>,
  quiet: { enabled: true, start: '21:00', end: '08:00' }, templates: { ...DEFAULT_TEMPLATES },
});

export const renderTemplate = (body: string, vars: Record<string, string> = SAMPLE) => body.replace(/\{\{(\w+)\}\}/g, (m, k: string) => vars[k] ?? m);

/** SMS billing units: 160 characters per message in plain text, 70 when the text contains Urdu or other non-Latin script. */
export function smsSegments(text: string) {
  const unicode = /[^\u0000-\u007f]/.test(text);
  const single = unicode ? 70 : 160, multi = unicode ? 67 : 153;
  const n = text.length;
  return { chars: n, segments: n === 0 ? 0 : n <= single ? 1 : Math.ceil(n / multi), encoding: unicode ? 'Unicode' : 'Standard' };
}

export function validateTemplate(key: TemplateKey, body: string): string | null {
  const t = body.trim();
  if (t.length < 10 || t.length > 600) return 'A message must be 10-600 characters.';
  if (/[<>]/.test(t)) return 'Plain text only: remove < and > characters.';
  const allowed = TEMPLATE_PLACEHOLDERS[key];
  for (const m of t.matchAll(/\{\{(\w*)\}\}/g)) if (!allowed.includes(m[1])) return `{{${m[1]}}} is not available here. Use: ${allowed.map((a) => `{{${a}}}`).join(', ')}`;
  if (/\{\{|\}\}/.test(t.replace(/\{\{\w+\}\}/g, ''))) return 'A placeholder is not closed properly. Use {{name}}.';
  if ((key === 'appointment_reminder' || key === 'appointment_booked') && !(t.includes('{{date}}') && t.includes('{{time}}'))) return 'Include {{date}} and {{time}} so the patient knows when.';
  return null;
}

export function validateNotifications(n: NotificationSettings): Record<string, string> {
  const e: Record<string, string> = {};
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (n.quiet.enabled) {
    if (!time.test(n.quiet.start) || !time.test(n.quiet.end)) e.quiet = 'Enter both times.';
    else if (n.quiet.start === n.quiet.end) e.quiet = 'Quiet hours must not start and end at the same time.';
  }
  for (const ev of EVENTS) {
    const p = n.events[ev.key];
    if (ev.param && p.param !== undefined && !(Number.isInteger(p.param) && p.param >= ev.param.min && p.param <= ev.param.max)) e[`param.${ev.key}`] = `${ev.param.min}-${ev.param.max} ${ev.param.unit}.`;
    if (p.enabled && p.channels.length === 0) e[`channels.${ev.key}`] = 'Choose at least one channel, or turn this off.';
  }
  for (const k of TEMPLATE_KEYS) { const m = validateTemplate(k, n.templates[k]); if (m) e[`template.${k}`] = m; }
  return e;
}
