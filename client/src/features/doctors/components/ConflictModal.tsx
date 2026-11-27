import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { usePatientsStore } from '@/features/patients/patients.store';
import type { Appointment, CancelReasonKey } from '@/features/appointments/types';
import { cancelReasonLabel, fmtShortDate, fmtTime } from '@/features/appointments/utils';

export type ConflictChoice = { kind: 'reschedule' } | { kind: 'cancel'; reason: CancelReasonKey; note: string } | { kind: 'keep' };

function Body({ doctorName, change, conflicts, onApply, onClose }: { doctorName: string; change: string; conflicts: Appointment[]; onApply: (c: ConflictChoice) => void; onClose: () => void }) {
  const patients = usePatientsStore((s) => s.patients);
  const [kind, setKind] = useState<ConflictChoice['kind'] | ''>('');
  const [reason, setReason] = useState<CancelReasonKey>('doctor_unavailable');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const go = () => {
    if (!kind) return setError('Choose what should happen to these appointments.');
    if (kind === 'cancel' && reason === 'other' && !note.trim()) return setError('Add a note when the reason is "Other".');
    onApply(kind === 'cancel' ? { kind, reason, note } : { kind });
  };
  const opt = (k: ConflictChoice['kind'], title: string, text: string) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
      <input type="radio" name="conflict" className="mt-1 accent-[var(--accent)]" checked={kind === k} onChange={() => { setKind(k); setError(''); }} /><span><span className="block font-medium">{title}</span><span className="text-ink-muted">{text}</span></span>
    </label>
  );
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden /><span><b>{conflicts.length} booked appointment{conflicts.length === 1 ? '' : 's'}</b> with {doctorName} would no longer fit after this change ({change}). Nothing is changed until you choose.</span></div>
      <ul className="max-h-44 divide-y divide-border overflow-auto rounded-lg border border-border text-sm">
        {conflicts.map((a) => <li key={a.id} className="flex justify-between gap-3 px-3 py-2"><span className="font-medium">{patients.find((p) => p.id === a.patientId)?.name}</span><span className="text-ink-muted">{fmtShortDate(a.localDate)} · {a.time && fmtTime(a.time)}</span></li>)}
      </ul>
      <div className="space-y-2" role="radiogroup" aria-label="What should happen to these appointments">
        {opt('reschedule', 'Apply, then reschedule them', 'You pick a new slot for each patient, with suggestions, and they are all moved together.')}
        {opt('cancel', 'Apply, then cancel them', 'Each appointment is cancelled with a recorded reason and its slot is released.')}
        {opt('keep', 'Apply and keep them as they are', 'The appointments stay where they are, outside the new hours. They remain flagged on the appointments list.')}
      </div>
      {kind === 'cancel' && (
        <div className="space-y-2"><Select aria-label="Cancellation reason" className="w-full" value={reason} onChange={(e) => setReason(e.target.value as CancelReasonKey)}>{(Object.keys(cancelReasonLabel) as CancelReasonKey[]).map((k) => <option key={k} value={k}>{cancelReasonLabel[k]}</option>)}</Select>
          {reason === 'other' && <Textarea aria-label="Cancellation note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}</div>
      )}
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Don&apos;t apply the change</Button><Button onClick={go}>Apply change</Button></div>
    </div>
  );
}

/** Blueprint 20.2.2: leave and hours changes are never applied silently over booked patients. */
export function ConflictModal({ open, doctorName, change, conflicts, onApply, onClose }: { open: boolean; doctorName: string; change: string; conflicts: Appointment[]; onApply: (c: ConflictChoice) => void; onClose: () => void }) {
  return <Modal open={open} onClose={onClose} title="Booked patients are affected" className="max-w-xl">{open && <Body doctorName={doctorName} change={change} conflicts={conflicts} onApply={onApply} onClose={onClose} />}</Modal>;
}
