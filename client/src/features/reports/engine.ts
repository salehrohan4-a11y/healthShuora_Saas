import { differenceInCalendarDays, format } from 'date-fns';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { sessionsFor } from '@/features/appointments/availability';
import { toMinutes } from '@/features/appointments/utils';
import { useBillingStore } from '@/features/billing/billing.store';
import { localDateOf } from '@/features/billing/reconciliation';
import { bookableDoctors, getDepartment, getDoctor } from '@/features/doctors/mock';
import { categoryLabel } from '@/features/expenses/reference';
import { useExpensesStore } from '@/features/expenses/expenses.store';
import { usePatientsStore } from '@/features/patients/patients.store';
import type { Appointment } from '@/features/appointments/types';
import type { Expense } from '@/features/expenses/types';
import type { Invoice, Payment } from '@/features/billing/types';
import type { Patient } from '@/features/patients/types';
import { allocate } from './allocate';
import { daysIn, inRange, previousPeriod, resolveRange, spanDays } from './filters';
import type { ChartSpec, Col, Drill, ReportFilters, ReportKey, ReportResult, Row, Tile } from './types';

/**
 * The reporting "server". It aggregates the stores the way the real API aggregates MongoDB: on the clinic's own
 * localDate strings, with filters applied before grouping, and with every invoice-level amount attributed to lines
 * by exact integer allocation. Nothing here is computed from what the screen displays (blueprint 29.3).
 */
export interface Ctx { appointments: Appointment[]; invoices: Invoice[]; payments: Payment[]; expenses: Expense[]; patients: Patient[]; now: Date; pinDoctorId?: string | null }

export function gatherContext(pinDoctorId?: string | null): Ctx {
  return { appointments: useAppointmentsStore.getState().appointments, invoices: useBillingStore.getState().invoices, payments: useBillingStore.getState().payments,
    expenses: useExpensesStore.getState().expenses, patients: usePatientsStore.getState().patients, now: new Date(), pinDoctorId };
}

const NONE = 'none';
const billable = ['issued', 'partially_paid', 'paid', 'refunded'];
const pDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const shortDay = (d: string) => format(pDate(d), 'd MMM');
const monthLabel = (k: string) => format(pDate(`${k}-01`), 'MMM yyyy');
const doctorLabel = (id: string) => (id === NONE ? 'Unassigned' : getDoctor(id)?.name ?? id);
const deptLabel = (id: string) => (id === NONE ? 'Unassigned' : getDepartment(id)?.name ?? id);
const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 1000) / 10);

// "A doctor holding only report:own_revenue is silently pinned to themselves" (blueprint 29.2)
const passDoctor = (f: ReportFilters, ctx: Ctx, id?: string) => { const sel = ctx.pinDoctorId ? [ctx.pinDoctorId] : f.doctors; return sel.length === 0 || (!!id && sel.includes(id)); };
const passDept = (f: ReportFilters, dept?: string) => f.departments.length === 0 || (!!dept && f.departments.includes(dept));
const drill = (to: string, query: Record<string, string>): Drill => ({ to, query });

