import { addDays, format } from 'date-fns';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import type { ConsultationContent, TestAdvised } from '../types';

export function TestsAdvised({ tests, onChange, readOnly }: { tests: TestAdvised[]; onChange: (t: TestAdvised[]) => void; readOnly: boolean }) {
  const update = (i: number, p: Partial<TestAdvised>) => onChange(tests.map((t, k) => (k === i ? { ...t, ...p } : t)));
  return (
    <div>
      {tests.length === 0 && readOnly && <p className="text-sm text-ink-muted">No tests advised.</p>}
      <ul className="space-y-2">
        {tests.map((t, i) => (
          <li key={i} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1.5fr_1fr_120px_1.2fr_auto]">
            <Input aria-label={`Test ${i + 1} name`} placeholder="Test, e.g. CBC" value={t.name} readOnly={readOnly} onChange={(e) => update(i, { name: e.target.value })} />
            <Input aria-label={`Test ${i + 1} category`} placeholder="Category" value={t.category ?? ''} readOnly={readOnly} onChange={(e) => update(i, { category: e.target.value })} />
            <Select aria-label={`Test ${i + 1} urgency`} value={t.urgency} disabled={readOnly} onChange={(e) => update(i, { urgency: e.target.value as 'routine' | 'urgent' })}><option value="routine">Routine</option><option value="urgent">Urgent</option></Select>
            <Input aria-label={`Test ${i + 1} notes`} placeholder="Notes" value={t.notes ?? ''} readOnly={readOnly} onChange={(e) => update(i, { notes: e.target.value })} />
            {!readOnly && <Button type="button" variant="ghost" size="sm" aria-label={`Remove test ${i + 1}`} onClick={() => onChange(tests.filter((_, k) => k !== i))}><Trash2 className="size-4" /></Button>}
          </li>
        ))}
      </ul>
      {!readOnly && <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => onChange([...tests, { name: '', urgency: 'routine' }])}><Plus className="size-4" />Add test</Button>}
    </div>
  );
}

/** Supplying "after days" derives the date from the consultation date (blueprint 23.2). */
export function FollowUpFields({ value, onChange, startedAt, readOnly }: { value: ConsultationContent['followUp']; onChange: (v: ConsultationContent['followUp']) => void; startedAt: number; readOnly: boolean }) {
  const derive = (days: string) => (/^\d+$/.test(days) && Number(days) > 0 ? format(addDays(new Date(startedAt), Number(days)), 'yyyy-MM-dd') : '');
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div><label htmlFor="fu-days" className="mb-1.5 block text-sm font-medium">After (days)</label>
        <Input id="fu-days" inputMode="numeric" value={value.afterDays} readOnly={readOnly} onChange={(e) => { const d = e.target.value.replace(/\D/g, ''); onChange({ ...value, afterDays: d, date: d ? derive(d) : value.date }); }} /></div>
      <div><label htmlFor="fu-date" className="mb-1.5 block text-sm font-medium">Follow-up date</label>
        <Input id="fu-date" type="date" min={format(new Date(startedAt), 'yyyy-MM-dd')} value={value.date} readOnly={readOnly} onChange={(e) => onChange({ ...value, date: e.target.value, afterDays: '' })} /></div>
      <div><label htmlFor="fu-ins" className="mb-1.5 block text-sm font-medium">Instructions</label>
        <Input id="fu-ins" maxLength={300} value={value.instructions} readOnly={readOnly} onChange={(e) => onChange({ ...value, instructions: e.target.value })} /></div>
    </div>
  );
}
