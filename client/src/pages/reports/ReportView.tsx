import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Banknote, Bookmark, Download, Eye, FileText, Link2, ListFilter, Lock, Phone, RotateCcw, Search, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { MultiSelect } from '@/components/ui/MultiSelect';
import { Select } from '@/components/ui/Select';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useCan } from '@/hooks/useCan';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/stores/auth.store';
import { departments, getDepartment, getDoctor, bookableDoctors } from '@/features/doctors/mock';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { useBillingStore, methodLabel } from '@/features/billing/billing.store';
import { fmt } from '@/features/billing/money';
import { SERVICES, getService } from '@/features/billing/services';
import { useInvoiceFlows } from '@/features/billing/useInvoiceFlows';
import { useExpensesStore } from '@/features/expenses/expenses.store';
import { CATEGORIES } from '@/features/expenses/reference';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { gatherContext, runReport } from '@/features/reports/engine';
import { buildCsv, exportAllowed, formatCell, MAX_EXPORT_ROWS, useExportAudit } from '@/features/reports/exporter';
import { decodeFilters, defaultFilters, describeFilters, encodeFilters, PRESETS, rangeError, resolveRange } from '@/features/reports/filters';
import { getReport, type ReportDef } from '@/features/reports/catalogue';
import { deleteView, loadViews, saveView, type SavedView } from '@/features/reports/views';
import { ReportChart } from '@/features/reports/components/ReportChart';
import { ReportPrintSheet } from '@/features/reports/components/ReportPrintSheet';
import type { Col, Preset, ReportFilters, Row, Tile } from '@/features/reports/types';

const tileText = (t: Tile) => (t.kind === 'money' ? fmt(Number(t.value)) : t.kind === 'percent' ? `${Number(t.value).toFixed(1)}%` : t.kind === 'days' ? `${t.value} days` : typeof t.value === 'number' ? t.value.toLocaleString('en-US') : t.value);