// ---------------- operational ----------------
function patientVolume(ctx: Ctx, f: ReportFilters, monthly: boolean): ReportResult {
  const range = resolveRange(f);
  const completed = ctx.appointments.filter((a) => a.status === 'completed');
  const first = new Map<string, string>(); // a patient's first-ever completed visit decides "new"
  [...completed].sort((a, b) => a.localDate.localeCompare(b.localDate)).forEach((a) => { if (!first.has(a.patientId)) first.set(a.patientId, a.localDate); });
  const perDay = new Map<string, Set<string>>();
  completed.filter((a) => inRange(a.localDate, range) && passDoctor(f, ctx, a.doctorId) && passDept(f, a.departmentId))
    .forEach((a) => perDay.set(a.localDate, (perDay.get(a.localDate) ?? new Set()).add(a.patientId)));
  const day = new Map<string, { n: number; r: number }>();
  for (const [d, set] of perDay) {
    let n = 0, r = 0;
    for (const pid of set) { const kind = first.get(pid) === d ? 'new' : 'returning'; if (f.patientType && f.patientType !== kind) continue; if (kind === 'new') n++; else r++; }
    if (n + r > 0) day.set(d, { n, r });
  }
  const totalN = [...day.values()].reduce((a, v) => a + v.n, 0), totalR = [...day.values()].reduce((a, v) => a + v.r, 0);
  const tiles: Tile[] = [
    { label: 'Patients seen', value: totalN + totalR, kind: 'count', hint: 'Patient visits in the period' }, { label: 'New patients', value: totalN, kind: 'count' }, { label: 'Returning', value: totalR, kind: 'count' },
    { label: monthly ? 'Monthly average' : 'Daily average', value: '', kind: 'text' },
  ];
  if (!monthly) {
    const days = [...day.keys()].sort();
    tiles[3].value = days.length ? ((totalN + totalR) / days.length).toFixed(1) : '0';
    const rows: Row[] = days.map((d) => ({ id: d, values: { date: d, total: (day.get(d)?.n ?? 0) + (day.get(d)?.r ?? 0), new: day.get(d)?.n ?? 0, returning: day.get(d)?.r ?? 0 }, drill: drill('/appointments', { from: d, to: d, status: 'completed' }) }));
    return { tiles, columns: [{ key: 'date', header: 'Date', type: 'date' }, { key: 'total', header: 'Patients', type: 'int', align: 'right' }, { key: 'new', header: 'New', type: 'int', align: 'right' }, { key: 'returning', header: 'Returning', type: 'int', align: 'right' }], rows, defaultSort: { key: 'date', dir: 'asc' },
      chart: { kind: 'stacked', series: [{ key: 'new', label: 'New' }, { key: 'returning', label: 'Returning' }], data: daysIn(range).map((d) => ({ x: shortDay(d), new: day.get(d)?.n ?? 0, returning: day.get(d)?.r ?? 0 })) } };
  }
  const months = new Map<string, { n: number; r: number }>();
  for (const [d, v] of day) { const k = d.slice(0, 7); const c = months.get(k) ?? { n: 0, r: 0 }; months.set(k, { n: c.n + v.n, r: c.r + v.r }); }
  const keys = [...months.keys()].sort();
  tiles[3].value = keys.length ? ((totalN + totalR) / keys.length).toFixed(1) : '0';
  const rows: Row[] = keys.map((k, i) => {
    const v = months.get(k) as { n: number; r: number }; const total = v.n + v.r;
    const prev = i > 0 ? (months.get(keys[i - 1]) as { n: number; r: number }) : null; const prevTotal = prev ? prev.n + prev.r : 0;
    return { id: k, values: { month: monthLabel(k), total, new: v.n, returning: v.r, change: prev && prevTotal > 0 ? pct(total - prevTotal, prevTotal) : null }, drill: drill('/appointments', { from: `${k}-01`, to: `${k}-31`, status: 'completed' }) };
  });
  return { tiles, columns: [{ key: 'month', header: 'Month', type: 'text' }, { key: 'total', header: 'Patients', type: 'int', align: 'right' }, { key: 'new', header: 'New', type: 'int', align: 'right' }, { key: 'returning', header: 'Returning', type: 'int', align: 'right' }, { key: 'change', header: 'vs previous month', type: 'percent', align: 'right' }], rows, defaultSort: null,
    chart: { kind: 'stacked', series: [{ key: 'new', label: 'New' }, { key: 'returning', label: 'Returning' }], data: keys.map((k) => ({ x: monthLabel(k), new: months.get(k)?.n ?? 0, returning: months.get(k)?.r ?? 0 })) } };
}

