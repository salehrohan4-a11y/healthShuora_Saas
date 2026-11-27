import { useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Can } from '@/components/Can';
import { TokenCard } from './TokenCard';
import type { QueueDoctor, QueueToken, TokenAction } from '../types';
import { estimateWait, isActive, waitText } from '../utils';

interface Props {
  doctor: QueueDoctor; tokens: QueueToken[]; now: number; selectedId?: string | null; defaultOpen?: boolean;
  onOpen: (t: QueueToken) => void; onAction: (a: TokenAction, t: QueueToken) => void; onIssue: (doctorId: string) => void;
}

export function DoctorColumn({ doctor, tokens, now, selectedId, defaultOpen = true, onOpen, onAction, onIssue }: Props) {
  const [open, setOpen] = useState(defaultOpen); // accordion on mobile only
  const mine = tokens.filter((t) => t.doctorId === doctor.id);
  const active = mine.filter(isActive);
  const waiting = mine.filter((t) => t.status === 'waiting').sort((a, b) => a.issuedAt - b.issuedAt);
  const skipped = mine.filter((t) => t.status === 'skipped');
  const completed = mine.filter((t) => t.status === 'completed').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  const queueEmpty = active.length + waiting.length + skipped.length === 0;
  const wait = estimateWait(doctor, mine);
  const card = (t: QueueToken) => <TokenCard key={t.id} token={t} now={now} selected={t.id === selectedId} onOpen={onOpen} onAction={onAction} />;

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-canvas md:w-80 md:shrink-0" aria-label={`${doctor.name} queue`}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="flex w-full items-start justify-between gap-3 border-b border-border bg-surface p-4 text-left md:pointer-events-none">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="rounded bg-navy-800 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white dark:bg-accent dark:text-navy-950">{doctor.code}</span>
            <span className="truncate font-semibold">{doctor.name}</span>
          </div>
          <div className="mt-1 text-xs text-ink-muted">{doctor.room} · {doctor.specialty}</div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div><div className="text-ink-muted">Now serving</div><div className="font-mono font-semibold">{active[0]?.code ?? '—'}</div></div>
            <div><div className="text-ink-muted">Est. wait</div><div className="font-semibold">{waitText(wait)}</div></div>
          </div>
        </div>
        <ChevronDown className={cn('mt-1 size-5 shrink-0 text-ink-muted transition md:hidden', open && 'rotate-180')} aria-hidden />
      </button>

      <div className={cn('space-y-2 p-3', !open && 'hidden md:block')}>
        {queueEmpty && (
          <div className="rounded-lg border border-dashed border-border bg-surface p-5 text-center text-sm text-ink-muted">
            No patients in the queue yet
            <Can permission="queue:issue_token">
              <div className="mt-3"><Button size="sm" variant="secondary" onClick={() => onIssue(doctor.id)}><Plus className="size-4" />Issue token</Button></div>
            </Can>
          </div>
        )}
        {active.map(card)}
        {waiting.map(card)}
        {skipped.map(card)}
        {!queueEmpty && (
          <Can permission="queue:issue_token">
            <Button size="sm" variant="ghost" className="w-full border border-dashed border-border" onClick={() => onIssue(doctor.id)}><Plus className="size-4" />Issue token</Button>
          </Can>
        )}
        {completed.length > 0 && (
          <details className="pt-1">
            <summary className="cursor-pointer select-none text-xs font-medium text-ink-muted">Completed today ({completed.length})</summary>
            <div className="mt-2 space-y-2">{completed.map(card)}</div>
          </details>
        )}
      </div>
    </section>
  );
}
