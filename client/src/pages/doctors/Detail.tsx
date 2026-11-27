import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowLeft, CalendarClock, CalendarPlus, Info, Pencil, UserCheck, UserX } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Can } from '@/components/Can';
import { DataTable, type Column } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useCan } from '@/hooks/useCan';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/stores/auth.store';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { nextAvailableSlots } from '@/features/appointments/availability';
import { AppointmentStatusBadge } from '@/features/appointments/components/AppointmentStatusBadge';
import type { Appointment } from '@/features/appointments/types';
import { fmtDate, fmtShortDate, fmtTime, timeLabel, todayStr } from '@/features/appointments/utils';
import { fmt } from '@/features/billing/money';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { canManage, useDoctorsStore } from '@/features/doctors/doctors.store';
import { doctorMetrics } from '@/features/doctors/metrics';
import { DoctorFormBody } from '@/features/doctors/components/DoctorFormBody';
import { DoctorAvatar, SetActiveModal, depNames } from '@/features/doctors/components/DoctorModals';
import { SchedulePreview } from '@/features/doctors/components/SchedulePreview';
import { WeeklyEditor } from '@/features/doctors/components/WeeklyEditor';
import type { Preset } from '@/features/reports/types';

const TABS = [['overview', 'Overview'], ['schedule', 'Schedule'], ['performance', 'Performance'], ['appointments', 'Appointments']] as const;
type Tab = (typeof TABS)[number][0];
const PERIODS: [Preset, string][] = [['last7', 'Last 7 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['quarter', 'This quarter'], ['year', 'This year']];

const Row = ({ label, children }: { label: string; children?: React.ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-border py-2.5 text-sm last:border-b-0"><dt className="text-ink-muted">{label}</dt><dd className="text-right font-medium">{children || '—'}</dd></div>
);

function Performance({ doctorId }: { doctorId: string }) {
  const [period, setPeriod] = useState<Preset>('month');
  const loading = useSimulatedLoad(`${doctorId}|${period}`, 450);
  const appts = useAppointmentsStore((s) => s.appointments);
  const m = useMemo(() => doctorMetrics(doctorId, period), [doctorId, period, appts]); // eslint-disable-line react-hooks/exhaustive-deps
  const tiles: [string, string, string?][] = [
    ['Patients seen', String(m.patientsSeen), `${m.newPatients} new · ${m.returningPatients} returning`], ['Revenue generated', fmt(m.revenue), 'Net of discounts, before tax'],
    ['Average consultation', m.avgDurationMin === null ? '—' : `${m.avgDurationMin} min`, 'Trimmed median, outliers removed'], ['Slot utilisation', `${m.utilisation}%`, 'Booked minutes over available minutes'],
    ['No-show rate', `${m.noShowRate}%`, 'Of attended and missed visits'], ['Follow-up rate', m.followUpRate === null ? '—' : `${m.followUpRate}%`, 'Consultations that set a follow-up'],
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-start gap-2 text-sm text-ink-muted"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />Operational measures for this doctor only. They are not a ranking and are never compared with other doctors.</p>
        <Select aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value as Preset)}>{PERIODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.map(([label, value, hint]) => (
          <Card key={label} className="p-4"><div className="text-xs text-ink-muted">{label}</div>{loading ? <div className="mt-2 h-8 w-24 animate-pulse rounded bg-border" /> : <div className="mt-1 text-2xl font-semibold tracking-tight">{value}</div>}{hint && !loading && <div className="mt-0.5 text-[11px] text-ink-muted">{hint}</div>}</Card>
        ))}
      </div>
      <p className="text-xs text-ink-muted">{m.range.from} to {m.range.to}. Compare periods for the same doctor in <Link to={`/reports/doctor-performance`} className="text-accent-ink hover:underline">Reports</Link>.</p>
    </div>
  );
}

export function Component() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const actor = { id: user?.id ?? '', role: user?.role ?? '' };
  const doctor = useDoctorsStore((s) => s.doctors.find((d) => d.id === id));
  const setActive = useDoctorsStore((s) => s.setActive);
  const appointments = useAppointmentsStore((s) => s.appointments);
  const patients = usePatientsStore((s) => s.patients);
  const canUpdate = useCan('doctor:update');
  const canDeactivate = useCan('doctor:deactivate');
  const canPerf = useCan('report:doctor_performance');
  const { notice, show } = useNotice(6000);
  const flash = (location.state as { flash?: string } | null)?.flash;
  const [editing, setEditing] = useState(false);
  const [toggling, setToggling] = useState(false);

  if (!doctor) return <Card className="mx-auto max-w-md p-10 text-center"><div className="font-medium">Doctor not found</div><p className="mt-1 text-sm text-ink-muted">The link may be incorrect.</p><Link to="/doctors"><Button className="mt-4">Back to doctors</Button></Link></Card>;

  // a doctor sees performance only for themselves
  const perfAllowed = canPerf && (actor.role !== 'doctor' || doctor.userId === actor.id);
  const tabs = TABS.filter(([k]) => k !== 'performance' || perfAllowed);
  const asked = params.get('tab') as Tab | null;
  const tab: Tab = tabs.some(([k]) => k === asked) ? (asked as Tab) : 'overview';
  const mayEdit = canUpdate && canManage(doctor, actor);

  const upcoming = appointments.filter((a) => a.doctorId === doctor.id && a.localDate >= todayStr() && ['scheduled', 'confirmed', 'checked_in', 'in_consultation'].includes(a.status)).sort((a, b) => a.localDate.localeCompare(b.localDate) || (a.time ?? '').localeCompare(b.time ?? ''));
  const nextSlots = doctor.isActive ? nextAvailableSlots(doctor, todayStr(), appointments, 5) : [];
  const upcomingEx = doctor.exceptions.filter((e) => e.date >= todayStr());

  const apptCols: Column<Appointment>[] = [
    { key: 'date', header: 'Date', sortable: true, sortValue: (a) => `${a.localDate} ${a.time ?? ''}`, className: 'whitespace-nowrap font-medium', cell: (a) => fmtDate(a.localDate) },
    { key: 'time', header: 'Time', cell: (a) => timeLabel(a) },
    { key: 'patient', header: 'Patient', sortable: true, sortValue: (a) => patients.find((p) => p.id === a.patientId)?.name ?? '', cell: (a) => patients.find((p) => p.id === a.patientId)?.name },
    { key: 'status', header: 'Status', cell: (a) => <AppointmentStatusBadge status={a.status} /> },
  ];

  return (
    <>
      <Link to="/doctors" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" />Doctors</Link>
      <PageHeader title={doctor.name} description={`${doctor.specialty} · ${depNames(doctor).join(', ')}`}
        actions={
          <>
            {doctor.isActive && <Can permission="appointment:create"><Link to={`/appointments/new?doctorId=${doctor.id}`}><Button><CalendarPlus className="size-4" />Book appointment</Button></Link></Can>}
            <Can permission="doctor:availability"><Link to={`/doctors/${doctor.id}/availability`}><Button variant="secondary"><CalendarClock className="size-4" />Availability</Button></Link></Can>
            {mayEdit && <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="size-4" />Edit</Button>}
            {canDeactivate && <Button variant="ghost" onClick={() => setToggling(true)}>{doctor.isActive ? <><UserX className="size-4 text-red-500" />Deactivate</> : <><UserCheck className="size-4" />Reactivate</>}</Button>}
          </>
        } />
      <Notice notice={notice ?? (flash ? { type: 'success', text: flash } : null)} />

      <Card className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
        <div className="flex items-center gap-3"><DoctorAvatar name={doctor.name} size="size-12" /><div className="leading-tight"><div className="font-semibold">{doctor.name}</div><div className="text-xs text-ink-muted">{doctor.qualifications.map((q) => q.degree).join(', ') || 'No qualifications recorded'}</div></div></div>
        <Badge tone="neutral" className="font-mono">{doctor.code}</Badge>
        {doctor.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}
        {!doctor.userId && <Badge tone="neutral">No login account</Badge>}
        <div className="ml-auto text-sm"><span className="text-ink-muted">Consultation </span><span className="font-semibold">{fmt(doctor.consultationFee)}</span></div>
      </Card>

      <div role="tablist" aria-label="Doctor sections" className="mb-4 flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', k); return n; }, { replace: true })}
            className={cn('-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition', tab === k ? 'border-accent text-ink' : 'border-transparent text-ink-muted hover:text-ink')}>{label}</button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === 'overview' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5"><h2 className="font-semibold">Profile</h2>
              <dl className="mt-1"><Row label="Full name">{doctor.name}</Row><Row label="Specialization">{doctor.specialty}</Row><Row label="Departments">{depNames(doctor).join(', ')}</Row><Row label="Registration">{doctor.registrationNumber}</Row>
                <Row label="Experience">{doctor.experienceYears != null ? `${doctor.experienceYears} years` : undefined}</Row><Row label="Room">{doctor.room}</Row><Row label="Added">{format(new Date(doctor.createdAt), 'd MMM yyyy')}</Row>
                {doctor.deactivatedAt && <Row label="Deactivated">{format(new Date(doctor.deactivatedAt), 'd MMM yyyy')}</Row>}</dl></Card>
            <Card className="p-5"><h2 className="font-semibold">Contact and fees</h2>
              <dl className="mt-1"><Row label="Phone">{doctor.phone}</Row><Row label="Email">{doctor.email}</Row><Row label="Consultation fee">{fmt(doctor.consultationFee)}</Row>
                <Row label="Follow-up fee">{doctor.followUpFee != null ? `${fmt(doctor.followUpFee)} within ${doctor.followUpDays} days` : undefined}</Row><Row label="Login">{doctor.userId ? 'Linked' : 'No login account'}</Row></dl></Card>
            <Card className="p-5"><h2 className="mb-2 font-semibold">Qualifications</h2>
              {doctor.qualifications.length === 0 ? <p className="text-sm text-ink-muted">None recorded.</p> : <ul className="divide-y divide-border">{doctor.qualifications.map((q, i) => <li key={i} className="flex justify-between gap-3 py-2 text-sm"><span className="font-medium">{q.degree}</span><span className="text-ink-muted">{[q.institution, q.year].filter(Boolean).join(', ')}</span></li>)}</ul>}</Card>
            <Card className="p-5"><h2 className="mb-2 font-semibold">Scheduling and signature</h2>
              <dl><Row label="Slot length">{doctor.slotDurationMinutes} minutes</Row><Row label="Buffer">{doctor.bufferMinutes ? `${doctor.bufferMinutes} minutes` : 'None'}</Row><Row label="Daily cap">{doctor.maxPatientsPerDay ? `${doctor.maxPatientsPerDay} patients` : 'No cap'}</Row></dl>
              <div className="mt-3 border-t border-border pt-3 text-sm"><div className="mb-2 text-ink-muted">Signature on prescriptions</div>{doctor.signature ? <img src={doctor.signature.url} alt="Doctor signature" className="max-h-16 rounded bg-white p-1" /> : <span className="text-ink-muted">No signature uploaded.</span>}</div></Card>
          </div>
        )}

        {tab === 'schedule' && (
          <div className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <Card className="p-5"><div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Weekly hours</h2><Can permission="doctor:availability"><Link to={`/doctors/${doctor.id}/availability`} className="text-sm font-medium text-accent-ink hover:underline">Change hours</Link></Can></div>
                <WeeklyEditor weekly={doctor.weekly} onChange={() => undefined} slot={doctor.slotDurationMinutes} buffer={doctor.bufferMinutes} readOnly /></Card>
              <div className="space-y-4">
                <Card className="p-5"><h2 className="mb-2 font-semibold">Next available</h2>{nextSlots.length === 0 ? <p className="text-sm text-ink-muted">{doctor.isActive ? 'No slots in the booking window. Set weekly hours first.' : 'Inactive: not bookable.'}</p> : <ul className="space-y-1.5 text-sm">{nextSlots.map((s) => <li key={`${s.date}${s.time}`} className="flex justify-between"><span>{s.date === todayStr() ? 'Today' : fmtShortDate(s.date)}</span><span className="font-medium">{fmtTime(s.time)}</span></li>)}</ul>}</Card>
                <Card className="p-5"><h2 className="mb-2 font-semibold">Upcoming leave</h2>{upcomingEx.length === 0 ? <p className="text-sm text-ink-muted">None scheduled.</p> : <ul className="space-y-1.5 text-sm">{upcomingEx.slice(0, 6).map((e) => <li key={e.date} className="flex items-center justify-between gap-2"><span>{fmtShortDate(e.date)}</span>{e.type === 'unavailable' ? <Badge tone="danger">Leave</Badge> : <Badge tone="warn">Custom</Badge>}</li>)}</ul>}</Card>
              </div>
            </div>
            <Card className="p-5"><h2 className="mb-3 font-semibold">Next four weeks</h2><SchedulePreview doctor={doctor} appointments={appointments} /></Card>
          </div>
        )}

        {tab === 'performance' && perfAllowed && <Performance doctorId={doctor.id} />}

        {tab === 'appointments' && (
          <DataTable<Appointment> label="Upcoming appointments" title="Upcoming appointments" data={upcoming} rowKey={(a) => a.id} columns={apptCols} paginate pageSizes={[10, 25]} onRowClick={(a) => navigate(`/appointments/${a.id}`)}
            toolbar={doctor.isActive ? <Can permission="appointment:create"><Link to={`/appointments/new?doctorId=${doctor.id}`}><Button size="sm"><CalendarPlus className="size-4" />Book appointment</Button></Link></Can> : undefined}
            empty={<EmptyState icon={CalendarClock} title="No upcoming appointments" hint="Appointments booked with this doctor will be listed here." />} />
        )}
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title={`Edit ${doctor.name}`} description={`Code ${doctor.code}`} className="max-w-3xl">
        {editing && <DoctorFormBody mode="edit" variant="modal" doctor={doctor} onCancel={() => setEditing(false)} onDone={(d) => { setEditing(false); show('success', `${d.name} updated.`); }} />}
      </Modal>
      <SetActiveModal doctor={toggling ? doctor : null} activate={!doctor.isActive} onClose={() => setToggling(false)} onConfirm={(d) => { const r = setActive(d.id, !d.isActive, actor); show(r.ok ? 'success' : 'error', r.ok ? `${d.name} ${d.isActive ? 'deactivated' : 'reactivated'}.` : r.error); }} />
    </>
  );
}