function appointmentSummary(ctx: Ctx, f: ReportFilters): ReportResult {
  const range = resolveRange(f);
  const scoped = ctx.appointments.filter((a) => inRange(a.localDate, range) && passDoctor(f, ctx, a.doctorId) && passDept(f, a.departmentId));
  const per = new Map<string, { booked: number; completed: number; cancelled: number; noShow: number; open: number }>();
  for (const a of scoped) {
    const c = per.get(a.doctorId) ?? { booked: 0, completed: 0, cancelled: 0, noShow: 0, open: 0 };
    c.booked++; if (a.status === 'completed') c.completed++; else if (a.status === 'cancelled') c.cancelled++; else if (a.status === 'no_show') c.noShow++; else c.open++;
    per.set(a.doctorId, c);
  }
  const rate = (c: { completed: number; noShow: number }) => pct(c.noShow, c.completed + c.noShow);
  const rows: Row[] = [...per.entries()].sort((a, b) => b[1].booked - a[1].booked).map(([id, c]) => ({
    id, values: { doctor: doctorLabel(id), booked: c.booked, completed: c.completed, cancelled: c.cancelled, noShow: c.noShow, open: c.open, rate: rate(c) }, drill: drill('/appointments', { from: range.from, to: range.to, doctor: id }),
  }));
  const sum = (k: 'booked' | 'completed' | 'cancelled' | 'noShow') => [...per.values()].reduce((n, c) => n + c[k], 0);
  return {
    tiles: [{ label: 'Booked', value: sum('booked'), kind: 'count' }, { label: 'Completed', value: sum('completed'), kind: 'count' }, { label: 'Cancelled', value: sum('cancelled'), kind: 'count' }, { label: 'No-show rate', value: rate({ completed: sum('completed'), noShow: sum('noShow') }), kind: 'percent', hint: 'No-shows among attended and missed visits' }],
    columns: [{ key: 'doctor', header: 'Doctor', type: 'text' }, { key: 'booked', header: 'Booked', type: 'int', align: 'right' }, { key: 'completed', header: 'Completed', type: 'int', align: 'right' }, { key: 'cancelled', header: 'Cancelled', type: 'int', align: 'right' }, { key: 'noShow', header: 'No-show', type: 'int', align: 'right' }, { key: 'open', header: 'Still open', type: 'int', align: 'right' }, { key: 'rate', header: 'No-show rate', type: 'percent', align: 'right' }],
    rows, defaultSort: { key: 'booked', dir: 'desc' },
    chart: { kind: 'stacked', series: [{ key: 'completed', label: 'Completed' }, { key: 'cancelled', label: 'Cancelled' }, { key: 'noShow', label: 'No-show' }, { key: 'open', label: 'Open' }], data: rows.map((r) => ({ x: String(r.values.doctor), completed: Number(r.values.completed), cancelled: Number(r.values.cancelled), noShow: Number(r.values.noShow), open: Number(r.values.open) })) },
  };
}

function doctorPerformance(ctx: Ctx, f: ReportFilters): ReportResult {
  const range = resolveRange(f);
  const upTo = range.to < format(ctx.now, 'yyyy-MM-dd') ? range.to : format(ctx.now, 'yyyy-MM-dd'); // future days are not "available" yet
  const days = daysIn({ from: range.from, to: upTo >= range.from ? upTo : range.from });
  const paid = new Map<string, number>();
  const invById = new Map(ctx.invoices.map((i) => [i.id, i]));
  ctx.payments.filter((p) => p.status === 'completed' && inRange(p.localDate, range)).forEach((p) => { const d = invById.get(p.invoiceId)?.doctorId; if (d) paid.set(d, (paid.get(d) ?? 0) + p.amount); });
  const rows: Row[] = [];
  for (const doc of bookableDoctors) {
    if (!passDoctor(f, ctx, doc.id) || !passDept(f, doc.departmentId)) continue;
    const mine = ctx.appointments.filter((a) => a.doctorId === doc.id && inRange(a.localDate, range));
    if (!doc.isActive && mine.length === 0) continue; // a deactivated doctor only appears when they have history in the period
    const done = mine.filter((a) => a.status === 'completed');
    const timed = done.filter((a) => a.startedAt && a.completedAt);
    const avg = timed.length ? Math.round(timed.reduce((n, a) => n + ((a.completedAt as number) - (a.startedAt as number)) / 60000, 0) / timed.length) : null;
    const available = days.reduce((n, d) => n + sessionsFor(doc, d).reduce((m, s) => m + toMinutes(s.end) - toMinutes(s.start), 0), 0);
    const booked = mine.filter((a) => a.status !== 'cancelled').reduce((n, a) => n + a.durationMinutes, 0);
    const noShow = mine.filter((a) => a.status === 'no_show').length;
    rows.push({ id: doc.id, values: { doctor: doc.name, visits: done.length, revenue: paid.get(doc.id) ?? 0, avg, utilisation: Math.min(100, pct(booked, available)), noShow: pct(noShow, done.length + noShow) }, drill: drill('/appointments', { from: range.from, to: range.to, doctor: doc.id }) });
  }
  const sumV = rows.reduce((n, r) => n + Number(r.values.visits), 0), sumR = rows.reduce((n, r) => n + Number(r.values.revenue), 0);
  const avgs = rows.filter((r) => r.values.avg !== null), utils = rows.map((r) => Number(r.values.utilisation));
  return {
    tiles: [{ label: 'Completed visits', value: sumV, kind: 'count' }, { label: 'Revenue collected', value: sumR, kind: 'money' },
      { label: 'Average duration', value: `${avgs.length ? Math.round(avgs.reduce((n, r) => n + Number(r.values.avg), 0) / avgs.length) : 0} min`, kind: 'text', hint: 'Per completed visit' }, { label: 'Average utilisation', value: utils.length ? Math.round(utils.reduce((a, b) => a + b, 0) / utils.length) : 0, kind: 'percent', hint: 'Booked minutes over available minutes' }],
    columns: [{ key: 'doctor', header: 'Doctor', type: 'text' }, { key: 'visits', header: 'Visits', type: 'int', align: 'right' }, { key: 'revenue', header: 'Revenue', type: 'money', align: 'right' }, { key: 'avg', header: 'Avg duration (min)', type: 'int', align: 'right' }, { key: 'utilisation', header: 'Utilisation', type: 'percent', align: 'right' }, { key: 'noShow', header: 'No-show rate', type: 'percent', align: 'right' }],
    rows, defaultSort: { key: 'visits', dir: 'desc' }, chart: { kind: 'bar', series: [{ key: 'visits', label: 'Completed visits' }], data: rows.map((r) => ({ x: String(r.values.doctor), visits: Number(r.values.visits) })) },
  };
}

