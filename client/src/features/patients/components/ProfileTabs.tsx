import { useMemo, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { CalendarPlus, Eye, FileText, Lock, Receipt, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Can } from '@/components/Can';
import { DataTable, type Column } from '@/components/data/DataTable';
import { useCan } from '@/hooks/useCan';
import { formatMoney } from '@/lib/format';
import { getDoctor } from '@/features/doctors/mock';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { AppointmentStatusBadge } from '@/features/appointments/components/AppointmentStatusBadge';
import { fmtDate, fmtShortDate, fmtTime, timeLabel, typeLabel } from '@/features/appointments/utils';
import type { Appointment } from '@/features/appointments/types';
import type { Patient } from '../types';

export const TABS = [
  { key: 'timeline', label: 'Timeline' }, { key: 'appointments', label: 'Appointments' }, { key: 'consultations', label: 'Consultations' },
  { key: 'prescriptions', label: 'Prescriptions' }, { key: 'invoices', label: 'Invoices' }, { key: 'documents', label: 'Documents' }, { key: 'details', label: 'Details' },
] as const;
export type TabKey = (typeof TABS)[number]['key'];

const usePatientAppointments = (patientId: string) => {
  const all = useAppointmentsStore((s) => s.appointments);
  return useMemo(() => all.filter((a) => a.patientId === patientId).sort((a, b) => (b.scheduledAt ?? b.createdAt) - (a.scheduledAt ?? a.createdAt)), [all, patientId]);
};

function Empty({ icon, title, hint, action }: { icon: ReactNode; title: string; hint: string; action?: ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <div className="mx-auto mb-3 grid size-11 place-items-center rounded-full bg-accent-soft text-accent-ink">{icon}</div>
      <div className="font-medium">{title}</div><p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">{hint}</p>{action && <div className="mt-4">{action}</div>}
    </div>
  );
}
const stamp = (ts: number) => format(new Date(ts), 'd MMM yyyy, h:mm a');

interface Event { at: number; title: string; detail?: string; appt?: string; tone: 'accent' | 'success' | 'danger' | 'neutral' }

function buildEvents(patient: Patient, appts: Appointment[]): Event[] {
  const ev: Event[] = [{ at: patient.createdAt, title: 'Patient registered', detail: patient.mrn, tone: 'neutral' }];
  for (const a of appts) {
    const where = `${a.time ? `${fmtShortDate(a.localDate)} ${fmtTime(a.time)}` : `${fmtShortDate(a.localDate)} walk-in`} · ${getDoctor(a.doctorId)?.name}`;
    ev.push({ at: a.createdAt, title: 'Appointment booked', detail: where, appt: a.id, tone: 'neutral' });
    a.rescheduleHistory.forEach((h) => ev.push({ at: h.at, title: 'Appointment rescheduled', detail: `${fmtShortDate(h.fromDate)} ${fmtTime(h.fromTime)} → ${fmtShortDate(h.toDate)} ${fmtTime(h.toTime)}`, appt: a.id, tone: 'neutral' }));
    if (a.checkedInAt) ev.push({ at: a.checkedInAt, title: 'Checked in', detail: a.tokenCode ? `Token ${a.tokenCode}` : where, appt: a.id, tone: 'accent' });
    if (a.startedAt) ev.push({ at: a.startedAt, title: 'Consultation started', detail: getDoctor(a.doctorId)?.name, appt: a.id, tone: 'accent' });
    if (a.completedAt) ev.push({ at: a.completedAt, title: 'Visit completed', detail: a.reason ?? getDoctor(a.doctorId)?.name, appt: a.id, tone: 'success' });
    if (a.cancellation) ev.push({ at: a.cancellation.cancelledAt, title: 'Appointment cancelled', detail: where, appt: a.id, tone: 'danger' });
    if (a.status === 'no_show') ev.push({ at: a.scheduledAt ?? a.createdAt, title: 'No-show', detail: where, appt: a.id, tone: 'danger' });
  }
  return ev.sort((x, y) => y.at - x.at);
}
const dot = { accent: 'bg-accent', success: 'bg-emerald-500', danger: 'bg-red-500', neutral: 'bg-border' };

export function TimelineTab({ patient }: { patient: Patient }) {
  const appts = usePatientAppointments(patient.id);
  const events = useMemo(() => buildEvents(patient, appts), [patient, appts]);
  return (
    <Card className="p-5">
      <ol className="relative space-y-5 border-l border-border pl-6">
        {events.map((e, i) => (
          <li key={`${e.at}-${i}`} className="relative">
            <span className={`absolute -left-[31px] top-1.5 size-2.5 rounded-full ring-4 ring-surface ${dot[e.tone]}`} aria-hidden />
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <div className="text-sm font-medium">{e.appt ? <Link to={`/appointments/${e.appt}`} className="hover:text-accent-ink hover:underline">{e.title}</Link> : e.title}</div>
              <time className="text-xs text-ink-muted">{stamp(e.at)}</time>
            </div>
            {e.detail && <div className="text-xs text-ink-muted">{e.detail}</div>}
          </li>
        ))}
      </ol>
      <p className="mt-5 border-t border-border pt-3 text-xs text-ink-muted">Consultations, prescriptions and invoices join this timeline once those modules are connected.</p>
    </Card>
  );
}

export function AppointmentsTab({ patient }: { patient: Patient }) {
  const navigate = useNavigate();
  const appts = usePatientAppointments(patient.id);
  const columns: Column<Appointment>[] = [
    { key: 'date', header: 'Date', sortable: true, sortValue: (a) => a.localDate, cell: (a) => <span className="font-medium">{fmtDate(a.localDate)}</span>, className: 'whitespace-nowrap' },
    { key: 'time', header: 'Time', cell: (a) => timeLabel(a) },
    { key: 'doctor', header: 'Doctor', sortable: true, sortValue: (a) => getDoctor(a.doctorId)?.name ?? '', cell: (a) => getDoctor(a.doctorId)?.name },
    { key: 'type', header: 'Type', hideBelow: 'md', cell: (a) => <span className="text-ink-muted">{typeLabel[a.type]}</span> },
    { key: 'status', header: 'Status', sortable: true, sortValue: (a) => a.status, cell: (a) => <AppointmentStatusBadge status={a.status} /> },
  ];
  return (
    <DataTable<Appointment> label="Patient appointments" data={appts} rowKey={(a) => a.id} columns={columns} paginate pageSizes={[5, 10, 25]} onRowClick={(a) => navigate(`/appointments/${a.id}`)}
      actions={[{ key: 'view', label: 'View appointment', icon: Eye, inline: true, onClick: (a) => navigate(`/appointments/${a.id}`) }]}
      toolbar={<Can permission="appointment:create"><Link to={`/appointments/new?patientId=${patient.id}`}><Button size="sm"><CalendarPlus className="size-4" />Book appointment</Button></Link></Can>}
      empty={<Empty icon={<CalendarPlus className="size-5" />} title="No appointments yet" hint="Book the first appointment for this patient." action={<Can permission="appointment:create"><Link to={`/appointments/new?patientId=${patient.id}`}><Button>Book appointment</Button></Link></Can>} />} />
  );
}

/** Receptionists see visit metadata only, never diagnoses or prescription content (blueprint 17.2.5). */
function Restricted() {
  return <Card><Empty icon={<Lock className="size-5" />} title="Restricted to clinical staff" hint="You can see visit dates and doctors. Diagnoses and prescriptions are only visible to users with clinical access." /></Card>;
}

export function ConsultationsTab({ patient }: { patient: Patient }) {
  const clinical = useCan('consultation:read_clinical');
  const visits = usePatientAppointments(patient.id).filter((a) => a.status === 'completed' || a.status === 'in_consultation');
  if (visits.length === 0) return <Card><Empty icon={<FileText className="size-5" />} title="No consultations yet" hint="Consultations appear here after a visit is started from the queue or an appointment." /></Card>;
  return (
    <Card>
      <ul className="divide-y divide-border">
        {visits.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
            <div><div className="font-medium">{fmtDate(a.localDate)}</div><div className="text-xs text-ink-muted">{getDoctor(a.doctorId)?.name}{a.reason && ` · ${a.reason}`}</div></div>
            <AppointmentStatusBadge status={a.status} />
          </li>
        ))}
      </ul>
      {clinical && <p className="border-t border-border px-5 py-3 text-xs text-ink-muted">Clinical notes and diagnoses show here once the Consultations module is connected.</p>}
      {!clinical && <p className="border-t border-border px-5 py-3 text-xs text-ink-muted">Visit details only. Clinical content is hidden for your role.</p>}
    </Card>
  );
}

