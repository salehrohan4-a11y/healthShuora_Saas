import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { History, Lock, Pencil, Printer } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Drawer } from '@/components/ui/Drawer';
import { useCan } from '@/hooks/useCan';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { getDoctor } from '@/features/doctors/mock';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { todayStr } from '@/features/appointments/utils';
import { AllergyChips } from '@/features/patients/components/AllergyChips';
import { usePatientsStore, type Patient } from '@/features/patients/patients.store';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { useConsultationsStore } from '@/features/consultations/consultations.store';
import { useAutosave } from '@/features/consultations/useAutosave';
import { completionErrors } from '@/features/consultations/validation';
import type { Consultation, PrescriptionItem } from '@/features/consultations/types';
import { ClinicalForm } from '@/features/consultations/components/ClinicalForm';
import { HistoryPane } from '@/features/consultations/components/HistoryPane';
import { SaveIndicator } from '@/features/consultations/components/SaveIndicator';
import { PrintPreview } from '@/features/consultations/components/PrintPreview';
import { AmendModal, CompleteModal } from '@/features/consultations/components/ConsultationDialogs';
import { newItemId } from '@/features/consultations/consultations.store';

function Message({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return <Card className="mx-auto mt-6 max-w-md p-10 text-center"><div className="font-medium">{title}</div><p className="mt-1 text-sm text-ink-muted">{text}</p>{action && <div className="mt-4">{action}</div>}</Card>;
}

/** /consultations/new: only a checked-in appointment can start one (blueprint 23.2). */
function NewConsultation() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const appts = useAppointmentsStore((s) => s.appointments);
  const [error, setError] = useState('');
  const apptId = params.get('appointmentId');
  const patientId = (location.state as { patientId?: string } | null)?.patientId ?? params.get('patientId');
  const target = useMemo(() => apptId ? appts.find((a) => a.id === apptId)
    : appts.filter((a) => a.patientId === patientId && a.localDate === todayStr() && (a.status === 'in_consultation' || a.status === 'checked_in')).sort((a) => (a.status === 'in_consultation' ? -1 : 1))[0], [appts, apptId, patientId]);

  useEffect(() => {
    if (!target) return;
    const r = useConsultationsStore.getState().startFromAppointment(target.id); // idempotent: one consultation per appointment
    if (r.ok) navigate(`/consultations/${r.data.id}`, { replace: true }); else setError(r.error);
  }, [target, navigate]);

  if (error) return <Message title="Can't start the consultation" text={error} action={<Link to="/queue/doctor"><Button>Back to the console</Button></Link>} />;
  if (!target) return <Message title="No checked-in appointment" text="A consultation can only be started from a checked-in appointment. Check the patient in first, or book an appointment for them."
    action={<div className="flex justify-center gap-2"><Link to="/appointments"><Button variant="secondary">Appointments</Button></Link>{patientId && <Link to={`/appointments/new?patientId=${patientId}`}><Button>Book appointment</Button></Link>}</div>} />;
  return <div className="p-6 text-sm text-ink-muted" aria-busy>Opening consultation…</div>;
}