// ---------------- financial ----------------
interface BillFact { date: string; doctor: string; dept: string; svc: string; svcLabel: string; qty: number; gross: number; discount: number; tax: number; outstanding: number }
interface PayFact { date: string; doctor: string; dept: string; svc: string; svcLabel: string; amount: number }

/** Every invoice amount is attributed to lines with exact integer allocation, so totals by day, doctor, department or service always agree. */
export function facts(ctx: Ctx, f: ReportFilters, range: { from: string; to: string }) {
  const bill: BillFact[] = [], pay: PayFact[] = [], refund: PayFact[] = [];
  const byInv = new Map<string, Payment[]>();
  ctx.payments.forEach((p) => byInv.set(p.invoiceId, [...(byInv.get(p.invoiceId) ?? []), p]));
  for (const inv of ctx.invoices) {
    if (!billable.includes(inv.status)) continue;
    if (!passDoctor(f, ctx, inv.doctorId)) continue;
    const dept = inv.doctorId ? getDoctor(inv.doctorId)?.departmentId ?? NONE : NONE;
    if (!passDept(f, inv.doctorId ? dept : undefined)) continue;
    const pays = byInv.get(inv.id) ?? [];
    if (f.methods.length && !pays.some((p) => p.status === 'completed' && f.methods.includes(p.method))) continue;
    if (f.payStatus.length) {
      const st = inv.status === 'paid' ? 'paid' : inv.status === 'partially_paid' ? 'partially_paid' : inv.status === 'issued' && inv.amountPaid === 0 ? 'unpaid' : '';
      if (!f.payStatus.includes(st)) continue;
    }
    const w = inv.items.map((i) => Math.max(0, i.lineTotal));
    const tw = inv.items.map((i, n) => (i.taxable ? w[n] : 0));
    const gross = allocate(inv.subtotal, w), disc = allocate(inv.discount?.amount ?? 0, w), tax = allocate(inv.taxAmount, tw);
    const live = (inv.status === 'issued' || inv.status === 'partially_paid') && !inv.creditedBy && !inv.creditNoteFor;
    const out = allocate(live ? inv.balance : 0, w);
    const pa = pays.map((p) => allocate(p.amount, w));
    const day = localDateOf(inv.issuedAt ?? inv.createdAt);
    inv.items.forEach((it, n) => {
      if (f.services.length && !(it.serviceId && f.services.includes(it.serviceId))) return;
      const base = { doctor: inv.doctorId ?? NONE, dept, svc: it.serviceId ?? `free:${it.description}`, svcLabel: it.description };
      if (inRange(day, range)) bill.push({ ...base, date: day, qty: inv.creditNoteFor ? -it.quantity : it.quantity, gross: gross[n], discount: disc[n], tax: tax[n], outstanding: out[n] });
      pays.forEach((p, pi) => {
        if (f.methods.length && !f.methods.includes(p.method)) return;
        if (p.status === 'completed' && inRange(p.localDate, range)) pay.push({ ...base, date: p.localDate, amount: pa[pi][n] });
        if (p.status === 'reversed' && p.reversal && inRange(localDateOf(p.reversal.at), range)) refund.push({ ...base, date: localDateOf(p.reversal.at), amount: pa[pi][n] });
      });
    });
  }
  return { bill, pay, refund };
}

const sumBy = <T,>(list: T[], pick: (x: T) => number) => list.reduce((n, x) => n + pick(x), 0);

