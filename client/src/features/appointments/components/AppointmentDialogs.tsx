import { useMemo, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { getDoctor } from '@/features/doctors/mock';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useAppointmentsStore } from '../appointments.store';
import { nextAvailableSlots, type SlotRef } from '../availability';
import type { Appointment, CancelReasonKey, Result } from '../types';
import { BOOKING_HORIZON_DAYS, cancelReasonLabel, dateKey, fmtDate, fmtShortDate, fmtTime, todayStr } from '../utils';
import { addDays } from 'date-fns';
import { SlotGrid } from './SlotGrid';

type Submit = Result<unknown>;

export function CancelModal({ appointment, onClose, onSubmit }: { appointment: Appointment | null; onClose: () => void; onSubmit: (reason: CancelReasonKey | '', note: string) => Submit }) {
  return (
    <Modal open={!!appointment} onClose={onClose} title="Cancel appointment">
      {appointment && <CancelForm key={appointment.id} appointment={appointment} onClose={onClose} onSubmit={onSubmit} />}
    </Modal>
  );
}

function CancelForm({ appointment, onClose, onSubmit }: { appointment: Appointment; onClose: () => void; onSubmit: (r: CancelReasonKey | '', n: string) => Submit }) {
  const [reason, setReason] = useState<CancelReasonKey | ''>('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const submit = () => { const r = onSubmit(reason, note); if (!r.ok) setError(r.error); else onClose(); };
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">{appointment.code} · {fmtDate(appointment.localDate)}{appointment.time && ` at ${fmtTime(appointment.time)}`}. The slot is released immediately.</p>
      <div>
        <label htmlFor="cancel-reason" className="mb-1.5 block text-sm font-medium">Reason (required)</label>
        <Select id="cancel-reason" className="w-full" value={reason} onChange={(e) => { setReason(e.target.value as CancelReasonKey | ''); setError(''); }}>
          <option value="">Select a reason…</option>
          {(Object.keys(cancelReasonLabel) as CancelReasonKey[]).map((k) => <option key={k} value={k}>{cancelReasonLabel[k]}</option>)}
        </Select>
      </div>
      {reason === 'other' && (
        <div><label htmlFor="cancel-note" className="mb-1.5 block text-sm font-medium">Details</label><Textarea id="cancel-note" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      )}
      {error && <p className="text-sm text-red-500">{error}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Keep appointment</Button><Button variant="danger" onClick={submit}>Cancel appointment</Button></div>
    </div>
  );
}

export function RescheduleModal({ appointment, onClose, onSubmit }: { appointment: Appointment | null; onClose: () => void; onSubmit: (date: string, time: string, reason: string) => Submit }) {
  return (
    <Modal open={!!appointment} onClose={onClose} title="Reschedule appointment" className="max-w-xl">
      {appointment && <RescheduleForm key={appointment.id} appointment={appointment} onClose={onClose} onSubmit={onSubmit} />}
    </Modal>
  );
}

function RescheduleForm({ appointment, onClose, onSubmit }: { appointment: Appointment; onClose: () => void; onSubmit: (d: string, t: string, r: string) => Submit }) {
  const doctor = getDoctor(appointment.doctorId);
  const [date, setDate] = useState(appointment.localDate < todayStr() ? todayStr() : appointment.localDate);
  const [time, setTime] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState('');
  const [refresh, setRefresh] = useState(0);
  if (!doctor) return null;
  const submit = () => {
    if (!time) return setError('Choose a new slot.');
    const r = onSubmit(date, time, reason);
    if (r.ok) return onClose();
    setError(r.error);
    if (r.code === 'SLOT_UNAVAILABLE') { setConflict(time); setTime(''); setRefresh((k) => k + 1); }
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">{doctor.name} · currently {fmtDate(appointment.localDate)}{appointment.time && ` at ${fmtTime(appointment.time)}`}. Same appointment, history is kept.</p>
      <div>
        <label htmlFor="rs-date" className="mb-1.5 block text-sm font-medium">New date</label>
        <Input id="rs-date" type="date" min={todayStr()} max={dateKey(addDays(new Date(), BOOKING_HORIZON_DAYS))} value={date}
          onChange={(e) => { setDate(e.target.value || todayStr()); setTime(''); setError(''); setConflict(''); }} />
      </div>
      <div>
        <div className="mb-1.5 text-sm font-medium">New slot</div>
        <SlotGrid doctor={doctor} date={date} selected={time} ignoreId={appointment.id} conflictTime={conflict} refreshKey={refresh}
          onSelect={(t) => { setTime(t); setError(''); setConflict(''); }} />
      </div>
      <div><label htmlFor="rs-reason" className="mb-1.5 block text-sm font-medium">Reason (optional)</label><Input id="rs-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
      {error && <p className="text-sm text-red-500">{error}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Close</Button><Button onClick={submit}>Reschedule</Button></div>
    </div>
  );
}

/** Blueprint 21.5: every affected appointment gets a suggested slot, per-row override, one atomic commit. */
export function BulkRescheduleModal({ open, affected, onClose, onDone }: { open: boolean; affected: Appointment[]; onClose: () => void; onDone: (n: number) => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Reschedule affected appointments" className="max-w-2xl">
      {open && <BulkForm affected={affected} onClose={onClose} onDone={onDone} />}
    </Modal>
  );
}

const refKey = (r: SlotRef) => `${r.date}|${r.time}`;

function BulkForm({ affected, onClose, onDone }: { affected: Appointment[]; onClose: () => void; onDone: (n: number) => void }) {
  const all = useAppointmentsStore((s) => s.appointments);
  const bulk = useAppointmentsStore((s) => s.bulkReschedule);
  const patients = usePatientsStore((s) => s.patients);
  const ids = useMemo(() => new Set(affected.map((a) => a.id)), [affected]);

  const options = useMemo(() => {
    const rest = all.filter((a) => !ids.has(a.id));
    const byDoctor: Record<string, SlotRef[]> = {};
    for (const a of affected) {
      const d = getDoctor(a.doctorId);
      if (d && !byDoctor[d.id]) byDoctor[d.id] = nextAvailableSlots(d, todayStr(), rest, affected.length + 8);
    }
    return byDoctor;
  }, [all, affected, ids]);

  const [choice, setChoice] = useState<Record<string, string>>(() => {
    const used = new Set<string>(); const init: Record<string, string> = {};
    for (const a of affected) {
      const pick = (options[a.doctorId] ?? []).find((s) => !used.has(a.doctorId + refKey(s)));
      if (pick) { used.add(a.doctorId + refKey(pick)); init[a.id] = refKey(pick); }
    }
    return init;
  });
  const [error, setError] = useState('');

  const commit = () => {
    const moves = affected.map((a) => { const [date, time] = (choice[a.id] ?? '').split('|'); return { id: a.id, date, time }; });
    if (moves.some((m) => !m.time)) return setError('Choose a new slot for every appointment.');
    const r = bulk(moves);
    if (!r.ok) return setError(r.error);
    onDone(r.data); onClose();
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">These appointments no longer fit the doctor&apos;s availability. Review the suggested slots, change any you like, then apply them all at once.</p>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {affected.map((a) => (
          <li key={a.id} className="grid gap-2 p-3 sm:grid-cols-[1fr_1fr] sm:items-center">
            <div className="text-sm">
              <div className="font-medium">{patients.find((p) => p.id === a.patientId)?.name}</div>
              <div className="text-xs text-ink-muted">{getDoctor(a.doctorId)?.name} · was {fmtShortDate(a.localDate)} {a.time && fmtTime(a.time)}</div>
            </div>
            <Select aria-label={`New slot for ${a.code}`} value={choice[a.id] ?? ''} onChange={(e) => { setChoice((c) => ({ ...c, [a.id]: e.target.value })); setError(''); }}>
              <option value="">Select a slot…</option>
              {(options[a.doctorId] ?? []).map((s) => <option key={refKey(s)} value={refKey(s)}>{fmtShortDate(s.date)} · {fmtTime(s.time)}</option>)}
            </Select>
          </li>
        ))}
      </ul>
      {error && <p className="text-sm text-red-500">{error}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Close</Button><Button onClick={commit}>Reschedule all ({affected.length})</Button></div>
    </div>
  );
}

