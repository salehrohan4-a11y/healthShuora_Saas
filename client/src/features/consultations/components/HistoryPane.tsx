import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { FileText, Pill } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { getDoctor } from '@/features/doctors/mock';
import { AllergyChips } from '@/features/patients/components/AllergyChips';
import type { Patient } from '@/features/patients/types';
import { useConsultationsStore } from '../consultations.store';
import type { PrescriptionItem } from '../types';

interface Props { patient: Patient; consultationId: string; loading: boolean; onRepeat: (items: PrescriptionItem[], label: string) => void; canRepeat: boolean }

const Block = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="rounded-xl border border-border bg-surface p-4"><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</h3>{children}</section>
);

/** The history pane never requires navigation: it is the single most important design decision in the module (blueprint 23.1). */
export function HistoryPane({ patient, consultationId, loading, onRepeat, canRepeat }: Props) {
  const all = useConsultationsStore((s) => s.consultations);
  const prescriptions = useConsultationsStore((s) => s.prescriptions);
  const previous = useMemo(() => all.filter((c) => c.patientId === patient.id && c.id !== consultationId && c.status !== 'draft').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)), [all, patient.id, consultationId]);
  const rxs = useMemo(() => prescriptions.filter((p) => p.patientId === patient.id).sort((a, b) => b.issuedAt - a.issuedAt), [prescriptions, patient.id]);

  return (
    <div className="space-y-3">
      <Block title="Patient">
        <Link to={`/patients/${patient.id}`} target="_blank" rel="noopener noreferrer" className="font-semibold hover:text-accent-ink hover:underline">{patient.name}</Link>
        <div className="mt-0.5 text-xs text-ink-muted">{patient.mrn} · {patient.age} y · {patient.gender === 'undisclosed' ? 'Not stated' : patient.gender} · {patient.phone}</div>
        {patient.bloodGroup !== 'unknown' && <div className="mt-1 text-xs text-ink-muted">Blood group {patient.bloodGroup}</div>}
      </Block>

      <section className={`rounded-xl border p-4 ${patient.allergies.length ? 'border-red-500/50 bg-red-500/10' : 'border-border bg-surface'}`} aria-label="Allergies">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Allergies</h3>
        <AllergyChips allergies={patient.allergies} />
        {patient.allergies.map((a) => a.reaction && <div key={a.substance} className="mt-1 text-xs text-ink-muted">{a.substance}: {a.reaction}</div>)}
      </section>

      {loading ? (
        <div className="space-y-3" aria-busy aria-label="Loading history">{[28, 40, 32].map((h, i) => <div key={i} className="animate-pulse rounded-xl bg-border" style={{ height: h * 3 }} />)}</div>
      ) : (
        <>
          <Block title="Chronic conditions">
            {patient.conditions.length === 0 ? <p className="text-sm text-ink-muted">None recorded</p> : (
              <ul className="space-y-1.5">{patient.conditions.map((c) => <li key={c.name} className="flex items-center justify-between gap-2 text-sm"><span>{c.name}</span><Badge tone={c.status === 'active' ? 'warn' : 'success'}>{c.status.replace('_', ' ')}</Badge></li>)}</ul>
            )}
          </Block>

          <Block title={`Previous consultations (${previous.length})`}>
            {previous.length === 0 ? (
              <div className="rounded-lg bg-accent-soft px-3 py-4 text-center text-sm font-medium text-accent-ink">First visit</div>
            ) : (
              <ul className="space-y-2">
                {previous.map((c) => (
                  <li key={c.id}>
                    <details className="rounded-lg border border-border px-3 py-2">
                      <summary className="cursor-pointer select-none text-sm"><span className="font-medium">{format(new Date(c.completedAt ?? c.startedAt), 'd MMM yyyy')}</span><span className="text-ink-muted"> · {c.chiefComplaint || 'No complaint recorded'}</span></summary>
                      <div className="mt-2 space-y-1 text-xs text-ink-muted">
                        <div>{getDoctor(c.doctorId)?.name}</div>
                        {c.diagnoses.length > 0 && <div><span className="font-medium text-ink">Diagnosis: </span>{c.diagnoses.map((d) => d.name).join('; ')}</div>}
                        {c.items.length > 0 && <div><span className="font-medium text-ink">Medicines: </span>{c.items.map((i) => i.medicineName).join(', ')}</div>}
                        {c.clinicalNotes && <div><span className="font-medium text-ink">Notes: </span>{c.clinicalNotes}</div>}
                        {c.status === 'amended' && <Badge tone="warn">Amended</Badge>}
                        <Link to={`/consultations/${c.id}`} className="inline-block font-medium text-accent-ink hover:underline">Open record →</Link>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </Block>

          <Block title={`Previous prescriptions (${rxs.length})`}>
            {rxs.length === 0 ? <p className="text-sm text-ink-muted">No prescriptions yet</p> : (
              <ul className="space-y-2">
                {rxs.slice(0, 5).map((p) => (
                  <li key={p.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5 font-mono text-xs"><Pill className="size-3.5" aria-hidden />{p.number}</span><span className="text-xs text-ink-muted">{format(new Date(p.issuedAt), 'd MMM yyyy')}</span></div>
                    <div className="mt-1 text-xs text-ink-muted">{p.items.map((i) => `${i.medicineName}${i.strength ? ` ${i.strength}` : ''}`).join(', ')}</div>
                    {canRepeat && <Button type="button" size="sm" variant="secondary" className="mt-2" onClick={() => onRepeat(p.items, p.number)}>Repeat these</Button>}
                  </li>
                ))}
              </ul>
            )}
          </Block>

          <Block title="Documents"><p className="flex items-center gap-2 text-sm text-ink-muted"><FileText className="size-4" aria-hidden />Document vault arrives in Release 2.0</p></Block>
        </>
      )}
    </div>
  );
}
