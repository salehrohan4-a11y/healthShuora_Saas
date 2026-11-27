import { useState } from 'react';
import { Info, Lock } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useCan } from '@/hooks/useCan';
import { useBillingStore, methodLabel } from '@/features/billing/billing.store';
import { bpToInput, parseBp } from '@/features/billing/money';
import { formatInvoiceNumber, periodKey } from '@/features/billing/numbering';
import type { PaymentMethod } from '@/features/billing/types';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { SaveBar, SettingsShell, useActor } from '@/features/settings/components/SettingsShell';
import { issuedInvoiceCount, useSettingsStore } from '@/features/settings/settings.store';
import { CONFIGURABLE_METHODS, CURRENCIES, validateBilling, type BillingInput } from '@/features/settings/validation';

interface Draft { currency: string; taxEnabled: boolean; taxName: string; taxRate: string; taxRegistration: string; invoicePrefix: string; invoiceReset: BillingInput['invoiceReset']; maxDiscount: string; paymentMethods: PaymentMethod[] }
const lbl = 'mb-1.5 block text-sm font-medium';
const er = (m?: string) => (m ? <p className="mt-1 text-xs text-red-500">{m}</p> : null);
const toDraft = (b: ReturnType<typeof useSettingsStore.getState>['billing']): Draft => ({ currency: b.currency, taxEnabled: b.taxEnabled, taxName: b.taxName, taxRate: bpToInput(b.taxRateBp), taxRegistration: b.taxRegistration, invoicePrefix: b.invoicePrefix, invoiceReset: b.invoiceReset, maxDiscount: bpToInput(b.maxDiscountBp ?? 0), paymentMethods: [...b.paymentMethods] });

