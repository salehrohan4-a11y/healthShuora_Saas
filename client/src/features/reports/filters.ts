import { addDays, differenceInCalendarDays, endOfMonth, format, startOfMonth, startOfQuarter, startOfYear, subMonths } from 'date-fns';
import type { Preset, ReportFilters, ReportKey } from './types';

export const MAX_SPAN_DAYS = 366;
export const PRESETS: [Preset, string][] = [['today', 'Today'], ['yesterday', 'Yesterday'], ['last7', 'Last 7 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['quarter', 'This quarter'], ['year', 'This year'], ['custom', 'Custom range']];

const key = (d: Date) => format(d, 'yyyy-MM-dd');
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

export const defaultRange = (report: ReportKey): Preset => (report === 'patients-monthly' || report === 'profit' || report === 'outstanding' ? 'year' : 'month');

export const defaultFilters = (report: ReportKey): ReportFilters => ({
  range: defaultRange(report), from: '', to: '', doctors: [], departments: [], services: [], payStatus: [], methods: [], categories: [], patientType: '', grain: 'day', compare: false,
});

/** Day boundaries are the clinic's own localDate strings, never UTC (blueprint 29.2). */
export function resolveRange(f: Pick<ReportFilters, 'range' | 'from' | 'to'>, now = new Date()): { from: string; to: string } {
  switch (f.range) {
    case 'today': return { from: key(now), to: key(now) };
    case 'yesterday': return { from: key(addDays(now, -1)), to: key(addDays(now, -1)) };
    case 'last7': return { from: key(addDays(now, -6)), to: key(now) };
    case 'month': return { from: key(startOfMonth(now)), to: key(now) };
    case 'lastmonth': return { from: key(startOfMonth(subMonths(now, 1))), to: key(endOfMonth(subMonths(now, 1))) };
    case 'quarter': return { from: key(startOfQuarter(now)), to: key(now) };
    case 'year': return { from: key(startOfYear(now)), to: key(now) };
    default: return { from: f.from, to: f.to };
  }
}

export function rangeError(f: Pick<ReportFilters, 'range' | 'from' | 'to'>, now = new Date()): string | null {
  const { from, to } = resolveRange(f, now);
  if (!from || !to) return 'Choose a start and an end date.';
  if (from > to) return 'The start date must be on or before the end date.';
  if (differenceInCalendarDays(parse(to), parse(from)) + 1 > MAX_SPAN_DAYS) return `The date range can be at most ${MAX_SPAN_DAYS} days. Choose a shorter period.`;
  return null;
}

export const daysIn = (r: { from: string; to: string }) => {
  const out: string[] = [];
  for (let d = parse(r.from); key(d) <= r.to; d = addDays(d, 1)) out.push(key(d));
  return out;
};
export const spanDays = (r: { from: string; to: string }) => differenceInCalendarDays(parse(r.to), parse(r.from)) + 1;
/** The period of equal length immediately before this one, for the revenue comparison line. */
export const previousPeriod = (r: { from: string; to: string }) => { const n = spanDays(r); return { from: key(addDays(parse(r.from), -n)), to: key(addDays(parse(r.from), -1)) }; };
export const inRange = (d: string, r: { from: string; to: string }) => d >= r.from && d <= r.to;

// ---------- URL codec: only non-default values are written, so links stay short and shareable ----------
const LIST: [keyof ReportFilters, string][] = [['doctors', 'doctor'], ['departments', 'dept'], ['services', 'service'], ['payStatus', 'pay'], ['methods', 'method'], ['categories', 'cat']];

export function encodeFilters(f: ReportFilters, def: ReportFilters): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.range !== def.range) sp.set('range', f.range);
  if (f.range === 'custom') { sp.set('from', f.from); sp.set('to', f.to); }
  for (const [k, name] of LIST) { const v = f[k] as string[]; if (v.length) sp.set(name, v.join(',')); }
  if (f.patientType) sp.set('type', f.patientType);
  if (f.grain !== 'day') sp.set('grain', f.grain);
  if (f.compare) sp.set('compare', '1');
  return sp;
}

export function decodeFilters(sp: URLSearchParams, report: ReportKey): ReportFilters {
  const f = defaultFilters(report);
  const r = sp.get('range') as Preset | null;
  if (r && PRESETS.some(([k]) => k === r)) f.range = r;
  if (sp.get('from') && sp.get('to')) { f.range = 'custom'; f.from = sp.get('from') as string; f.to = sp.get('to') as string; }
  for (const [k, name] of LIST) { const v = sp.get(name); if (v) (f[k] as string[]) = v.split(',').filter(Boolean); }
  const t = sp.get('type'); if (t === 'new' || t === 'returning') f.patientType = t;
  const g = sp.get('grain'); if (g === 'doctor' || g === 'department' || g === 'service') f.grain = g;
  f.compare = sp.get('compare') === '1';
  return f;
}

export function describeFilters(f: ReportFilters, names: { doctor: (id: string) => string; department: (id: string) => string; service: (id: string) => string }): string {
  const r = resolveRange(f);
  const parts = [`Date: ${r.from} to ${r.to}`];
  if (f.doctors.length) parts.push(`Doctor: ${f.doctors.map(names.doctor).join(', ')}`);
  if (f.departments.length) parts.push(`Department: ${f.departments.map(names.department).join(', ')}`);
  if (f.services.length) parts.push(`Service: ${f.services.map(names.service).join(', ')}`);
  if (f.payStatus.length) parts.push(`Payment status: ${f.payStatus.join(', ')}`);
  if (f.methods.length) parts.push(`Method: ${f.methods.join(', ')}`);
  if (f.categories.length) parts.push(`Category: ${f.categories.join(', ')}`);
  if (f.patientType) parts.push(`Patient type: ${f.patientType}`);
  return parts.join(' | ');
}
