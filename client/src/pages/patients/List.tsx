import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Download, Eye, Pencil, Plus, Search, Trash2, UserRound, X } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Can } from '@/components/Can';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useCan } from '@/hooks/useCan';
import { useDebounce } from '@/hooks/useDebounce';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { formatMoney } from '@/lib/format';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { usePatientsStore } from '@/features/patients/patients.store';
import { usePatientStats } from '@/features/patients/usePatientStats';
import { AGE_BANDS, parseQuery, queryPatients, validRange, type PatientRow } from '@/features/patients/query';
import type { Patient } from '@/features/patients/types';
import { BulkDeleteModal } from '@/features/patients/components/BulkDeleteModal';
import { DeletePatientModal } from '@/features/patients/components/DeletePatientModal';
import { PatientCard } from '@/features/patients/components/PatientCard';
import { PatientForm } from '@/features/patients/components/PatientForm';
import { PatientViewModal } from '@/features/patients/components/PatientViewModal';
import { fmtShortDate } from '@/features/appointments/utils';

const genderLabel = (g: string) => (g === 'undisclosed' ? '—' : g[0].toUpperCase() + g.slice(1));
const initials = (n: string) => n.replace(/\(.*\)/, '').split(' ').filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

export function Component() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const canExport = useCan('patient:export');
  const canEdit = useCan('patient:update');
  const canDelete = useCan('patient:delete');
  const canBook = useCan('appointment:create');
  const all = usePatientsStore((s) => s.patients);
  const stats = usePatientStats();
  const { notice, show } = useNotice(5000);

  // popups: every create / read / update / delete happens in a dialog on this page
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<PatientRow | null>(null);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [deleting, setDeleting] = useState<PatientRow | null>(null);
  const [bulkKeys, setBulkKeys] = useState<string[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const q = useMemo(() => parseQuery(params), [params]);
  const result = useMemo(() => queryPatients(all, stats, q), [all, stats, q]);
  const loading = useSimulatedLoad(params.toString(), 300);
  const flash = (location.state as { flash?: string } | null)?.flash;

  const set = (patch: Record<string, string>, keepPage = false) => setParams((prev) => {
    const n = new URLSearchParams(prev);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    if (!keepPage) n.delete('page');
    return n;
  }, { replace: true });

  const [qInput, setQInput] = useState(q.q);
  const debounced = useDebounce(qInput, 250);
  useEffect(() => { if (debounced !== q.q) set({ q: debounced }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [debounced]);

  const cities = useMemo(() => [...new Set(all.filter((p) => !p.isDeleted).map((p) => p.address.city).filter((c): c is string => !!c))].sort(), [all]);
  const activeFilters = [q.q, q.gender, q.ageBand, q.city, q.regFrom, q.regTo, q.visitFrom, q.visitTo].filter(Boolean).length;
  const regBad = !validRange(q.regFrom, q.regTo);
  const visitBad = !validRange(q.visitFrom, q.visitTo);
  const clear = () => { setQInput(''); setParams(new URLSearchParams(), { replace: true }); };
  const totalAll = all.filter((p) => !p.isDeleted).length;

  const exportCsv = (rows: PatientRow[]) => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [['MRN', 'Name', 'Age', 'Gender', 'Phone', 'City', 'Last visit', 'Total visits', 'Balance'].map(esc).join(',')];
    rows.forEach((p) => lines.push([p.mrn, p.name, p.age, p.gender, p.phone, p.address.city ?? '', p.lastVisitAt ? new Date(p.lastVisitAt).toISOString().slice(0, 10) : '', p.totalVisits, (p.outstandingBalance / 100).toFixed(2)].map(esc).join(',')));
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = 'patients.csv'; a.click(); URL.revokeObjectURL(url);
    show('success', `Exported ${rows.length} patient${rows.length === 1 ? '' : 's'}`);
  };

  const columns: Column<PatientRow>[] = [
    { key: 'mrn', header: 'MRN', sortable: true, cell: (p) => <span className="font-mono text-xs">{p.mrn}</span>, className: 'whitespace-nowrap' },
    { key: 'name', header: 'Patient', sortable: true, cell: (p) => (
      <div className="flex items-center gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-ink">{initials(p.name)}</span>
        <div className="min-w-0 leading-tight"><div className="truncate font-medium">{p.name}</div><div className="truncate text-xs text-ink-muted">{p.address.city ?? '—'}</div></div></div>) },
    { key: 'age', header: 'Age', sortable: true, cell: (p) => p.age, hideBelow: 'lg' },
    { key: 'gender', header: 'Gender', sortable: true, cell: (p) => genderLabel(p.gender), hideBelow: 'lg' },
    { key: 'phone', header: 'Phone', sortable: true, cell: (p) => p.phone, className: 'whitespace-nowrap' },
    { key: 'lastVisit', header: 'Last visit', sortable: true, cell: (p) => (p.lastVisitAt ? fmtShortDate(new Date(p.lastVisitAt).toISOString().slice(0, 10)) : <span className="text-ink-muted">—</span>), hideBelow: 'xl', className: 'whitespace-nowrap' },
    { key: 'visits', header: 'Visits', sortable: true, align: 'right', cell: (p) => p.totalVisits, hideBelow: 'xl' },
    { key: 'balance', header: 'Balance', sortable: true, align: 'right', cell: (p) => (p.outstandingBalance > 0 ? <span className="font-medium text-amber-600 dark:text-amber-400">{formatMoney(p.outstandingBalance)}</span> : <span className="text-ink-muted">—</span>) },
  ];

  const actions: RowAction<PatientRow>[] = [
    { key: 'view', label: 'View', icon: Eye, inline: true, onClick: setViewing },
    ...(canEdit ? [{ key: 'edit', label: 'Edit', icon: Pencil, inline: true, onClick: (p: PatientRow) => setEditing(p) }] : []),
    ...(canDelete ? [{ key: 'delete', label: 'Delete', icon: Trash2, tone: 'danger' as const, inline: true, onClick: setDeleting }] : []),
    { key: 'profile', label: 'Open full profile', onClick: (p) => navigate(`/patients/${p.id}`) },
    ...(canBook ? [{ key: 'book', label: 'Book appointment', onClick: (p: PatientRow) => navigate(`/appointments/new?patientId=${p.id}`) }] : []),
    { key: 'invoices', label: 'View invoices', onClick: (p) => navigate(`/invoices?patientId=${p.id}`) },
  ];

  const input = 'h-10 rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/40';
  const empty = totalAll === 0
    ? <EmptyState icon={UserRound} title="No patients yet" hint="Register your first patient to get started." action={<Can permission="patient:create"><Button onClick={() => setAdding(true)}><Plus className="size-4" />Add patient</Button></Can>} />
    : <EmptyState icon={Search} title="No patients match these filters" hint="Try a different search, or remove some filters." action={<Button variant="secondary" onClick={clear}>Clear filters</Button>} />;

  return (
    <>
      <PageHeader title="Patients" description="Find any patient quickly and act on them."
        actions={<Can permission="patient:create"><Button onClick={() => setAdding(true)}><Plus className="size-4" />Add patient</Button></Can>} />

      <div className="sticky -top-6 z-10 -mx-6 mb-4 space-y-3 border-b border-border bg-canvas px-6 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-60 flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input aria-label="Search patients" placeholder="Search name, phone or exact MRN…" value={qInput} onChange={(e) => setQInput(e.target.value)} className={`${input} w-full pl-9`} />
          </div>
          <Select value={q.gender} onChange={(e) => set({ gender: e.target.value })} aria-label="Gender"><option value="">All genders</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></Select>
          <Select value={q.ageBand} onChange={(e) => set({ age: e.target.value })} aria-label="Age band"><option value="">All ages</option>{AGE_BANDS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}</Select>
          <Select value={q.city} onChange={(e) => set({ city: e.target.value })} aria-label="City"><option value="">All cities</option>{cities.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
          {activeFilters > 0 && <Button variant="ghost" size="sm" onClick={clear}><X className="size-4" />Clear filters</Button>}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-muted">
          <div className="flex items-center gap-2">Registered<input type="date" aria-label="Registered from" className={input} value={q.regFrom} onChange={(e) => set({ regFrom: e.target.value })} />–<input type="date" aria-label="Registered to" className={input} value={q.regTo} onChange={(e) => set({ regTo: e.target.value })} /></div>
          <div className="flex items-center gap-2">Last visit<input type="date" aria-label="Last visit from" className={input} value={q.visitFrom} onChange={(e) => set({ visitFrom: e.target.value })} />–<input type="date" aria-label="Last visit to" className={input} value={q.visitTo} onChange={(e) => set({ visitTo: e.target.value })} /></div>
        </div>
        {(regBad || visitBad) && <p role="alert" className="text-xs text-red-500">The &quot;from&quot; date must be on or before the &quot;to&quot; date. That filter is ignored until it is fixed.</p>}
      </div>

      <Notice notice={notice ?? (flash ? { type: 'success', text: flash } : null)} />

      <DataTable<PatientRow>
        label="Patients" title="Patient records" data={result.rows} rowKey={(p) => p.id} columns={columns} actions={actions} loading={loading} empty={empty}
        onRowClick={setViewing} sort={{ key: q.sort, dir: q.dir }} onSortChange={(key) => set({ sort: key, dir: q.sort === key && q.dir === 'asc' ? 'desc' : 'asc' })}
        pagination={{ page: result.page, pageSize: q.limit, total: result.total, onPage: (p) => set({ page: String(p) }, true), onPageSize: (n) => set({ limit: String(n) }) }} pageSizes={[25, 50, 100]}
        selectable selected={selected} onSelectedChange={setSelected}
        bulkActions={(keys) => (
          <>
            {canExport && <Button size="sm" variant="secondary" onClick={() => exportCsv(result.all.filter((p) => keys.includes(p.id)))}><Download className="size-4" />Export selected</Button>}
            {canDelete && <Button size="sm" variant="danger" onClick={() => setBulkKeys(keys)}><Trash2 className="size-4" />Delete selected</Button>}
          </>
        )}
        toolbar={canExport && <Button size="sm" variant="secondary" onClick={() => exportCsv(result.all)} disabled={result.total === 0}><Download className="size-4" />Export CSV</Button>}
        mobileCard={(p, menu) => <PatientCard patient={p} stats={stats[p.id]} action={menu} />}
      />

      {/* Create */}
      <Modal open={adding} onClose={() => setAdding(false)} title="Add patient" description="Four fields are enough to get started. The MRN is assigned when you save." className="max-w-3xl">
        {adding && <PatientForm mode="create" variant="modal" onCancel={() => setAdding(false)}
          onSaved={(p, thenBook, msg) => { setAdding(false); if (thenBook) return navigate(`/appointments/new?patientId=${p.id}`); show('success', msg); }} />}
      </Modal>
      {/* Update */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing ? `Edit ${editing.name}` : 'Edit patient'} description={editing?.mrn} className="max-w-3xl">
        {editing && <PatientForm mode="edit" variant="modal" patient={editing} onCancel={() => setEditing(null)}
          onSaved={(p, thenBook, msg) => { setEditing(null); if (thenBook) return navigate(`/appointments/new?patientId=${p.id}`); show('success', msg); }} />}
      </Modal>
      {/* Read */}
      <PatientViewModal patient={viewing} stats={viewing ? stats[viewing.id] : undefined} onClose={() => setViewing(null)} onEdit={(p) => { setViewing(null); setEditing(p); }} />
      {/* Delete */}
      <DeletePatientModal patient={deleting} onClose={() => setDeleting(null)} onDeleted={(name) => { show('success', `${name} was deleted.`); setSelected(new Set()); }} />
      <BulkDeleteModal keys={bulkKeys} onClose={() => setBulkKeys(null)} onDone={(d, s) => { setSelected(new Set()); show(d ? 'success' : 'error', `${d} deleted${s ? `, ${s} skipped (unpaid balance)` : ''}`); }} />
    </>
  );
}