export function Component() {
  const actor = useActor();
  const mayEdit = useCan('settings:tax');
  const saved = useSettingsStore((s) => s.billing);
  const save = useSettingsStore((s) => s.saveBilling);
  const counters = useBillingStore((s) => s.invoiceCounters);
  const raise = useBillingStore((s) => s.raiseInvoiceCounter);
  const issued = issuedInvoiceCount();
  const { notice, show } = useNotice(7000);
  const [d, setD] = useState<Draft>(() => toDraft(saved));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [nextInput, setNextInput] = useState('');
  const dirty = JSON.stringify(d) !== JSON.stringify(toDraft(saved));
  const set = (p: Partial<Draft>) => { setD((x) => ({ ...x, ...p })); setErrors({}); };

  const toInput = (): BillingInput => ({ currency: d.currency, taxEnabled: d.taxEnabled, taxName: d.taxName, taxRateBp: d.taxRate.trim() === '' ? null : parseBp(d.taxRate), taxRegistration: d.taxRegistration, invoicePrefix: d.invoicePrefix, invoiceReset: d.invoiceReset, maxDiscountBp: d.maxDiscount.trim() === '' ? null : parseBp(d.maxDiscount), paymentMethods: d.paymentMethods });
  const submit = () => {
    const input = toInput();
    const found = validateBilling(input, { currentCurrency: saved.currency, issuedInvoices: issued });
    if (d.taxEnabled && d.taxRate.trim() !== '' && input.taxRateBp === null) found.taxRateBp = 'Enter a rate such as 5 or 16.5';
    if (d.maxDiscount.trim() !== '' && input.maxDiscountBp === null) found.maxDiscountBp = 'Enter a percentage such as 20';
    setErrors(found);
    if (Object.keys(found).length) return;
    const r = save(input, actor);
    if (!r.ok) { setErrors(r.fields ?? {}); return show('error', r.error); }
    show('success', 'Billing settings saved. They apply to invoices issued from now on; issued invoices are untouched.');
  };

  const key = periodKey(d.invoiceReset, new Date());
  const currentNext = (counters[key] ?? 0) + 1;
  const preview = formatInvoiceNumber(d.invoicePrefix || 'INV', d.invoiceReset, new Date(), currentNext);
  const doRaise = () => {
    const n = Number(nextInput);
    const r = raise(n);
    if (!r.ok) return setErrors((e) => ({ ...e, next: r.fields?.next ?? r.error }));
    setNextInput(''); show('success', `The next invoice will be numbered ${formatInvoiceNumber(saved.invoicePrefix, saved.invoiceReset, new Date(), n)}.`);
  };

  return (
    <SettingsShell title="Billing and tax" description="Currency, tax, invoice numbering, discount limits and the payment methods you accept." section="billing">
      <Notice notice={notice} />
      <p className="flex items-start gap-2 rounded-lg border border-border bg-accent-soft px-4 py-3 text-sm"><Info className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />Changes here apply to invoices issued <b>from now on</b>. Tax rate, tax name, numbering and clinic details are frozen onto each invoice when it is issued, so past invoices never change.</p>
      {!mayEdit && <p className="rounded-lg border border-border bg-canvas px-4 py-2.5 text-sm text-ink-muted">You can view billing settings but not change them.</p>}

      <Card className="p-5">
        <h2 className="mb-4 font-semibold">Currency</h2>
        <div className="max-w-xs"><label htmlFor="b-cur" className={lbl}>Currency</label>
          <Select id="b-cur" className="w-full" disabled={!mayEdit || issued > 0} value={d.currency} onChange={(e) => set({ currency: e.target.value })}>{Object.entries(CURRENCIES).map(([c, sym]) => <option key={c} value={c}>{c} ({sym})</option>)}</Select>{er(errors.currency)}</div>
        {issued > 0 && <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-muted"><Lock className="size-3.5" aria-hidden />Locked: {issued} invoice{issued === 1 ? ' has' : 's have'} been issued. Changing the currency would re-denominate real documents.</p>}
      </Card>

      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Tax</h2>
          <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--accent)]" disabled={!mayEdit} checked={d.taxEnabled} onChange={(e) => set({ taxEnabled: e.target.checked })} />Charge tax on invoices</label></div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><label htmlFor="b-tn" className={lbl}>Tax name</label><Input id="b-tn" disabled={!mayEdit || !d.taxEnabled} value={d.taxName} maxLength={30} placeholder="GST" aria-invalid={!!errors.taxName} onChange={(e) => set({ taxName: e.target.value })} />{er(errors.taxName)}</div>
          <div><label htmlFor="b-tr" className={lbl}>Rate</label><div className="flex items-center gap-2"><Input id="b-tr" inputMode="decimal" className="text-right" disabled={!mayEdit || !d.taxEnabled} value={d.taxRate} aria-invalid={!!errors.taxRateBp} onChange={(e) => { if (/^\d*\.?\d{0,2}$/.test(e.target.value)) set({ taxRate: e.target.value }); }} /><span className="text-sm text-ink-muted">%</span></div>{er(errors.taxRateBp)}</div>
          <div><label htmlFor="b-reg" className={lbl}>Tax registration number</label><Input id="b-reg" disabled={!mayEdit} value={d.taxRegistration} maxLength={40} onChange={(e) => set({ taxRegistration: e.target.value })} />{er(errors.taxRegistration)}</div>
        </div>
        <p className="mt-3 text-xs text-ink-muted">Prices are entered excluding tax. Tax applies to lines marked taxable in the service list, after any discount. {d.taxEnabled ? '' : 'Tax is off, so new invoices carry none.'}</p>
      </Card>

      <Card className="p-5">
        <h2 className="mb-4 font-semibold">Invoice numbering</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="b-pre" className={lbl}>Prefix</label><Input id="b-pre" disabled={!mayEdit} value={d.invoicePrefix} maxLength={10} aria-invalid={!!errors.invoicePrefix} onChange={(e) => set({ invoicePrefix: e.target.value.toUpperCase() })} />{er(errors.invoicePrefix)}</div>
          <div><label htmlFor="b-reset" className={lbl}>Restart numbering</label>
            <Select id="b-reset" className="w-full" disabled={!mayEdit} value={d.invoiceReset} onChange={(e) => set({ invoiceReset: e.target.value as Draft['invoiceReset'] })}><option value="never">Never</option><option value="yearly">Every year</option><option value="monthly">Every month</option></Select>{er(errors.invoiceReset)}</div>
        </div>
        <div className="mt-4 rounded-lg bg-canvas px-4 py-3 text-sm"><span className="text-ink-muted">The next invoice will be numbered </span><span className="font-mono font-semibold">{preview}</span></div>
        {mayEdit && (
          <div className="mt-4 border-t border-border pt-4">
            <label htmlFor="b-next" className={lbl}>Raise the counter</label>
            <div className="flex max-w-sm gap-2"><Input id="b-next" inputMode="numeric" placeholder={`Higher than ${currentNext}`} value={nextInput} aria-invalid={!!errors.next} onChange={(e) => { setNextInput(e.target.value.replace(/\D/g, '')); setErrors((x) => ({ ...x, next: '' })); }} /><Button variant="secondary" disabled={!nextInput} onClick={doRaise}>Raise</Button></div>
            {er(errors.next)}<p className="mt-1.5 text-xs text-ink-muted">Useful when you migrate from paper books. A counter can only go up, never down, so a number is never used twice. Applies to the saved prefix and period.</p>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="mb-4 font-semibold">Discounts</h2>
        <div className="max-w-xs"><label htmlFor="b-md" className={lbl}>Largest discount staff can give</label><div className="flex items-center gap-2"><Input id="b-md" inputMode="decimal" className="text-right" disabled={!mayEdit} value={d.maxDiscount} aria-invalid={!!errors.maxDiscountBp} onChange={(e) => { if (/^\d*\.?\d{0,2}$/.test(e.target.value)) set({ maxDiscount: e.target.value }); }} /><span className="text-sm text-ink-muted">%</span></div>{er(errors.maxDiscountBp)}</div>
        <p className="mt-2 text-xs text-ink-muted">A larger discount needs an owner. Every discount is recorded with who granted it and why.</p>
      </Card>

      <Card className="p-5">
        <h2 className="mb-1 font-semibold">Payment methods</h2><p className="mb-3 text-xs text-ink-muted">Only these appear when recording a payment. An adjustment is always available to authorised staff, and past payments keep their method.</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {CONFIGURABLE_METHODS.map((m) => (
            <label key={m} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
              <input type="checkbox" className="size-4 accent-[var(--accent)]" disabled={!mayEdit} checked={d.paymentMethods.includes(m)} onChange={(e) => set({ paymentMethods: e.target.checked ? [...d.paymentMethods, m] : d.paymentMethods.filter((x) => x !== m) })} />{methodLabel[m]}
            </label>
          ))}
        </div>{er(errors.paymentMethods)}
      </Card>

      {mayEdit && <SaveBar dirty={dirty} onSave={submit} onDiscard={() => { setD(toDraft(saved)); setErrors({}); }} />}
    </SettingsShell>
  );
}