export function PrescriptionsTab() {
  const clinical = useCan('consultation:read_clinical');
  if (!clinical) return <Restricted />;
  return <Card><Empty icon={<FileText className="size-5" />} title="No prescriptions yet" hint="Prescriptions are written during a consultation and will be listed here." /></Card>;
}

export function InvoicesTab({ patient }: { patient: Patient }) {
  return (
    <Card>
      {patient.outstandingBalance > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-amber-500/10 px-5 py-3 text-sm">
          <span><span className="font-medium">Outstanding balance: {formatMoney(patient.outstandingBalance)}</span> <span className="text-ink-muted">Itemised invoices appear once Billing is connected.</span></span>
          <Link to={`/invoices?patientId=${patient.id}`} className="font-medium text-accent-ink hover:underline">View invoices →</Link>
        </div>
      )}
      <Empty icon={<Receipt className="size-5" />} title="No invoices to show yet" hint="Create an invoice for a completed visit, or a standalone one for this patient."
        action={<Can permission="billing:invoice_create"><Link to={`/invoices/new?patientId=${patient.id}`}><Button>Create invoice</Button></Link></Can>} />
    </Card>
  );
}

export function DocumentsTab() {
  return (
    <Card>
      <Empty icon={<Upload className="size-5" />} title="Document vault arrives in Release 2.0" hint="Lab reports, scans and referral letters will be stored here with a thumbnail grid and drag-and-drop upload."
        action={<Button disabled title="Available in Release 2.0"><Upload className="size-4" />Upload document</Button>} />
    </Card>
  );
}

