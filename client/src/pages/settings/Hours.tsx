import { useMemo, useState } from 'react';
import { CalendarOff, Info, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useCan } from '@/hooks/useCan';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { BulkRescheduleModal } from '@/features/appointments/components/AppointmentDialogs';
import type { Appointment } from '@/features/appointments/types';
import { fmtDate, todayStr } from '@/features/appointments/utils';
import type { Session } from '@/features/doctors/mock';
import { ConflictModal, type ConflictChoice } from '@/features/doctors/components/ConflictModal';
import { WeeklyEditor } from '@/features/doctors/components/WeeklyEditor';
import { expandDates } from '@/features/doctors/schedule';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import type { Holiday } from '@/features/settings/clinicHours';
import { SaveBar, SettingsShell, useActor } from '@/features/settings/components/SettingsShell';
import { hoursConflicts, useSettingsStore } from '@/features/settings/settings.store';
import { validateHours } from '@/features/settings/validation';

const copyWeek = (w: Record<number, Session[]>) => Object.fromEntries(Object.entries(w).map(([d, s]) => [d, s.map((x) => ({ ...x }))])) as Record<number, Session[]>;
const lbl = 'mb-1.5 block text-sm font-medium';

function HolidayForm({ holiday, onClose, onSubmit }: { holiday?: Holiday; onClose: () => void; onSubmit: (add: Holiday[], replaceId?: string) => void }) {
  const [kind, setKind] = useState<Holiday['kind']>(holiday?.kind ?? 'holiday');
  const [from, setFrom] = useState(holiday?.date ?? todayStr());
  const [to, setTo] = useState(holiday?.date ?? todayStr());
  const [name, setName] = useState(holiday?.name ?? '');
  const [error, setError] = useState('');
  const go = () => {
    if (name.trim().length < 2 || name.length > 80) return setError('Name must be 2-80 characters.');
    if (!from || !to || from > to) return setError('Choose a first and last date, in order.');
    if (from < todayStr() && !holiday) return setError('A new closure cannot start in the past.');
    const dates = holiday ? [from] : expandDates(from, to);
    if (dates.length > 60) return setError('One entry can cover at most 60 days.');
    onSubmit(dates.map((date, i) => ({ id: holiday && i === 0 ? holiday.id : `hol-${date}-${Math.random().toString(36).slice(2, 6)}`, date, name: name.trim(), kind })), holiday?.id); onClose();
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type">
        {([['holiday', 'Public holiday', 'The clinic is closed for the day'], ['closure', 'Closure', 'Maintenance, renovation, an event']] as const).map(([k, t, h]) => (
          <label key={k} className="flex cursor-pointer items-start gap-2 rounded-lg border border-border p-3 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft"><input type="radio" name="hol-kind" className="mt-1 accent-[var(--accent)]" checked={kind === k} onChange={() => setKind(k)} /><span><span className="block font-medium">{t}</span><span className="text-xs text-ink-muted">{h}</span></span></label>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label htmlFor="h-from" className={lbl}>{holiday ? 'Date' : 'From'}</label><Input id="h-from" type="date" value={from} min={holiday ? undefined : todayStr()} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); setError(''); }} /></div>
        {!holiday && <div><label htmlFor="h-to" className={lbl}>To</label><Input id="h-to" type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); setError(''); }} /></div>}
      </div>
      <div><label htmlFor="h-name" className={lbl}>Name</label><Input id="h-name" maxLength={80} placeholder="e.g. Eid holiday" value={name} aria-invalid={!!error} onChange={(e) => { setName(e.target.value); setError(''); }} /></div>
      <p className="text-xs text-ink-muted">Every doctor is unavailable on these dates, except a doctor who has a custom-hours entry for that day. Nothing takes effect until you save the page.</p>
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <div className="flex justify-end gap-2 border-t border-border pt-4"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={go}>{holiday ? 'Update' : 'Add'}</Button></div>
    </div>
  );
}

