import { useMemo, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { usePatientsStore, type Patient } from '@/features/patients/patients.store';
import { QuickRegisterModal } from './QuickRegisterModal';

interface Props { value: string; onChange: (id: string) => void; error?: string }

export function PatientCombobox({ value, onChange, error }: Props) {
  const allPatients = usePatientsStore((s) => s.patients);
  const patients = useMemo(() => allPatients.filter((p) => !p.isDeleted), [allPatients]); // soft-deleted patients vanish from the combobox
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [registering, setRegistering] = useState(false);
  const selected = allPatients.find((p) => p.id === value);

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (t ? patients.filter((p) => p.name.toLowerCase().includes(t) || p.phone.includes(t) || p.mrn.toLowerCase().includes(t)) : patients).slice(0, 6);
  }, [patients, q]);

  const pick = (p: Patient) => { onChange(p.id); setQ(''); setOpen(false); };

  if (selected) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2">
        <div className="leading-tight">
          <div className="text-sm font-medium">{selected.name}</div>
          <div className="text-xs text-ink-muted">{selected.mrn} · {selected.age} y · {selected.phone}{selected.noShowCount > 0 && ` · ${selected.noShowCount} no-show`}</div>
        </div>
        <button type="button" aria-label="Change patient" onClick={() => onChange('')} className="rounded p-1 text-ink-muted hover:text-ink"><X className="size-4" /></button>
      </div>
    );
  }

  return (
    <div className="relative">
      <Input role="combobox" aria-expanded={open} aria-controls="patient-list" aria-invalid={!!error} placeholder="Search by name, phone or MRN…" value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, matches.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
          if (e.key === 'Enter' && open && matches[active]) { e.preventDefault(); pick(matches[active]); }
        }} />
      {open && (
        <ul id="patient-list" role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-border bg-surface py-1 shadow-card">
          {matches.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active} onMouseDown={() => pick(p)}
              className={`cursor-pointer px-3 py-2 text-sm ${i === active ? 'bg-accent-soft' : ''}`}>
              <div className="font-medium">{p.name}</div>
              <div className="text-xs text-ink-muted">{p.mrn} · {p.age} y · {p.phone}</div>
            </li>
          ))}
          {matches.length === 0 && <li className="px-3 py-2 text-sm text-ink-muted">No patient found</li>}
          <li className="border-t border-border p-1">
            <Button type="button" variant="ghost" size="sm" className="w-full justify-start" onMouseDown={() => setRegistering(true)}><UserPlus className="size-4" />Register new patient</Button>
          </li>
        </ul>
      )}
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
      <QuickRegisterModal open={registering} onClose={() => setRegistering(false)} onDone={(p) => { setRegistering(false); pick(p); }} />
    </div>
  );
}
