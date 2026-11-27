import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Pencil } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { useNow } from '@/hooks/useNow';
import { useAuthStore } from '@/stores/auth.store';
import { hasPermission } from '@/lib/permissions';
import { cn } from '@/lib/cn';
import { getDepartment, getDoctor } from '@/features/doctors/mock';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { actionsFor } from '@/features/appointments/actions';
import { useAppointmentFlows } from '@/features/appointments/useAppointmentFlows';
import { AppointmentStatusBadge } from '@/features/appointments/components/AppointmentStatusBadge';
import type { AppointmentStatus } from '@/features/appointments/types';
import { cancelReasonLabel, fmtDate, fmtShortDate, fmtTime, timeLabel, typeLabel } from '@/features/appointments/utils';
import { format } from 'date-fns';

const steps: { key: AppointmentStatus; label: string }[] = [
  { key: 'scheduled', label: 'Scheduled' }, { key: 'confirmed', label: 'Confirmed' }, { key: 'checked_in', label: 'Checked in' },
  { key: 'in_consultation', label: 'In consultation' }, { key: 'completed', label: 'Completed' },
];

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="py-2.5"><dt className="text-xs text-ink-muted">{label}</dt><dd className="mt-0.5 text-sm font-medium">{children || '—'}</dd></div>
);
const stamp = (ts?: number) => (ts ? format(new Date(ts), 'd MMM, h:mm a') : undefined);