function revenue(ctx: Ctx, f: ReportFilters): ReportResult {
  const range = resolveRange(f);
  const { bill, pay, refund } = facts(ctx, f, range);
  const key = (x: { date: string; doctor: string; dept: string; svc: string }) => (f.grain === 'day' ? x.date : f.grain === 'doctor' ? x.doctor : f.grain === 'department' ? x.dept : x.svc);
  const label = (x: { date: string; doctor: string; dept: string; svcLabel: string }) => (f.grain === 'day' ? x.date : f.grain === 'doctor' ? doctorLabel(x.doctor) : f.grain === 'department' ? deptLabel(x.dept) : x.svcLabel);
  const acc = new Map<string, { label: string; gross: number; discount: number; tax: number; collected: number; refunded: number; outstanding: number }>();
  const slot = (x: { date: string; doctor: string; dept: string; svc: string; svcLabel: string }) => { const k = key(x); if (!acc.has(k)) acc.set(k, { label: label(x), gross: 0, discount: 0, tax: 0, collected: 0, refunded: 0, outstanding: 0 }); return acc.get(k) as NonNullable<ReturnType<typeof acc.get>>; };
  bill.forEach((b) => { const s = slot(b); s.gross += b.gross; s.discount += b.discount; s.tax += b.tax; s.outstanding += b.outstanding; });
  pay.forEach((p) => { slot(p).collected += p.amount; });
  refund.forEach((p) => { slot(p).refunded += p.amount; });
  const rows: Row[] = [...acc.entries()].map(([k, v]) => ({
    id: k, values: { label: v.label, gross: v.gross, discount: v.discount, net: v.gross - v.discount, tax: v.tax, collected: v.collected, refunded: v.refunded, outstanding: v.outstanding },
    drill: drill('/invoices', f.grain === 'day' ? { from: k, to: k } : f.grain === 'doctor' && k !== NONE ? { from: range.from, to: range.to, doctor: k } : { from: range.from, to: range.to }),
  }));
  const byDay = (list: PayFact[], r: { from: string; to: string }) => { const m = new Map<string, number>(); list.forEach((p) => m.set(p.date, (m.get(p.date) ?? 0) + p.amount)); return daysIn(r).map((d) => m.get(d) ?? 0); };
  const cur = byDay(pay, range);
  const prevRange = previousPeriod(range);
  const prev = f.compare ? byDay(facts(ctx, f, prevRange).pay, prevRange) : null;
  const chart: ChartSpec = { kind: 'line', money: true, series: [{ key: 'collected', label: 'Collected' }, ...(prev ? [{ key: 'prior', label: 'Previous period', dashed: true }] : [])],
    data: daysIn(range).map((d, i) => ({ x: shortDay(d), collected: cur[i], ...(prev ? { prior: prev[i] ?? 0 } : {}) })) };
  const q = { from: range.from, to: range.to };
  return {
    tiles: [{ label: 'Collected', value: sumBy(pay, (p) => p.amount), kind: 'money', drill: drill('/payments', q), hint: 'Non-reversed payments received in the period' },
      { label: 'Outstanding', value: sumBy(bill, (b) => b.outstanding), kind: 'money', drill: drill('/reports/outstanding', {}), hint: 'Unpaid balance on invoices issued in the period' },
      { label: 'Discounts', value: sumBy(bill, (b) => b.discount), kind: 'money', drill: drill('/reports/discounts', q) }, { label: 'Refunded', value: sumBy(refund, (p) => p.amount), kind: 'money', drill: drill('/payments', { ...q, status: 'reversed' }) }],
    columns: [{ key: 'label', header: f.grain === 'day' ? 'Date' : f.grain === 'doctor' ? 'Doctor' : f.grain === 'department' ? 'Department' : 'Service', type: f.grain === 'day' ? 'date' : 'text' }, { key: 'gross', header: 'Gross billed', type: 'money', align: 'right' }, { key: 'discount', header: 'Discounts', type: 'money', align: 'right' },
      { key: 'net', header: 'Net billed', type: 'money', align: 'right' }, { key: 'tax', header: 'Tax', type: 'money', align: 'right' }, { key: 'collected', header: 'Collected', type: 'money', align: 'right' }, { key: 'refunded', header: 'Refunded', type: 'money', align: 'right' }, { key: 'outstanding', header: 'Outstanding', type: 'money', align: 'right' }],
    rows, chart, defaultSort: f.grain === 'day' ? { key: 'label', dir: 'asc' } : { key: 'collected', dir: 'desc' },
  };
}

