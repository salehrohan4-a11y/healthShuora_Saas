import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { addDays, endOfWeek, startOfWeek } from 'date-fns';
import { AlertTriangle, CalendarDays, CalendarX2, Eye, Pencil, Plus, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Card } from '@/components/ui/Card';
import { Can } from '@/components/Can';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useNow } from '@/hooks/useNow';
import { useAuthStore } from '@/stores/auth.store';
import { hasPermission } from '@/lib/permissions';
import { departments, getDoctor, bookableDoctors } from '@/features/doctors/mock';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { actionsFor } from '@/features/appointments/actions';
import { isAffectedByLeave } from '@/features/appointments/availability';
import { useAppointmentFlows } from '@/features/appointments/useAppointmentFlows';
import { AppointmentStatusBadge } from '@/features/appointments/components/AppointmentStatusBadge';
import { AppointmentForm } from '@/features/appointments/components/AppointmentForm';
import { AppointmentViewModal, EditAppointmentModal } from '@/features/appointments/components/AppointmentModals';
import { BulkRescheduleModal } from '@/features/appointments/components/AppointmentDialogs';
import type { Appointment, AppointmentStatus } from '@/features/appointments/types';
import { dateKey, fmtDate, sortKey, statusLabel, timeLabel, todayStr, typeLabel } from '@/features/appointments/utils';

type Preset = 'today' | 'tomorrow' | 'week' | 'next7' | 'custom';
function presetRange(p: Exclude<Preset, 'custom'>): [string, string] {
  const now = new Date();
  if (p === 'today') return [dateKey(now), dateKey(now)];
  if (p === 'tomorrow') return [dateKey(addDays(now, 1)), dateKey(addDays(now, 1))];
  if (p === 'week') return [dateKey(startOfWeek(now, { weekStartsOn: 1 })), dateKey(endOfWeek(now, { weekStartsOn: 1 }))];
  return [dateKey(now), dateKey(addDays(now, 6))];
}
const presets: { key: Exclude<Preset, 'custom'>; label: string }[] = [{ key: 'today', label: 'Today' }, { key: 'tomorrow', label: 'Tomorrow' }, { key: 'week', label: 'This week' }, { key: 'next7', label: 'Next 7 days' }];

