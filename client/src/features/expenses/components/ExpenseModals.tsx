import { useRef, useState } from 'react';
import { format } from 'date-fns';
import { FileText, Paperclip, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { fmt, moneyToInput, parseMoney } from '@/features/billing/money';
import { CATEGORIES, METHODS, RECEIPT_MAX_BYTES, RECEIPT_TYPES, categoryLabel, methodLabel } from '../reference';
import { validateExpense } from '../validation';
import type { Expense, ExpenseCategory, ExpenseInput, ExpenseMethod, ExpenseResult, Receipt } from '../types';

const today = () => format(new Date(), 'yyyy-MM-dd');
const lbl = 'mb-1.5 block text-sm font-medium';
const er = (m?: string) => (m ? <p className="mt-1 text-xs text-red-500">{m}</p> : null);
const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// ---------- create / edit ----------
function FormBody({ expense, late, onClose, onSubmit }: { expense?: Expense; late: boolean; onClose: () => void; onSubmit: (i: ExpenseInput) => ExpenseResult }) {
  const [date, setDate] = useState(expense?.date ?? today());
  const [category, setCategory] = useState<ExpenseCategory | ''>(expense?.category ?? '');
  const [subcategory, setSubcategory] = useState(expense?.subcategory ?? '');
  const [amount, setAmount] = useState(expense ? moneyToInput(expense.amount) : '');
  const [method, setMethod] = useState<ExpenseMethod>(expense?.paymentMethod ?? 'cash');
  const [payee, setPayee] = useState(expense?.payee ?? '');
  const [description, setDescription] = useState(expense?.description ?? '');
  const [receipt, setReceipt] = useState<Receipt | null>(expense?.receipt ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const file = useRef<HTMLInputElement>(null);
  const hint = CATEGORIES.find((c) => c.key === category)?.hint;

  const pickFile = (f?: File) => {
    if (!f) return;
    if (!RECEIPT_TYPES.includes(f.type)) return setErrors((x) => ({ ...x, receipt: 'A receipt must be a PDF, JPG or PNG file.' }));
    if (f.size > RECEIPT_MAX_BYTES) return setErrors((x) => ({ ...x, receipt: 'A receipt can be at most 5 MB.' }));
    setErrors((x) => ({ ...x, receipt: '' }));
    setReceipt({ name: f.name, size: f.size, type: f.type, url: URL.createObjectURL(f) });
  };

  const submit = () => {
    const minor = amount.trim() === '' ? null : parseMoney(amount);
    const input: ExpenseInput = { date, category, subcategory, amount: minor, paymentMethod: method, payee, description, receipt };
    const found = validateExpense(input);
    if (amount.trim() !== '' && minor === null) found.amount = 'Enter a valid amount, e.g. 1500 or 1500.50';
    setErrors(found);
    if (Object.keys(found).length) return;
    const r = onSubmit(input);
    if (r.ok) return onClose();
    setErrors({ ...(r.fields ?? {}), form: r.error });
  };

  return (
    <div className="space-y-4">
      {late && <p role="note" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">This expense is older than 24 hours. Only an owner can change it, and the change is recorded in its audit trail.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="ex-date" className={lbl}>Date incurred</label><Input id="ex-date" type="date" max={today()} value={date} aria-invalid={!!errors.date} onChange={(e) => { setDate(e.target.value); setErrors({}); }} />{er(errors.date)}</div>
        <div><label htmlFor="ex-amount" className={lbl}>Amount</label>
          <div className="flex items-center gap-2"><span className="text-sm text-ink-muted">Rs</span><Input id="ex-amount" inputMode="decimal" className="text-right" placeholder="0" value={amount} aria-invalid={!!errors.amount}
            onChange={(e) => { if (/^\d*\.?\d{0,2}$/.test(e.target.value)) { setAmount(e.target.value); setErrors({}); } }} /></div>{er(errors.amount)}</div>
        <div><label htmlFor="ex-cat" className={lbl}>Category</label>
          <Select id="ex-cat" className="w-full" value={category} aria-invalid={!!errors.category} onChange={(e) => { setCategory(e.target.value as ExpenseCategory | ''); setErrors({}); }}><option value="">Select a category…</option>{CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select>
          {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}{er(errors.category)}</div>
        <div><label htmlFor="ex-sub" className={lbl}>Subcategory (optional)</label><Input id="ex-sub" maxLength={60} value={subcategory} onChange={(e) => setSubcategory(e.target.value)} />{er(errors.subcategory)}</div>
        <div><label htmlFor="ex-method" className={lbl}>Paid by</label><Select id="ex-method" className="w-full" value={method} onChange={(e) => setMethod(e.target.value as ExpenseMethod)}>{METHODS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</Select></div>
        <div><label htmlFor="ex-payee" className={lbl}>Payee (optional)</label><Input id="ex-payee" maxLength={120} placeholder="Who was paid" value={payee} onChange={(e) => setPayee(e.target.value)} />{er(errors.payee)}</div>
      </div>
      <div><div className="flex items-center justify-between"><label htmlFor="ex-desc" className={lbl}>Description</label><span className="text-[11px] text-ink-muted">{description.length}/300</span></div>
        <Textarea id="ex-desc" rows={3} maxLength={300} value={description} aria-invalid={!!errors.description} onChange={(e) => { setDescription(e.target.value); setErrors({}); }} />{er(errors.description)}</div>

      <div>
        <div className={lbl}>Receipt (optional)</div>
        {receipt ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
            <span className="flex min-w-0 items-center gap-2"><FileText className="size-4 shrink-0 text-ink-muted" aria-hidden /><span className="truncate font-medium">{receipt.name}</span><span className="shrink-0 text-xs text-ink-muted">{kb(receipt.size)}</span></span>
            <Button type="button" variant="ghost" size="sm" aria-label="Remove receipt" onClick={() => setReceipt(null)}><Trash2 className="size-4" /></Button>
          </div>
        ) : (
          <button type="button" onClick={() => file.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pickFile(e.dataTransfer.files[0]); }}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 py-5 text-sm text-ink-muted hover:border-accent hover:text-ink"><Paperclip className="size-4" aria-hidden />Attach a PDF, JPG or PNG (max 5 MB), or drop it here</button>
        )}
        <input ref={file} type="file" hidden accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
        {er(errors.receipt)}
      </div>
      <label className="flex items-center gap-2 text-sm text-ink-muted"><input type="checkbox" disabled className="size-4" />Repeat every month <Badge tone="neutral">Release 3.0</Badge></label>
      {errors.form && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{errors.form}</p>}
      <div className="flex justify-end gap-2 border-t border-border pt-4"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}>{expense ? 'Save changes' : 'Add expense'}</Button></div>
    </div>
  );
}

export function ExpenseFormModal({ open, expense, late, onClose, onSubmit }: { open: boolean; expense?: Expense; late?: boolean; onClose: () => void; onSubmit: (i: ExpenseInput) => ExpenseResult }) {
  return (
    <Modal open={open} onClose={onClose} title={expense ? 'Edit expense' : 'Add expense'} description={expense ? undefined : 'Record money the clinic has spent.'} className="max-w-2xl">
      {open && <FormBody key={expense?.id ?? 'new'} expense={expense} late={!!late} onClose={onClose} onSubmit={onSubmit} />}
    </Modal>
  );
}

// ---------- read ----------
const Row = ({ label, children }: { label: string; children?: React.ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-border py-2 text-sm last:border-b-0"><dt className="text-ink-muted">{label}</dt><dd className="text-right font-medium">{children || '—'}</dd></div>
);
export function ExpenseViewModal({ expense: e, onClose, onEdit, editBlocked }: { expense: Expense | null; onClose: () => void; onEdit: (e: Expense) => void; editBlocked?: string }) {
  return (
    <Modal open={!!e} onClose={onClose} title={e ? fmt(e.amount) : ''} description={e ? `${categoryLabel[e.category]}${e.subcategory ? ` · ${e.subcategory}` : ''}` : undefined} className="max-w-xl">
      {e && (
        <div className="space-y-5">
          <p className="text-sm">{e.description}</p>
          <dl className="rounded-lg border border-border px-4">
            <Row label="Date incurred">{format(new Date(e.date), 'd MMM yyyy')}</Row><Row label="Paid by">{methodLabel[e.paymentMethod]}</Row><Row label="Payee">{e.payee}</Row>
            <Row label="Recorded by">{e.createdBy.name}</Row><Row label="Recorded">{format(new Date(e.createdAt), 'd MMM yyyy, h:mm a')}</Row>
            <Row label="Receipt">{e.receipt ? <a href={e.receipt.url} target="_blank" rel="noopener noreferrer" className="text-accent-ink hover:underline">{e.receipt.name}</a> : undefined}</Row>
          </dl>
          {e.receipt?.type.startsWith('image/') && <img src={e.receipt.url} alt={`Receipt: ${e.receipt.name}`} className="max-h-56 rounded-lg border border-border object-contain" />}
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Audit trail</h3>
            <ol className="space-y-2">{[...e.audit].reverse().map((a, i) => <li key={`${a.at}-${i}`} className="relative border-l border-border pl-4 text-sm"><span className="absolute -left-[5px] top-1.5 size-2.5 rounded-full bg-accent" aria-hidden />{a.text}<div className="text-xs text-ink-muted">{a.by} · {format(new Date(a.at), 'd MMM yyyy, h:mm a')}</div></li>)}</ol>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            {editBlocked && <span className="mr-auto text-xs text-ink-muted">{editBlocked}</span>}
            <Button variant="secondary" onClick={onClose}>Close</Button><Button disabled={!!editBlocked} onClick={() => onEdit(e)}>Edit</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ---------- delete ----------
export function DeleteExpenseModal({ expense: e, onClose, onConfirm }: { expense: Expense | null; onClose: () => void; onConfirm: (e: Expense) => void }) {
  return (
    <Modal open={!!e} onClose={onClose} title="Delete this expense?" description={e ? `${fmt(e.amount)} · ${categoryLabel[e.category]} · ${format(new Date(e.date), 'd MMM yyyy')}` : undefined}>
      <p className="text-sm text-ink-muted">You can delete an expense you recorded within the last 24 hours. After that it can only be edited, never deleted, so the books stay traceable.</p>
      <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Keep it</Button><Button variant="danger" onClick={() => { if (e) onConfirm(e); onClose(); }}>Delete expense</Button></div>
    </Modal>
  );
}