function expensesReport(ctx: Ctx, f: ReportFilters): ReportResult {
  const range = resolveRange(f);
  const scoped = ctx.expenses.filter((e) => inRange(e.date, range) && (f.categories.length === 0 || f.categories.includes(e.category)));
  const per = new Map<string, { amount: number; count: number; cash: number }>();
  scoped.forEach((e) => { const c = per.get(e.category) ?? { amount: 0, count: 0, cash: 0 }; per.set(e.category, { amount: c.amount + e.amount, count: c.count + 1, cash: c.cash + (e.paymentMethod === 'cash' ? e.amount : 0) }); });
  const total = sumBy(scoped, (e) => e.amount);
  const rows: Row[] = [...per.entries()].sort((a, b) => b[1].amount - a[1].amount).map(([c, v]) => ({ id: c, values: { category: categoryLabel[c as keyof typeof categoryLabel], count: v.count, amount: v.amount, share: pct(v.amount, total), cash: v.cash }, drill: drill('/expenses', { category: c, from: range.from, to: range.to }) }));
  return {
    tiles: [{ label: 'Total spent', value: total, kind: 'money' }, { label: 'Entries', value: scoped.length, kind: 'count' }, { label: 'Largest category', value: rows[0] ? String(rows[0].values.category) : '—', kind: 'text', hint: rows[0] ? undefined : undefined },
      { label: 'Average per day', value: Math.round(total / Math.max(1, spanDays(range))), kind: 'money' }],
    columns: [{ key: 'category', header: 'Category', type: 'text' }, { key: 'count', header: 'Entries', type: 'int', align: 'right' }, { key: 'amount', header: 'Amount', type: 'money', align: 'right' }, { key: 'share', header: 'Share', type: 'percent', align: 'right' }, { key: 'cash', header: 'Paid in cash', type: 'money', align: 'right' }],
    rows, defaultSort: { key: 'amount', dir: 'desc' }, chart: { kind: 'bar', money: true, series: [{ key: 'amount', label: 'Spent' }], data: rows.map((r) => ({ x: String(r.values.category), amount: Number(r.values.amount) })) },
  };
}

function netPosition(ctx: Ctx, f: ReportFilters): ReportResult {
  const range = resolveRange(f);
  const days = daysIn(range);
  const byDay = (d: string) => ({ rev: sumBy(ctx.payments.filter((p) => p.status === 'completed' && p.localDate === d), (p) => p.amount), exp: sumBy(ctx.expenses.filter((e) => e.date === d), (e) => e.amount) });
  const monthly = days.length > 31;
  const buckets = new Map<string, { rev: number; exp: number }>();
  for (const d of days) { const k = monthly ? d.slice(0, 7) : d; const v = byDay(d); const c = buckets.get(k) ?? { rev: 0, exp: 0 }; buckets.set(k, { rev: c.rev + v.rev, exp: c.exp + v.exp }); }
  const rows: Row[] = [...buckets.entries()].map(([k, v]) => ({ id: k, values: { period: monthly ? monthLabel(k) : k, revenue: v.rev, expenses: v.exp, net: v.rev - v.exp, margin: v.rev > 0 ? pct(v.rev - v.exp, v.rev) : null } }));
  const rev = sumBy(rows, (r) => Number(r.values.revenue)), exp = sumBy(rows, (r) => Number(r.values.expenses));
  return {
    tiles: [{ label: 'Revenue collected', value: rev, kind: 'money', drill: drill('/payments', { from: range.from, to: range.to }) }, { label: 'Expenses', value: exp, kind: 'money', drill: drill('/expenses', { from: range.from, to: range.to }) },
      { label: 'Net position', value: rev - exp, kind: 'money' }, { label: 'Margin', value: rev > 0 ? pct(rev - exp, rev) : 0, kind: 'percent' }],
    columns: [{ key: 'period', header: monthly ? 'Month' : 'Date', type: monthly ? 'text' : 'date' }, { key: 'revenue', header: 'Revenue', type: 'money', align: 'right' }, { key: 'expenses', header: 'Expenses', type: 'money', align: 'right' }, { key: 'net', header: 'Net', type: 'money', align: 'right' }, { key: 'margin', header: 'Margin', type: 'percent', align: 'right' }],
    rows, defaultSort: null, chart: { kind: 'bar', money: true, series: [{ key: 'revenue', label: 'Revenue' }, { key: 'expenses', label: 'Expenses' }], data: rows.map((r) => ({ x: String(r.values.period).length === 10 ? shortDay(String(r.values.period)) : String(r.values.period), revenue: Number(r.values.revenue), expenses: Number(r.values.expenses) })) },
  };
}

