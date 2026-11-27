import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { useCan } from '@/hooks/useCan';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/stores/auth.store';
import { bookableDoctors } from '@/features/doctors/mock';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { PatientCombobox } from '@/features/appointments/components/PatientCombobox';
import { useConsultationsStore } from '@/features/consultations/consultations.store';
import { useBillingStore } from '../billing.store';
import { CLINIC, bpToInput, computeTotals, fmt, moneyToInput, parseBp, parseMoney } from '../money';
import { doctorFeeServiceId, getService, searchServices } from '../services';
import { validateInvoice } from '../validation';
import type { Invoice, InvoiceInput } from '../types';
import { IssueConfirmModal } from './BillingDialogs';

interface Line { key: string; serviceId?: string; description: string; quantity: string; unitPrice: string; lineDiscount: string; taxable: boolean }
interface Disc { on: boolean; type: 'fixed' | 'percent'; value: string; reason: string }
interface FormState { patientId: string; doctorId: string; appointmentId?: string; consultationId?: string; lines: Line[]; discount: Disc; notes: string; dueDate: string }

let k = 0;
const key = () => `l${++k}`;
const blankLine = (): Line => ({ key: key(), description: '', quantity: '1', unitPrice: '', lineDiscount: '', taxable: false });
const lineFromService = (id: string): Line => { const s = getService(id); return s ? { key: key(), serviceId: s.id, description: s.name, quantity: '1', unitPrice: moneyToInput(s.price), lineDiscount: '', taxable: s.taxable } : blankLine(); };

function initialState(invoice: Invoice | undefined, initial: { patientId?: string; appointmentId?: string } | undefined): FormState {
  if (invoice) {
    return {
      patientId: invoice.patientId, doctorId: invoice.doctorId ?? '', appointmentId: invoice.appointmentId, consultationId: invoice.consultationId,
      lines: invoice.items.length ? invoice.items.map((i) => ({ key: key(), serviceId: i.serviceId, description: i.description, quantity: String(i.quantity), unitPrice: moneyToInput(i.unitPrice), lineDiscount: i.lineDiscount ? moneyToInput(i.lineDiscount) : '', taxable: i.taxable })) : [blankLine()],
      discount: invoice.discount ? { on: true, type: invoice.discount.type, value: invoice.discount.type === 'percent' ? bpToInput(invoice.discount.value) : moneyToInput(invoice.discount.value), reason: invoice.discount.reason } : { on: false, type: 'percent', value: '', reason: '' },
      notes: invoice.notes ?? '', dueDate: invoice.dueDate ?? '',
    };
  }
  const base: FormState = { patientId: initial?.patientId ?? '', doctorId: '', lines: [blankLine()], discount: { on: false, type: 'percent', value: '', reason: '' }, notes: '', dueDate: '' };
  const appt = initial?.appointmentId ? useAppointmentsStore.getState().appointments.find((a) => a.id === initial.appointmentId) : undefined;
  if (!appt) return base;
  // a new invoice starts pre-filled from the linked visit
  const con = useConsultationsStore.getState().consultations.find((c) => c.appointmentId === appt.id);
  return { ...base, patientId: appt.patientId, doctorId: appt.doctorId, appointmentId: appt.id, consultationId: con?.id, lines: [lineFromService(doctorFeeServiceId[appt.doctorId] ?? 'svc-gp')] };
}

const MoneyField = ({ value, onChange, label, invalid }: { value: string; onChange: (v: string) => void; label: string; invalid?: boolean }) => (
  <Input aria-label={label} inputMode="decimal" value={value} aria-invalid={invalid} onChange={(e) => { if (/^\d*\.?\d{0,2}$/.test(e.target.value)) onChange(e.target.value); }} className="text-right" />
);

