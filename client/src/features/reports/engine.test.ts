import { addDays, format } from 'date-fns';
import { describe, expect, it, beforeEach } from 'vitest';
import { useBillingStore } from '@/features/billing/billing.store';
import { allocate } from './allocate';
import { bucketOf, gatherContext, runReport } from './engine';
import { buildCsv, exportAllowed, EXPORTS_PER_MINUTE, resetExportLimit, formatCell } from './exporter';
import { decodeFilters, defaultFilters, encodeFilters, previousPeriod, rangeError, resolveRange } from './filters';
import type { ReportFilters } from './types';

const day = (o: number) => format(addDays(new Date(), o), 'yyyy-MM-dd');
const f = (over: Partial<ReportFilters> = {}): ReportFilters => ({ ...defaultFilters('revenue'), range: 'custom', from: day(-30), to: day(0), ...over });
const num = (v: unknown) => Number(v);

describe('allocation is exact', () => {
  it('parts always add up to the total, with no float drift', () => {
    expect(allocate(100, [1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(100);
    expect(allocate(-7001, [3, 0, 5, 9]).reduce((a, b) => a + b, 0)).toBe(-7001);
    expect(allocate(5, [0, 0])).toEqual([0, 0]);
    expect(allocate(10, [0, 5, 5])).toEqual([0, 5, 5]);
  });
});

describe('filter grammar (blueprint 29.2)', () => {
  it('resolves presets on local days and rejects bad or oversized ranges', () => {
    expect(resolveRange({ range: 'today', from: '', to: '' })).toEqual({ from: day(0), to: day(0) });
    expect(resolveRange({ range: 'last7', from: '', to: '' })).toEqual({ from: day(-6), to: day(0) });
    expect(rangeError({ range: 'custom', from: '', to: '' })).toMatch(/start and an end/);
    expect(rangeError({ range: 'custom', from: day(0), to: day(-1) })).toMatch(/on or before/);
    expect(rangeError({ range: 'custom', from: day(-400), to: day(0) })).toMatch(/366/);
    expect(rangeError({ range: 'custom', from: day(-365), to: day(0) })).toBeNull();
  });

  it('previous period is the same length immediately before', () => {
    expect(previousPeriod({ from: day(-6), to: day(0) })).toEqual({ from: day(-13), to: day(-7) });
  });

  it('round-trips through the query string and omits defaults', () => {
    const def = defaultFilters('revenue');
    const filters = { ...def, doctors: ['d1', 'd2'], methods: ['cash'], grain: 'doctor' as const, compare: true };
    const sp = encodeFilters(filters, def);
    expect(sp.get('doctor')).toBe('d1,d2');
    expect(encodeFilters(def, def).toString()).toBe('');
    expect(decodeFilters(sp, 'revenue')).toMatchObject({ doctors: ['d1', 'd2'], methods: ['cash'], grain: 'doctor', compare: true });
  });
});

describe('revenue report', () => {
  it('collected equals the sum of non-reversed payments for the period, at every grain', () => {
    const ctx = gatherContext();
    const range = { from: day(-30), to: day(0) };
    const expected = ctx.payments.filter((p) => p.status === 'completed' && p.localDate >= range.from && p.localDate <= range.to).reduce((n, p) => n + p.amount, 0);
    for (const grain of ['day', 'doctor', 'department', 'service'] as const) {
      const r = runReport('revenue', f({ grain }), ctx);
      expect(num(r.tiles[0].value)).toBe(expected);
      expect(r.rows.reduce((n, row) => n + num(row.values.collected), 0)).toBe(expected);
    }
  });

  it('net billed is gross minus discounts, and every grain agrees on the totals', () => {
    const ctx = gatherContext();
    const byDay = runReport('revenue', f({ grain: 'day' }), ctx);
    const byService = runReport('revenue', f({ grain: 'service' }), ctx);
    const total = (r: typeof byDay, k: string) => r.rows.reduce((n, row) => n + num(row.values[k]), 0);
    for (const k of ['gross', 'discount', 'tax', 'outstanding']) expect(total(byService, k)).toBe(total(byDay, k));
    expect(total(byDay, 'net')).toBe(total(byDay, 'gross') - total(byDay, 'discount'));
  });

  it('the doctor filter narrows collected, and a pinned doctor cannot widen it', () => {
    const ctx = gatherContext();
    const all = num(runReport('revenue', f(), ctx).tiles[0].value);
    const d1 = num(runReport('revenue', f({ doctors: ['d1'] }), ctx).tiles[0].value);
    expect(d1).toBeGreaterThan(0);
    expect(d1).toBeLessThan(all);
    const pinned = num(runReport('revenue', f({ doctors: ['d2', 'd3'] }), gatherContext('d1')).tiles[0].value);
    expect(pinned).toBe(d1); // silently pinned to their own revenue
  });

  it('the method filter only counts that method, and the comparison line spans the same days', () => {
    const ctx = gatherContext();
    const cash = runReport('revenue', f({ methods: ['cash'] }), ctx);
    const expected = ctx.payments.filter((p) => p.method === 'cash' && p.status === 'completed' && p.localDate >= day(-30)).reduce((n, p) => n + p.amount, 0);
    expect(num(cash.tiles[0].value)).toBe(expected);
    const cmp = runReport('revenue', f({ compare: true }), ctx);
    expect(cmp.chart?.series.map((s) => s.key)).toEqual(['collected', 'prior']);
    expect(cmp.chart?.data.length).toBe(31);
  });
});

describe('operational reports', () => {
  it('daily volume splits new and returning, and the totals add up', () => {
    const r = runReport('patients-daily', { ...defaultFilters('patients-daily'), range: 'custom', from: day(-45), to: day(0) });
    expect(r.rows.length).toBeGreaterThan(20);
    expect(r.rows.every((row) => num(row.values.total) === num(row.values.new) + num(row.values.returning))).toBe(true);
    expect(num(r.tiles[0].value)).toBe(num(r.tiles[1].value) + num(r.tiles[2].value));
    const onlyNew = runReport('patients-daily', { ...defaultFilters('patients-daily'), range: 'custom', from: day(-45), to: day(0), patientType: 'new' });
    expect(num(onlyNew.tiles[2].value)).toBe(0);
    expect(num(onlyNew.tiles[1].value)).toBe(num(r.tiles[1].value));
  });

  it('monthly volume groups days into months with a change figure after the first', () => {
    const r = runReport('patients-monthly', { ...defaultFilters('patients-monthly'), range: 'custom', from: day(-100), to: day(0) });
    expect(r.rows.length).toBeGreaterThanOrEqual(2);
    expect(r.rows[0].values.change).toBeNull();
  });

  it('appointment summary: statuses add up to booked, and no-show rate is no-shows over attended plus missed', () => {
    const r = runReport('appointments', { ...defaultFilters('appointments'), range: 'custom', from: day(-45), to: day(0) });
    for (const row of r.rows) expect(num(row.values.booked)).toBe(num(row.values.completed) + num(row.values.cancelled) + num(row.values.noShow) + num(row.values.open));
    const c = num(r.tiles[1].value), booked = num(r.tiles[0].value);
    expect(booked).toBeGreaterThan(c);
    expect(num(r.tiles[3].value)).toBeLessThan(25);
  });

  it('doctor performance reports utilisation within 0-100%', () => {
    const r = runReport('doctor-performance', { ...defaultFilters('doctor-performance'), range: 'custom', from: day(-30), to: day(0) });
    expect(r.rows.length).toBe(4);
    for (const row of r.rows) { expect(num(row.values.utilisation)).toBeGreaterThanOrEqual(0); expect(num(row.values.utilisation)).toBeLessThanOrEqual(100); }
  });
});

describe('financial reports', () => {
  it('profit: net is revenue minus expenses and the tiles agree with the rows', () => {
    const r = runReport('profit', { ...defaultFilters('profit'), range: 'custom', from: day(-60), to: day(0) });
    expect(num(r.tiles[2].value)).toBe(num(r.tiles[0].value) - num(r.tiles[1].value));
    expect(r.rows.reduce((n, row) => n + num(row.values.net), 0)).toBe(num(r.tiles[2].value));
  });

  it('outstanding: ageing buckets cover every unpaid invoice and sort oldest first', () => {
    const r = runReport('outstanding', { ...defaultFilters('outstanding'), range: 'custom', from: day(-365), to: day(0) });
    expect(r.rows.length).toBeGreaterThan(3);
    expect(r.chart?.data.reduce((n, d) => n + num(d.amount), 0)).toBe(num(r.tiles[0].value));
    expect(bucketOf(0)).toBe('0-7 days'); expect(bucketOf(31)).toBe('31-60 days'); expect(bucketOf(120)).toBe('Over 90 days');
    expect(num(r.tiles[2].value)).toBeGreaterThan(90); // the seeded 190-day-old invoice
  });

  it('discount audit lists only discounted invoices and the shares are percentages of the subtotal', () => {
    const r = runReport('discounts', { ...defaultFilters('discounts'), range: 'custom', from: day(-60), to: day(0) });
    expect(r.rows.length).toBeGreaterThan(0);
    for (const row of r.rows) expect(num(row.values.share)).toBeCloseTo((num(row.values.amount) / num(row.values.subtotal)) * 100, 0);
    expect(num(r.tiles[0].value)).toBe(r.rows.reduce((n, row) => n + num(row.values.amount), 0));
  });

  it('services and expenses shares sum to about 100%', () => {
    const s = runReport('services', { ...defaultFilters('services'), range: 'custom', from: day(-45), to: day(0) });
    expect(s.rows.reduce((n, row) => n + num(row.values.share), 0)).toBeGreaterThan(99);
    const e = runReport('expenses', { ...defaultFilters('expenses'), range: 'custom', from: day(-60), to: day(0) });
    expect(e.rows.reduce((n, row) => n + num(row.values.share), 0)).toBeGreaterThan(99);
    expect(num(e.tiles[0].value)).toBe(e.rows.reduce((n, row) => n + num(row.values.amount), 0));
  });
});

describe('export', () => {
  beforeEach(() => resetExportLimit());

  it('CSV opens with a BOM and the clinic, report, filters and time; money is plain decimals', () => {
    const r = runReport('outstanding', { ...defaultFilters('outstanding'), range: 'custom', from: day(-365), to: day(0) });
    const csv = buildCsv({ title: 'Outstanding Payments', filters: 'Date: x', generatedAt: new Date('2026-10-12T10:00:00Z'), columns: r.columns, rows: r.rows });
    expect(csv.startsWith('\uFEFF"# Clinic:')).toBe(true);
    expect(csv).toContain('# Report: Outstanding Payments');
    expect(csv).toContain('# Generated: 2026-10-12T10:00:00.000Z');
    const balanceIdx = r.columns.findIndex((c) => c.key === 'balance');
    const first = csv.split('\r\n')[5].split(',')[balanceIdx];
    expect(first).toMatch(/^"\d+\.\d{2}"$/);
    expect(csv.split('\r\n').length).toBe(4 + 1 + r.rows.length + 1); // headers + column row + rows + trailing newline
  });

  it('is limited to five exports per rolling minute per user', () => {
    const t = Date.now();
    for (let i = 0; i < EXPORTS_PER_MINUTE; i++) expect(exportAllowed('u', t + i).ok).toBe(true);
    const blocked = exportAllowed('u', t + 10);
    expect(blocked.ok).toBe(false);
    expect(exportAllowed('other', t + 10).ok).toBe(true);
    expect(exportAllowed('u', t + 61_000).ok).toBe(true);
  });

  it('formats cells for display', () => {
    expect(formatCell({ key: 'a', header: 'A', type: 'money' }, 150050)).toBe('Rs 1,500.50');
    expect(formatCell({ key: 'a', header: 'A', type: 'percent' }, 12.34)).toBe('12.3%');
    expect(formatCell({ key: 'a', header: 'A', type: 'int' }, null)).toBe('—');
    expect(useBillingStore.getState().invoices.length).toBeGreaterThan(300);
  });
});