export function Component() {
  const { id } = useParams();
  const location = useLocation();
  const granted = useAuthStore((s) => s.user?.permissions ?? []);
  const now = useNow(30_000);
  const a = useAppointmentsStore((s) => s.appointments.find((x) => x.id === id));
  const update = useAppointmentsStore((s) => s.updateDetails);
  const patient = usePatientsStore((s) => s.patients.find((p) => p.id === a?.patientId));
  const { notice, show } = useNotice(6000);
  const { act, dialogs } = useAppointmentFlows(show);
  const flash = (location.state as { flash?: string } | null)?.flash;
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  if (!a) {
    return (
      <Card className="mx-auto max-w-md p-10 text-center">
        <div className="font-medium">Appointment not found</div>
        <p className="mt-1 text-sm text-ink-muted">It may have been removed, or the link is incorrect.</p>
        <Link to="/appointments"><Button className="mt-4">Back to appointments</Button></Link>
      </Card>
    );
  }

  const doctor = getDoctor(a.doctorId);
  const actions = actionsFor(a, now, granted);
  const terminal = a.status === 'cancelled' || a.status === 'no_show';
  const stepIndex = steps.findIndex((s) => s.key === a.status);
  const canEdit = hasPermission(granted, 'appointment:update');

  const startEdit = () => { setReason(a.reason ?? ''); setNotes(a.notes ?? ''); setEditing(true); };
  const save = () => { const r = update(a.id, { reason, notes }); if (r.ok) { show('success', 'Details saved'); setEditing(false); } else show('error', r.error); };

  return (
    <>
      <Link to="/appointments" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" />Appointments</Link>
      <PageHeader title={`${a.code} · ${patient?.name ?? 'Patient'}`} description={`${a.time ? `${fmtDate(a.localDate)} at ${fmtTime(a.time)}` : `${fmtDate(a.localDate)} (walk-in)`} · ${doctor?.name}`}
        actions={<AppointmentStatusBadge status={a.status} />} />

      <Notice notice={notice ?? (flash ? { type: 'success', text: flash } : null)} />

      <Card className="mb-4 p-5">
        {terminal ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Badge tone={a.status === 'no_show' ? 'danger' : 'neutral'}>{a.status === 'no_show' ? 'No-show' : 'Cancelled'}</Badge>
            {a.cancellation && <span className="text-ink-muted">{cancelReasonLabel[a.cancellation.reason]}{a.cancellation.note && `: ${a.cancellation.note}`} · by {a.cancellation.cancelledBy}, {stamp(a.cancellation.cancelledAt)}</span>}
            {a.status === 'no_show' && <span className="text-ink-muted">The patient did not attend. Re-booking creates a new appointment.</span>}
          </div>
        ) : (
          <ol className="grid grid-cols-5 gap-2" aria-label="Appointment progress">
            {steps.map((s, i) => (
              <li key={s.key} className="flex flex-col items-center gap-1.5 text-center">
                <span className={cn('grid size-8 place-items-center rounded-full border text-xs font-semibold',
                  i < stepIndex && 'border-accent bg-accent text-navy-950', i === stepIndex && 'border-primary bg-primary text-primary-fg', i > stepIndex && 'border-border text-ink-muted')}>
                  {i < stepIndex ? <Check className="size-4" aria-hidden /> : i + 1}
                </span>
                <span className={cn('text-[11px] leading-tight sm:text-xs', i === stepIndex ? 'font-semibold' : 'text-ink-muted')}>{s.label}</span>
              </li>
            ))}
          </ol>
        )}
        {actions.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
            {actions.map((i, idx) => <Button key={i.action} variant={i.danger ? 'secondary' : idx === 0 ? 'primary' : 'secondary'} className={i.danger ? 'text-red-600 dark:text-red-400' : ''} onClick={() => act(i.action, a)}>{i.label}</Button>)}
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Details</h2>
            {canEdit && !editing && <Button size="sm" variant="ghost" onClick={startEdit}><Pencil className="size-4" />Edit</Button>}</div>
          {editing ? (
            <div className="mt-4 space-y-4">
              <div><label htmlFor="d-reason" className="mb-1.5 block text-sm font-medium">Reason for visit</label><Input id="d-reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
              <div><label htmlFor="d-notes" className="mb-1.5 block text-sm font-medium">Notes</label><Textarea id="d-notes" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
              <p className="text-xs text-ink-muted">Status can only change through the actions above.</p>
              <div className="flex gap-2"><Button onClick={save}>Save</Button><Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button></div>
            </div>
          ) : (
            <dl className="mt-2 grid gap-x-6 divide-y divide-border sm:grid-cols-2 sm:divide-y-0">
              <Field label="Patient">{patient && <Link to={`/patients/${patient.id}`} className="text-accent-ink hover:underline">{patient.name}</Link>}</Field>
              <Field label="Doctor">{doctor?.name}</Field>
              <Field label="Department">{getDepartment(a.departmentId)?.name}</Field>
              <Field label="Room">{doctor?.room}</Field>
              <Field label="Date and time">{fmtDate(a.localDate)}{a.time ? ` · ${timeLabel(a)}` : ''}</Field>
              <Field label="Duration">{a.time ? `${a.durationMinutes} minutes` : undefined}</Field>
              <Field label="Type">{typeLabel[a.type]}</Field>
              <Field label="Token">{a.tokenCode && <Link to="/queue" className="font-mono text-accent-ink hover:underline">{a.tokenCode}</Link>}</Field>
              <Field label="Reason for visit">{a.reason}</Field>
              <Field label="Notes">{a.notes}</Field>
            </dl>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="font-semibold">Timeline</h2>
            <dl className="mt-1 divide-y divide-border">
              <Field label="Booked">{stamp(a.createdAt)}</Field>
              <Field label="Checked in">{stamp(a.checkedInAt)}</Field>
              <Field label="Consultation started">{stamp(a.startedAt)}</Field>
              <Field label="Completed">{stamp(a.completedAt)}</Field>
            </dl>
          </Card>
          <Card className="p-5">
            <h2 className="font-semibold">Patient</h2>
            <dl className="mt-1 divide-y divide-border">
              <Field label="MRN">{patient?.mrn}</Field>
              <Field label="Phone">{patient?.phone}</Field>
              <Field label="Previous no-shows">{patient ? String(patient.noShowCount) : undefined}</Field>
            </dl>
          </Card>
        </div>
      </div>

      <Card className="mt-4 p-5">
        <h2 className="font-semibold">Reschedule history</h2>
        {a.rescheduleHistory.length === 0 ? <p className="mt-2 text-sm text-ink-muted">This appointment has not been rescheduled.</p> : (
          <ul className="mt-2 divide-y divide-border">
            {a.rescheduleHistory.map((h) => (
              <li key={h.at} className="py-3 text-sm">
                <div className="font-medium">{fmtShortDate(h.fromDate)} {fmtTime(h.fromTime)} → {fmtShortDate(h.toDate)} {fmtTime(h.toTime)}</div>
                <div className="text-xs text-ink-muted">{h.reason ? `${h.reason} · ` : ''}by {h.by}, {stamp(h.at)}</div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {dialogs}
    </>
  );
}
