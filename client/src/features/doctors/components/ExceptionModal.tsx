import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { todayStr } from '@/features/appointments/utils';
import type { BookableDoctor, DoctorException, Session } from '../mock';
import { conflictsFor, expandDates, MAX_LEAVE_DAYS, MAX_SESSIONS_PER_DAY, mergeExceptions, validateSessions } from '../schedule';

const lbl = 'mb-1.5 block text-sm font-medium';
const time = 'h-9 rounded-md border border-border bg-surface px-2 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/40';

function Body({ doctor, onClose, onSubmit }: { doctor: BookableDoctor; onClose: () => void; onSubmit: (add: DoctorException[], label: string) => void }) {
  const appointments = useAppointmentsStore((s) => s.appointments);
  const [type, setType] = useState<'unavailable' | 'custom'>('unavailable');
  const [from, setFrom] = useState(todayStr());
  const [to, setTo] = useState(todayStr());
  const [reason, setReason] = useState('');
  const [sessions, setSessions] = useState<Session[]>([{ start: '10:00', end: '13:00' }]);
  const [error, setError] = useState('');

  const dates = useMemo(() => (from && to && from <= to ? expandDates(from, to) : []), [from, to]);
  const built = useMemo<DoctorException[]>(() => dates.map((date) => ({ date, type, reason: reason.trim() || undefined, ...(type === 'custom' ? { sessions } : {}) })), [dates, type, reason, sessions]);
  const affected = useMemo(() => (built.length ? conflictsFor({ ...doctor, exceptions: mergeExceptions(doctor.exceptions, built) }, appointments, todayStr()).length : 0), [built, doctor, appointments]);

  const submit = () => {
    if (!from || !to) return setError('Choose the first and last date.');
    if (from > to) return setError('The last date must be on or after the first date.');
    if (from < todayStr()) return setError('Leave cannot start in the past.');
    if (dates.length > MAX_LEAVE_DAYS) return setError(`A single entry can cover at most ${MAX_LEAVE_DAYS} days.`);
    if (reason.length > 120) return setError('Reason can be at most 120 characters.');
    if (type === 'custom') { const m = validateSessions(sessions); if (m) return setError(m); }
    onSubmit(built, `${type === 'unavailable' ? 'Leave' : 'Custom hours'} ${format(new Date(from), 'd MMM')}${from !== to ? ` – ${format(new Date(to), 'd MMM')}` : ''}`);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type">
        {([['unavailable', 'Unavailable (leave)', 'No bookings on these dates'], ['custom', 'Custom hours', 'Different hours on these dates']] as const).map(([k, t, h]) => (
          <label key={k} className="flex cursor-pointer items-start gap-2 rounded-lg border border-border p-3 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
            <input type="radio" name="exc-type" className="mt-1 accent-[var(--accent)]" checked={type === k} onChange={() => { setType(k); setError(''); }} /><span><span className="block font-medium">{t}</span><span className="text-xs text-ink-muted">{h}</span></span>
          </label>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label htmlFor="exc-from" className={lbl}>From</label><Input id="exc-from" type="date" min={todayStr()} value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); setError(''); }} /></div>
        <div><label htmlFor="exc-to" className={lbl}>To</label><Input id="exc-to" type="date" min={from} value={to} onChange={(e) => { setTo(e.target.value); setError(''); }} /></div>
      </div>
      {type === 'custom' && (
        <div>
          <div className={lbl}>Hours on these dates</div>
          <div className="space-y-2">
            {sessions.map((s, i) => (
              <div key={i} className="flex items-center gap-2"><input type="time" aria-label={`Session ${i + 1} start`} className={time} value={s.start} onChange={(e) => setSessions(sessions.map((x, k) => (k === i ? { ...x, start: e.target.value } : x)))} /><span className="text-ink-muted">to</span>
                <input type="time" aria-label={`Session ${i + 1} end`} className={time} value={s.end} onChange={(e) => setSessions(sessions.map((x, k) => (k === i ? { ...x, end: e.target.value } : x)))} />
                {sessions.length > 1 && <button type="button" aria-label={`Remove session ${i + 1}`} className="rounded p-1 text-ink-muted hover:text-red-600" onClick={() => setSessions(sessions.filter((_, k) => k !== i))}><Trash2 className="size-4" /></button>}</div>
            ))}
          </div>
          {sessions.length < MAX_SESSIONS_PER_DAY && <Button type="button" variant="ghost" size="sm" className="mt-1" onClick={() => setSessions([...sessions, { start: '17:00', end: '20:00' }])}><Plus className="size-4" />Second session</Button>}
        </div>
      )}
      <div><label htmlFor="exc-reason" className={lbl}>Reason (optional)</label><Input id="exc-reason" maxLength={120} placeholder="e.g. Conference, annual leave" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
      {dates.length > 0 && <p className="text-xs text-ink-muted">{dates.length} day{dates.length === 1 ? '' : 's'} selected. Existing entries on these dates are replaced.</p>}
      {affected > 0 && <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">{affected} booked appointment{affected === 1 ? '' : 's'} would be affected. You will choose what happens to them on the next step.</p>}
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <div className="flex justify-end gap-2 border-t border-border pt-4"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}>{affected > 0 ? 'Continue' : 'Add'}</Button></div>
    </div>
  );
}

export function ExceptionModal({ open, doctor, onClose, onSubmit }: { open: boolean; doctor: BookableDoctor; onClose: () => void; onSubmit: (add: DoctorException[], label: string) => void }) {
  return <Modal open={open} onClose={onClose} title="Add leave or custom hours" description={doctor.name} className="max-w-xl">{open && <Body doctor={doctor} onClose={onClose} onSubmit={onSubmit} />}</Modal>;
}
