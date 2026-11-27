import { useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { VITAL_KEYS, VITAL_META } from '../reference';
import type { VitalKey } from '../types';
import { computeBmi, isValidVitalInput, vitalWarnings } from '../validation';

interface Props { vitals: Record<VitalKey, string>; onChange: (v: Record<VitalKey, string>) => void; readOnly: boolean }

export function VitalsRow({ vitals, onChange, readOnly }: Props) {
  const [rejected, setRejected] = useState<VitalKey | null>(null);
  const warnings = vitalWarnings(vitals);
  const bmi = computeBmi(vitals);
  const set = (key: VitalKey, value: string) => {
    if (!isValidVitalInput(value)) { setRejected(key); setTimeout(() => setRejected(null), 2500); return; } // negatives and letters are physically impossible
    setRejected(null); onChange({ ...vitals, [key]: value });
  };
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {VITAL_KEYS.map((k) => {
          const m = VITAL_META[k];
          const warn = warnings.some((w) => w.key === k);
          return (
            <div key={k}>
              <label htmlFor={`v-${k}`} className="mb-1 block text-xs font-medium">{m.label} <span className="font-normal text-ink-muted">{m.unit}</span></label>
              <Input id={`v-${k}`} inputMode="decimal" value={vitals[k]} readOnly={readOnly} aria-invalid={warn || rejected === k} onChange={(e) => set(k, e.target.value)}
                className={warn ? 'border-amber-500 focus:border-amber-500 focus:ring-amber-500/40' : ''} />
              {rejected === k && <p className="mt-1 text-[11px] text-red-500">Numbers only</p>}
            </div>
          );
        })}
        <div>
          <div className="mb-1 text-xs font-medium">BMI <span className="font-normal text-ink-muted">kg/m²</span></div>
          <div className="flex h-10 items-center rounded-lg border border-border bg-canvas px-3 text-sm font-semibold" aria-label="Computed BMI">{bmi ?? '—'}</div>
        </div>
      </div>
      {warnings.length > 0 && (
        <ul className="mt-3 space-y-1" role="status">
          {warnings.map((w) => <li key={w.key} className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-400"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />{w.message}</li>)}
        </ul>
      )}
    </div>
  );
}
