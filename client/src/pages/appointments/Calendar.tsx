import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight, List as ListIcon } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { Drawer } from '@/components/ui/Drawer';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useNow } from '@/hooks/useNow';
import { useCan } from '@/hooks/useCan';
import { useAuthStore } from '@/stores/auth.store';
import { cn } from '@/lib/cn';
import { bookableDoctors, departments, getDoctor, type BookableDoctor } from '@/features/doctors/mock';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { actionsFor } from '@/features/appointments/actions';
import { sessionsFor } from '@/features/appointments/availability';
import { GRID_HEIGHT, PX_PER_MIN, START_HOUR, END_HOUR, layoutDay } from '@/features/appointments/calendar';
import { useAppointmentFlows } from '@/features/appointments/useAppointmentFlows';
import { AppointmentStatusBadge } from '@/features/appointments/components/AppointmentStatusBadge';
import type { Appointment, AppointmentStatus } from '@/features/appointments/types';
import { dateKey, fmtDate, fmtTime, fromMinutes, minutesOfDay, statusBlock, statusLabel, timeLabel, toMinutes, todayStr } from '@/features/appointments/utils';

type View = 'day' | 'week' | 'month';
interface Move { appt: Appointment; date: string; time: string }

const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);
const hourLines = 'repeating-linear-gradient(to bottom, var(--border) 0, var(--border) 1px, transparent 1px, transparent 60px)';
const legend: AppointmentStatus[] = ['scheduled', 'confirmed', 'checked_in', 'in_consultation', 'completed'];

