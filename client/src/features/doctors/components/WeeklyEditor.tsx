import { Plus, Trash2, Copy } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import type { Session } from '../mock';
import { DAY_NAMES, DAY_ORDER, MAX_SESSIONS_PER_DAY, slotsInSessions, validateSessions } from '../schedule';

interface Props { weekly: Record<number, Session[]>; onChange: (w: Record<number, Session[]>) => void; slot: number; buffer: number; readOnly?: boolean; showSlots?: boolean }

const time = 'h-9 rounded-md border border-border bg-surface px-2 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/40 disabled:opacity-60';

/** Seven rows, up to two sessions each. The slots count is the exact number the booking algorithm will offer. */
export function WeeklyEditor({ weekly, onChange, slot, buffer, readOnly, showSlots = true }: Props) {
  const set = (day: number, sessions: Session[]) => onChange({ ...weekly, [day]: sessions });
  const patch = (day: number, i: number, p: Partial<Session>) => set(day, weekly[day].map((s, k) => (k === i ? { ...s, ...p } : s)));
  return (
    <ul className="divide-y divide-border rounded-lg border border-border" aria-label="Weekly hours">
      {DAY_ORDER.map((day) => {
        const sessions = weekly[day] ?? [];
        const open = sessions.length > 0;
        const problem = open ? validateSessions(sessions) : null;
        const slots = open && !problem ? slotsInSessions(sessions, slot, buffer) : 0;
        return (
          <li key={day} className="grid gap-2 p-3 sm:grid-cols-[130px_1fr_auto] sm:items-center">
            <label className={cn('flex items-center gap-2 text-sm font-medium', readOnly && 'opacity-80')}>
              <input type="checkbox" className="size-4 accent-[var(--accent)]" disabled={readOnly} checked={open} onChange={(e) => set(day, e.target.checked ? [{ start: '09:00', end: '13:00' }] : [])} />{DAY_NAMES[day]}
            </label>
            <div>
              {!open ? <span className="text-sm text-ink-muted">Closed</span> : (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {sessions.map((s, i) => (
                    <span key={i} className="flex items-center gap-1.5">
                      <input type="time" aria-label={`${DAY_NAMES[day]} session ${i + 1} start`} className={time} disabled={readOnly} value={s.start} onChange={(e) => patch(day, i, { start: e.target.value })} />
                      <span className="text-ink-muted">to</span>
                      <input type="time" aria-label={`${DAY_NAMES[day]} session ${i + 1} end`} className={time} disabled={readOnly} value={s.end} onChange={(e) => patch(day, i, { end: e.target.value })} />
                      {!readOnly && <button type="button" aria-label={`Remove session ${i + 1} on ${DAY_NAMES[day]}`} className="rounded p-1 text-ink-muted hover:text-red-600" onClick={() => set(day, sessions.filter((_, k) => k !== i))}><Trash2 className="size-4" /></button>}
                    </span>
                  ))}
                  {!readOnly && sessions.length < MAX_SESSIONS_PER_DAY && <Button type="button" variant="ghost" size="sm" onClick={() => set(day, [...sessions, { start: '17:00', end: '21:00' }])}><Plus className="size-4" />Second session</Button>}
                </div>
              )}
              {problem && <p role="alert" className="mt-1 text-xs text-red-500">{problem}</p>}
              {showSlots && open && !problem && slots === 0 && <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">These hours are shorter than one slot, so nothing can be booked.</p>}
            </div>
            <div className="flex items-center gap-2">
              {showSlots && open && !problem && <Badge tone="neutral">{slots} slot{slots === 1 ? '' : 's'}</Badge>}
              {open && !readOnly && !problem && <Button type="button" variant="ghost" size="sm" title="Copy these hours to Monday-Friday" onClick={() => onChange({ ...weekly, 1: sessions.map((s) => ({ ...s })), 2: sessions.map((s) => ({ ...s })), 3: sessions.map((s) => ({ ...s })), 4: sessions.map((s) => ({ ...s })), 5: sessions.map((s) => ({ ...s })) })}><Copy className="size-4" />Mon–Fri</Button>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
