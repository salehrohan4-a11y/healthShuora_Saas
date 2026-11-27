import { format } from 'date-fns';
import { sessionsFor } from '@/features/appointments/availability';
import { toMinutes } from '@/features/appointments/utils';
import { useConsultationsStore } from '@/features/consultations/consultations.store';
import { facts, gatherContext, runReport } from '@/features/reports/engine';
import { daysIn, defaultFilters, resolveRange } from '@/features/reports/filters';
import type { Preset } from '@/features/reports/types';
import { getDoctor } from './mock';

export interface DoctorMetrics {
  range: { from: string; to: string }; patientsSeen: number; newPatients: number; returningPatients: number; revenue: number; avgDurationMin: number | null;
  utilisation: number; noShowRate: number; followUpRate: number | null;
}

/** Trimmed median: drops the top and bottom 5% so one very long or very short visit never skews it (blueprint 20.3). */
export function trimmedMedian(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const k = Math.floor(s.length * 0.05);
  const t = s.slice(k, s.length - k);
  const m = Math.floor(t.length / 2);
  return Math.round(t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2);
}

/** Operational metrics for one doctor. They are not a ranking and are never compared across doctors. */
export function doctorMetrics(doctorId: string, preset: Preset): DoctorMetrics {
  const f = { ...defaultFilters('doctor-performance'), range: preset, doctors: [doctorId] };
  const range = resolveRange(f);
  const ctx = gatherContext();
  const doc = getDoctor(doctorId);
  const mine = ctx.appointments.filter((a) => a.doctorId === doctorId && a.localDate >= range.from && a.localDate <= range.to);
  const done = mine.filter((a) => a.status === 'completed');
  const noShow = mine.filter((a) => a.status === 'no_show').length;
  const durations = done.filter((a) => a.startedAt && a.completedAt).map((a) => ((a.completedAt as number) - (a.startedAt as number)) / 60000);
  const today = format(ctx.now, 'yyyy-MM-dd');
  const days = daysIn({ from: range.from, to: range.to < today ? range.to : today >= range.from ? today : range.from });
  const available = doc ? days.reduce((n, d) => n + sessionsFor(doc, d).reduce((m, s) => m + toMinutes(s.end) - toMinutes(s.start), 0), 0) : 0;
  const booked = mine.filter((a) => a.status !== 'cancelled').reduce((n, a) => n + a.durationMinutes, 0);
  const { bill } = facts(ctx, f, range);
  const vol = runReport('patients-daily', f, ctx);
  const from = new Date(`${range.from}T00:00:00`).getTime(), to = new Date(`${range.to}T23:59:59`).getTime();
  const consults = useConsultationsStore.getState().consultations.filter((c) => c.doctorId === doctorId && c.status !== 'draft' && c.startedAt >= from && c.startedAt <= to);
  return {
    range, patientsSeen: done.length, newPatients: Number(vol.tiles[1].value), returningPatients: Number(vol.tiles[2].value),
    revenue: bill.reduce((n, b) => n + b.gross - b.discount, 0), // net of discounts, before tax
    avgDurationMin: trimmedMedian(durations), utilisation: available ? Math.min(100, Math.round((booked / available) * 100)) : 0,
    noShowRate: done.length + noShow ? Math.round((noShow / (done.length + noShow)) * 1000) / 10 : 0,
    followUpRate: consults.length ? Math.round((consults.filter((c) => c.followUp.date).length / consults.length) * 1000) / 10 : null,
  };
}