const Row = ({ label, children }: { label: string; children?: ReactNode }) => (
  <div className="py-2.5"><dt className="text-xs text-ink-muted">{label}</dt><dd className="mt-0.5 text-sm font-medium">{children || '—'}</dd></div>
);
const cap = (s: string) => s.replace('_', ' ').replace(/^./, (c) => c.toUpperCase());

export function DetailsTab({ patient: p }: { patient: Patient }) {
  const addr = [p.address.line1, p.address.line2, p.address.city, p.address.state, p.address.postalCode].filter(Boolean).join(', ');
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5"><h2 className="font-semibold">Identity</h2>
        <dl className="mt-1 grid gap-x-6 sm:grid-cols-2">
          <Row label="Full name">{p.name}</Row><Row label="MRN"><span className="font-mono">{p.mrn}</span></Row>
          <Row label="Gender">{p.gender === 'undisclosed' ? 'Prefer not to say' : cap(p.gender)}</Row>
          <Row label="Age">{p.age} years</Row>
          <Row label="Date of birth">{format(new Date(p.dateOfBirth), 'd MMM yyyy')}{p.dobIsApproximate && <Badge tone="warn" className="ml-2">Approximate</Badge>}</Row>
          <Row label="Blood group">{p.bloodGroup === 'unknown' ? undefined : p.bloodGroup}</Row><Row label="Marital status">{p.maritalStatus === 'undisclosed' ? undefined : cap(p.maritalStatus)}</Row>
          <Row label="National ID">{p.nationalId}</Row><Row label="Occupation">{p.occupation}</Row>
        </dl>
      </Card>
      <Card className="p-5"><h2 className="font-semibold">Contact</h2>
        <dl className="mt-1 grid gap-x-6 sm:grid-cols-2">
          <Row label="Phone">{p.phone}</Row><Row label="Alternate phone">{p.phoneAlt}</Row><Row label="Email">{p.email}</Row><Row label="Address">{addr}</Row>
          <Row label="Emergency contact">{p.emergencyContact.name && `${p.emergencyContact.name}${p.emergencyContact.relation ? ` (${p.emergencyContact.relation})` : ''}`}</Row><Row label="Emergency phone">{p.emergencyContact.phone}</Row>
        </dl>
      </Card>
      <Card className="p-5"><h2 className="mb-3 font-semibold">Allergies</h2>
        {p.allergies.length === 0 ? <p className="text-sm text-ink-muted">No allergies recorded.</p> : (
          <ul className="divide-y divide-border">{p.allergies.map((a) => (
            <li key={a.substance} className="flex items-start justify-between gap-3 py-2.5 text-sm"><div><div className="font-medium">{a.substance}</div><div className="text-xs text-ink-muted">{a.reaction ?? 'Reaction not recorded'} · noted {format(new Date(a.notedAt), 'd MMM yyyy')} by {a.notedBy}</div></div>
              <Badge tone={a.severity === 'severe' ? 'danger' : a.severity === 'moderate' ? 'warn' : 'neutral'}>{cap(a.severity)}</Badge></li>))}</ul>)}
      </Card>
      <Card className="p-5"><h2 className="mb-3 font-semibold">Chronic conditions</h2>
        {p.conditions.length === 0 ? <p className="text-sm text-ink-muted">No conditions recorded.</p> : (
          <ul className="divide-y divide-border">{p.conditions.map((c) => (
            <li key={c.name} className="flex items-start justify-between gap-3 py-2.5 text-sm"><div><div className="font-medium">{c.name}{c.icd10Code && <span className="ml-2 font-mono text-xs text-ink-muted">{c.icd10Code}</span>}</div>{c.since && <div className="text-xs text-ink-muted">Since {format(new Date(c.since), 'MMM yyyy')}</div>}</div>
              <Badge tone={c.status === 'active' ? 'warn' : 'success'}>{cap(c.status)}</Badge></li>))}</ul>)}
      </Card>
      <Card className="p-5 lg:col-span-2"><h2 className="font-semibold">Notes and record</h2>
        <dl className="mt-1 grid gap-x-6 sm:grid-cols-3"><Row label="Administrative notes">{p.notes}</Row><Row label="Registered">{format(new Date(p.createdAt), 'd MMM yyyy')}</Row><Row label="Previous no-shows">{String(p.noShowCount)}</Row></dl>
      </Card>
    </div>
  );
}

export function TabPanel({ tab, patient }: { tab: TabKey; patient: Patient }) {
  switch (tab) {
    case 'timeline': return <TimelineTab patient={patient} />;
    case 'appointments': return <AppointmentsTab patient={patient} />;
    case 'consultations': return <ConsultationsTab patient={patient} />;
    case 'prescriptions': return <PrescriptionsTab />;
    case 'invoices': return <InvoicesTab patient={patient} />;
    case 'documents': return <DocumentsTab />;
    case 'details': return <DetailsTab patient={patient} />;
  }
}
