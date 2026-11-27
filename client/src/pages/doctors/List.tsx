import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CalendarClock, Eye, Pencil, Plus, Search, Stethoscope, UserCheck, UserX, X } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Can } from '@/components/Can';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useCan } from '@/hooks/useCan';
import { useDebounce } from '@/hooks/useDebounce';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { hasPermission } from '@/lib/permissions';
import { useAuthStore } from '@/stores/auth.store';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { nextAvailableSlots, sessionsFor } from '@/features/appointments/availability';
import { fmtShortDate, fmtTime, todayStr } from '@/features/appointments/utils';
import { fmt } from '@/features/billing/money';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { PLAN, activeCount, canManage, useDoctorsStore } from '@/features/doctors/doctors.store';
import { departments, type BookableDoctor } from '@/features/doctors/mock';
import { DoctorFormBody } from '@/features/doctors/components/DoctorFormBody';
import { DoctorAvatar, DoctorViewModal, SetActiveModal, depNames } from '@/features/doctors/components/DoctorModals';

export function Component() {
  const navigate = useNavigate();
  const flash = (useLocation().state as { flash?: string } | null)?.flash;
  const user = useAuthStore((s) => s.user);
  const granted = user?.permissions ?? [];
  const actor = { id: user?.id ?? '', role: user?.role ?? '' };
  const allowed = useCan('doctor:read');
  const doctors = useDoctorsStore((s) => s.doctors);
  const setActive = useDoctorsStore((s) => s.setActive);
  const appointments = useAppointmentsStore((s) => s.appointments);
  const { notice, show } = useNotice(6000);

  const [qInput, setQInput] = useState('');
  const q = useDebounce(qInput, 250).trim().toLowerCase();
  const [dept, setDept] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive' | ''>('active');
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<BookableDoctor | null>(null);
  const [editing, setEditing] = useState<BookableDoctor | null>(null);
  const [toggling, setToggling] = useState<BookableDoctor | null>(null);
  const loading = useSimulatedLoad(`${q}|${dept}|${status}`, 300);

  const rows = useMemo(() => doctors.filter((d) => (!status || (status === 'active') === d.isActive) && (!dept || d.departmentIds.includes(dept))
    && (!q || d.name.toLowerCase().includes(q) || d.code.toLowerCase() === q || d.specialty.toLowerCase().includes(q))), [doctors, q, dept, status]);

  const next = useMemo(() => {
    const m = new Map<string, string>();
    for (const d of doctors) {
      if (!d.isActive) { m.set(d.id, '—'); continue; }
      const s = nextAvailableSlots(d, todayStr(), appointments, 1)[0];
      m.set(d.id, s ? `${s.date === todayStr() ? 'Today' : fmtShortDate(s.date)} ${fmtTime(s.time)}` : 'No availability set');
    }
    return m;
  }, [doctors, appointments]);

  const active = doctors.filter((d) => d.isActive);
  const availableToday = active.filter((d) => sessionsFor(d, todayStr()).length > 0).length;
  const noHours = active.filter((d) => Object.values(d.weekly).every((s) => s.length === 0)).length;
  const can = (p: string) => hasPermission(granted, p);

  const columns: Column<BookableDoctor>[] = [
    { key: 'name', header: 'Doctor', sortable: true, sortValue: (d) => d.name, cell: (d) => (
      <div className="flex items-center gap-3"><DoctorAvatar name={d.name} /><div className="min-w-0 leading-tight"><div className="truncate font-medium">{d.name}</div><div className="truncate text-xs text-ink-muted">{d.qualifications.map((x) => x.degree).join(', ') || '—'}</div></div></div>) },
    { key: 'code', header: 'Code', sortable: true, sortValue: (d) => d.code, cell: (d) => <span className="rounded bg-navy-800 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white dark:bg-accent dark:text-navy-950">{d.code}</span> },
    { key: 'specialty', header: 'Specialization', sortable: true, sortValue: (d) => d.specialty, hideBelow: 'lg', cell: (d) => d.specialty },
    { key: 'departments', header: 'Departments', hideBelow: 'xl', cell: (d) => <div className="flex flex-wrap gap-1">{depNames(d).map((n) => <Badge key={n} tone="neutral">{n}</Badge>)}</div> },
    { key: 'fee', header: 'Fee', align: 'right', sortable: true, sortValue: (d) => d.consultationFee, className: 'whitespace-nowrap', cell: (d) => fmt(d.consultationFee) },
    { key: 'next', header: 'Next available', hideBelow: 'lg', className: 'whitespace-nowrap', cell: (d) => { const t = next.get(d.id); return <span className={t === 'No availability set' ? 'text-amber-600 dark:text-amber-400' : t === '—' ? 'text-ink-muted' : ''}>{t}</span>; } },
    { key: 'status', header: 'Status', sortable: true, sortValue: (d) => (d.isActive ? 0 : 1), cell: (d) => <div className="flex flex-wrap items-center gap-1">{d.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}{!d.userId && <span className="text-[11px] text-ink-muted" title="This doctor has no login account">no login</span>}</div> },
  ];

  const actions: RowAction<BookableDoctor>[] = [
    { key: 'view', label: 'View', icon: Eye, inline: true, onClick: setViewing },
    { key: 'edit', label: 'Edit', icon: Pencil, inline: true, onClick: setEditing, hidden: () => !can('doctor:update'), disabledReason: (d) => (canManage(d, actor) ? undefined : 'You can only edit your own profile.') },
    { key: 'toggle', label: 'Deactivate', icon: UserX, tone: 'danger', inline: true, onClick: setToggling, hidden: (d) => !d.isActive || !can('doctor:deactivate') },
    { key: 'react', label: 'Reactivate', icon: UserCheck, inline: true, onClick: setToggling, hidden: (d) => d.isActive || !can('doctor:deactivate') },
    { key: 'profile', label: 'Open profile', onClick: (d) => navigate(`/doctors/${d.id}`) },
    { key: 'avail', label: 'Availability', onClick: (d) => navigate(`/doctors/${d.id}/availability`), hidden: () => !can('doctor:availability') },
    { key: 'book', label: 'Book appointment', onClick: (d) => navigate(`/appointments/new?doctorId=${d.id}`), hidden: (d) => !d.isActive || !can('appointment:create') },
  ];

  if (!allowed) return <Card className="mx-auto max-w-md p-10 text-center"><div className="font-medium">You can&apos;t see the doctors list</div><p className="mt-1 text-sm text-ink-muted">Ask the clinic owner for access.</p><Link to="/dashboard"><Button className="mt-4">Back to dashboard</Button></Link></Card>;

  const filtered = !!(q || dept || status !== 'active');
  const clear = () => { setQInput(''); setDept(''); setStatus('active'); };

  return (
    <>
      <PageHeader title="Doctors" description="Profiles, fees and working hours for everyone who sees patients."
        actions={<Can permission="doctor:create"><Button onClick={() => setAdding(true)}><Plus className="size-4" />Add doctor</Button></Can>} />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Card className="p-4"><div className="text-xs text-ink-muted">Active doctors</div><div className="mt-1 text-2xl font-semibold">{activeCount(doctors)}<span className="text-base font-normal text-ink-muted"> of {PLAN.doctorLimit}</span></div><div className="text-xs text-ink-muted">{PLAN.name} plan</div></Card>
        <Card className="p-4"><div className="text-xs text-ink-muted">Working today</div><div className="mt-1 text-2xl font-semibold">{availableToday}</div><div className="text-xs text-ink-muted">with hours today</div></Card>
        <Card className="p-4"><div className="text-xs text-ink-muted">Without working hours</div><div className={`mt-1 text-2xl font-semibold ${noHours ? 'text-amber-600 dark:text-amber-400' : ''}`}>{noHours}</div><div className="text-xs text-ink-muted">cannot be booked yet</div></Card>
      </div>

      <div className="sticky -top-6 z-10 -mx-6 mb-4 flex flex-wrap items-center gap-2 border-b border-border bg-canvas px-6 py-3">
        <div className="relative min-w-56 flex-1 sm:max-w-xs"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input aria-label="Search doctors" placeholder="Name, code or specialization…" value={qInput} onChange={(e) => setQInput(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/40" /></div>
        <Select aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive' | '')}><option value="active">Active</option><option value="inactive">Inactive</option><option value="">All</option></Select>
        {filtered && <Button variant="ghost" size="sm" onClick={clear}><X className="size-4" />Clear</Button>}
      </div>

      <Notice notice={notice ?? (flash ? { type: 'success', text: flash } : null)} />

      <DataTable<BookableDoctor> label="Doctors" title="Doctor records" data={rows} rowKey={(d) => d.id} columns={columns} actions={actions} loading={loading} paginate pageSizes={[10, 25]} onRowClick={setViewing}
        empty={<EmptyState icon={Stethoscope} title={filtered ? 'No doctors match these filters' : 'No doctors yet'} hint={filtered ? 'Try another search, or show inactive doctors.' : 'Add your first doctor to start booking appointments.'}
          action={filtered ? <Button variant="secondary" onClick={clear}>Clear filters</Button> : <Can permission="doctor:create"><Button onClick={() => setAdding(true)}><Plus className="size-4" />Add doctor</Button></Can>} />}
        mobileCard={(d, menu) => (
          <div><div className="flex items-start justify-between gap-2"><button type="button" className="flex min-w-0 items-center gap-3 text-left" onClick={() => setViewing(d)}><DoctorAvatar name={d.name} /><span className="min-w-0"><span className="block truncate font-medium">{d.name}</span><span className="text-xs text-ink-muted">{d.specialty} · {d.code}</span></span></button>{menu}</div>
            <div className="mt-2 flex items-center justify-between">{d.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}<span className="text-sm font-semibold">{fmt(d.consultationFee)}</span></div></div>)} />

      <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-muted"><CalendarClock className="size-3.5" aria-hidden />Deactivating a doctor never deletes anything: history stays, and they only stop appearing for new bookings.</p>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add doctor" description="Create the profile first; weekly hours come next." className="max-w-3xl">
        {adding && <DoctorFormBody mode="create" variant="modal" onCancel={() => setAdding(false)} onDone={(d) => { setAdding(false); navigate(`/doctors/${d.id}/availability`, { state: { flash: `${d.name} was added with code ${d.code}. Set their weekly hours so patients can be booked.` } }); }} />}
      </Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing ? `Edit ${editing.name}` : ''} description={editing ? `Code ${editing.code}` : undefined} className="max-w-3xl">
        {editing && <DoctorFormBody mode="edit" variant="modal" doctor={editing} onCancel={() => setEditing(null)} onDone={(d) => { setEditing(null); show('success', `${d.name} updated.`); }} />}
      </Modal>
      <DoctorViewModal doctor={viewing ? doctors.find((d) => d.id === viewing.id) ?? viewing : null} onClose={() => setViewing(null)} onEdit={(d) => { setViewing(null); setEditing(d); }} />
      <SetActiveModal doctor={toggling} activate={!!toggling && !toggling.isActive} onClose={() => setToggling(null)} onConfirm={(d) => { const r = setActive(d.id, !d.isActive, actor); show(r.ok ? 'success' : 'error', r.ok ? `${d.name} ${d.isActive ? 'deactivated' : 'reactivated'}.` : r.error); }} />
    </>
  );
}