function ServiceInput({ line, onPick, onText }: { line: Line; onPick: (id: string) => void; onText: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const results = open ? searchServices(line.description) : [];
  return (
    <div className="relative">
      <Input aria-label="Service or description" placeholder="Service (type 2+ letters) or free text" value={line.description} maxLength={200}
        onChange={(e) => { onText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
      {results.length > 0 && (
        <ul role="listbox" className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-border bg-surface py-1 shadow-card">
          {results.map((s) => <li key={s.id} role="option" aria-selected={false} onMouseDown={(e) => { e.preventDefault(); onPick(s.id); setOpen(false); }} className="flex cursor-pointer justify-between gap-3 px-3 py-2 text-sm hover:bg-accent-soft"><span>{s.name}</span><span className="text-xs text-ink-muted">{fmt(s.price)}</span></li>)}
        </ul>
      )}
    </div>
  );
}

interface Props { mode: 'create' | 'edit'; invoice?: Invoice; initial?: { patientId?: string; appointmentId?: string }; variant: 'page' | 'modal'; onDone: (invoice: Invoice, issued: boolean) => void; onCancel: () => void }

export function InvoiceFormBody({ mode, invoice, initial, variant, onDone, onCancel }: Props) {
  const createDraft = useBillingStore((s) => s.createDraft);
  const updateDraft = useBillingStore((s) => s.updateDraft);
  const issue = useBillingStore((s) => s.issue);
  const canDiscount = useCan('billing:discount');
  const isOwner = useAuthStore((s) => s.user?.role === 'owner');
  const [st, setSt] = useState<FormState>(() => initialState(invoice, initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<FormState>) => setSt((s) => ({ ...s, ...p }));
  const setLine = (key: string, p: Partial<Line>) => setSt((s) => ({ ...s, lines: s.lines.map((l) => (l.key === key ? { ...l, ...p } : l)) }));

  // everything below is derived from the lines; the same maths the "server" re-runs on save
  const { input, parseErrors } = useMemo(() => {
    const pe: Record<string, string> = {};
    const items = st.lines.map((l, n) => {
      const price = parseMoney(l.unitPrice); const disc = parseMoney(l.lineDiscount);
      if (price === null) pe[`items.${n}.unitPrice`] = 'Enter a valid amount, e.g. 1500 or 1500.50';
      if (disc === null) pe[`items.${n}.lineDiscount`] = 'Enter a valid amount.';
      return { serviceId: l.serviceId, description: l.description, quantity: Number(l.quantity), unitPrice: price ?? 0, lineDiscount: disc ?? 0, taxable: l.taxable };
    });
    let discount: InvoiceInput['discount'] = null;
    if (st.discount.on) {
      const v = st.discount.type === 'percent' ? parseBp(st.discount.value) : parseMoney(st.discount.value);
      if (v === null) pe['discount.value'] = 'Enter a valid number.';
      discount = { type: st.discount.type, value: v ?? 0, reason: st.discount.reason };
    }
    const inp: InvoiceInput = { patientId: st.patientId, doctorId: st.doctorId || undefined, appointmentId: st.appointmentId, consultationId: st.consultationId, items, discount, notes: st.notes, dueDate: st.dueDate };
    return { input: inp, parseErrors: pe };
  }, [st]);

  const totals = computeTotals(input.items, input.discount ? { type: input.discount.type, value: input.discount.value } : null, CLINIC.taxRateBp);
  const allErrors = { ...errors };
  const e = (path: string) => allErrors[path];

  const check = (forIssue: boolean) => {
    const found = { ...parseErrors, ...validateInvoice(input, { forIssue, actorIsOwner: !!isOwner }) };
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  const persist = (): Invoice | null => {
    const r = mode === 'edit' && invoice ? updateDraft(invoice.id, input, !!isOwner) : createDraft(input, !!isOwner);
    if (!r.ok) { setErrors({ ...(r.fields ?? {}), form: r.error }); return null; }
    return r.data;
  };
  const saveDraft = () => { if (!check(false)) return; const inv = persist(); if (inv) onDone(inv, false); };
  const askIssue = () => { if (check(true)) setConfirm(true); };
  const doIssue = async () => {
    setBusy(true); await new Promise((r) => setTimeout(r, 250));
    const inv = persist();
    if (inv) { const r = issue(inv.id); if (r.ok) { setConfirm(false); setBusy(false); return onDone(r.data, true); } setErrors({ form: r.error }); }
    setBusy(false); setConfirm(false);
  };

  const lbl = 'mb-1.5 block text-sm font-medium';
  const er = (m?: string) => (m ? <p className="mt-1 text-xs text-red-500">{m}</p> : null);

  const document_ = (
    <div className={cn('space-y-6 rounded-xl border border-border bg-surface p-5 shadow-card', variant === 'page' && 'lg:max-w-[760px]')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><div className={lbl}>Patient</div>
          {st.appointmentId && st.patientId ? <div className="flex flex-wrap items-center gap-2 text-sm"><Badge tone="accent">Linked visit</Badge><span className="text-ink-muted">Pre-filled from the appointment{st.consultationId && ' and consultation'}.</span></div> : null}
          <PatientCombobox value={st.patientId} onChange={(id) => set({ patientId: id })} error={e('patient')} /></div>
        <div><label htmlFor="inv-doctor" className={lbl}>Attributing doctor (optional)</label>
          <Select id="inv-doctor" className="w-full" value={st.doctorId} onChange={(ev) => set({ doctorId: ev.target.value })}><option value="">None</option>{bookableDoctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></div>
        <div><label htmlFor="inv-due" className={lbl}>Due date (optional)</label><Input id="inv-due" type="date" value={st.dueDate} onChange={(ev) => set({ dueDate: ev.target.value })} /></div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Line items</h3><span className="text-xs text-ink-muted">Prices are snapshotted: a later catalogue change never rewrites this invoice</span></div>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[620px] border-collapse text-sm">
            <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-ink-muted"><tr>
              <th className="border-b border-r border-border px-2 py-2 font-semibold">Service / description</th><th className="w-16 border-b border-r border-border px-2 py-2 font-semibold">Qty</th>
              <th className="w-28 border-b border-r border-border px-2 py-2 text-right font-semibold">Unit price</th><th className="w-24 border-b border-r border-border px-2 py-2 text-right font-semibold">Discount</th>
              <th className="w-12 border-b border-r border-border px-2 py-2 text-center font-semibold">Tax</th><th className="w-28 border-b border-r border-border px-2 py-2 text-right font-semibold">Amount</th><th className="w-10 border-b border-border" /></tr></thead>
            <tbody>
              {st.lines.map((l, n) => (
                <tr key={l.key} className="align-top">
                  <td className="border-b border-r border-border p-1.5 last:border-b-0"><ServiceInput line={l} onText={(t) => setLine(l.key, { description: t, serviceId: undefined })} onPick={(id) => setLine(l.key, lineFromService(id))} />{er(e(`items.${n}.description`))}</td>
                  <td className="border-b border-r border-border p-1.5"><Input aria-label="Quantity" inputMode="numeric" value={l.quantity} onChange={(ev) => { if (/^\d{0,3}$/.test(ev.target.value)) setLine(l.key, { quantity: ev.target.value }); }} />{er(e(`items.${n}.quantity`))}</td>
                  <td className="border-b border-r border-border p-1.5"><MoneyField label="Unit price" value={l.unitPrice} onChange={(v) => setLine(l.key, { unitPrice: v })} invalid={!!e(`items.${n}.unitPrice`)} />{er(e(`items.${n}.unitPrice`))}</td>
                  <td className="border-b border-r border-border p-1.5"><MoneyField label="Line discount" value={l.lineDiscount} onChange={(v) => setLine(l.key, { lineDiscount: v })} invalid={!!e(`items.${n}.lineDiscount`)} />{er(e(`items.${n}.lineDiscount`))}</td>
                  <td className="border-b border-r border-border p-1.5 text-center"><input type="checkbox" aria-label="Taxable" className="mt-2.5 size-4 accent-[var(--accent)]" checked={l.taxable} onChange={(ev) => setLine(l.key, { taxable: ev.target.checked })} /></td>
                  <td className="border-b border-r border-border px-2 py-3 text-right font-medium">{fmt(totals.lineTotals[n] ?? 0)}</td>
                  <td className="border-b border-border p-1.5 text-center"><Button type="button" variant="ghost" size="sm" aria-label={`Remove line ${n + 1}`} disabled={st.lines.length === 1} onClick={() => set({ lines: st.lines.filter((x) => x.key !== l.key) })}><Trash2 className="size-4" /></Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {er(e('items'))}
        <Button type="button" variant="secondary" size="sm" className="mt-2" onClick={() => set({ lines: [...st.lines, blankLine()] })}><Plus className="size-4" />Add line</Button>
        <p className="mt-2 text-xs text-ink-muted">Tick <span className="font-medium">Tax</span> on lines that carry the clinic tax rate ({CLINIC.taxRateBp / 100}%). Consultation fees are untaxed by default.</p>
      </div>

      <div className="rounded-lg border border-border p-4">
        <label className={cn('flex items-center gap-2 text-sm font-medium', !canDiscount && 'opacity-60')}>
          <input type="checkbox" className="size-4 accent-[var(--accent)]" disabled={!canDiscount} checked={st.discount.on} onChange={(ev) => set({ discount: { ...st.discount, on: ev.target.checked } })} />Apply a discount
          {!canDiscount && <span className="text-xs font-normal text-ink-muted">(needs the discount permission)</span>}
        </label>
        {st.discount.on && (
          <div className="mt-3 grid gap-3 sm:grid-cols-[130px_130px_1fr]">
            <Select aria-label="Discount type" value={st.discount.type} onChange={(ev) => set({ discount: { ...st.discount, type: ev.target.value as 'fixed' | 'percent', value: '' } })}><option value="percent">Percent (%)</option><option value="fixed">Fixed ({CLINIC.symbol})</option></Select>
            <div><Input aria-label="Discount value" inputMode="decimal" placeholder={st.discount.type === 'percent' ? '10' : '500'} value={st.discount.value} className="text-right" onChange={(ev) => { if (/^\d*\.?\d{0,2}$/.test(ev.target.value)) set({ discount: { ...st.discount, value: ev.target.value } }); }} />{er(e('discount.value'))}</div>
            <div><Input aria-label="Discount reason" placeholder="Reason (required, 5+ characters)" value={st.discount.reason} onChange={(ev) => set({ discount: { ...st.discount, reason: ev.target.value } })} />{er(e('discount.reason'))}</div>
          </div>
        )}
        {st.discount.on && <p className="mt-2 text-xs text-ink-muted">Recorded with your name and the time. Discounts above {CLINIC.maxDiscountBp / 100}% need an owner.</p>}
      </div>

      <div><label htmlFor="inv-notes" className={lbl}>Notes (printed on the invoice)</label><Textarea id="inv-notes" rows={2} maxLength={500} value={st.notes} onChange={(ev) => set({ notes: ev.target.value })} />{er(e('notes'))}</div>
    </div>
  );

  const panel = (
    <aside className={cn('space-y-4 rounded-xl border border-border bg-surface p-5 shadow-card', variant === 'page' && 'lg:sticky lg:top-0 lg:self-start')} aria-label="Totals">
      <h3 className="font-semibold">Totals</h3>
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between"><dt className="text-ink-muted">Subtotal</dt><dd>{fmt(totals.subtotal)}</dd></div>
        {totals.discountAmount > 0 && <div className="flex justify-between"><dt className="text-ink-muted">Discount</dt><dd className="text-emerald-600 dark:text-emerald-400">{fmt(-totals.discountAmount)}</dd></div>}
        <div className="flex justify-between"><dt className="text-ink-muted">Tax ({CLINIC.taxRateBp / 100}% on taxable lines)</dt><dd>{fmt(totals.taxAmount)}</dd></div>
        <div className="flex justify-between border-t border-border pt-3 text-base font-semibold"><dt>Total</dt><dd>{fmt(totals.total)}</dd></div>
      </dl>
      <p className="text-xs text-ink-muted">This is a live estimate. The final figures are computed when you save, and those are the ones that count.</p>
      {errors.form && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{errors.form}</p>}
      {Object.keys(errors).filter((x) => x !== 'form').length > 0 && <p role="alert" className="text-xs text-red-500">Please fix the highlighted fields.</p>}
      <div className="flex flex-col gap-2">
        <Button onClick={askIssue}>Issue invoice</Button>
        <Button variant="secondary" onClick={saveDraft}>Save draft</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </aside>
  );

  return (
    <div className={cn(variant === 'page' ? 'grid gap-6 lg:grid-cols-[minmax(0,760px)_320px]' : 'space-y-4')}>
      {document_}{panel}
      <IssueConfirmModal open={confirm} total={totals.total} busy={busy} onClose={() => setConfirm(false)} onConfirm={() => void doIssue()} />
    </div>
  );
}