export function Component() {
  const navigate = useNavigate();
  const granted = useAuthStore((s) => s.user?.permissions ?? []);
  const now = useNow(30_000);
  const appointments = useAppointmentsStore((s) => s.appointments);
  const patients = usePatientsStore((s) => s.patients);
  const { notice, show } = useNotice();
  const { act, dialogs } = useAppointmentFlows(show);

  // report drill-through arrives as ?from=&to=&doctor=&status=
  const [params] = useSearchParams();
  const drillFrom = params.get('from'), drillTo = params.get('to');
  const [preset, setPreset] = useState<Preset>(drillFrom && drillTo ? 'custom' : 'today');
  const [[from, to], setRange] = useState<[string, string]>(drillFrom && drillTo ? [drillFrom, drillTo] : presetRange('today'));
  const [doctorId, setDoctorId] = useState(params.get('doctor') ?? '');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState<AppointmentStatus | ''>(() => (Object.keys(statusLabel).includes(params.get('status') ?? '') ? (params.get('status') as AppointmentStatus) : ''));
  const [bulkOpen, setBulkOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [booking, setBooking] = useState(false);
  const [viewing, setViewing] = useState<Appointment | null>(null);
  const [editing, setEditing] = useState<Appointment | null>(null);

  const patientOf = (id: string) => patients.find((p) => p.id === id);
  const choosePreset = (p: Exclude<Preset, 'custom'>) => { setPreset(p); setRange(presetRange(p)); };
  const actionList = (a: Appointment) => actionsFor(a, now, granted);
  const has = (a: Appointment, kind: string) => actionList(a).some((i) => i.action === kind);

  const rows = useMemo(() => appointments
    .filter((a) => a.localDate >= from && a.localDate <= to && (!doctorId || a.doctorId === doctorId) && (!departmentId || a.departmentId === departmentId) && (!status || a.status === status))
    .sort((a, b) => a.localDate.localeCompare(b.localDate) || sortKey(a) - sortKey(b)), [appointments, from, to, doctorId, departmentId, status]);

  const affected = useMemo(() => appointments.filter((a) => {
    const d = getDoctor(a.doctorId);
    return !!d && (a.status === 'scheduled' || a.status === 'confirmed') && a.localDate >= todayStr() && isAffectedByLeave(d, a);
  }), [appointments]);

  const columns: Column<Appointment>[] = [
    { key: 'time', header: 'Time', sortable: true, sortValue: (a) => `${a.localDate} ${String(sortKey(a)).padStart(4, '0')}`, className: 'whitespace-nowrap font-medium', cell: (a) => timeLabel(a) },
    { key: 'token', header: 'Token', sortable: true, sortValue: (a) => a.tokenCode ?? '', cell: (a) => <span className="font-mono text-xs">{a.tokenCode ?? '—'}</span> },
    { key: 'patient', header: 'Patient', sortable: true, sortValue: (a) => patientOf(a.patientId)?.name ?? '', cell: (a) => { const p = patientOf(a.patientId); return <div className="leading-tight"><div className="font-medium">{p?.name}</div><div className="text-xs text-ink-muted">{p?.mrn}</div></div>; } },
    { key: 'doctor', header: 'Doctor', sortable: true, sortValue: (a) => getDoctor(a.doctorId)?.name ?? '', cell: (a) => getDoctor(a.doctorId)?.name, hideBelow: 'lg' },
    { key: 'type', header: 'Type', sortable: true, sortValue: (a) => a.type, cell: (a) => <span className="text-ink-muted">{typeLabel[a.type]}</span>, hideBelow: 'xl' },
    { key: 'status', header: 'Status', sortable: true, sortValue: (a) => a.status, cell: (a) => <AppointmentStatusBadge status={a.status} /> },
  ];

  const actions: RowAction<Appointment>[] = [
    { key: 'view', label: 'View', icon: Eye, inline: true, onClick: setViewing },
    { key: 'edit', label: 'Edit details', icon: Pencil, inline: true, onClick: setEditing, hidden: () => !hasPermission(granted, 'appointment:update') },
    { key: 'cancel', label: 'Cancel appointment', icon: XCircle, tone: 'danger', inline: true, onClick: (a) => act('cancel', a), hidden: (a) => !has(a, 'cancel') },
    { key: 'checkin', label: 'Check in', onClick: (a) => act('check_in', a), hidden: (a) => !has(a, 'check_in') },
    { key: 'confirm', label: 'Confirm', onClick: (a) => act('confirm', a), hidden: (a) => !has(a, 'confirm') },
    { key: 'start', label: 'Start consultation', onClick: (a) => act('start', a), hidden: (a) => !has(a, 'start') },
    { key: 'resched', label: 'Reschedule', onClick: (a) => act('reschedule', a), hidden: (a) => !has(a, 'reschedule') },
    { key: 'noshow', label: 'Mark no-show', onClick: (a) => act('no_show', a), hidden: (a) => !has(a, 'no_show') },
    { key: 'undo', label: 'Undo no-show', onClick: (a) => act('undo_no_show', a), hidden: (a) => !has(a, 'undo_no_show') },
    { key: 'invoice', label: 'Create invoice', onClick: (a) => act('invoice', a), hidden: (a) => !has(a, 'invoice') },
    { key: 'details', label: 'Open full details', onClick: (a) => navigate(`/appointments/${a.id}`) },
  ];

  const bulkConfirm = (keys: string[]) => {
    let n = 0;
    keys.forEach((id) => { if (useAppointmentsStore.getState().confirm(id).ok) n++; });
    setSelected(new Set());
    show(n ? 'success' : 'error', n ? `${n} appointment${n === 1 ? '' : 's'} confirmed` : 'Only scheduled appointments can be confirmed.');
  };

  const inputCls = 'h-10 rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/40';
  const filtered = !!(doctorId || departmentId || status) || preset !== 'today';

  return (
    <>
      <PageHeader title="Appointments" description="Work the day's appointments: check in, reschedule, cancel."
        actions={
          <>
            <Link to="/calendar"><Button variant="secondary"><CalendarDays className="size-4" />Calendar</Button></Link>
            <Can permission="appointment:create"><Button onClick={() => setBooking(true)}><Plus className="size-4" />Book appointment</Button></Can>
          </>
        } />

      <div className="sticky -top-6 z-10 -mx-6 mb-4 space-y-3 border-b border-border bg-canvas px-6 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {presets.map((p) => <Button key={p.key} size="sm" variant={preset === p.key ? 'primary' : 'secondary'} onClick={() => choosePreset(p.key)}>{p.label}</Button>)}
          <input type="date" aria-label="From date" className={inputCls} value={from} onChange={(e) => { setPreset('custom'); setRange([e.target.value || from, to < e.target.value ? e.target.value : to]); }} />
          <span className="text-sm text-ink-muted">to</span>
          <input type="date" aria-label="To date" className={inputCls} value={to} min={from} onChange={(e) => { setPreset('custom'); setRange([from, e.target.value || to]); }} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label="Doctor"><option value="">All doctors</option>{bookableDoctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
          <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} aria-label="Department"><option value="">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value as AppointmentStatus | '')} aria-label="Status"><option value="">All statuses</option>{(Object.keys(statusLabel) as AppointmentStatus[]).map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}</Select>
        </div>
      </div>

      <Notice notice={notice} />

      {affected.length > 0 && (
        <Can permission="appointment:update">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
            <span className="flex items-center gap-2"><AlertTriangle className="size-4 text-amber-600" aria-hidden />{affected.length} upcoming appointment{affected.length === 1 ? '' : 's'} fall outside a doctor&apos;s availability.</span>
            <Button size="sm" onClick={() => setBulkOpen(true)}>Review &amp; reschedule</Button>
          </div>
        </Can>
      )}

      <DataTable<Appointment>
        label="Appointments" title="Appointments" data={rows} rowKey={(a) => a.id} columns={columns} actions={actions} paginate pageSizes={[10, 25, 50]} onRowClick={setViewing}
        groupBy={(a) => a.localDate} renderGroup={(d, n) => <span>{fmtDate(d)}{d === todayStr() && ' · Today'}<Badge tone="neutral" className="ml-2">{n}</Badge></span>}
        selectable selected={selected} onSelectedChange={setSelected}
        bulkActions={(keys) => <Can permission="appointment:update"><Button size="sm" variant="secondary" onClick={() => bulkConfirm(keys)}>Confirm selected</Button></Can>}
        empty={<EmptyState icon={CalendarX2} title={filtered ? 'No appointments match' : 'No appointments for this date'} hint="Try another date range or filter, or book a new appointment."
          action={<Can permission="appointment:create"><Button onClick={() => setBooking(true)}><Plus className="size-4" />Book appointment</Button></Can>} />}
        mobileCard={(a, menu) => { const p = patientOf(a.patientId); return (
          <Card className="border-0 p-1 shadow-none"><div className="flex items-start justify-between gap-2"><button type="button" className="min-w-0 text-left" onClick={() => setViewing(a)}><div className="font-medium">{p?.name}</div><div className="text-xs text-ink-muted">{fmtDate(a.localDate)} · {timeLabel(a)} · {getDoctor(a.doctorId)?.name}</div></button>{menu}</div>
            <div className="mt-2 flex items-center gap-2"><AppointmentStatusBadge status={a.status} />{a.tokenCode && <span className="font-mono text-xs">{a.tokenCode}</span>}</div></Card>); }}
      />

      <Modal open={booking} onClose={() => setBooking(false)} title="Book appointment" description="Book a slot, or create a walk-in that joins the queue immediately." className="max-w-2xl">
        {booking && <AppointmentForm bare onCancel={() => setBooking(false)} onDone={(a, flash) => { setBooking(false); show('success', `${a.code}: ${flash}`); }} />}
      </Modal>
      <AppointmentViewModal appointment={viewing ? appointments.find((x) => x.id === viewing.id) ?? viewing : null} actions={viewing ? actionList(viewing) : []} onAction={act} onClose={() => setViewing(null)} onEdit={(a) => { setViewing(null); setEditing(a); }} />
      <EditAppointmentModal appointment={editing} onClose={() => setEditing(null)} onSaved={(code) => show('success', `${code} updated`)} />
      <BulkRescheduleModal open={bulkOpen} affected={affected} onClose={() => setBulkOpen(false)} onDone={(n) => show('success', `${n} appointment${n === 1 ? '' : 's'} rescheduled`)} />
      {dialogs}
    </>
  );
}
