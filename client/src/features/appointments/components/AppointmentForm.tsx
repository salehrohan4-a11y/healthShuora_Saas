import { useState } from 'react';
import { addDays } from 'date-fns';
import { Zap } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { bookableDoctors, getDoctor } from '@/features/doctors/mock';
import { useAppointmentsStore } from '../appointments.store';
import type { Appointment } from '../types';
import { BOOKING_HORIZON_DAYS, dateKey, todayStr } from '../utils';
import { PatientCombobox } from './PatientCombobox';
import { SlotGrid } from './SlotGrid';

const Section = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => (
  <section>
    <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><span className="grid size-6 place-items-center rounded-full bg-accent-soft text-xs text-accent-ink">{n}</span>{title}</h2>
    {children}
  </section>
);

export interface AppointmentFormInitial { patientId?: string; doctorId?: string; date?: string; time?: string }
interface Props { initial?: AppointmentFormInitial; bare?: boolean; onDone: (a: Appointment, flash: string) => void; onCancel: () => void }

/** Booking form shared by the full page and the popup on the list. */
export function AppointmentForm({ initial, bare, onDone, onCancel }: Props) {
  const book = useAppointmentsStore((s) => s.book);

  const [patientId, setPatientId] = useState(initial?.patientId ?? '');
  const [doctorId, setDoctorId] = useState(initial?.doctorId ?? '');
  const [date, setDate] = useState(initial?.date ?? todayStr());
  const [time, setTime] = useState(initial?.time ?? '');
  const [walkIn, setWalkIn] = useState(false);
  const [type, setType] = useState<'scheduled' | 'follow_up'>('scheduled');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [conflict, setConflict] = useState('');
  const [refresh, setRefresh] = useState(0);

  const doctor = getDoctor(doctorId);
  const effectiveDate = walkIn ? todayStr() : date;

  const validate = () => {
    const e: Record<string, string> = {};
    if (!patientId) e.patient = 'Select a patient';
    if (!doctorId) e.doctor = 'Select a doctor';
    if (!effectiveDate) e.date = 'Choose a date';
    else if (effectiveDate < todayStr()) e.date = 'The date cannot be in the past';
    else if (effectiveDate > dateKey(addDays(new Date(), BOOKING_HORIZON_DAYS))) e.date = `Bookings open up to ${BOOKING_HORIZON_DAYS} days ahead`;
    if (!walkIn && !time) e.time = 'Choose a slot';
    if (reason.length > 300) e.reason = 'Maximum 300 characters';
    if (notes.length > 1000) e.notes = 'Maximum 1000 characters';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = (checkIn: boolean, allowOverCap = false) => {
    setFormError('');
    if (!validate()) return;
    const r = book({ patientId, doctorId, date: effectiveDate, time: walkIn ? undefined : time, type: walkIn ? 'walk_in' : type, reason, notes, checkIn, allowOverCap });
    if (r.ok) {
      const flash = r.data.tokenCode ? `Appointment booked and checked in. Token ${r.data.tokenCode}.` : 'Appointment booked.';
      return onDone(r.data, flash);
    }
    if (r.code === 'DAILY_LIMIT' && walkIn && window.confirm(`${r.error}\n\nWalk-ins may exceed the limit. Create this walk-in anyway?`)) return submit(checkIn, true);
    if (r.code === 'SLOT_UNAVAILABLE') { setConflict(time); setTime(''); setRefresh((k) => k + 1); } // refresh the grid and highlight the clash
    setFormError(r.error);
  };

  return (
    <div className={bare ? 'space-y-8' : 'mx-auto max-w-[720px] space-y-8 rounded-xl border border-border bg-surface p-6 shadow-card'}>
        <Section n={1} title="Patient">
          <PatientCombobox value={patientId} onChange={(id) => { setPatientId(id); setErrors((e) => ({ ...e, patient: '' })); }} error={errors.patient} />
        </Section>

        <Section n={2} title="Doctor">
          <Select className="w-full" aria-label="Doctor" value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setTime(''); setConflict(''); setErrors((x) => ({ ...x, doctor: '' })); }}>
            <option value="">Select a doctor…</option>
            {bookableDoctors.filter((d) => d.isActive).map((d) => <option key={d.id} value={d.id}>{d.name} · {d.specialty}</option>)}
          </Select>
          {errors.doctor && <p className="mt-1 text-xs text-red-500">{errors.doctor}</p>}
        </Section>

        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-canvas p-3">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={walkIn} onChange={(e) => { setWalkIn(e.target.checked); setTime(''); setErrors({}); }} />
          <span className="text-sm"><span className="flex items-center gap-1.5 font-medium"><Zap className="size-4 text-accent-ink" aria-hidden />Walk-in patient</span>
            <span className="text-ink-muted">No slot needed. Created as checked in, and a token is issued straight away.</span></span>
        </label>

        {!walkIn && (
          <>
            <Section n={3} title="Date">
              <Input type="date" aria-label="Date" min={todayStr()} max={dateKey(addDays(new Date(), BOOKING_HORIZON_DAYS))} value={date}
                onChange={(e) => { setDate(e.target.value); setTime(''); setConflict(''); setErrors((x) => ({ ...x, date: '' })); }} />
              {errors.date && <p className="mt-1 text-xs text-red-500">{errors.date}</p>}
            </Section>
            <Section n={4} title="Slot">
              {doctor && date ? (
                <SlotGrid doctor={doctor} date={date} selected={time} conflictTime={conflict} refreshKey={refresh}
                  onSelect={(t) => { setTime(t); setConflict(''); setFormError(''); setErrors((x) => ({ ...x, time: '' })); }} />
              ) : <p className="text-sm text-ink-muted">Choose a doctor and a date to see available slots.</p>}
              {errors.time && <p className="mt-2 text-xs text-red-500">{errors.time}</p>}
            </Section>
          </>
        )}

        <Section n={walkIn ? 3 : 5} title="Details">
          <div className="space-y-4">
            {!walkIn && (
              <div><label htmlFor="type" className="mb-1.5 block text-sm font-medium">Appointment type</label>
                <Select id="type" className="w-full" value={type} onChange={(e) => setType(e.target.value as 'scheduled' | 'follow_up')}><option value="scheduled">Scheduled</option><option value="follow_up">Follow-up</option></Select></div>
            )}
            <div><label htmlFor="reason" className="mb-1.5 block text-sm font-medium">Reason for visit</label><Input id="reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />{errors.reason && <p className="mt-1 text-xs text-red-500">{errors.reason}</p>}</div>
            <div><label htmlFor="notes" className="mb-1.5 block text-sm font-medium">Notes (administrative)</label><Textarea id="notes" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />{errors.notes && <p className="mt-1 text-xs text-red-500">{errors.notes}</p>}</div>
          </div>
        </Section>

        {formError && <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{formError}</div>}

        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-5">
          <Button variant="secondary" onClick={onCancel}>Cancel</Button>
          {walkIn ? (
            <Button onClick={() => submit(true)}>Create walk-in &amp; issue token</Button>
          ) : (
            <>
              <Button variant="secondary" disabled={date !== todayStr()} title={date !== todayStr() ? 'Check-in is only possible on the day of the visit' : undefined} onClick={() => submit(true)}>Book &amp; check in</Button>
              <Button onClick={() => submit(false)}>Book appointment</Button>
            </>
          )}
        </div>
    </div>
  );
}
