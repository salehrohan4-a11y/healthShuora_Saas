import { addDays, format, startOfWeek } from 'date-fns';
import { cn } from '@/lib/cn';
import { computeSlots, sessionsFor } from '@/features/appointments/availability';
import type { Appointment } from '@/features/appointments/types';
import { dateKey, fmtTime, todayStr } from '@/features/appointments/utils';
import type { BookableDoctor } from '../mock';

/** The next four weeks as the booking screen will see them: hours, leave, custom days and how full each day is. */
export function SchedulePreview({ doctor, appointments, weeks = 4 }: { doctor: BookableDoctor; appointments: Appointment[]; weeks?: number }) {
  const start = startOfWeek(new Date(), { weekStartsOn: 1 });
  const today = todayStr();
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  const mine = appointments.filter((a) => a.doctorId === doctor.id);
  return (
    <div role="grid" aria-label="Availability for the next four weeks" className="overflow-x-auto">
      <div className="grid min-w-[620px] grid-cols-7 gap-1.5 text-center text-xs font-medium text-ink-muted">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-1">{d}</div>)}</div>
      <div className="grid min-w-[620px] grid-cols-7 gap-1.5">
        {days.map((d) => {
          const key = dateKey(d);
          const ex = doctor.exceptions.find((e) => e.date === key);
          const sessions = sessionsFor({ ...doctor, isActive: true }, key);
          const slots = computeSlots({ ...doctor, isActive: true }, key, mine);
          const booked = slots.filter((s) => s.reason === 'taken').length;
          const kind = ex?.type === 'unavailable' ? 'leave' : ex?.type === 'custom' ? 'custom' : sessions.length ? 'open' : 'off';
          return (
            <div key={key} role="gridcell" title={ex?.reason ?? undefined}
              className={cn('min-h-[74px] rounded-lg border p-1.5 text-left text-[11px] leading-tight',
                kind === 'leave' && 'border-red-500/40 bg-red-500/10', kind === 'custom' && 'border-amber-500/40 bg-amber-500/10', kind === 'open' && 'border-border bg-surface', kind === 'off' && 'border-transparent bg-canvas text-ink-muted',
                key === today && 'ring-2 ring-accent', key < today && 'opacity-50')}>
              <div className="flex items-center justify-between"><span className="font-semibold">{format(d, 'd')}<span className="ml-1 font-normal text-ink-muted">{d.getDate() === 1 ? format(d, 'MMM') : ''}</span></span></div>
              {kind === 'leave' && <div className="mt-1 font-medium text-red-600 dark:text-red-400">Leave</div>}
              {kind === 'off' && <div className="mt-1">Off</div>}
              {(kind === 'open' || kind === 'custom') && (
                <>
                  <div className="mt-1 text-ink-muted">{sessions.map((s) => `${fmtTime(s.start).replace(':00', '')}–${fmtTime(s.end).replace(':00', '')}`).join(', ')}</div>
                  <div className={cn('mt-0.5 font-medium', booked > 0 && 'text-accent-ink')}>{booked}/{slots.length} booked</div>
                  {kind === 'custom' && <div className="text-amber-700 dark:text-amber-400">Custom</div>}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
