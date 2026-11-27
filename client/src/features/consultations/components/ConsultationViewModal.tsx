import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ExternalLink, Lock } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useCan } from '@/hooks/useCan';
import { getDoctor } from '@/features/doctors/mock';
import { usePatientsStore } from '@/features/patients/patients.store';
import { VITAL_KEYS, VITAL_META } from '../reference';
import type { Consultation } from '../types';

const Block = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section><h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</h3>{children}</section>
);

/** Read-only summary popup. Clinical content only renders for users with clinical access. */
export function ConsultationViewModal({ consultation: c, onClose, onOpen }: { consultation: Consultation | null; onClose: () => void; onOpen: (c: Consultation) => void }) {
  const clinical = useCan('consultation:read_clinical');
  const patient = usePatientsStore((s) => s.patients.find((p) => p.id === c?.patientId));
  const vitals = c ? VITAL_KEYS.filter((k) => c.vitals[k] !== '') : [];
  return (
    <Modal open={!!c} onClose={onClose} title={patient?.name ?? 'Consultation'} description={c ? `${patient?.mrn} · ${getDoctor(c.doctorId)?.name} · ${format(new Date(c.startedAt), 'd MMM yyyy, h:mm a')}` : undefined} className="max-w-2xl">
      {c && (
        <div className="space-y-5">
          <div className="flex items-center gap-2">{c.status === 'draft' ? <Badge tone="accent">In progress</Badge> : c.status === 'amended' ? <Badge tone="warn">Amended</Badge> : <Badge tone="success">Completed</Badge>}{c.tokenCode && <Badge tone="neutral" className="font-mono">{c.tokenCode}</Badge>}</div>
          {!clinical ? (
            <p className="flex items-center gap-2 rounded-lg border border-border bg-canvas p-4 text-sm text-ink-muted"><Lock className="size-4" aria-hidden />Clinical details are visible to clinical staff only.</p>
          ) : (
            <>
              <Block title="Chief complaint"><p className="text-sm">{c.chiefComplaint || <span className="text-ink-muted">Not entered yet</span>}</p>{c.symptoms.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{c.symptoms.map((s) => <Badge key={s} tone="accent">{s}</Badge>)}</div>}</Block>
              {vitals.length > 0 && <Block title="Vitals"><dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">{vitals.map((k) => <div key={k}><dt className="text-xs text-ink-muted">{VITAL_META[k].label}</dt><dd className="font-medium">{c.vitals[k]} {VITAL_META[k].unit}</dd></div>)}</dl></Block>}
              <Block title="Diagnosis">{c.diagnoses.length === 0 ? <p className="text-sm text-ink-muted">None recorded</p> : <ul className="space-y-1 text-sm">{c.diagnoses.map((d) => <li key={d.name}>{d.name}{d.icd10Code && <span className="ml-2 font-mono text-xs text-ink-muted">{d.icd10Code}</span>}<span className="ml-2 text-xs capitalize text-ink-muted">{d.type}</span></li>)}</ul>}</Block>
              <Block title={`Medicines (${c.items.length})`}>{c.items.length === 0 ? <p className="text-sm text-ink-muted">None prescribed</p> : (
                <ul className="divide-y divide-border rounded-lg border border-border text-sm">{c.items.map((i) => <li key={i.id} className="flex justify-between gap-3 px-3 py-2"><span className="font-medium">{i.medicineName} {i.strength}</span><span className="text-ink-muted">{i.dosage} · {i.frequency} · {i.duration}</span></li>)}</ul>)}</Block>
              {c.testsAdvised.length > 0 && <Block title="Tests advised"><p className="text-sm">{c.testsAdvised.map((t) => t.name).join(', ')}</p></Block>}
              {c.followUp.date && <Block title="Follow-up"><p className="text-sm">{format(new Date(c.followUp.date), 'd MMM yyyy')}{c.followUp.instructions && ` · ${c.followUp.instructions}`}</p></Block>}
            </>
          )}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Link to={`/patients/${c.patientId}`}><Button variant="ghost" size="sm"><ExternalLink className="size-4" />Patient profile</Button></Link>
            <Button onClick={() => onOpen(c)}>{c.status === 'draft' ? 'Resume consultation' : 'Open record'}</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
