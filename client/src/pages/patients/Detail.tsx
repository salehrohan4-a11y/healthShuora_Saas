import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CalendarPlus, Pencil, Receipt, Stethoscope, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Can } from '@/components/Can';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { cn } from '@/lib/cn';
import { Notice } from '@/features/queue/components/Notice';
import { usePatientsStore } from '@/features/patients/patients.store';
import { AllergyChips } from '@/features/patients/components/AllergyChips';
import { DeletePatientModal } from '@/features/patients/components/DeletePatientModal';
import { TABS, TabPanel, type TabKey } from '@/features/patients/components/ProfileTabs';

const initials = (n: string) => n.replace(/\(.*\)/, '').split(' ').filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

export function Component() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const patient = usePatientsStore((s) => s.patients.find((p) => p.id === id));
  const loading = useSimulatedLoad(id ?? '');
  const [deleting, setDeleting] = useState(false);
  const flash = (location.state as { flash?: string } | null)?.flash;

  const tabParam = params.get('tab') as TabKey | null;
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : 'timeline'; // tab state lives in the query string

  if (!patient || patient.isDeleted) {
    return (
      <Card className="mx-auto max-w-md p-10 text-center">
        <div className="font-medium">{patient?.isDeleted ? 'This patient record was removed' : 'Patient not found'}</div>
        <p className="mt-1 text-sm text-ink-muted">{patient?.isDeleted ? 'History is kept for reporting. An owner can restore it from the audit log.' : 'The link may be incorrect.'}</p>
        <Link to="/patients"><Button className="mt-4">Back to patients</Button></Link>
      </Card>
    );
  }

  return (
    <>
      <Link to="/patients" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" />Patients</Link>
      <PageHeader title={patient.name} description={`MRN ${patient.mrn}`}
        actions={
          <>
            <Can permission="appointment:create"><Link to={`/appointments/new?patientId=${patient.id}`}><Button><CalendarPlus className="size-4" />Book appointment</Button></Link></Can>
            <Can permission="consultation:create"><Link to="/consultations/new" state={{ patientId: patient.id }}><Button variant="secondary"><Stethoscope className="size-4" />Start consultation</Button></Link></Can>
            <Can permission="billing:invoice_create"><Link to={`/invoices/new?patientId=${patient.id}`}><Button variant="secondary"><Receipt className="size-4" />Create invoice</Button></Link></Can>
            <Can permission="patient:update"><Link to={`/patients/${patient.id}/edit`}><Button variant="secondary"><Pencil className="size-4" />Edit</Button></Link></Can>
            <Can permission="patient:delete"><Button variant="ghost" aria-label="Delete patient" onClick={() => setDeleting(true)}><Trash2 className="size-4 text-red-500" /></Button></Can>
          </>
        } />

      <Notice notice={flash ? { type: 'success', text: flash } : null} />

      {/* context strip: pinned, allergies always visible */}
      <div className="sticky -top-6 z-10 -mx-6 mb-4 border-b border-border bg-canvas px-6 py-3">
        <Card className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-fg">{initials(patient.name)}</span>
            <div className="leading-tight">
              <div className="font-semibold">{patient.name}</div>
              <div className="text-xs text-ink-muted">{patient.age} y{patient.dobIsApproximate && ' (approx.)'} · {patient.gender === 'undisclosed' ? 'Not stated' : patient.gender[0].toUpperCase() + patient.gender.slice(1)} · {patient.phone}</div>
            </div>
          </div>
          <Badge tone="neutral" className="font-mono">{patient.mrn}</Badge>
          {patient.noShowCount > 0 && <Badge tone="warn">{patient.noShowCount} no-show</Badge>}
          <div className="ml-auto"><AllergyChips allergies={patient.allergies} /></div>
        </Card>
      </div>

      <div role="tablist" aria-label="Patient sections" className="mb-4 flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', t.key); return n; }, { replace: true })}
            className={cn('-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition', tab === t.key ? 'border-accent text-ink' : 'border-transparent text-ink-muted hover:text-ink')}>{t.label}</button>
        ))}
      </div>

      {/* only the active tab renders, with its own skeleton while it loads */}
      <div role="tabpanel" key={`${patient.id}-${tab}`}>
        {loading ? <div className="space-y-3" aria-busy>{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-border" />)}</div> : <TabPanel tab={tab} patient={patient} />}
      </div>

      <DeletePatientModal patient={deleting ? patient : null} onClose={() => setDeleting(false)} onDeleted={(name) => navigate('/patients', { state: { flash: `${name} was deleted.` } })} />
    </>
  );
}
