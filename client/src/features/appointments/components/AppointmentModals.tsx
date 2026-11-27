import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { getDepartment, getDoctor } from '@/features/doctors/mock';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useAppointmentsStore } from '../appointments.store';
import type { ActionItem, AppointmentAction } from '../actions';
import type { Appointment } from '../types';
import { cancelReasonLabel, fmtDate, timeLabel, typeLabel } from '../utils';
import { AppointmentStatusBadge } from './AppointmentStatusBadge';

const Row = ({ label, children }: { label: string; children?: React.ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-border py-2 text-sm last:border-b-0"><dt className="text-ink-muted">{label}</dt><dd className="text-right font-medium">{children || '—'}</dd></div>
);

/** Read popup: the whole appointment at a glance, with the same lifecycle actions as the table. */
export function AppointmentViewModal({ appointment: a, actions, onAction, onClose, onEdit }: { appointment: Appointment | null; actions: ActionItem[]; onAction: (act: AppointmentAction, a: Appointment) => void; onClose: () => void; onEdit: (a: Appointment) => void }) {
  const patient = usePatientsStore((s) => s.patients.find((p) => p.id === a?.patientId));
  return (
    <Modal open={!!a} onClose={onClose} title={a ? `${a.code} · ${patient?.name ?? 'Patient'}` : ''} description={a ? `${fmtDate(a.localDate)}${a.time ? ` · ${timeLabel(a)}` : ' · walk-in'}` : undefined} className="max-w-xl">
      {a && (
        <div className="space-y-5">
          <AppointmentStatusBadge status={a.status} />
          <dl className="rounded-lg border border-border px-4">
            <Row label="Doctor">{getDoctor(a.doctorId)?.name}</Row><Row label="Department">{getDepartment(a.departmentId)?.name}</Row>
            <Row label="Type">{typeLabel[a.type]}</Row><Row label="Token"><span className="font-mono">{a.tokenCode}</span></Row>
            <Row label="Reason">{a.reason}</Row><Row label="Notes">{a.notes}</Row>
            {a.cancellation && <Row label="Cancelled">{cancelReasonLabel[a.cancellation.reason]}{a.cancellation.note && ` · ${a.cancellation.note}`}</Row>}
          </dl>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <Link to={`/appointments/${a.id}`}><Button variant="ghost" size="sm"><ExternalLink className="size-4" />Open full details</Button></Link>
            <div className="flex flex-wrap justify-end gap-2">
              {actions.filter((i) => i.action !== 'cancel').slice(0, 3).map((i, idx) => <Button key={i.action} size="sm" variant={idx === 0 && !i.danger ? 'primary' : 'secondary'} onClick={() => { onClose(); onAction(i.action, a); }}>{i.label}</Button>)}
              <Button size="sm" variant="secondary" onClick={() => onEdit(a)}>Edit details</Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function EditBody({ a, onClose, onSaved }: { a: Appointment; onClose: () => void; onSaved: (code: string) => void }) {
  const update = useAppointmentsStore((s) => s.updateDetails);
  const [reason, setReason] = useState(a.reason ?? '');
  const [notes, setNotes] = useState(a.notes ?? '');
  const [error, setError] = useState('');
  const save = () => {
    if (reason.length > 300) return setError('Reason can be at most 300 characters.');
    if (notes.length > 1000) return setError('Notes can be at most 1000 characters.');
    const r = update(a.id, { reason, notes });
    if (!r.ok) return setError(r.error);
    onSaved(a.code); onClose();
  };
  return (
    <div className="space-y-4">
      <div><label htmlFor="ea-reason" className="mb-1.5 block text-sm font-medium">Reason for visit</label><Input id="ea-reason" maxLength={300} value={reason} onChange={(e) => { setReason(e.target.value); setError(''); }} /></div>
      <div><label htmlFor="ea-notes" className="mb-1.5 block text-sm font-medium">Notes</label><Textarea id="ea-notes" maxLength={1000} value={notes} onChange={(e) => { setNotes(e.target.value); setError(''); }} /></div>
      <p className="text-xs text-ink-muted">To change the time or doctor use Reschedule. Status only changes through its actions.</p>
      {error && <p className="text-sm text-red-500">{error}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save}>Save changes</Button></div>
    </div>
  );
}
export function EditAppointmentModal({ appointment, onClose, onSaved }: { appointment: Appointment | null; onClose: () => void; onSaved: (code: string) => void }) {
  return <Modal open={!!appointment} onClose={onClose} title="Edit appointment" description={appointment?.code}>{appointment && <EditBody key={appointment.id} a={appointment} onClose={onClose} onSaved={onSaved} />}</Modal>;
}