function Message({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return <Card className="mx-auto mt-6 max-w-md p-10 text-center"><div className="font-medium">{title}</div><p className="mt-1 text-sm text-ink-muted">{text}</p>{action && <div className="mt-4">{action}</div>}</Card>;
}

function View({ def }: { def: ReportDef }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const canPay = useCan('payment:create');
  const { notice, show } = useNotice(6000);
  const { act, dialogs } = useInvoiceFlows(show);
  const addAudit = useExportAudit((s) => s.add);

  const def0 = useMemo(() => defaultFilters(def.key), [def.key]);
  const applied = useMemo(() => decodeFilters(params, def.key), [params, def.key]);
  const [draft, setDraft] = useState<ReportFilters>(applied);
  useEffect(() => setDraft(applied), [applied]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(applied);
  const key = params.toString();
  const set = (p: Partial<ReportFilters>) => setDraft((d) => ({ ...d, ...p }));
  const run = () => setParams(encodeFilters(draft, def0), { replace: false });

  // data may change underneath (a payment recorded from a row); the report recomputes without a skeleton
  const revision = [useBillingStore((s) => s.payments), useBillingStore((s) => s.invoices), useAppointmentsStore((s) => s.appointments), useExpensesStore((s) => s.expenses)];
  const error = rangeError(applied);
  const result = useMemo(() => (error ? null : runReport(def.key, applied, gatherContext())), // eslint-disable-line react-hooks/exhaustive-deps
    [def.key, applied, error, ...revision]);

  // tiles, chart and table load independently: a slow table never blanks the headline numbers
  const tilesLoading = useSimulatedLoad(`t${key}`, 250);
  const chartLoading = useSimulatedLoad(`c${key}`, 450);
  const tableLoading = useSimulatedLoad(`r${key}`, 650);

  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null);
  useEffect(() => setSort(result?.defaultSort ?? null), [def.key, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const sortedRows = useMemo(() => {
    if (!result) return [] as Row[];
    if (!sort) return result.rows;
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...result.rows].sort((a, b) => {
      const x = a.values[sort.key] ?? '', y = b.values[sort.key] ?? '';
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * dir;
    });
  }, [result, sort]);

  const names = { doctor: (id: string) => getDoctor(id)?.name ?? id, department: (id: string) => getDepartment(id)?.name ?? id, service: (id: string) => getService(id)?.name ?? id };
  const filterText = describeFilters(applied, names);
  const range = resolveRange(applied);

  const [exporting, setExporting] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [viewName, setViewName] = useState('');
  const [views, setViews] = useState<SavedView[]>(() => loadViews().filter((v) => v.report === def.key));

  const exportCsv = () => {
    if (!result) return;
    if (sortedRows.length > MAX_EXPORT_ROWS) return show('error', `This report has ${sortedRows.length.toLocaleString()} rows. Narrow the date range to export (limit ${MAX_EXPORT_ROWS.toLocaleString()}).`);
    const gate = exportAllowed(user?.id ?? 'anon');
    if (!gate.ok) return show('error', `Export limit reached: 5 per minute. Try again in ${gate.retryInSeconds} seconds.`);
    setExporting(true); // stands in for the background job; the real file link is valid for 15 minutes
    setTimeout(() => {
      const csv = buildCsv({ title: def.title, filters: filterText, generatedAt: new Date(), columns: result.columns, rows: sortedRows }); // the exact sorted, filtered rows on screen
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = `${def.key}-${range.from}-to-${range.to}.csv`; a.click(); URL.revokeObjectURL(url);
      addAudit({ by: user?.name ?? 'Unknown', report: def.title, filters: filterText, rows: sortedRows.length, format: 'csv' });
      setExporting(false); show('success', `Exported ${sortedRows.length} row${sortedRows.length === 1 ? '' : 's'}. The export was recorded in the audit log.`);
    }, 700);
  };
  const openPrint = () => { addAudit({ by: user?.name ?? 'Unknown', report: def.title, filters: filterText, rows: sortedRows.length, format: 'pdf' }); setPrinting(true); };
  const copyLink = async () => { try { await navigator.clipboard.writeText(window.location.href); show('success', 'Link copied. Anyone with access to reports can open this exact view.'); } catch { show('error', 'Could not copy the link.'); } };
  const save = () => { const n = viewName.trim(); if (n.length < 2) return; saveView({ name: n, report: def.key, query: key }); setViews(loadViews().filter((v) => v.report === def.key)); setSaving(false); setViewName(''); show('success', `View "${n}" saved on this device.`); };

  const toCol = (c: Col): Column<Row> => ({
    key: c.key, header: c.header, align: c.align, sortable: true, sortValue: (r) => r.values[c.key] ?? '',
    className: cn(c.type === 'money' && 'whitespace-nowrap', c.type === 'date' && 'whitespace-nowrap'), cell: (r) => formatCell(c, r.values[c.key] ?? null),
  });

  const actions: RowAction<Row>[] = def.key === 'outstanding' ? [
    { key: 'open', label: 'Open invoice', icon: Eye, inline: true, onClick: (r) => navigate(`/invoices/${r.invoiceId}`) },
    { key: 'pay', label: 'Record payment', icon: Banknote, inline: true, hidden: () => !canPay, onClick: (r) => { const inv = useBillingStore.getState().invoices.find((i) => i.id === r.invoiceId); if (inv) act('payment', inv); } },
    { key: 'call', label: 'Call patient', icon: Phone, inline: true, onClick: (r) => { if (r.phone) window.location.href = `tel:${r.phone}`; } },
  ] : def.key === 'discounts' ? [{ key: 'open', label: 'Open invoice', icon: Eye, inline: true, onClick: (r) => navigate(`/invoices/${r.invoiceId}`) }]
    : [{ key: 'drill', label: 'Open the underlying records', icon: ListFilter, inline: true, hidden: (r) => !r.drill, onClick: (r) => r.drill && navigate(`${r.drill.to}?${new URLSearchParams(r.drill.query)}`) }];

  const has = (k: string) => def.filters.includes(k as never);
  const input = 'h-10 rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/40';
  const payOptions = def.key === 'outstanding' ? [['partially_paid', 'Partially paid'], ['unpaid', 'Unpaid']] : [['paid', 'Paid'], ['partially_paid', 'Partially paid'], ['unpaid', 'Unpaid']];
  const empty = result && result.rows.length === 0;

  return (
    <>
      <Link to="/reports" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" />Reports</Link>
      <PageHeader title={def.title} description={def.question}
        actions={
          <>
            <Button variant="secondary" disabled={!result || exporting} loading={exporting} onClick={exportCsv}><Download className="size-4" />Export CSV</Button>
            <Button variant="secondary" disabled={!result} onClick={openPrint}><FileText className="size-4" />Export PDF</Button>
          </>
        } />

      <div className="sticky -top-6 z-20 -mx-6 mb-4 space-y-2 border-b border-border bg-canvas px-6 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {has('date') && (
            <>
              <Select aria-label="Date range" value={draft.range} onChange={(e) => set({ range: e.target.value as Preset })}>{PRESETS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
              {draft.range === 'custom' && <><input type="date" aria-label="From" className={input} value={draft.from} onChange={(e) => set({ from: e.target.value })} /><span className="text-sm text-ink-muted">to</span><input type="date" aria-label="To" className={input} value={draft.to} onChange={(e) => set({ to: e.target.value })} /></>}
            </>
          )}
          {has('doctor') && <MultiSelect label="Doctor" allLabel="All doctors" value={draft.doctors} onChange={(v) => set({ doctors: v })} options={bookableDoctors.map((d) => ({ value: d.id, label: d.name }))} />}
          {has('department') && <MultiSelect label="Department" allLabel="All departments" value={draft.departments} onChange={(v) => set({ departments: v })} options={departments.map((d) => ({ value: d.id, label: d.name }))} />}
          {has('service') && <MultiSelect label="Service" allLabel="All services" value={draft.services} onChange={(v) => set({ services: v })} options={SERVICES.map((s) => ({ value: s.id, label: s.name }))} />}
          {has('payStatus') && <MultiSelect label="Payment status" allLabel="Any payment status" value={draft.payStatus} onChange={(v) => set({ payStatus: v })} options={payOptions.map(([value, label]) => ({ value, label }))} />}
          {has('method') && <MultiSelect label="Payment method" allLabel="All methods" value={draft.methods} onChange={(v) => set({ methods: v })} options={Object.entries(methodLabel).map(([value, label]) => ({ value, label }))} />}
          {has('category') && <MultiSelect label="Category" allLabel="All categories" value={draft.categories} onChange={(v) => set({ categories: v })} options={CATEGORIES.map((c) => ({ value: c.key, label: c.label }))} />}
          {has('patientType') && <Select aria-label="Patient type" value={draft.patientType} onChange={(e) => set({ patientType: e.target.value as ReportFilters['patientType'] })}><option value="">New and returning</option><option value="new">New only</option><option value="returning">Returning only</option></Select>}
          {has('grain') && <Select aria-label="Group by" value={draft.grain} onChange={(e) => set({ grain: e.target.value as ReportFilters['grain'] })}><option value="day">Group by day</option><option value="doctor">Group by doctor</option><option value="department">Group by department</option><option value="service">Group by service</option></Select>}
          {has('compare') && <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm"><input type="checkbox" className="size-4 accent-[var(--accent)]" checked={draft.compare} onChange={(e) => set({ compare: e.target.checked })} />Compare with previous period</label>}
          <Button onClick={run} className="relative">{dirty && <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-amber-500" aria-hidden />}<Search className="size-4" />Run report</Button>
          <Button variant="ghost" size="sm" onClick={() => setParams(new URLSearchParams())}><RotateCcw className="size-4" />Reset</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          <span>{filterText}</span>
          <span className="mx-1">·</span>
          <Button variant="ghost" size="sm" onClick={() => setSaving(true)}><Bookmark className="size-4" />Save view</Button>
          <Button variant="ghost" size="sm" onClick={() => void copyLink()}><Link2 className="size-4" />Copy link</Button>
          {views.length > 0 && (
            <span className="flex items-center gap-1">
              <Select aria-label="Saved views" value="" className="h-8 text-xs" onChange={(e) => { const v = views.find((x) => x.name === e.target.value); if (v) setParams(new URLSearchParams(v.query)); }}><option value="">Saved views…</option>{views.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}</Select>
              <button type="button" aria-label="Delete the last saved view" title="Delete a saved view: open it, then use this" className="rounded p-1 hover:text-ink" onClick={() => { const last = views[views.length - 1]; if (last) { deleteView(def.key, last.name); setViews(loadViews().filter((v) => v.report === def.key)); show('success', `View "${last.name}" removed.`); } }}><Trash2 className="size-3.5" /></button>
            </span>
          )}
        </div>
      </div>

      <Notice notice={notice} />

      {error ? (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-sm"><div className="font-medium text-red-600 dark:text-red-400">This report could not run</div><p className="mt-1 text-ink-muted">{error}</p>
          <p className="mt-2 text-xs text-ink-muted">Your filters are still above. Fix the dates and run it again.</p></div>
      ) : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Summary">
            {(result?.tiles ?? []).map((t) => {
              const body = (<><div className="text-xs text-ink-muted">{t.label}</div>{tilesLoading ? <div className="mt-2 h-8 w-28 animate-pulse rounded bg-border" /> : <div className="mt-1 truncate text-2xl font-semibold tracking-tight">{tileText(t)}</div>}{t.hint && !tilesLoading && <div className="mt-0.5 text-[11px] text-ink-muted">{t.hint}</div>}</>);
              return t.drill && !tilesLoading
                ? <Link key={t.label} to={`${t.drill.to}?${new URLSearchParams(t.drill.query)}`} className="rounded-xl border border-border bg-surface p-4 shadow-card transition hover:border-accent" aria-label={`${t.label}: open source records`}>{body}</Link>
                : <Card key={t.label} className="p-4">{body}</Card>;
            })}
          </div>

          {result?.chart && !empty && (
            <Card className="mb-4 p-5">
              {chartLoading ? <div className="h-72 animate-pulse rounded-lg bg-border" aria-busy aria-label="Loading chart" /> : <ReportChart spec={result.chart} label={`${def.title} chart`} />}
            </Card>
          )}

          <DataTable<Row> label={def.title} title="Detail" data={sortedRows} rowKey={(r) => r.id} columns={(result?.columns ?? []).map(toCol)} actions={actions} loading={tableLoading} paginate pageSizes={[10, 25, 50, 100]}
            sort={sort} onSortChange={(k) => setSort((s) => (!s || s.key !== k ? { key: k, dir: 'asc' } : s.dir === 'asc' ? { key: k, dir: 'desc' } : null))}
            onRowClick={(r) => { if (r.invoiceId) navigate(`/invoices/${r.invoiceId}`); else if (r.drill) navigate(`${r.drill.to}?${new URLSearchParams(r.drill.query)}`); }}
            empty={<EmptyState icon={Search} title="No data for these filters" hint="Nothing matches this period and these filters. Try a wider range, or reset the filters." action={<Button variant="secondary" onClick={() => setParams(new URLSearchParams())}>Reset filters</Button>} />}
            toolbar={<Badge tone="neutral">{sortedRows.length} row{sortedRows.length === 1 ? '' : 's'}</Badge>} />
        </>
      )}

      <Modal open={saving} onClose={() => setSaving(false)} title="Save this view" description="Keeps the report with exactly these filters, ready for next time.">
        <label htmlFor="view-name" className="mb-1.5 block text-sm font-medium">Name</label>
        <Input id="view-name" autoFocus placeholder="e.g. Cash only, last quarter" value={viewName} onChange={(e) => setViewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setSaving(false)}>Cancel</Button><Button disabled={viewName.trim().length < 2} onClick={save}>Save view</Button></div>
      </Modal>
      {result && <ReportPrintSheet open={printing} onClose={() => setPrinting(false)} title={def.title} filters={filterText} tiles={result.tiles} columns={result.columns} rows={sortedRows} />}
      {dialogs}
    </>
  );
}

export function Component() {
  const { reportKey } = useParams();
  const def = getReport(reportKey ?? '');
  const allowed = useCan(def?.permission ?? 'report:operational');
  if (!def) return <Message title="Report not found" text="That report does not exist." action={<Link to="/reports"><Button>All reports</Button></Link>} />;
  if (!allowed) return <Message title="You don't have access to this report" text={`${def.title} needs the ${def.permission.replace('report:', '').replace('_', ' ')} report permission. Ask the clinic owner for access.`} action={<Link to="/reports"><Button variant="secondary"><Lock className="size-4" />Back to reports</Button></Link>} />;
  return <View key={def.key} def={def} />;
}