export function Component() {
  const navigate = useNavigate();
  const granted = useAuthStore((s) => s.user?.permissions ?? []);
  const canCreate = useCan('appointment:create');
  const canMove = useCan('appointment:update');
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const now = useNow(60_000);
  const appointments = useAppointmentsStore((s) => s.appointments);
  const patients = usePatientsStore((s) => s.patients);
  const { notice, show } = useNotice(5000);
  const { act, dialogs } = useAppointmentFlows(show);

  const [view, setView] = useState<View>('day');
  const [cursor, setCursor] = useState(() => new Date());
  const [doctorId, setDoctorId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [move, setMove] = useState<Move | null>(null);

  const patientName = (id: string) => patients.find((p) => p.id === id)?.name ?? 'Patient';
  const doctors = useMemo(() => bookableDoctors.filter((d) => d.isActive && (!doctorId || d.id === doctorId) && (!departmentId || d.departmentId === departmentId)), [doctorId, departmentId]);
  const doctorIds = useMemo(() => new Set(doctors.map((d) => d.id)), [doctors]);

  const range = useMemo<[Date, Date]>(() => {
    if (view === 'day') return [cursor, cursor];
    if (view === 'week') return [startOfWeek(cursor, { weekStartsOn: 1 }), endOfWeek(cursor, { weekStartsOn: 1 })];
    return [startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 }), endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 })];
  }, [view, cursor]);

  // cancelled / no-show appointments release their slot, so they are not drawn
  const visible = useMemo(() => appointments.filter((a) =>
    doctorIds.has(a.doctorId) && a.status !== 'cancelled' && a.status !== 'no_show' && a.localDate >= dateKey(range[0]) && a.localDate <= dateKey(range[1])), [appointments, doctorIds, range]);

  const days = useMemo(() => {
    const out: Date[] = []; for (let d = range[0]; d <= range[1]; d = addDays(d, 1)) out.push(d); return out;
  }, [range]);

  const step = (dir: 1 | -1) => setCursor((c) => (view === 'day' ? addDays(c, dir) : view === 'week' ? addWeeks(c, dir) : addMonths(c, dir)));
  const title = view === 'day' ? fmtDate(dateKey(cursor)) : view === 'week' ? `${format(range[0], 'd MMM')} – ${format(range[1], 'd MMM yyyy')}` : format(cursor, 'MMMM yyyy');
  const open = visible.find((a) => a.id === openId) ?? null;

  const newBookingUrl = (date: string, time: string, d?: BookableDoctor) =>
    `/appointments/new?date=${date}&time=${time}${d ? `&doctorId=${d.id}` : ''}`;

  const yToTime = (e: { clientY: number; currentTarget: HTMLElement }, step: number) => {
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const mins = START_HOUR * 60 + Math.floor(y / PX_PER_MIN / step) * step;
    return fromMinutes(Math.max(START_HOUR * 60, Math.min(mins, END_HOUR * 60 - step)));
  };

  const confirmMove = () => {
    if (!move) return;
    const r = useAppointmentsStore.getState().reschedule(move.appt.id, move.date, move.time, 'Moved on calendar');
    if (r.ok) show('success', `${r.data.code} moved to ${fmtDate(move.date)} at ${fmtTime(move.time)}`);
    else show('error', `Not moved. ${r.error}`); // nothing was committed, so the block stays where it was
    setMove(null);
  };

  const column = (date: string, doctor?: BookableDoctor) => {
    const items = visible.filter((a) => a.localDate === date && (!doctor || a.doctorId === doctor.id));
    const placed = layoutDay(items);
    const sessions = doctor ? sessionsFor(doctor, date) : [];
    const stepMin = doctor?.slotDurationMinutes ?? 15;
    const isToday = date === todayStr();
    const nowTop = (minutesOfDay(now) - START_HOUR * 60) * PX_PER_MIN;
    return (
      <div key={`${date}-${doctor?.id ?? 'all'}`} className={cn('relative border-l border-border', doctor ? 'bg-canvas' : 'bg-surface')} style={{ height: GRID_HEIGHT, backgroundImage: hourLines }}
        onClick={(e) => {
          if (!canCreate) return;
          if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.shade) navigate(newBookingUrl(date, yToTime(e, stepMin), doctor));
        }}
        onDragOver={(e) => { if (canMove) e.preventDefault(); }}
        onDrop={(e) => {
          e.preventDefault();
          const appt = appointments.find((a) => a.id === e.dataTransfer.getData('text/plain'));
          if (!appt) return;
          if (doctor && doctor.id !== appt.doctorId) return show('error', "Drag within the same doctor's column.");
          const d = getDoctor(appt.doctorId);
          setMove({ appt, date, time: yToTime(e, d?.slotDurationMinutes ?? 15) });
        }}>
        {sessions.map((s) => (
          <div key={s.start} data-shade="1" className="absolute inset-x-0 bg-surface" style={{ top: (toMinutes(s.start) - START_HOUR * 60) * PX_PER_MIN, height: (toMinutes(s.end) - toMinutes(s.start)) * PX_PER_MIN, backgroundImage: hourLines, backgroundPositionY: -((toMinutes(s.start) - START_HOUR * 60) % 60) }} />
        ))}
        {placed.map(({ a, start, end, lane, lanes }) => {
          const draggable = isDesktop && canMove && (a.status === 'scheduled' || a.status === 'confirmed');
          return (
            <button key={a.id} type="button" draggable={draggable} onClick={(e) => { e.stopPropagation(); setOpenId(a.id); }}
              onDragStart={(e) => { e.dataTransfer.setData('text/plain', a.id); e.dataTransfer.effectAllowed = 'move'; }}
              className={cn('absolute overflow-hidden rounded-md border-l-4 px-1.5 py-1 text-left text-[11px] leading-tight shadow-sm transition hover:z-10 hover:shadow-card', statusBlock[a.status], draggable && 'cursor-grab')}
              style={{ top: (start - START_HOUR * 60) * PX_PER_MIN, height: Math.max(24, (end - start) * PX_PER_MIN - 1), left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
              title={`${patientName(a.patientId)} · ${timeLabel(a)} · ${statusLabel[a.status]}`}>
              <div className="truncate font-semibold">{patientName(a.patientId)}</div>
              <div className="truncate opacity-80">{fmtTime(a.time as string)}{!doctor && ` · ${getDoctor(a.doctorId)?.code}`}</div>
            </button>
          );
        })}
        {isToday && nowTop >= 0 && nowTop <= GRID_HEIGHT && (
          <div className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-red-500" style={{ top: nowTop }}><span className="absolute -left-1 -top-1 size-2.5 rounded-full bg-red-500" /></div>
        )}
      </div>
    );
  };

  const cols = view === 'day' ? doctors.length : 7;
  const walkIns = (date: string, dId?: string) => visible.filter((a) => a.localDate === date && !a.time && (!dId || a.doctorId === dId)).length;
  const headers: { key: string; label: string; sub: string; today?: boolean }[] = view === 'day'
    ? doctors.map((d) => ({ key: d.id, label: d.name, sub: `${d.room} · ${walkIns(dateKey(cursor), d.id)} walk-in` }))
    : days.map((d) => ({ key: dateKey(d), label: format(d, 'EEE d MMM'), sub: `${walkIns(dateKey(d))} walk-in`, today: dateKey(d) === todayStr() }));

  return (
    <>
      <PageHeader title="Calendar" description="See the schedule across day, week and month. Click an empty slot to book; drag a block to reschedule."
        actions={<Link to="/appointments"><Button variant="secondary"><ListIcon className="size-4" />List view</Button></Link>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-border bg-surface p-0.5" role="tablist" aria-label="Calendar view">
          {(['day', 'week', 'month'] as View[]).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
              className={cn('rounded-md px-3 py-1.5 text-sm font-medium capitalize', view === v ? 'bg-primary text-primary-fg' : 'text-ink-muted hover:text-ink')}>{v}</button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="sm" aria-label="Previous" onClick={() => step(-1)}><ChevronLeft className="size-4" /></Button>
          <Button variant="secondary" size="sm" onClick={() => setCursor(new Date())}>Today</Button>
          <Button variant="secondary" size="sm" aria-label="Next" onClick={() => step(1)}><ChevronRight className="size-4" /></Button>
        </div>
        <h2 className="px-1 text-base font-semibold">{title}</h2>
        <div className="ml-auto flex flex-wrap gap-2">
          <Select value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setDoctorId(''); }} aria-label="Department"><option value="">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
          <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label="Doctor"><option value="">All doctors</option>{bookableDoctors.filter((d) => !departmentId || d.departmentId === departmentId).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
        </div>
      </div>

      <Notice notice={notice} />

      <div className="mb-3 flex flex-wrap gap-3 text-xs text-ink-muted">
        {legend.map((s) => <span key={s} className="inline-flex items-center gap-1.5"><span className={cn('size-3 rounded-sm border-l-4', statusBlock[s])} />{statusLabel[s]}</span>)}
      </div>

      <Card className="relative overflow-hidden">
        {view === 'month' ? (
          <div className="overflow-x-auto">
            <div className="grid min-w-[640px] grid-cols-7 border-b border-border bg-canvas text-xs font-medium text-ink-muted">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
            </div>
            <div className="grid min-w-[640px] grid-cols-7">
              {days.map((d) => {
                const key = dateKey(d); const list = visible.filter((a) => a.localDate === key).sort((x, y) => (x.time ?? '').localeCompare(y.time ?? ''));
                return (
                  <button key={key} type="button" onClick={() => { setCursor(d); setView('day'); }}
                    className={cn('min-h-28 border-b border-l border-border p-2 text-left align-top hover:bg-accent-soft', d.getMonth() !== cursor.getMonth() && 'bg-canvas text-ink-muted')}>
                    <div className={cn('mb-1 inline-grid size-6 place-items-center rounded-full text-xs', key === todayStr() && 'bg-primary font-semibold text-primary-fg')}>{d.getDate()}</div>
                    <div className="space-y-1">
                      {list.slice(0, 3).map((a) => <div key={a.id} className={cn('truncate rounded border-l-2 px-1 text-[11px]', statusBlock[a.status])}>{a.time ? fmtTime(a.time) : 'Walk-in'} {patientName(a.patientId)}</div>)}
                      {list.length > 3 && <div className="text-[11px] text-ink-muted">+{list.length - 3} more</div>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="max-h-[68vh] overflow-auto">
            <div className="grid" style={{ gridTemplateColumns: `56px repeat(${cols}, minmax(${view === 'day' ? 170 : 130}px, 1fr))`, minWidth: 56 + cols * (view === 'day' ? 170 : 130) }}>
              <div className="sticky left-0 top-0 z-30 border-b border-border bg-surface" />
              {headers.map((h) => (
                <div key={h.key} className={cn('sticky top-0 z-20 border-b border-l border-border bg-surface px-2 py-2 text-sm', h.today && 'text-accent-ink')}>
                  <div className="truncate font-semibold">{h.label}</div><div className="truncate text-[11px] font-normal text-ink-muted">{h.sub}</div>
                </div>
              ))}
              <div className="sticky left-0 z-10 bg-surface" style={{ height: GRID_HEIGHT }}>
                {HOURS.map((h) => <div key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-ink-muted" style={{ top: (h - START_HOUR) * 60 * PX_PER_MIN }}>{h > START_HOUR && fmtTime(`${h}:00`)}</div>)}
              </div>
              {view === 'day'
                ? doctors.map((d) => column(dateKey(cursor), d))
                : days.map((d) => column(dateKey(d), doctorId ? doctors[0] : undefined))}
            </div>
          </div>
        )}
        {visible.length === 0 && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center pt-14"><span className="rounded-lg bg-surface/90 px-4 py-2 text-sm text-ink-muted shadow-card">No appointments</span></div>
        )}
      </Card>

      <Drawer open={!!open} onClose={() => setOpenId(null)} title="Appointment">
        {open && (
          <div className="space-y-5">
            <div className="flex items-start justify-between">
              <div><div className="text-lg font-semibold">{patientName(open.patientId)}</div><div className="text-sm text-ink-muted">{open.code} · {getDoctor(open.doctorId)?.name}</div></div>
              <AppointmentStatusBadge status={open.status} />
            </div>
            <div className="rounded-lg border border-border p-4 text-sm">
              <div className="font-medium">{fmtDate(open.localDate)}{open.time && ` · ${fmtTime(open.time)}`}</div>
              {open.reason && <div className="mt-1 text-ink-muted">{open.reason}</div>}
              {open.tokenCode && <div className="mt-2 font-mono text-xs">Token {open.tokenCode}</div>}
            </div>
            <div className="flex flex-wrap gap-2">
              {actionsFor(open, now, granted).map((i, idx) => <Button key={i.action} size="sm" variant={idx === 0 && !i.danger ? 'primary' : 'secondary'} onClick={() => act(i.action, open)}>{i.label}</Button>)}
            </div>
            <Link to={`/appointments/${open.id}`} className="inline-block text-sm font-medium text-accent-ink hover:underline">Open full details →</Link>
          </div>
        )}
      </Drawer>

      <Modal open={!!move} onClose={() => setMove(null)} title="Reschedule appointment?">
        {move && (
          <div className="space-y-4">
            <p className="text-sm">Move <span className="font-semibold">{patientName(move.appt.patientId)}</span> from {fmtDate(move.appt.localDate)} {move.appt.time && fmtTime(move.appt.time)} to <span className="font-semibold">{fmtDate(move.date)} at {fmtTime(move.time)}</span>?</p>
            <p className="text-xs text-ink-muted">The new slot is checked against the doctor&apos;s availability. If it is not valid, nothing changes.</p>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setMove(null)}>Cancel</Button><Button onClick={confirmMove}>Move appointment</Button></div>
          </div>
        )}
      </Modal>
      {dialogs}
    </>
  );
}
