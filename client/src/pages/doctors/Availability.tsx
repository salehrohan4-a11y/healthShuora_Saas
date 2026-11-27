import { useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarOff, Lock, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useCan } from '@/hooks/useCan';
import { useAuthStore } from '@/stores/auth.store';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import type { Appointment } from '@/features/appointments/types';
import { BulkRescheduleModal } from '@/features/appointments/components/AppointmentDialogs';
import { fmtDate, fmtTime, todayStr } from '@/features/appointments/utils';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { canManage, useDoctorsStore, type SchedulePatch } from '@/features/doctors/doctors.store';
import type { BookableDoctor, DoctorException, Session } from '@/features/doctors/mock';
import { conflictsFor, mergeExceptions } from '@/features/doctors/schedule';
import { ConflictModal, type ConflictChoice } from '@/features/doctors/components/ConflictModal';
import { ExceptionModal } from '@/features/doctors/components/ExceptionModal';
import { SchedulePreview } from '@/features/doctors/components/SchedulePreview';
import { WeeklyEditor } from '@/features/doctors/components/WeeklyEditor';

const copyWeek = (w: Record<number, Session[]>) => Object.fromEntries(Object.entries(w).map(([d, s]) => [d, s.map((x) => ({ ...x }))])) as Record<number, Session[]>;
const toInt = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : null);

