import { useMemo, useState } from 'react';
import { History, Plus, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useDebounce } from '@/hooks/useDebounce';
import { blankItem, newItemId, useConsultationsStore } from '../consultations.store';
import { useMedicineContext } from '../hooks';
import { FORMS, FREQUENCIES, ROUTES, TIMINGS, searchMedicines } from '../reference';
import type { PrescriptionItem } from '../types';
import { itemBlank, itemIncomplete } from '../validation';

interface Props { items: PrescriptionItem[]; onChange: (i: PrescriptionItem[]) => void; doctorId: string; patientId: string; readOnly: boolean; error?: string; attempted: boolean }

function MedicineInput({ item, doctorId, readOnly, onPick, onName }: { item: PrescriptionItem; doctorId: string; readOnly: boolean; onPick: (m: ReturnType<typeof searchMedicines>[number]) => void; onName: (n: string) => void }) {
  const ctx = useMedicineContext(doctorId);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const q = useDebounce(item.medicineName, 250); // keystroke to results stays under the 200 ms budget; no request per keystroke
  const results = useMemo(() => (open ? searchMedicines(q, ctx) : []), [q, ctx, open]);
  return (
    <div className="relative">
      <Input role="combobox" aria-expanded={open && results.length > 0} aria-label="Medicine name" placeholder="Medicine (type 2+ letters; free text is fine)" value={item.medicineName} readOnly={readOnly} maxLength={160}
        onChange={(e) => { onName(e.target.value); setOpen(true); setActive(0); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
          if (e.key === 'Enter' && results[active]) { e.preventDefault(); onPick(results[active]); setOpen(false); }
        }} />
      {open && results.length > 0 && (
        <ul role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-surface py-1 shadow-card">
          {results.map((m, i) => (
            <li key={m.id} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); onPick(m); setOpen(false); }} className={`flex cursor-pointer justify-between gap-3 px-3 py-2 text-sm ${i === active ? 'bg-accent-soft' : ''}`}>
              <span>{m.name}</span><span className="text-xs text-ink-muted">{[m.strength, m.form].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PrescriptionBuilder({ items, onChange, doctorId, patientId, readOnly, error, attempted }: Props) {
  const prescriptions = useConsultationsStore((s) => s.prescriptions);
  const favourites = useConsultationsStore((s) => s.favourites).filter((f) => f.doctorId === doctorId);
  const saveFavourite = useConsultationsStore((s) => s.saveFavourite);
  const [favName, setFavName] = useState('');
  const [savingFav, setSavingFav] = useState(false);
  const [note, setNote] = useState('');

  const last = useMemo(() => prescriptions.filter((p) => p.patientId === patientId).sort((a, b) => b.issuedAt - a.issuedAt)[0], [prescriptions, patientId]);
  const clean = (list: PrescriptionItem[]) => list.map((i) => ({ ...i, id: newItemId() }));
  const append = (list: PrescriptionItem[]) => onChange([...items.filter((i) => !itemBlank(i)), ...clean(list)]);
  const update = (id: string, patch: Partial<PrescriptionItem>) => onChange(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const repeat = () => { if (last) { append(last.items); setNote(`Loaded ${last.items.length} item(s) from ${last.number}. Review and edit before completing.`); } };
  const insertFav = (id: string) => { const f = favourites.find((x) => x.id === id); if (f) { append(f.items); setNote(`Inserted "${f.name}".`); } };
  const saveSet = () => { if (favName.trim().length < 2) return; saveFavourite(favName, doctorId, items); setNote(`Saved "${favName.trim()}" as a favourite set.`); setFavName(''); setSavingFav(false); };

  return (
    <div>
      {!readOnly && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" size="sm" disabled={!last} title={last ? `Most recent: ${last.number}` : 'No previous prescription for this patient'} onClick={repeat}><History className="size-4" />Repeat previous prescription</Button>
          {favourites.length > 0 && (
            <Select aria-label="Insert favourite set" value="" onChange={(e) => insertFav(e.target.value)} className="h-8 text-xs"><option value="">Insert favourite set…</option>{favourites.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.items.length})</option>)}</Select>
          )}
          {items.some((i) => !itemBlank(i)) && !savingFav && <Button type="button" variant="ghost" size="sm" onClick={() => setSavingFav(true)}><Star className="size-4" />Save as favourite</Button>}
          {savingFav && (
            <span className="flex items-center gap-1.5"><Input aria-label="Favourite set name" placeholder="Set name, e.g. URTI adult" className="h-8 w-48 text-xs" value={favName} onChange={(e) => setFavName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveSet(); } }} />
              <Button type="button" size="sm" onClick={saveSet}>Save</Button><Button type="button" size="sm" variant="ghost" onClick={() => setSavingFav(false)}>Cancel</Button></span>
          )}
        </div>
      )}
      {note && <p role="status" className="mb-3 text-xs text-ink-muted">{note}</p>}
      {items.length === 0 && <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-ink-muted">{readOnly ? 'No medicines prescribed.' : 'No medicines yet. Add one, repeat the previous prescription, or insert a favourite set.'}</p>}

      <ul className="space-y-3">
        {items.map((it, n) => {
          const bad = attempted && !itemBlank(it) && itemIncomplete(it);
          return (
            <li key={it.id} className={`rounded-lg border p-3 ${bad ? 'border-red-500/60' : 'border-border'}`}>
              <div className="mb-2 flex items-center justify-between"><span className="text-xs font-medium text-ink-muted">Medicine {n + 1}</span>
                {!readOnly && <Button type="button" variant="ghost" size="sm" aria-label={`Remove medicine ${n + 1}`} onClick={() => onChange(items.filter((i) => i.id !== it.id))}><Trash2 className="size-4" /></Button>}</div>
              <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr]">
                <MedicineInput item={it} doctorId={doctorId} readOnly={readOnly} onName={(name) => update(it.id, { medicineName: name, medicineId: undefined })} onPick={(m) => update(it.id, { medicineName: m.name, medicineId: m.id, strength: m.strength ?? '', form: m.form ?? '' })} />
                <Input aria-label="Strength" placeholder="Strength" value={it.strength} readOnly={readOnly} onChange={(e) => update(it.id, { strength: e.target.value })} />
                <Select aria-label="Form" value={it.form} disabled={readOnly} onChange={(e) => update(it.id, { form: e.target.value })}><option value="">Form</option>{FORMS.map((f) => <option key={f} value={f}>{f}</option>)}</Select>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-4">
                <Input aria-label="Dosage" placeholder="Dosage, e.g. 1 tablet" value={it.dosage} readOnly={readOnly} onChange={(e) => update(it.id, { dosage: e.target.value })} aria-invalid={bad && !it.dosage.trim()} />
                <Input aria-label="Frequency" list="rx-frequencies" placeholder="Frequency, e.g. BD" value={it.frequency} readOnly={readOnly} onChange={(e) => update(it.id, { frequency: e.target.value })} aria-invalid={bad && !it.frequency.trim()} />
                <Input aria-label="Duration" placeholder="Duration, e.g. 5 days" value={it.duration} readOnly={readOnly} onChange={(e) => update(it.id, { duration: e.target.value })} aria-invalid={bad && !it.duration.trim()} />
                <Select aria-label="Timing" value={it.timing} disabled={readOnly} onChange={(e) => update(it.id, { timing: e.target.value })}>{TIMINGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_2fr_1fr]">
                <Select aria-label="Route" value={it.route} disabled={readOnly} onChange={(e) => update(it.id, { route: e.target.value })}>{ROUTES.map((r) => <option key={r} value={r}>{r}</option>)}</Select>
                <Input aria-label="Instructions" placeholder="Instructions (optional)" maxLength={300} value={it.instructions} readOnly={readOnly} onChange={(e) => update(it.id, { instructions: e.target.value })} />
                <Input aria-label="Quantity" placeholder="Quantity" value={it.quantity} readOnly={readOnly} onChange={(e) => update(it.id, { quantity: e.target.value })} />
              </div>
              {bad && <p className="mt-2 text-xs text-red-500">Name, dosage, frequency and duration are all required.</p>}
            </li>
          );
        })}
      </ul>
      <datalist id="rx-frequencies">{FREQUENCIES.map((f) => <option key={f} value={f} />)}</datalist>
      {!readOnly && <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => onChange([...items, blankItem()])}><Plus className="size-4" />Add medicine</Button>}
      {error && <p className="mt-2 text-xs text-red-500">{error}</p>}
    </div>
  );
}
