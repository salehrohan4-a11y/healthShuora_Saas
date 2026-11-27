import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { addDays, format } from 'date-fns';
import { Banknote, Download, Eye, Lock, Scale } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Textarea';
import { DataTable, type Column } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useCan } from '@/hooks/useCan';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { cn } from '@/lib/cn';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { fmtDate, todayStr } from '@/features/appointments/utils';
import { useBillingStore } from '@/features/billing/billing.store';
import { CASH_TOLERANCE, expectedCash, localDateOf, varianceTone, type CashLine } from '@/features/billing/reconciliation';
import { fmt, moneyToInput, parseMoney } from '@/features/billing/money';
import type { Reconciliation } from '@/features/billing/types';

const toneCls = { match: 'text-emerald-600 dark:text-emerald-400', tolerable: 'text-amber-600 dark:text-amber-400', bad: 'text-red-600 dark:text-red-400' };
const toneBox = { match: 'border-emerald-500/40 bg-emerald-500/10', tolerable: 'border-amber-500/40 bg-amber-500/10', bad: 'border-red-500/40 bg-red-500/10' };
const varianceText = (v: number) => (v === 0 ? 'Matches exactly' : v < 0 ? `Short by ${fmt(-v)}` : `Over by ${fmt(v)}`);

export function Component() {
  const allowed = useCan('payment:reconcile');
  const payments = useBillingStore((s) => s.payments);
  const invoices = useBillingStore((s) => s.invoices);
  const reconciliations = useBillingStore((s) => s.reconciliations);
  const record = useBillingStore((s) => s.recordReconciliation);
  const patients = usePatientsStore((s) => s.patients);
  const { notice, show } = useNotice(6000);

  const [date, setDate] = useState(todayStr());
  const [counted, setCounted] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const loading = useSimulatedLoad(date, 300);

  const exp = useMemo(() => expectedCash(payments, date), [payments, date]);
  const done = reconciliations.find((r) => r.date === date); // already recorded -> read-only, never a second submission
  const countedMinor = counted.trim() === '' ? null : parseMoney(counted);
  const variance = done ? done.variance : countedMinor === null ? null : countedMinor - exp.expected;
  const tone = variance === null ? null : varianceTone(variance);
  const liveDiffers = !!done && done.expected !== exp.expected;

  const patientName = (id: string) => patients.find((p) => p.id === id)?.name ?? '—';
  const invoiceNo = (id: string) => invoices.find((i) => i.id === id)?.number ?? '—';

  const pick = (d: string) => { setDate(d); setCounted(''); setReason(''); setErrors({}); };

  const submit = () => {
    const e: Record<string, string> = {};
    if (countedMinor === null) e.counted = counted.trim() === '' ? 'Enter the amount you counted (0 if the drawer is empty).' : 'Enter a valid amount, e.g. 12500 or 12500.50';
    if (variance !== null && variance !== 0 && reason.trim().length < 10) e.reason = 'A variance needs a reason of at least 10 characters.';
    setErrors(e);
    if (Object.keys(e).length === 0) setConfirm(true);
  };
  const doRecord = () => {
    const r = record({ date, counted: countedMinor ?? 0, reason });
    setConfirm(false);
    if (r.ok) show('success', `Reconciliation for ${fmtDate(date)} recorded. It can no longer be changed.`);
    else { setErrors(r.fields ?? {}); show('error', r.error); }
  };

  const exportLines = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const out = [['Time', 'Receipt', 'Patient', 'Invoice', 'Type', 'Amount'].map(esc).join(',')];
    exp.lines.forEach((l) => out.push([format(new Date(l.at), 'HH:mm'), l.payment.receiptNumber, patientName(l.payment.patientId), invoiceNo(l.payment.invoiceId), l.kind, (l.signed / 100).toFixed(2)].map(esc).join(',')));
    const url = URL.createObjectURL(new Blob([out.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = `cash-${date}.csv`; a.click(); URL.revokeObjectURL(url);
    show('success', 'Cash payment list exported');
  };

  const lineCols: Column<CashLine>[] = [
    { key: 'time', header: 'Time', className: 'whitespace-nowrap', cell: (l) => format(new Date(l.at), 'h:mm a') },
    { key: 'receipt', header: 'Receipt', cell: (l) => <span className="font-mono text-xs">{l.payment.receiptNumber}</span> },
    { key: 'patient', header: 'Patient', cell: (l) => <span className="font-medium">{patientName(l.payment.patientId)}</span> },
    { key: 'invoice', header: 'Invoice', hideBelow: 'md', cell: (l) => <span className="font-mono text-xs">{invoiceNo(l.payment.invoiceId)}</span> },
    { key: 'type', header: 'Type', cell: (l) => (l.kind === 'refund' ? <Badge tone="danger" title={l.payment.reversal?.reason}>Refund</Badge> : <Badge tone="success">Received</Badge>) },
    { key: 'amount', header: 'Amount', align: 'right', className: 'whitespace-nowrap', cell: (l) => <span className={cn('font-medium', l.signed < 0 && 'text-red-600 dark:text-red-400')}>{fmt(l.signed)}</span> },
  ];

  // the last 14 days: which were counted, which are still open
  const history = useMemo(() => {
    const rows: { date: string; expected: number; rec?: Reconciliation; open: boolean }[] = [];
    for (let i = 0; i < 14; i++) {
      const d = localDateOf(addDays(new Date(), -i).getTime());
      const e = expectedCash(payments, d);
      const rec = reconciliations.find((r) => r.date === d);
      if (e.lines.length > 0 || rec) rows.push({ date: d, expected: rec ? rec.expected : e.expected, rec, open: !rec });
    }
    return rows;
  }, [payments, reconciliations]);
  const histCols: Column<(typeof history)[number]>[] = [
    { key: 'date', header: 'Date', sortable: true, sortValue: (r) => r.date, className: 'whitespace-nowrap font-medium', cell: (r) => fmtDate(r.date) },
    { key: 'expected', header: 'Expected', align: 'right', cell: (r) => fmt(r.expected) },
    { key: 'counted', header: 'Counted', align: 'right', cell: (r) => (r.rec ? fmt(r.rec.counted) : <span className="text-ink-muted">—</span>) },
    { key: 'variance', header: 'Variance', align: 'right', cell: (r) => (r.rec ? <span className={cn('font-medium', toneCls[varianceTone(r.rec.variance)])}>{r.rec.variance === 0 ? fmt(0) : `${r.rec.variance > 0 ? '+' : ''}${fmt(r.rec.variance)}`}</span> : <span className="text-ink-muted">—</span>) },
    { key: 'status', header: 'Status', cell: (r) => (r.rec ? <Badge tone="success">Reconciled</Badge> : <Badge tone="warn">Open</Badge>) },
    { key: 'by', header: 'Reconciled by', hideBelow: 'md', cell: (r) => r.rec?.by ?? <span className="text-ink-muted">—</span> },
  ];

  if (!allowed) {
    return <Card className="mx-auto max-w-md p-10 text-center"><div className="font-medium">You can&apos;t reconcile cash</div>
      <p className="mt-1 text-sm text-ink-muted">Cash reconciliation needs the reconcile permission. Ask the clinic owner for access.</p><Link to="/payments"><Button className="mt-4">Back to payments</Button></Link></Card>;
  }

  return (
    <>
      <PageHeader title="Daily cash reconciliation" description="Prove that the cash in the drawer matches the cash recorded, and note any variance."
        actions={<Link to="/payments"><Button variant="secondary"><Banknote className="size-4" />Payments</Button></Link>} />
      <Notice notice={notice} />

      <div className="mx-auto max-w-[820px] space-y-5">
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <label htmlFor="rec-date" className="text-sm font-medium">Date</label>
          <Input id="rec-date" type="date" className="w-44" max={todayStr()} value={date} onChange={(e) => pick(e.target.value && e.target.value <= todayStr() ? e.target.value : todayStr())} />
          <Button variant="ghost" size="sm" onClick={() => pick(todayStr())} disabled={date === todayStr()}>Today</Button>
          <div className="ml-auto">{done ? <Badge tone="success"><Lock className="size-3" aria-hidden />Reconciled</Badge> : <Badge tone="warn">Open</Badge>}</div>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="p-5" aria-label="Expected cash">
            <div className="text-sm font-semibold">Expected cash</div>
            {loading ? (
              <div className="mt-4 space-y-3" aria-busy>{[1, 2, 3].map((i) => <div key={i} className="h-5 animate-pulse rounded bg-border" />)}</div>
            ) : (
              <dl className="mt-3 space-y-2 text-sm">
                {!done && <div className="flex justify-between"><dt className="text-ink-muted">Cash received</dt><dd>{fmt(exp.received)}</dd></div>}
                {!done && <div className="flex justify-between"><dt className="text-ink-muted">Cash refunds</dt><dd className={exp.refunds < 0 ? 'text-red-600 dark:text-red-400' : ''}>{fmt(exp.refunds)}</dd></div>}
                <div className="flex justify-between border-t border-border pt-3 text-lg font-semibold"><dt>{done ? 'Expected (as recorded)' : 'Expected'}</dt><dd>{fmt(done ? done.expected : exp.expected)}</dd></div>
                <p className="text-xs text-ink-muted">Cash payments taken on this day, minus cash refunded on it. Cards, bank transfers and adjustments are not in the drawer.</p>
              </dl>
            )}
          </Card>

          <Card className="p-5" aria-label="Counted cash">
            <label htmlFor="rec-counted" className="text-sm font-semibold">Counted cash</label>
            {done ? (
              <div className="mt-3"><div className="text-3xl font-semibold tracking-tight">{fmt(done.counted)}</div>
                <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-muted"><Lock className="size-3.5" aria-hidden />Recorded by {done.by}, {format(new Date(done.at), 'd MMM yyyy, h:mm a')}. Read-only.</p></div>
            ) : (
              <div className="mt-3">
                <div className="flex items-center gap-2"><span className="text-sm text-ink-muted">Rs</span>
                  <Input id="rec-counted" inputMode="decimal" className="text-right text-lg" placeholder="0" value={counted} aria-invalid={!!errors.counted}
                    onChange={(e) => { if (/^\d*\.?\d{0,2}$/.test(e.target.value)) { setCounted(e.target.value); setErrors({}); } }} />
                  <Button type="button" variant="ghost" size="sm" onClick={() => { setCounted(moneyToInput(exp.expected)); setErrors({}); }} disabled={exp.expected <= 0} title="Fill in the expected amount">= Expected</Button></div>
                {errors.counted && <p className="mt-1.5 text-xs text-red-500">{errors.counted}</p>}
                <p className="mt-2 text-xs text-ink-muted">Count the drawer, then enter the total. One amount, in rupees.</p>
              </div>
            )}
          </Card>
        </div>

        <Card className={cn('border p-5', tone ? toneBox[tone] : '')} aria-label="Variance">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><div className="text-xs text-ink-muted">Variance (counted minus expected)</div>
              <div className={cn('text-2xl font-semibold tracking-tight', tone ? toneCls[tone] : 'text-ink-muted')}>{variance === null ? '—' : variance === 0 ? fmt(0) : `${variance > 0 ? '+' : ''}${fmt(variance)}`}</div></div>
            {variance !== null && <Badge tone={tone === 'match' ? 'success' : tone === 'tolerable' ? 'warn' : 'danger'}>{varianceText(variance)}</Badge>}
          </div>
          {variance !== null && variance !== 0 && tone && <p className="mt-1 text-xs text-ink-muted">{tone === 'tolerable' ? `Within the ${fmt(CASH_TOLERANCE)} tolerance.` : `Beyond the ${fmt(CASH_TOLERANCE)} tolerance. Check the payment list below.`}</p>}

          {done ? (
            done.reason && <div className="mt-4 rounded-lg bg-surface p-3 text-sm"><div className="text-xs text-ink-muted">Reason recorded</div>{done.reason}</div>
          ) : (
            <div className="mt-4 space-y-3">
              {variance !== null && variance !== 0 && (
                <div><label htmlFor="rec-reason" className="mb-1.5 block text-sm font-medium">Reason for the variance (at least 10 characters)</label>
                  <Textarea id="rec-reason" rows={3} value={reason} aria-invalid={!!errors.reason} onChange={(e) => { setReason(e.target.value); setErrors((x) => ({ ...x, reason: '' })); }} />
                  {errors.reason && <p className="mt-1 text-xs text-red-500">{errors.reason}</p>}</div>
              )}
              <div className="flex justify-end"><Button onClick={submit}><Scale className="size-4" />Record reconciliation</Button></div>
            </div>
          )}
          {liveDiffers && <p role="status" className="mt-3 text-xs text-amber-700 dark:text-amber-400">Payments on this day changed after it was reconciled. Expected cash is now {fmt(exp.expected)}. The recorded figures above are unchanged.</p>}
        </Card>

        <DataTable<CashLine> label="Cash payments for the day" title="Supporting payments" data={exp.lines} rowKey={(l) => `${l.payment.id}-${l.kind}`} columns={lineCols} loading={loading}
          toolbar={<Button size="sm" variant="secondary" disabled={exp.lines.length === 0} onClick={exportLines}><Download className="size-4" />Export</Button>}
          empty={<EmptyState icon={Banknote} title="No cash payments recorded for this date." hint="If you counted cash anyway, enter it and explain the variance." />} />

        <DataTable<(typeof history)[number]> label="Reconciliation history" title="Last 14 days" data={history} rowKey={(r) => r.date} columns={histCols} compact onRowClick={(r) => pick(r.date)}
          actions={[{ key: 'open', label: 'Open this day', icon: Eye, inline: true, onClick: (r) => pick(r.date) }]}
          empty={<EmptyState icon={Scale} title="No cash activity in the last 14 days" />} />
      </div>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Record this reconciliation?" description={`${fmtDate(date)}: expected ${fmt(exp.expected)}, counted ${fmt(countedMinor ?? 0)}.`}>
        <p className="text-sm text-ink-muted">Once recorded it is read-only. It stores the expected amount, what you counted, the variance, your reason and who you are.</p>
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setConfirm(false)}>Check again</Button><Button onClick={doRecord}>Record reconciliation</Button></div>
      </Modal>
    </>
  );
}