export function Component() {
  const actor = useActor();
  const mayEdit = useCan('settings:clinic');
  const saved = useSettingsStore((s) => s.hours);
  const save = useSettingsStore((s) => s.saveHours);
  const { notice, show } = useNotice(7000);
  const [weekly, setWeekly] = useState(() => copyWeek(saved.weekly));
  const [holidays, setHolidays] = useState<Holiday[]>(() => saved.holidays.map((h) => ({ ...h })));
  const [showPast, setShowPast] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Holiday | null>(null);
  const [removing, setRemoving] = useState<Holiday | null>(null);
  const [pending, setPending] = useState<{ conflicts: Appointment[] } | null>(null);
  const [bulk, setBulk] = useState<Appointment[] | null>(null);

  const dirty = JSON.stringify({ weekly, holidays }) !== JSON.stringify({ weekly: saved.weekly, holidays: saved.holidays });
  const today = todayStr();
  const rows = useMemo(() => [...holidays].filter((h) => (showPast ? h.date < today : h.date >= today)).sort((a, b) => a.date.localeCompare(b.date)), [holidays, showPast, today]);
  const discard = () => { setWeekly(copyWeek(saved.weekly)); setHolidays(saved.holidays.map((h) => ({ ...h }))); };

  const apply = (conflicts: Appointment[], choice: ConflictChoice) => {
    const r = save({ weekly, holidays }, actor);
    if (!r.ok) return show('error', r.error);
    if (conflicts.length === 0) return show('success', 'Clinic hours saved. Every doctor\'s bookable slots follow them from now on.');
    if (choice.kind === 'reschedule') { setBulk(conflicts); return show('success', `Saved. Now choose new slots for ${conflicts.length} patient${conflicts.length === 1 ? '' : 's'}.`); }
    if (choice.kind === 'cancel') { let n = 0; conflicts.forEach((a) => { if (useAppointmentsStore.getState().cancel(a.id, choice.reason, choice.note).ok) n++; }); return show('success', `Saved. ${n} appointment${n === 1 ? '' : 's'} cancelled and their slots released.`); }
    show('success', `Saved. ${conflicts.length} appointment${conflicts.length === 1 ? ' was' : 's were'} kept outside the new hours.`);
  };
  const submit = () => {
    const found = validateHours(weekly, holidays);
    if (Object.keys(found).length) return show('error', Object.values(found)[0]);
    // never applied silently over booked patients: list them and make the user choose first
    const conflicts = hoursConflicts({ weekly, holidays });
    if (conflicts.length) return setPending({ conflicts });
    apply([], { kind: 'keep' });
  };

  const cols: Column<Holiday>[] = [
    { key: 'date', header: 'Date', sortable: true, sortValue: (h) => h.date, className: 'whitespace-nowrap font-medium', cell: (h) => fmtDate(h.date) },
    { key: 'name', header: 'Name', cell: (h) => h.name },
    { key: 'kind', header: 'Type', cell: (h) => (h.kind === 'holiday' ? <Badge tone="info">Public holiday</Badge> : <Badge tone="warn">Closure</Badge>) },
    { key: 'state', header: '', hideBelow: 'md', cell: (h) => (saved.holidays.some((x) => x.id === h.id && x.date === h.date && x.name === h.name && x.kind === h.kind) ? null : <Badge tone="accent">Unsaved</Badge>) },
  ];
  const actions: RowAction<Holiday>[] = mayEdit ? [
    { key: 'edit', label: 'Edit', icon: Pencil, inline: true, onClick: setEditing },
    { key: 'del', label: 'Remove', icon: Trash2, tone: 'danger', inline: true, onClick: setRemoving },
  ] : [];

  return (
    <SettingsShell title="Working hours" description="When the clinic is open, and the days it is closed. Doctors can only be booked inside these hours." section="hours">
      <Notice notice={notice} />
      <p className="flex items-start gap-2 rounded-lg border border-border bg-accent-soft px-4 py-3 text-sm"><Info className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />A doctor&apos;s slots are their own hours trimmed to these. If a change would leave booked patients outside the new hours, you will be shown every one of them and asked what to do before anything is saved.</p>
      {!mayEdit && <p className="rounded-lg border border-border bg-canvas px-4 py-2.5 text-sm text-ink-muted">You can view the clinic hours but not change them.</p>}

      <Card className="p-5"><h2 className="mb-3 font-semibold">Weekly hours</h2><WeeklyEditor weekly={weekly} onChange={setWeekly} slot={15} buffer={0} readOnly={!mayEdit} showSlots={false} /></Card>

      <DataTable<Holiday> label="Holidays and closures" title={showPast ? 'Past holidays and closures' : 'Upcoming holidays and closures'} data={rows} rowKey={(h) => h.id} columns={cols} actions={actions} paginate pageSizes={[10, 25]}
        toolbar={<><Button size="sm" variant="ghost" onClick={() => setShowPast((v) => !v)}>{showPast ? 'Show upcoming' : 'Show past'}</Button>{mayEdit && <Button size="sm" onClick={() => setAdding(true)}><Plus className="size-4" />Add holiday or closure</Button>}</>}
        empty={<EmptyState icon={CalendarOff} title={showPast ? 'No past holidays' : 'No upcoming holidays or closures'} hint="Add the days the clinic is closed so nobody can book them." action={mayEdit && !showPast ? <Button onClick={() => setAdding(true)}><Plus className="size-4" />Add holiday or closure</Button> : undefined} />} />
      <p className="text-xs text-ink-muted">Today is {fmtDate(today)}. Holidays and hours take effect when you save.</p>

      {mayEdit && <SaveBar dirty={dirty} onSave={submit} onDiscard={discard} />}

      <Modal open={adding} onClose={() => setAdding(false)} title="Add holiday or closure">{adding && <HolidayForm onClose={() => setAdding(false)} onSubmit={(add) => setHolidays((h) => [...h.filter((x) => !add.some((a) => a.date === x.date)), ...add])} />}</Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit holiday or closure">{editing && <HolidayForm holiday={editing} onClose={() => setEditing(null)} onSubmit={(add, id) => setHolidays((h) => [...h.filter((x) => x.id !== id && !add.some((a) => a.date === x.date)), ...add])} />}</Modal>
      <Modal open={!!removing} onClose={() => setRemoving(null)} title="Remove this entry?" description={removing ? `${removing.name}, ${fmtDate(removing.date)}` : undefined}>
        <p className="text-sm text-ink-muted">The day goes back to the usual weekly hours once you save.</p>
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setRemoving(null)}>Keep it</Button><Button variant="danger" onClick={() => { if (removing) setHolidays((h) => h.filter((x) => x.id !== removing.id)); setRemoving(null); }}>Remove</Button></div>
      </Modal>
      <ConflictModal open={!!pending} doctorName="your doctors" change="the new clinic hours and holidays" conflicts={pending?.conflicts ?? []} onClose={() => setPending(null)} onApply={(choice) => { if (pending) { const c = pending.conflicts; setPending(null); apply(c, choice); } }} />
      <BulkRescheduleModal open={!!bulk} affected={bulk ?? []} onClose={() => setBulk(null)} onDone={(n) => show('success', `${n} appointment${n === 1 ? '' : 's'} rescheduled.`)} />
    </SettingsShell>
  );
}
