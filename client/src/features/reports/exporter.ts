import { create } from 'zustand';
import { CLINIC, fmt } from '@/features/billing/money';
import type { Col, Row } from './types';

export const MAX_EXPORT_ROWS = 100_000;
export const EXPORTS_PER_MINUTE = 5;

const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
/** Money exports as plain decimals (no currency symbol) so a spreadsheet can sum the column. */
function cell(c: Col, v: string | number | null): string {
  if (v === null || v === undefined || v === '') return '';
  if (c.type === 'money') return q((Number(v) / 100).toFixed(2));
  if (c.type === 'percent') return q(Number(v).toFixed(1));
  return q(v);
}

/**
 * Blueprint 29.4: the file reproduces exactly the filtered, sorted view on screen, opens with clinic, report,
 * filters and generation time, and carries a UTF-8 BOM so Excel renders Urdu and Arabic names correctly.
 */
export function buildCsv(p: { title: string; filters: string; generatedAt: Date; columns: Col[]; rows: Row[] }): string {
  const head = [`# Clinic: ${CLINIC.name}`, `# Report: ${p.title}`, `# Filters: ${p.filters}`, `# Generated: ${p.generatedAt.toISOString()}`];
  const lines = [...head.map((h) => q(h)), p.columns.map((c) => q(c.header)).join(','), ...p.rows.map((r) => p.columns.map((c) => cell(c, r.values[c.key] ?? null)).join(','))];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

// ---- rate limit: 5 exports per rolling minute per user
const history = new Map<string, number[]>();
export function exportAllowed(user: string, now = Date.now()): { ok: true } | { ok: false; retryInSeconds: number } {
  const recent = (history.get(user) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= EXPORTS_PER_MINUTE) return { ok: false, retryInSeconds: Math.ceil((60_000 - (now - recent[0])) / 1000) };
  history.set(user, [...recent, now]);
  return { ok: true };
}
export const resetExportLimit = () => history.clear();

// ---- audit: every export is recorded with who, what, which filters and how many rows
export interface ExportAudit { id: string; at: number; by: string; report: string; filters: string; rows: number; format: 'csv' | 'pdf' }
export const useExportAudit = create<{ entries: ExportAudit[]; add: (e: Omit<ExportAudit, 'id' | 'at'>) => ExportAudit }>((set) => ({
  entries: [],
  add: (e) => { const entry = { ...e, id: `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, at: Date.now() }; set((s) => ({ entries: [entry, ...s.entries].slice(0, 50) })); return entry; },
}));

// ---- display formatting shared by the table and the PDF sheet
export function formatCell(c: Col, v: string | number | null): string {
  if (v === null || v === undefined || v === '') return '—';
  switch (c.type) {
    case 'money': return fmt(Number(v));
    case 'int': return Number(v).toLocaleString('en-US');
    case 'percent': return `${Number(v).toFixed(1)}%`;
    case 'days': return `${Number(v)} d`;
    case 'date': { const [y, m, d] = String(v).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
    default: return String(v);
  }
}
