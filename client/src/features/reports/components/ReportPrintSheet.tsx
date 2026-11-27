import { format } from 'date-fns';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { CLINIC } from '@/features/billing/money';
import { fmt } from '@/features/billing/money';
import { formatCell } from '../exporter';
import type { Col, Row, Tile } from '../types';

/** "Export PDF": a print-ready sheet of exactly what is on screen (sorted rows, current filters). */
export function ReportPrintSheet({ open, onClose, title, filters, tiles, columns, rows }: { open: boolean; onClose: () => void; title: string; filters: string; tiles: Tile[]; columns: Col[]; rows: Row[] }) {
  const tile = (t: Tile) => (t.kind === 'money' ? fmt(Number(t.value)) : t.kind === 'percent' ? `${Number(t.value).toFixed(1)}%` : t.kind === 'days' ? `${t.value} days` : typeof t.value === 'number' ? t.value.toLocaleString('en-US') : t.value);
  return (
    <Modal open={open} onClose={onClose} title="Print or save as PDF" className="max-w-4xl">
      <div className="print-area rounded-lg border border-border bg-white p-6 text-xs text-slate-900">
        <div className="border-b border-slate-300 pb-2"><div className="text-base font-bold">{CLINIC.name}</div><div className="text-sm font-semibold">{title}</div><div className="text-slate-600">{filters}</div><div className="text-slate-500">Generated {format(new Date(), 'd MMM yyyy, h:mm a')}</div></div>
        <div className="my-3 grid grid-cols-4 gap-3">{tiles.map((t) => <div key={t.label} className="rounded border border-slate-300 p-2"><div className="text-slate-500">{t.label}</div><div className="text-sm font-bold">{tile(t)}</div></div>)}</div>
        <table className="w-full border-collapse">
          <thead><tr>{columns.map((c) => <th key={c.key} className={`border border-slate-300 bg-slate-100 px-2 py-1 ${c.align === 'right' ? 'text-right' : 'text-left'}`}>{c.header}</th>)}</tr></thead>
          <tbody>{rows.slice(0, 500).map((r) => <tr key={r.id}>{columns.map((c) => <td key={c.key} className={`border border-slate-300 px-2 py-1 ${c.align === 'right' ? 'text-right' : ''}`}>{formatCell(c, r.values[c.key] ?? null)}</td>)}</tr>)}</tbody>
        </table>
        {rows.length > 500 && <p className="mt-2 text-slate-500">Showing the first 500 of {rows.length} rows. Use CSV for the full set.</p>}
      </div>
      <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Close</Button><Button onClick={() => window.print()}><Printer className="size-4" />Print / Save as PDF</Button></div>
    </Modal>
  );
}