function serviceUtilisation(ctx: Ctx, f: ReportFilters): ReportResult {
  const range = resolveRange(f);
  const { bill } = facts(ctx, { ...f, methods: [], payStatus: [] }, range);
  const per = new Map<string, { label: string; qty: number; net: number }>();
  bill.forEach((b) => { const c = per.get(b.svc) ?? { label: b.svcLabel, qty: 0, net: 0 }; per.set(b.svc, { label: c.label, qty: c.qty + b.qty, net: c.net + b.gross - b.discount }); });
  const total = sumBy([...per.values()], (v) => v.net);
  const rows: Row[] = [...per.entries()].sort((a, b) => b[1].net - a[1].net).map(([k, v]) => ({ id: k, values: { service: v.label, qty: v.qty, revenue: v.net, share: pct(v.net, total) }, drill: drill('/invoices', { from: range.from, to: range.to }) }));
  return {
    tiles: [{ label: 'Services sold', value: sumBy(rows, (r) => Number(r.values.qty)), kind: 'count' }, { label: 'Distinct services', value: rows.length, kind: 'count' }, { label: 'Top service', value: rows[0] ? String(rows[0].values.service) : '—', kind: 'text' }, { label: 'Net revenue', value: total, kind: 'money', hint: 'After discounts, before tax' }],
    columns: [{ key: 'service', header: 'Service', type: 'text' }, { key: 'qty', header: 'Quantity', type: 'int', align: 'right' }, { key: 'revenue', header: 'Net revenue', type: 'money', align: 'right' }, { key: 'share', header: 'Share', type: 'percent', align: 'right' }],
    rows, defaultSort: { key: 'revenue', dir: 'desc' }, chart: { kind: 'bar', money: true, series: [{ key: 'revenue', label: 'Net revenue' }], data: rows.slice(0, 8).map((r) => ({ x: String(r.values.service), revenue: Number(r.values.revenue) })) },
  };
}

export const AGE_BUCKETS = [['0-7 days', 0, 7], ['8-30 days', 8, 30], ['31-60 days', 31, 60], ['61-90 days', 61, 90], ['Over 90 days', 91, 100000]] as const;
export const bucketOf = (age: number) => AGE_BUCKETS.find(([, lo, hi]) => age >= lo && age <= hi)?.[0] ?? 'Over 90 days';

function outstanding(ctx: Ctx, f: ReportFilters): ReportResult {
  const range = resolveRange(f);
  const names = new Map(ctx.patients.map((p) => [p.id, p]));
  const list = ctx.invoices.filter((i) => (i.status === 'issued' || i.status === 'partially_paid') && !i.creditedBy && !i.creditNoteFor && i.balance > 0
    && inRange(localDateOf(i.issuedAt ?? i.createdAt), range) && passDoctor(f, ctx, i.doctorId) && passDept(f, i.doctorId ? getDoctor(i.doctorId)?.departmentId : undefined)
    && (f.payStatus.length === 0 || f.payStatus.includes(i.status === 'partially_paid' ? 'partially_paid' : 'unpaid')));
  const rows: Row[] = list.map((i) => {
    const age = differenceInCalendarDays(ctx.now, pDate(localDateOf(i.issuedAt ?? i.createdAt)));
    const p = names.get(i.patientId);
    return { id: i.id, invoiceId: i.id, phone: p?.phone, values: { number: i.number ?? '—', date: localDateOf(i.issuedAt ?? i.createdAt), age, bucket: bucketOf(age), patient: p?.name ?? '—', phone: p?.phone ?? '', doctor: i.doctorId ? doctorLabel(i.doctorId) : '—', total: i.total, paid: i.amountPaid, balance: i.balance } };
  });
  const buckets = AGE_BUCKETS.map(([label]) => ({ x: label, amount: sumBy(rows.filter((r) => r.values.bucket === label), (r) => Number(r.values.balance)) }));
  return {
    tiles: [{ label: 'Total outstanding', value: sumBy(rows, (r) => Number(r.values.balance)), kind: 'money' }, { label: 'Invoices', value: rows.length, kind: 'count' },
      { label: 'Oldest', value: rows.length ? Math.max(...rows.map((r) => Number(r.values.age))) : 0, kind: 'days' }, { label: 'Over 30 days', value: sumBy(rows.filter((r) => Number(r.values.age) > 30), (r) => Number(r.values.balance)), kind: 'money' }],
    columns: [{ key: 'number', header: 'Invoice', type: 'text' }, { key: 'date', header: 'Issued', type: 'date' }, { key: 'age', header: 'Age', type: 'days', align: 'right' }, { key: 'bucket', header: 'Bucket', type: 'text' }, { key: 'patient', header: 'Patient', type: 'text' }, { key: 'phone', header: 'Phone', type: 'text' },
      { key: 'doctor', header: 'Doctor', type: 'text' }, { key: 'total', header: 'Total', type: 'money', align: 'right' }, { key: 'paid', header: 'Paid', type: 'money', align: 'right' }, { key: 'balance', header: 'Balance', type: 'money', align: 'right' }],
    rows, defaultSort: { key: 'age', dir: 'desc' }, chart: { kind: 'bar', money: true, series: [{ key: 'amount', label: 'Outstanding' }], data: buckets },
  };
}

