import { AlertTriangle } from 'lucide-react';
import { Badge, type Tone } from '@/components/ui/Badge';
import type { Allergy } from '../types';

const tone: Record<Allergy['severity'], Tone> = { severe: 'danger', moderate: 'warn', mild: 'neutral', unknown: 'neutral' };

/** Allergies are a safety signal: shown on the profile strip and every clinical screen (blueprint 19.3.3). */
export function AllergyChips({ allergies, empty = true }: { allergies: Allergy[]; empty?: boolean }) {
  if (allergies.length === 0) return empty ? <span className="text-xs text-ink-muted">No allergies recorded</span> : null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Allergies">
      <AlertTriangle className="size-4 text-red-500" aria-hidden />
      {allergies.map((a) => (
        <Badge key={a.substance} tone={tone[a.severity]} title={a.reaction ? `${a.reaction} (${a.severity})` : a.severity}>
          {a.substance}{a.severity === 'severe' && ' · severe'}
        </Badge>
      ))}
    </div>
  );
}
