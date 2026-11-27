import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { Can } from '@/components/Can';
import type { BookableDoctor } from '@/features/doctors/mock';
import { computeSlots } from '../availability';
import { useAppointmentsStore } from '../appointments.store';
import { fmtTime } from '../utils';

interface Props {
  doctor: BookableDoctor; date: string; selected: string; onSelect: (time: string) => void;
  ignoreId?: string; conflictTime?: string; refreshKey?: number;
}

const reasonText = { taken: 'Already booked', past: 'Time has passed', daily_limit_reached: 'Daily limit reached' } as const;

export function SlotGrid({ doctor, date, selected, onSelect, ignoreId, conflictTime, refreshKey = 0 }: Props) {
  const appointments = useAppointmentsStore((s) => s.appointments);
  const [loading, setLoading] = useState(true);

  // availability is computed on demand; the short delay mirrors GET /doctors/:id/slots?date=
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 250);
    return () => clearTimeout(t);
  }, [doctor.id, date, refreshKey]);

  const slots = useMemo(
    () => computeSlots(doctor, date, appointments.filter((a) => a.id !== ignoreId)),
    [doctor, date, appointments, ignoreId],
  );

  if (loading) {
    return <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-busy>{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-border" />)}</div>;
  }
  if (slots.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-ink-muted">
        This doctor has no availability on the selected date.
        <Can permission="doctor:availability">
          <div className="mt-2"><Link to={`/doctors/${doctor.id}/availability`} className="font-medium text-accent-ink hover:underline">Edit availability</Link></div>
        </Can>
      </div>
    );
  }
  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="listbox" aria-label="Available slots">
        {slots.map((s) => (
          <button key={s.start} type="button" role="option" aria-selected={selected === s.start} disabled={!s.available}
            title={s.available ? undefined : reasonText[s.reason ?? 'taken']} onClick={() => onSelect(s.start)}
            className={cn('h-10 rounded-lg border text-sm font-medium transition',
              s.available ? 'border-border bg-surface hover:border-accent' : 'cursor-not-allowed border-transparent bg-canvas text-ink-muted line-through',
              selected === s.start && 'border-primary bg-primary text-primary-fg hover:border-primary',
              conflictTime === s.start && 'animate-pulse border-red-500 ring-2 ring-red-500/40')}>
            {fmtTime(s.start)}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-muted">{doctor.slotDurationMinutes}-minute slots · crossed-out times are booked or unavailable</p>
    </div>
  );
}
