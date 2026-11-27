import { forwardRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PatientCard } from './PatientCard';
import type { Patient } from '../types';
import type { PatientStats } from '../usePatientStats';

interface Strong { matches: Patient[]; stats: Record<string, PatientStats>; acknowledged: boolean; proceedLabel: string; onProceed: () => void }

/** Strong signal (same phone or national id): block-and-warn, proceeding needs an explicit confirmation. */
export const StrongDuplicatePanel = forwardRef<HTMLDivElement, Strong>(({ matches, stats, acknowledged, proceedLabel, onProceed }, ref) => (
  <div ref={ref} role="alert" className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-4">
    <div className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-400"><AlertTriangle className="size-4" aria-hidden />This phone number or ID already belongs to a patient</div>
    <p className="mt-1 text-sm text-ink-muted">Check whether this is the same person before saving.</p>
    <div className="mt-3 space-y-2">{matches.map((p) => <PatientCard key={p.id} patient={p} stats={stats[p.id]} newTab />)}</div>
    <div className="mt-3 text-sm">
      {acknowledged ? <span className="font-medium text-ink-muted">You chose to continue. Save when ready.</span>
        : <Button type="button" variant="secondary" size="sm" onClick={onProceed}>{proceedLabel}</Button>}
    </div>
  </div>
));
StrongDuplicatePanel.displayName = 'StrongDuplicatePanel';

/** Moderate signal (same normalised name and birth year): inline warning, never blocks. */
export function ModerateDuplicateNote({ matches }: { matches: Patient[] }) {
  if (matches.length === 0) return null;
  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
      <span className="font-medium">Possible duplicate: </span>
      {matches.map((p, i) => <span key={p.id}>{i > 0 && ', '}<a href={`/patients/${p.id}`} target="_blank" rel="noopener noreferrer" className="text-accent-ink hover:underline">{p.name} ({p.mrn})</a></span>)}
      <span className="text-ink-muted"> has the same name and birth year.</span>
    </div>
  );
}

/** Weak signal (same name only): a passive list, no interruption. */
export function SimilarPatients({ matches, stats }: { matches: Patient[]; stats: Record<string, PatientStats> }) {
  if (matches.length === 0) return null;
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <h3 className="text-sm font-semibold">Similar patients</h3>
      <p className="mb-3 mt-0.5 text-xs text-ink-muted">Same name, for your information.</p>
      <div className="space-y-2">{matches.map((p) => <PatientCard key={p.id} patient={p} stats={stats[p.id]} newTab />)}</div>
    </div>
  );
}
