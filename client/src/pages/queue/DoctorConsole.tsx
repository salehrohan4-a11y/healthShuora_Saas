import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, LayoutGrid, PhoneCall, RotateCcw, SkipForward } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { Can } from '@/components/Can';
import { useQueue } from '@/features/queue/useQueue';
import { useQueueStore } from '@/features/queue/queue.store';
import { useTokenActions } from '@/features/queue/useTokenActions';
import { useNotice } from '@/features/queue/useNotice';
import { useNow } from '@/hooks/useNow';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { useConsultationsStore } from '@/features/consultations/consultations.store';
import { elapsed, genderShort, isActive, minutesSince, todayKey } from '@/features/queue/utils';
import { RefreshIndicator } from '@/features/queue/components/RefreshIndicator';
import { StatusBadge } from '@/features/queue/components/StatusBadge';
import { Notice } from '@/features/queue/components/Notice';

export function Component() {
  const storeDoctors = useQueueStore((s) => s.doctors);
  const doctors = useMemo(() => storeDoctors.filter((d) => d.availableToday), [storeDoctors]);
  // A real doctor account only ever sees their own queue; owners/dev pick who to view as.
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? '');
  const { notice, show } = useNotice();
  const navigate = useNavigate();
  const flash = (useLocation().state as { flash?: string } | null)?.flash;
  const appointments = useAppointmentsStore((s) => s.appointments);
  const { tokens, now, status, lastUpdated, refresh } = useQueue({ date: todayKey(), doctorId });
  const { run, callNext, saveAndCallNext } = useTokenActions(show);
  const tick = useNow(1000);

  const doctor = doctors.find((d) => d.id === doctorId);
  const active = tokens.find(isActive);
  const appt = active ? appointments.find((a) => a.tokenId === active.id) : undefined;
  const openConsultation = () => { // a consultation exists only inside a checked-in appointment
    if (!appt) return;
    const r = useConsultationsStore.getState().startFromAppointment(appt.id);
    if (r.ok) navigate(`/consultations/${r.data.id}`); else show('error', r.error);
  };
  const waiting = tokens.filter((t) => t.status === 'waiting').sort((a, b) => a.issuedAt - b.issuedAt);
  const skipped = tokens.filter((t) => t.status === 'skipped').sort((a, b) => (a.skippedAt ?? 0) - (b.skippedAt ?? 0));
  const completed = tokens.filter((t) => t.status === 'completed' && t.startedAt && t.completedAt);
  const nextUp = waiting.slice(0, 3);
  const remaining = waiting.length + skipped.length + (active ? 1 : 0);
  const avgMin = completed.length
    ? Math.round(completed.reduce((n, t) => n + ((t.completedAt as number) - (t.startedAt as number)) / 60000, 0) / completed.length)
    : null;

  const doCallNext = useCallback(() => { if (doctorId) callNext(doctorId); }, [doctorId, callNext]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); doCallNext(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doCallNext]);

  const canCall = !active && (waiting.length > 0 || skipped.length > 0);

  return (
    <>
      <PageHeader title="Doctor console" description={doctor ? `${doctor.name} · ${doctor.room}` : 'No doctors available today'}
        actions={
          <>
            <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label="View as doctor">
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
            <Link to="/queue"><Button variant="secondary"><LayoutGrid className="size-4" />Reception board</Button></Link>
          </>
        } />

      <div className="mb-4 flex justify-end">
        <RefreshIndicator status={status} lastUpdated={lastUpdated} now={now} onRefresh={() => void refresh()} />
      </div>
      <Notice notice={notice ?? (flash ? { type: 'success', text: flash } : null)} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2">
          <div className="mb-4 text-sm font-medium text-ink-muted">Current patient</div>
          {!active ? (
            <div className="py-8 text-center">
              <div className="text-lg font-semibold">No patient called</div>
              <p className="mt-1 text-sm text-ink-muted">{canCall ? 'Call the next patient when you are ready.' : 'Nobody is waiting right now.'}</p>
              <Can permission="queue:call_next">
                <Button size="lg" className="mt-5" disabled={!canCall} onClick={doCallNext}><PhoneCall className="size-4" />Call next <span className="text-xs opacity-70">(Alt+N)</span></Button>
              </Can>
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-5xl font-bold tracking-tight">{active.code}</div>
                  <div className="mt-2 text-xl font-semibold">{active.patientName}</div>
                  <div className="text-sm text-ink-muted">{active.age} years · {genderShort[active.gender]}</div>
                </div>
                <div className="text-right">
                  <StatusBadge status={active.status} />
                  {active.status === 'in_consultation' && active.startedAt && (
                    <div className="mt-2 font-mono text-2xl font-semibold text-accent-ink">{elapsed(tick - active.startedAt)}</div>
                  )}
                </div>
              </div>
              {active.allergies.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <AlertTriangle className="size-4 text-red-500" aria-label="Allergies" />
                  {active.allergies.map((a) => <Badge key={a} tone="danger">{a}</Badge>)}
                </div>
              )}
              {active.reason && <div className="mt-4 rounded-lg bg-canvas p-3 text-sm"><span className="text-ink-muted">Reason for visit: </span>{active.reason}</div>}

              <Can permission="queue:call_next">
                <div className="mt-6 flex flex-wrap gap-2">
                  {active.status === 'called' ? (
                    <>
                      <Button size="lg" onClick={() => (appt ? openConsultation() : run('start', active))}>Start consultation</Button>
                      <Button size="lg" variant="secondary" onClick={() => run('skip', active)}><SkipForward className="size-4" />Skip</Button>
                    </>
                  ) : appt ? (
                    <Button size="lg" onClick={openConsultation}>Open consultation</Button>
                  ) : (
                    <>
                      <Button size="lg" onClick={() => saveAndCallNext(doctorId)}>Save &amp; call next <span className="text-xs opacity-70">(Alt+N)</span></Button>
                      <Button size="lg" variant="secondary" onClick={() => run('complete', active)}>Complete only</Button>
                    </>
                  )}
                </div>
              </Can>
              {active.status === 'in_consultation' && (appt
                ? <p className="mt-3 text-xs text-ink-muted">Complete the visit from the consultation screen: Complete, or Complete &amp; call next.</p>
                : <p className="mt-3 text-xs text-ink-muted">This token was issued from the queue without an appointment, so there is no consultation record to open.</p>)}
            </div>
          )}
        </Card>

        <Card className="p-6">
          <div className="mb-4 text-sm font-medium text-ink-muted">Session summary</div>
          <dl className="grid grid-cols-3 gap-3 text-center lg:grid-cols-1 lg:text-left">
            <div className="lg:flex lg:items-baseline lg:justify-between"><dt className="text-xs text-ink-muted lg:text-sm">Seen today</dt><dd className="text-2xl font-semibold">{completed.length}</dd></div>
            <div className="lg:flex lg:items-baseline lg:justify-between"><dt className="text-xs text-ink-muted lg:text-sm">Remaining</dt><dd className="text-2xl font-semibold">{remaining}</dd></div>
            <div className="lg:flex lg:items-baseline lg:justify-between"><dt className="text-xs text-ink-muted lg:text-sm">Avg duration</dt><dd className="text-2xl font-semibold">{avgMin === null ? '—' : `${avgMin} min`}</dd></div>
          </dl>
          {skipped.length > 0 && (
            <Can permission="queue:call_next">
              <Button variant="secondary" className="mt-5 w-full" disabled={!!active} onClick={() => run('recall', skipped[0])}>
                <RotateCcw className="size-4" />Recall skipped ({skipped.length})
              </Button>
            </Can>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <h2 className="mb-3 font-semibold">Next up</h2>
        {nextUp.length === 0 ? (
          <Card className="border-dashed p-6 text-center text-sm text-ink-muted">No one else is waiting.</Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {nextUp.map((t, i) => (
              <Card key={t.id} className="p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-lg font-bold">{t.code}</span>
                  <Badge tone={i === 0 ? 'accent' : 'neutral'}>{i === 0 ? 'Next' : `#${i + 1}`}</Badge>
                </div>
                <div className="mt-2 text-sm font-medium">{t.patientName}</div>
                <div className="text-xs text-ink-muted">{t.age} y · {genderShort[t.gender]} · waiting {minutesSince(t.issuedAt, now)} min</div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Card className="mt-6 p-5">
        <h2 className="mb-1 font-semibold">My queue</h2>
        {waiting.length + skipped.length === 0 ? (
          <p className="py-4 text-sm text-ink-muted">Your waiting list is empty.</p>
        ) : (
          <ul className="divide-y divide-border">
            {[...waiting, ...skipped].map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-4">
                  <span className="w-16 font-mono font-bold">{t.code}</span>
                  <div className="leading-tight">
                    <div className="text-sm font-medium">{t.patientName}</div>
                    <div className="text-xs text-ink-muted">{t.age} y · {genderShort[t.gender]} · {minutesSince(t.issuedAt, now)} min</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={t.status} />
                  {t.status === 'skipped' && (
                    <Can permission="queue:call_next"><Button size="sm" variant="secondary" disabled={!!active} onClick={() => run('recall', t)}>Recall</Button></Can>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