function discountAudit(ctx: Ctx, f: ReportFilters): ReportResult {
  const range = resolveRange(f);
  const names = new Map(ctx.patients.map((p) => [p.id, p.name]));
  const inScope = ctx.invoices.filter((i) => billable.includes(i.status) && !i.creditNoteFor && inRange(localDateOf(i.issuedAt ?? i.createdAt), range) && passDoctor(f, ctx, i.doctorId) && passDept(f, i.doctorId ? getDoctor(i.doctorId)?.departmentId : undefined));
  const discounted = inScope.filter((i) => i.discount && i.discount.amount > 0);
  const rows: Row[] = discounted.map((i) => ({ id: i.id, invoiceId: i.id, values: {
    number: i.number ?? '—', date: localDateOf(i.issuedAt ?? i.createdAt), patient: names.get(i.patientId) ?? '—', subtotal: i.subtotal, type: i.discount?.type === 'percent' ? 'Percent' : 'Fixed', amount: i.discount?.amount ?? 0,
    share: pct(i.discount?.amount ?? 0, i.subtotal), reason: i.discount?.reason ?? '', by: i.discount?.grantedBy ?? '' } }));
  const byUser = new Map<string, number>();
  rows.forEach((r) => byUser.set(String(r.values.by), (byUser.get(String(r.values.by)) ?? 0) + Number(r.values.amount)));
  const top = [...byUser.entries()].sort((a, b) => b[1] - a[1])[0];
  const totalDiscount = sumBy(rows, (r) => Number(r.values.amount)), gross = sumBy(inScope, (i) => i.subtotal);
  return {
    tiles: [{ label: 'Total discount value', value: totalDiscount, kind: 'money' }, { label: 'Discounted invoices', value: rows.length, kind: 'count' }, { label: 'Of gross billing', value: pct(totalDiscount, gross), kind: 'percent' },
      { label: 'Top granting user', value: top ? top[0] : '—', kind: 'text', hint: top ? undefined : undefined }],
    columns: [{ key: 'number', header: 'Invoice', type: 'text' }, { key: 'date', header: 'Date', type: 'date' }, { key: 'patient', header: 'Patient', type: 'text' }, { key: 'subtotal', header: 'Subtotal', type: 'money', align: 'right' }, { key: 'type', header: 'Type', type: 'text' },
      { key: 'amount', header: 'Discount', type: 'money', align: 'right' }, { key: 'share', header: '% of subtotal', type: 'percent', align: 'right' }, { key: 'reason', header: 'Reason', type: 'text' }, { key: 'by', header: 'Granted by', type: 'text' }],
    rows, defaultSort: { key: 'date', dir: 'desc' }, chart: { kind: 'bar', money: true, series: [{ key: 'amount', label: 'Discount value' }], data: [...byUser.entries()].map(([x, amount]) => ({ x, amount })) },
  };
}

export function runReport(key: ReportKey, f: ReportFilters, ctx: Ctx = gatherContext()): ReportResult {
  switch (key) {
    case 'patients-daily': return patientVolume(ctx, f, false);
    case 'patients-monthly': return patientVolume(ctx, f, true);
    case 'appointments': return appointmentSummary(ctx, f);
    case 'doctor-performance': return doctorPerformance(ctx, f);
    case 'revenue': return revenue(ctx, f);
    case 'expenses': return expensesReport(ctx, f);
    case 'profit': return netPosition(ctx, f);
    case 'services': return serviceUtilisation(ctx, f);
    case 'outstanding': return outstanding(ctx, f);
    case 'discounts': return discountAudit(ctx, f);
  }
}
export type { Col };
