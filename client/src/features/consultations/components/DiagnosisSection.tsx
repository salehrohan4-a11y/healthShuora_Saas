import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { COMMON_DIAGNOSES, searchIcd } from '../reference';
import type { Diagnosis, DiagnosisType } from '../types';

interface Props { diagnoses: Diagnosis[]; onChange: (d: Diagnosis[]) => void; recents: { name: string; code?: string }[]; readOnly: boolean; error?: string }

export function DiagnosisSection({ diagnoses, onChange, recents, readOnly, error }: Props) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const options = useMemo(() => {
    const taken = new Set(diagnoses.map((d) => d.name));
    const base = text.trim().length >= 2 ? searchIcd(text).map((d) => ({ name: d.name, code: d.code })) : [...recents.slice(0, 4), ...COMMON_DIAGNOSES.map((d) => ({ name: d.name, code: d.code }))];
    const seen = new Set<string>();
    return base.filter((o) => !taken.has(o.name) && !seen.has(o.name) && seen.add(o.name)).slice(0, 8);
  }, [text, diagnoses, recents]);

  const add = (name: string, code?: string) => {
    const n = name.trim();
    if (n.length < 2 || n.length > 200 || diagnoses.some((d) => d.name === n)) return;
    onChange([...diagnoses, { name: n, icd10Code: code, type: diagnoses.length === 0 ? 'primary' : 'secondary' }]);
    setText(''); setActive(0);
  };
  const update = (i: number, patch: Partial<Diagnosis>) => onChange(diagnoses.map((d, k) => (k === i ? { ...d, ...patch } : d)));

  return (
    <div>
      {!readOnly && (
        <div className="relative">
          <Input role="combobox" aria-expanded={open} aria-label="Add diagnosis" aria-invalid={!!error} placeholder="Search diagnosis or ICD-10 code, or type your own and press Enter" value={text}
            onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, options.length - 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
              if (e.key === 'Enter') { e.preventDefault(); if (text.trim().length >= 2 && !options[active]) add(text); else if (options[active] && (text.trim() === '' || options[active].name.toLowerCase().includes(text.trim().toLowerCase()) || options[active].code?.toLowerCase().startsWith(text.trim().toLowerCase()))) add(options[active].name, options[active].code); else add(text); }
            }} />
          {open && options.length > 0 && (
            <ul role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-surface py-1 shadow-card">
              {text.trim() === '' && <li className="px-3 py-1 text-[11px] uppercase tracking-wide text-ink-muted">Recent and common</li>}
              {options.map((o, i) => (
                <li key={o.name} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); add(o.name, o.code); }} className={`flex cursor-pointer justify-between gap-3 px-3 py-2 text-sm ${i === active ? 'bg-accent-soft' : ''}`}>
                  <span>{o.name}</span>{o.code && <span className="font-mono text-xs text-ink-muted">{o.code}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {error && <p className="mt-1.5 text-xs text-red-500">{error}</p>}
      {diagnoses.length === 0 && readOnly && <p className="text-sm text-ink-muted">No diagnosis recorded</p>}
      <ul className="mt-3 space-y-2">
        {diagnoses.map((d, i) => (
          <li key={d.name} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1.4fr_140px_1fr_auto] sm:items-center">
            <div className="text-sm font-medium">{d.name}{d.icd10Code && <span className="ml-2 font-mono text-xs font-normal text-ink-muted">{d.icd10Code}</span>}</div>
            <Select aria-label={`Type of ${d.name}`} value={d.type} disabled={readOnly} onChange={(e) => update(i, { type: e.target.value as DiagnosisType })}>
              <option value="primary">Primary</option><option value="secondary">Secondary</option><option value="provisional">Provisional</option><option value="differential">Differential</option>
            </Select>
            <Input aria-label={`Notes for ${d.name}`} placeholder="Notes (optional)" value={d.notes ?? ''} readOnly={readOnly} onChange={(e) => update(i, { notes: e.target.value })} />
            {!readOnly && <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${d.name}`} onClick={() => onChange(diagnoses.filter((_, k) => k !== i))}><Trash2 className="size-4" /></Button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