function Editor({ doctor }: { doctor: BookableDoctor }) {
  const flash = (useLocation().state as { flash?: string } | null)?.flash;
  const user = useAuthStore((s) => s.user);
  const actor = { id: user?.id ?? '', role: user?.role ?? '' };
  const mayEdit = useCan('doctor:availability') && canManage(doctor, actor);
  const apply = useDoctorsStore((s) => s.applySchedule);
  const appointments = useAppointmentsStore((s) => s.appointments);
  const { notice, show } = useNotice(7000);

  const [weekly, setWeekly] = useState(() => copyWeek(doctor.weekly));
  const [slot, setSlot] = useState(String(doctor.slotDurationMinutes));
  const [buffer, setBuffer] = useState(String(doctor.bufferMinutes));
  const [max, setMax] = useState(doctor.maxPatientsPerDay != null ? String(doctor.maxPatientsPerDay) : '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<{ patch: SchedulePatch; conflicts: Appointment[]; change: string } | null>(null);
  const [bulk, setBulk] = useState<Appointment[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<DoctorException[] | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const saved = JSON.stringify({ w: doctor.weekly, s: String(doctor.slotDurationMinutes), b: String(doctor.bufferMinutes), m: doctor.maxPatientsPerDay != null ? String(doctor.maxPatientsPerDay) : '' });
  const dirty = JSON.stringify({ w: weekly, s: slot, b: buffer, m: max }) !== saved;
  const slotN = toInt(slot) ?? doctor.slotDurationMinutes, bufN = toInt(buffer) ?? doctor.bufferMinutes;
  const candidate: BookableDoctor = { ...doctor, weekly, slotDurationMinutes: slotN, bufferMinutes: bufN, maxPatientsPerDay: max.trim() === '' ? null : toInt(max) };
  const hasHours = Object.values(doctor.weekly).some((s) => s.length > 0);

  const reset = () => { setWeekly(copyWeek(doctor.weekly)); setSlot(String(doctor.slotDurationMinutes)); setBuffer(String(doctor.bufferMinutes)); setMax(doctor.maxPatientsPerDay != null ? String(doctor.maxPatientsPerDay) : ''); setErrors({}); };

  /** Every change goes through here: booked patients are checked first, and the user must choose before anything is applied. */
  const commit = (patch: SchedulePatch, change: string) => {
    const merged: BookableDoctor = { ...doctor, ...patch, maxPatientsPerDay: patch.maxPatientsPerDay !== undefined ? patch.maxPatientsPerDay : doctor.maxPatientsPerDay } as BookableDoctor;
    const conflicts = conflictsFor(merged, appointments, todayStr());
    if (conflicts.length) return setPending({ patch, conflicts, change });
    run(patch, change, [], { kind: 'keep' });
  };
  const run = (patch: SchedulePatch, change: string, conflicts: Appointment[], choice: ConflictChoice) => {
    const r = apply(doctor.id, patch, actor);
    if (!r.ok) { setErrors(r.fields ?? {}); return show('error', r.error); }
    setErrors({});
    if (conflicts.length === 0) return show('success', `Saved: ${change}.`);
    if (choice.kind === 'reschedule') { setBulk(conflicts); return show('success', `Saved: ${change}. Now choose new slots for ${conflicts.length} patient${conflicts.length === 1 ? '' : 's'}.`); }
    if (choice.kind === 'cancel') {
      let n = 0; conflicts.forEach((a) => { if (useAppointmentsStore.getState().cancel(a.id, choice.reason, choice.note).ok) n++; });
      return show('success', `Saved: ${change}. ${n} appointment${n === 1 ? '' : 's'} cancelled and their slots released.`);
    }
    show('success', `Saved: ${change}. ${conflicts.length} appointment${conflicts.length === 1 ? ' was' : 's were'} kept outside the new hours and stay flagged on the appointments list.`);
  };

  const saveWeekly = () => {
    const e: Record<string, string> = {};
    if (toInt(slot) === null || slotN < 5 || slotN > 120) e.slotDurationMinutes = 'Slot length must be 5-120 minutes.';
    if (toInt(buffer) === null || bufN > 30) e.bufferMinutes = 'Buffer must be 0-30 minutes.';
    if (max.trim() !== '' && (toInt(max) === null || (toInt(max) as number) < 1 || (toInt(max) as number) > 200)) e.maxPatientsPerDay = 'Daily cap must be 1-200, or empty.';
    setErrors(e);
    if (Object.keys(e).length) return;
    commit({ weekly, slotDurationMinutes: slotN, bufferMinutes: bufN, maxPatientsPerDay: max.trim() === '' ? null : (toInt(max) as number) }, 'weekly hours and slot settings');
  };

  const today = todayStr();
  const exRows = useMemo(() => doctor.exceptions.filter((x) => (showPast ? x.date < today : x.date >= today)), [doctor.exceptions, showPast, today]);
  const exCols: Column<DoctorException>[] = [
    { key: 'date', header: 'Date', sortable: true, sortValue: (x) => x.date, className: 'whitespace-nowrap font-medium', cell: (x) => fmtDate(x.date) },
    { key: 'type', header: 'Type', cell: (x) => (x.type === 'unavailable' ? <Badge tone="danger">Leave</Badge> : <Badge tone="warn">Custom hours</Badge>) },
    { key: 'hours', header: 'Hours', cell: (x) => (x.sessions?.length ? x.sessions.map((s) => `${fmtTime(s.start)}–${fmtTime(s.end)}`).join(', ') : <span className="text-ink-muted">Not working</span>) },
    { key: 'reason', header: 'Reason', hideBelow: 'md', cell: (x) => x.reason ?? <span className="text-ink-muted">—</span> },
  ];
  const exActions: RowAction<DoctorException>[] = mayEdit ? [{ key: 'del', label: 'Remove', icon: Trash2, tone: 'danger', inline: true, onClick: (x) => setRemoving([x]) }] : [];

  const lbl = 'mb-1.5 block text-sm font-medium';
  const er = (m?: string) => (m ? <p className="mt-1 text-xs text-red-500">{m}</p> : null);

  return (
    <>
      <Link to={`/doctors/${doctor.id}`} className="mb-3 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" />{doctor.name}</Link>
      <PageHeader title="Availability" description={`${doctor.name} · ${doctor.specialty}`}
        actions={mayEdit && <><Button variant="secondary" disabled={!dirty} onClick={reset}><RotateCcw className="size-4" />Discard changes</Button><Button disabled={!dirty} onClick={saveWeekly}><Save className="size-4" />Save changes</Button></>} />
      <Notice notice={notice ?? (flash ? { type: 'success', text: flash } : null)} />

      {!mayEdit && <p className="mb-4 flex items-center gap-2 rounded-lg border border-border bg-canvas px-4 py-2.5 text-sm text-ink-muted"><Lock className="size-4" aria-hidden />You can view this schedule but not change it. Availability is changed by the owner or by the doctor themselves.</p>}
      {!doctor.isActive && <p className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm">{doctor.name} is inactive. Hours are saved, but they cannot be booked until they are reactivated.</p>}
      {doctor.isActive && !hasHours && <p className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm">No weekly hours yet, so there are no slots to book. Tick the days they work, set the hours, and save.</p>}
      {dirty && mayEdit && <p role="status" className="mb-4 text-sm text-amber-700 dark:text-amber-400">You have unsaved changes. The preview below shows how they would look.</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-5"><h2 className="mb-3 font-semibold">Weekly hours</h2><WeeklyEditor weekly={weekly} onChange={setWeekly} slot={slotN} buffer={bufN} readOnly={!mayEdit} />{Object.keys(errors).filter((k) => k.startsWith('weekly')).map((k) => <p key={k} className="mt-2 text-xs text-red-500">{errors[k]}</p>)}</Card>
        <Card className="h-fit p-5 lg:sticky lg:top-0">
          <h2 className="mb-3 font-semibold">Slot settings</h2>
          <div className="space-y-4">
            <div><label htmlFor="av-slot" className={lbl}>Slot length (minutes)</label><Input id="av-slot" inputMode="numeric" disabled={!mayEdit} value={slot} aria-invalid={!!errors.slotDurationMinutes} onChange={(e) => setSlot(e.target.value)} />{er(errors.slotDurationMinutes)}</div>
            <div><label htmlFor="av-buf" className={lbl}>Buffer between slots (minutes)</label><Input id="av-buf" inputMode="numeric" disabled={!mayEdit} value={buffer} aria-invalid={!!errors.bufferMinutes} onChange={(e) => setBuffer(e.target.value)} />{er(errors.bufferMinutes)}</div>
            <div><label htmlFor="av-max" className={lbl}>Max patients per day</label><Input id="av-max" inputMode="numeric" disabled={!mayEdit} placeholder="No cap" value={max} aria-invalid={!!errors.maxPatientsPerDay} onChange={(e) => setMax(e.target.value)} />{er(errors.maxPatientsPerDay)}</div>
            <p className="text-xs text-ink-muted">Slots are worked out from these hours whenever someone books, never stored. Changing them applies to future bookings only.</p>
          </div>
        </Card>
      </div>

      <div className="mt-4">
        <DataTable<DoctorException> label="Leave and custom hours" title={showPast ? 'Past leave and custom hours' : 'Upcoming leave and custom hours'} data={exRows} rowKey={(x) => x.date} columns={exCols} actions={exActions} paginate pageSizes={[10, 25]}
          selectable={mayEdit} selected={selected} onSelectedChange={setSelected}
          bulkActions={(keys) => <Button size="sm" variant="danger" onClick={() => setRemoving(doctor.exceptions.filter((x) => keys.includes(x.date)))}><Trash2 className="size-4" />Remove selected</Button>}
          toolbar={<><Button size="sm" variant="ghost" onClick={() => { setShowPast((v) => !v); setSelected(new Set()); }}>{showPast ? 'Show upcoming' : 'Show past'}</Button>{mayEdit && <Button size="sm" onClick={() => setAdding(true)}><Plus className="size-4" />Add leave or custom hours</Button>}</>}
          empty={<EmptyState icon={CalendarOff} title={showPast ? 'No past entries' : 'No upcoming leave or custom hours'} hint="Add leave when the doctor is away, or custom hours for a day that differs from the usual week." action={mayEdit && !showPast ? <Button onClick={() => setAdding(true)}><Plus className="size-4" />Add leave or custom hours</Button> : undefined} />} />
      </div>

      <Card className="mt-4 p-5"><h2 className="mb-3 font-semibold">Next four weeks</h2><SchedulePreview doctor={candidate} appointments={appointments} /></Card>

      <ExceptionModal open={adding} doctor={doctor} onClose={() => setAdding(false)} onSubmit={(add, label) => { setAdding(false); commit({ exceptions: mergeExceptions(doctor.exceptions, add) }, label); }} />
      <ConflictModal open={!!pending} doctorName={doctor.name} change={pending?.change ?? ''} conflicts={pending?.conflicts ?? []} onClose={() => setPending(null)}
        onApply={(choice) => { if (pending) { const p = pending; setPending(null); run(p.patch, p.change, p.conflicts, choice); } }} />
      <BulkRescheduleModal open={!!bulk} affected={bulk ?? []} onClose={() => setBulk(null)} onDone={(n) => show('success', `${n} appointment${n === 1 ? '' : 's'} rescheduled.`)} />
      <Modal open={!!removing} onClose={() => setRemoving(null)} title={`Remove ${removing?.length === 1 ? 'this entry' : `${removing?.length} entries`}?`} description="The doctor goes back to their usual weekly hours on these dates.">
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setRemoving(null)}>Keep</Button>
          <Button variant="danger" onClick={() => { const dates = new Set((removing ?? []).map((x) => x.date)); setRemoving(null); setSelected(new Set()); commit({ exceptions: doctor.exceptions.filter((x) => !dates.has(x.date)) }, `removed ${dates.size} leave or custom-hours entr${dates.size === 1 ? 'y' : 'ies'}`); }}>Remove</Button></div>
      </Modal>
    </>
  );
}

export function Component() {
  const { id } = useParams();
  const doctor = useDoctorsStore((s) => s.doctors.find((d) => d.id === id));
  if (!doctor) return <Card className="mx-auto max-w-md p-10 text-center"><div className="font-medium">Doctor not found</div><Link to="/doctors"><Button className="mt-4">Back to doctors</Button></Link></Card>;
  return <Editor key={doctor.id} doctor={doctor} />;
}
