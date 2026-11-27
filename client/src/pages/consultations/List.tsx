import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Eye, FileX2, Lock, Pencil, Pill, Search, Stethoscope, Trash2, X } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { Select } from '@/components/ui/Select';
import { useCan } from '@/hooks/useCan';
import { useDebounce } from '@/hooks/useDebounce';
import { useNow } from '@/hooks/useNow';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { bookableDoctors, getDoctor } from '@/features/doctors/mock';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useConsultationsStore } from '@/features/consultations/consultations.store';
import type { Consultation, ConsultationStatus } from '@/features/consultations/types';
import { ConsultationViewModal } from '@/features/consultations/components/ConsultationViewModal';
import { AmendModal } from '@/features/consultations/components/ConsultationDialogs';

const RANGES = [['today', 'Today'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['all', 'All time']] as const;
const statusBadge = (s: ConsultationStatus) => s === 'draft' ? <Badge tone="accent">In progress</Badge> : s === 'amended' ? <Badge tone="warn">Amended</Badge> : <Badge tone="success">Completed</Badge>;
const minutes = (c: Consultation, now: number) => Math.max(1, Math.round(((c.completedAt ?? now) - c.startedAt) / 60000));

export function Component() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const now = useNow(30_000);
  const clinical = useCan('consultation:read_clinical'); // without it the list shows metadata only
  const consultations = useConsultationsStore((s) => s.consultations);
  const prescriptions = useConsultationsStore((s) => s.prescriptions);
  const patients = usePatientsStore((s) => s.patients);

  const status = (params.get('status') ?? '') as ConsultationStatus | '';
  const doctor = params.get('doctor') ?? '';
  const range = params.get('range') ?? '7d';
  const q = params.get('q') ?? '';
  const [viewing, setViewing] = useState<Consultation | null>(null);
  const [amending, setAmending] = useState<Consultation | null>(null);
  const [qInput, setQInput] = useState(q);
  const debounced = useDebounce(qInput, 250);
  const loading = useSimulatedLoad(params.toString(), 300);

  const set = (patch: Record<string, string>) => { setParams((p) => { const n = new URLSearchParams(p); Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); return n; }, { replace: true }); };
  useEffect(() => { if (debounced !== q) set({ q: debounced }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [debounced]);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    const since = range === 'today' ? new Date(new Date().setHours(0, 0, 0, 0)).getTime() : range === '7d' ? now - 7 * 86_400_000 : range === '30d' ? now - 30 * 86_400_000 : 0;
    return consultations
      .map((c) => ({ c, p: patients.find((x) => x.id === c.patientId) }))
      .filter(({ c, p }) => c.startedAt >= since && (!status || c.status === status) && (!doctor || c.doctorId === doctor)
        && (!t || (p?.name.toLowerCase().includes(t) ?? false) || (p?.mrn.toLowerCase() === t)))
      .sort((a, b) => b.c.startedAt - a.c.startedAt);
  }, [consultations, patients, status, doctor, range, q, now]);

  const today = consultations.filter((c) => new Date(c.startedAt).toDateString() === new Date(now).toDateString()).length;
  const inProgress = consultations.filter((c) => c.status === 'draft').length;
  const done = consultations.filter((c) => c.completedAt);
  const avg = done.length ? Math.round(done.reduce((n, c) => n + ((c.completedAt as number) - c.startedAt) / 60000, 0) / done.length) : null;
  const hasRx = (c: Consultation) => prescriptions.some((p) => p.consultationId === c.id);
  const filtered = !!(status || doctor || q || range !== '7d');
  const canAmend = useCan('consultation:update');
  type Row = { c: Consultation; p: (typeof patients)[number] | undefined };

  const columns: Column<Row>[] = [
    { key: 'started', header: 'Started', sortable: true, sortValue: (r) => r.c.startedAt, className: 'whitespace-nowrap', cell: (r) => format(new Date(r.c.startedAt), 'd MMM, h:mm a') },
    { key: 'patient', header: 'Patient', sortable: true, sortValue: (r) => r.p?.name ?? '', cell: (r) => <div className="leading-tight"><div className="font-medium">{r.p?.name}</div><div className="font-mono text-[11px] text-ink-muted">{r.p?.mrn}</div></div> },
    { key: 'doctor', header: 'Doctor', sortable: true, sortValue: (r) => getDoctor(r.c.doctorId)?.name ?? '', className: 'whitespace-nowrap', hideBelow: 'lg', cell: (r) => getDoctor(r.c.doctorId)?.name },
    { key: 'token', header: 'Token', cell: (r) => <span className="font-mono text-xs">{r.c.tokenCode ?? '—'}</span>, hideBelow: 'xl' },
    ...(clinical ? [
      { key: 'complaint', header: 'Complaint', className: 'max-w-56 truncate', cell: (r: Row) => r.c.chiefComplaint || <span className="text-ink-muted">Not entered yet</span> },
      { key: 'diagnosis', header: 'Diagnosis', hideBelow: 'lg' as const, className: 'max-w-56 truncate', cell: (r: Row) => <>{r.c.diagnoses[0]?.name ?? <span className="text-ink-muted">—</span>}{r.c.diagnoses.length > 1 && <span className="text-ink-muted"> +{r.c.diagnoses.length - 1}</span>}</> },
    ] : []),
    { key: 'duration', header: 'Duration', sortable: true, sortValue: (r) => minutes(r.c, now), className: 'whitespace-nowrap', cell: (r) => (r.c.completedAt ? `${minutes(r.c, now)} min` : <span className="text-ink-muted">{minutes(r.c, now)} min so far</span>) },
    { key: 'status', header: 'Status', sortable: true, sortValue: (r) => r.c.status, cell: (r) => <div className="flex items-center gap-1.5">{statusBadge(r.c.status)}{hasRx(r.c) && <span title="Prescription issued"><Pill className="size-4 text-ink-muted" aria-label="Prescription issued" /></span>}</div> },
  ];

  const open = (c: Consultation) => navigate(`/consultations/${c.id}`);
  const actions: RowAction<Row>[] = [
    { key: 'view', label: 'View', icon: Eye, inline: true, onClick: (r) => setViewing(r.c) },
    // draft -> resume editing; completed -> a reasoned amendment (the original is kept)
    { key: 'edit', label: 'Resume / amend', icon: Pencil, inline: true, onClick: (r) => (r.c.status === 'draft' ? open(r.c) : setAmending(r.c)), disabledReason: () => (!canAmend ? 'Your role cannot edit consultations' : undefined) },
    // clinical records are never deleted: the audit trail depends on it
    { key: 'delete', label: 'Delete', icon: Trash2, tone: 'danger', inline: true, onClick: () => undefined, disabledReason: () => "Clinical records can't be deleted. Use Amend to correct them." },
    { key: 'open', label: 'Open workspace', onClick: (r) => open(r.c) },
    { key: 'patient', label: 'Open patient profile', onClick: (r) => navigate(`/patients/${r.c.patientId}`) },
  ];

  return (
    <>
      <PageHeader title="Consultations" description={clinical ? 'Every consultation, with the complaint and diagnosis at a glance.' : 'Visit records. Clinical details are hidden for your role.'}
        actions={<Link to="/queue/doctor"><Button variant="secondary"><Stethoscope className="size-4" />Doctor console</Button></Link>} />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[['Started today', String(today)], ['In progress', String(inProgress)], ['Average duration', avg === null ? '—' : `${avg} min`]].map(([l, v]) => (
          <Card key={l} className="p-4"><div className="text-xs text-ink-muted">{l}</div><div className="mt-1 text-2xl font-semibold">{v}</div></Card>
        ))}
      </div>

      <div className="sticky -top-6 z-10 -mx-6 mb-4 flex flex-wrap items-center gap-2 border-b border-border bg-canvas px-6 py-3">
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input aria-label="Search consultations" placeholder="Patient name or exact MRN…" value={qInput} onChange={(e) => setQInput(e.target.value)}
            className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/40" />
        </div>
        <Select aria-label="Date range" value={range} onChange={(e) => set({ range: e.target.value === '7d' ? '' : e.target.value })}>{RANGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        <Select aria-label="Status" value={status} onChange={(e) => set({ status: e.target.value })}><option value="">All statuses</option><option value="draft">In progress</option><option value="completed">Completed</option><option value="amended">Amended</option></Select>
        <Select aria-label="Doctor" value={doctor} onChange={(e) => set({ doctor: e.target.value })}><option value="">All doctors</option>{bookableDoctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
        {filtered && <Button variant="ghost" size="sm" onClick={() => { setQInput(''); setParams(new URLSearchParams(), { replace: true }); }}><X className="size-4" />Clear</Button>}
      </div>

      <DataTable<Row> label="Consultations" title="Consultation records" data={rows} rowKey={(r) => r.c.id} columns={columns} actions={actions} loading={loading} paginate pageSizes={[10, 25, 50]}
        onRowClick={(r) => setViewing(r.c)}
        empty={<EmptyState icon={FileX2} title={filtered ? 'No consultations match these filters' : 'No consultations yet'} hint={filtered ? 'Try a wider date range or clear the filters.' : 'Consultations start from a checked-in appointment, from the doctor console or the queue.'}
          action={<><Link to="/queue/doctor"><Button>Open doctor console</Button></Link><Link to="/appointments"><Button variant="secondary">Appointments</Button></Link></>} />}
        mobileCard={(r, menu) => (
          <div><div className="flex items-start justify-between gap-2"><button type="button" className="min-w-0 text-left" onClick={() => setViewing(r.c)}><div className="font-medium">{r.p?.name}</div><div className="text-xs text-ink-muted">{format(new Date(r.c.startedAt), 'd MMM, h:mm a')} · {getDoctor(r.c.doctorId)?.name}</div></button>{menu}</div>
            <div className="mt-2">{statusBadge(r.c.status)}</div></div>)} />
      {!clinical && <p className="mt-3 flex items-center gap-2 text-xs text-ink-muted"><Lock className="size-3.5" aria-hidden />Complaint and diagnosis are visible to clinical staff only.</p>}

      <ConsultationViewModal consultation={viewing} onClose={() => setViewing(null)} onOpen={(c) => { setViewing(null); if (c.status === 'draft') open(c); else navigate(`/consultations/${c.id}`); }} />
      <AmendModal open={!!amending} onClose={() => setAmending(null)} onConfirm={(reason) => {
        const r = useConsultationsStore.getState().amend(amending?.id ?? '', reason);
        if (!r.ok) return r.error;
        const id = r.data.id; setAmending(null); navigate(`/consultations/${id}`, { state: { flash: 'Amendment started. Changes are saved automatically and recorded.' } });
        return null;
      }} />
    </>
  );
}