function Editor({ consultation }: { consultation: Consultation }) {
  const navigate = useNavigate();
  const location = useLocation();
  const patient = usePatientsStore((s) => s.patients.find((p) => p.id === consultation.patientId)) as Patient;
  const live = useConsultationsStore((s) => s.consultations.find((c) => c.id === consultation.id)) ?? consultation;
  const prescription = useConsultationsStore((s) => s.prescriptions.find((p) => p.id === live.prescriptionId));
  const canEdit = useCan('consultation:update');
  const editable = canEdit && (live.status === 'draft' || live.amending);
  const as = useAutosave(consultation, editable);
  const historyLoading = useSimulatedLoad(`hist-${consultation.id}`, 700); // the form renders at once; history streams in
  const { notice, show } = useNotice(5000);
  const doctor = getDoctor(live.doctorId);
  const flash = (location.state as { flash?: string } | null)?.flash;

  const [attempted, setAttempted] = useState(false);
  const [confirm, setConfirm] = useState<null | 'complete' | 'next'>(null);
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [amendOpen, setAmendOpen] = useState(false);

  const errs = completionErrors(as.content);
  const errors = attempted ? Object.fromEntries(errs.map((e) => [e.field, e.message])) : {};

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void as.flush(); show('success', 'Saved'); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [as, show]);

  const begin = (mode: 'complete' | 'next') => {
    setAttempted(true);
    if (errs.length) return show('error', errs[0].message);
    if (as.blockReason) return show('error', as.blockReason); // completion is blocked, with the reason stated
    setConfirm(mode);
  };

  const finish = async () => {
    setBusy(true);
    const saved = await as.flush();
    if (!saved) { setBusy(false); setConfirm(null); return show('error', as.blockReason ?? 'Your latest changes could not be saved yet.'); }
    const store = useConsultationsStore.getState();
    if (confirm === 'next') {
      const r = store.completeAndCallNext(consultation.id);
      setBusy(false); setConfirm(null);
      if (!r.ok) return show('error', r.error);
      return r.data.next
        ? navigate(`/consultations/${r.data.next.id}`, { state: { flash: `Completed. Now seeing ${r.data.calledTokenCode}.` } })
        : navigate('/queue/doctor', { state: { flash: r.data.calledTokenCode ? `Completed. ${r.data.calledTokenCode} was called (no appointment linked).` : 'Completed. No one else is waiting.' } });
    }
    const r = store.complete(consultation.id);
    setBusy(false); setConfirm(null);
    if (!r.ok) return show('error', r.error);
    show('success', r.data.prescription ? `Completed. Prescription ${r.data.prescription.number} issued.` : 'Completed.');
  };

  const amend = (reason: string) => {
    const r = useConsultationsStore.getState().amend(consultation.id, reason);
    if (!r.ok) return r.error;
    as.setVersion(r.data.version); setAmendOpen(false); show('success', 'Amendment started. Changes are saved automatically and recorded.');
    return null;
  };
  const finishAmend = async () => { await as.flush(); useConsultationsStore.getState().finishAmend(consultation.id); show('success', 'Amendment finished.'); };

  const repeat = (items: PrescriptionItem[], label: string) => {
    const keep = as.content.items.filter((i) => i.medicineName.trim() || i.dosage.trim());
    as.setField('items', [...keep, ...items.map((i) => ({ ...i, id: newItemId() }))]);
    show('success', `Loaded ${items.length} item(s) from ${label}. Review before completing.`);
  };

  const history = <HistoryPane patient={patient} consultationId={consultation.id} loading={historyLoading} onRepeat={repeat} canRepeat={editable} />;
  const statusBadge = live.status === 'draft' ? <Badge tone="accent">In progress</Badge> : live.status === 'amended' ? <Badge tone="warn">Amended</Badge> : <Badge tone="success">Completed</Badge>;

  return (
    <div className="-m-6 flex flex-col lg:h-[calc(100vh-6.1rem)]">
      {/* context strip: identity, allergies, token and save state are always visible */}
      <header className="border-b border-border bg-surface px-4 py-3 lg:px-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="leading-tight"><div className="font-semibold">{patient.name}</div><div className="text-xs text-ink-muted">{patient.mrn} · {patient.age} y · {patient.gender === 'undisclosed' ? 'Not stated' : patient.gender}</div></div>
          <AllergyChips allergies={patient.allergies} />
          <div className="flex items-center gap-2 text-xs text-ink-muted">{live.tokenCode && <Badge tone="neutral" className="font-mono">{live.tokenCode}</Badge>}<span>{doctor?.name}</span>{statusBadge}</div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <SaveIndicator status={as.status} savedAt={as.savedAt} readOnly={!editable} />
            <Button variant="secondary" size="sm" className="lg:hidden" onClick={() => setHistoryOpen(true)}><History className="size-4" />History</Button>
            <Button variant="secondary" size="sm" onClick={() => setPrintOpen(true)}><Printer className="size-4" />Print preview</Button>
            {editable && live.status === 'draft' && (
              <>
                <Button size="sm" variant="secondary" onClick={() => begin('next')}>Complete &amp; call next</Button>
                <Button size="sm" onClick={() => begin('complete')}>Complete</Button>
              </>
            )}
            {canEdit && live.status !== 'draft' && !live.amending && <Button size="sm" variant="secondary" onClick={() => setAmendOpen(true)}><Pencil className="size-4" />Amend</Button>}
            {live.amending && <Button size="sm" onClick={() => void finishAmend()}>Finish amendment</Button>}
          </div>
        </div>
        <Notice notice={notice ?? (flash ? { type: 'success', text: flash } : null)} />
      </header>

      {as.recovery && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-500/10 px-6 py-2 text-sm">
          <span>Unsaved changes from this device were found, newer than the saved copy.</span>
          <span className="flex gap-2"><Button size="sm" onClick={as.acceptRecovery}>Recover them</Button><Button size="sm" variant="secondary" onClick={as.discardRecovery}>Discard</Button></span>
        </div>
      )}
      {as.conflict && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-500/10 px-6 py-2 text-sm">
          <span>Another session changed this consultation. Nothing was overwritten.</span>
          <span className="flex gap-2"><Button size="sm" onClick={as.keepMine}>Keep my changes</Button><Button size="sm" variant="secondary" onClick={as.useTheirs}>Use the saved version</Button></span>
        </div>
      )}
      {!as.conflict && as.blockReason && editable && <div role="alert" className="border-b border-amber-500/40 bg-amber-500/10 px-6 py-2 text-sm">{as.blockReason}</div>}
      {live.status !== 'draft' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-accent-soft px-6 py-2 text-sm">
          <span className="flex items-center gap-2"><Lock className="size-4" aria-hidden />{live.amending ? 'Amending: every change is recorded against your reason.' : `Completed ${live.completedAt ? format(new Date(live.completedAt), 'd MMM yyyy, h:mm a') : ''}. Read-only; use Amend to change it.`}{prescription && <span className="font-mono text-xs"> · {prescription.number}</span>}</span>
          {live.amendments.length > 0 && (
            <details className="text-xs"><summary className="cursor-pointer font-medium">Amendment history ({live.amendments.length})</summary>
              <ul className="mt-2 space-y-2">{live.amendments.map((a) => (
                <li key={a.at} className="rounded-lg border border-border bg-surface p-2"><div className="font-medium">{format(new Date(a.at), 'd MMM yyyy, h:mm a')} · {a.by}</div><div className="text-ink-muted">Reason: {a.reason}</div>
                  <div className="text-ink-muted">Original: {a.snapshot.chiefComplaint || 'no complaint'} · {a.snapshot.diagnoses.map((d) => d.name).join('; ') || 'no diagnosis'} · {a.snapshot.items.length} medicine(s)</div></li>))}</ul>
            </details>
          )}
        </div>
      )}
      {!canEdit && live.status === 'draft' && <div className="border-b border-border bg-canvas px-6 py-2 text-sm text-ink-muted">You can view this consultation but your role cannot edit it.</div>}

      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[35%_65%] lg:grid-rows-[minmax(0,1fr)]">
        <aside className="hidden overflow-y-auto border-r border-border bg-canvas p-4 lg:block" aria-label="Patient history">{history}</aside>
        <div className="bg-canvas p-4 lg:overflow-y-auto lg:p-6" onBlurCapture={() => void as.flush()}>
          <ClinicalForm content={as.content} setField={as.setField} readOnly={!editable} errors={errors} attempted={attempted} doctorId={live.doctorId} patientId={live.patientId} startedAt={live.startedAt} />
        </div>
      </div>

      <Drawer open={historyOpen} onClose={() => setHistoryOpen(false)} title="Patient history">{history}</Drawer>
      <PrintPreview open={printOpen} onClose={() => setPrintOpen(false)} consultation={live} content={as.content} patient={patient} />
      <CompleteModal open={!!confirm} withNext={confirm === 'next'} busy={busy} onClose={() => setConfirm(null)} onConfirm={() => void finish()} />
      <AmendModal open={amendOpen} onClose={() => setAmendOpen(false)} onConfirm={amend} />
    </div>
  );
}

export function Component() {
  const { id } = useParams();
  const consultation = useConsultationsStore((s) => s.consultations.find((c) => c.id === id));
  const clinical = useCan('consultation:read_clinical');
  if (id === 'new') return <NewConsultation />;
  if (!clinical) return <Message title="Restricted to clinical staff" text="Consultation records are only visible to users with clinical access." action={<Link to="/consultations"><Button variant="secondary">Back to consultations</Button></Link>} />;
  if (!consultation) return <Message title="Consultation not found" text="The link may be incorrect." action={<Link to="/consultations"><Button>Back to consultations</Button></Link>} />;
  return <Editor key={consultation.id} consultation={consultation} />;
}
