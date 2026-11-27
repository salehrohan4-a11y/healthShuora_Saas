import { Clock } from 'lucide-react';
import { cn } from '@/lib/cn';
import { ActionMenu, type MenuItem } from '@/components/ui/ActionMenu';
import { useCan } from '@/hooks/useCan';
import { StatusBadge } from './StatusBadge';
import type { QueueToken, TokenAction } from '../types';
import { genderShort, isActive, minutesSince } from '../utils';

interface Props { token: QueueToken; now: number; selected?: boolean; onOpen: (t: QueueToken) => void; onAction: (a: TokenAction, t: QueueToken) => void }

export function TokenCard({ token, now, selected, onOpen, onAction }: Props) {
  const canCall = useCan('queue:call_next');
  const canManage = useCan('queue:issue_token');
  const items: MenuItem[] = [];
  if (token.status === 'called' && canCall) items.push({ label: 'Skip', onClick: () => onAction('skip', token) });
  if (token.status === 'skipped' && canCall) items.push({ label: 'Recall', onClick: () => onAction('recall', token) });
  if (['waiting', 'skipped'].includes(token.status) && canManage) {
    items.push({ label: 'Cancel token', danger: true, onClick: () => onAction('cancel', token) });
    items.push({ label: 'Mark no-show', danger: true, onClick: () => onAction('no_show', token) });
  }
  const showWait = ['waiting', 'called', 'skipped'].includes(token.status);

  return (
    <div role="button" tabIndex={0} onClick={() => onOpen(token)}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(token); } }}
      className={cn('cursor-pointer rounded-lg border bg-surface p-3 transition hover:border-accent',
        selected ? 'border-accent ring-2 ring-accent/30' : 'border-border',
        token.status === 'completed' && 'opacity-70',
        isActive(token) && 'border-l-4 border-l-accent')}>
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-base font-bold tracking-tight">{token.code}</span>
        <div className="flex items-center gap-1">
          <StatusBadge status={token.status} />
          <ActionMenu items={items} label={`Actions for ${token.code}`} />
        </div>
      </div>
      <div className="mt-1.5 text-sm font-medium">{token.patientName}</div>
      <div className="mt-0.5 flex items-center justify-between text-xs text-ink-muted">
        <span>{token.age} y · {genderShort[token.gender]}</span>
        {showWait && <span className="inline-flex items-center gap-1"><Clock className="size-3" aria-hidden />{minutesSince(token.issuedAt, now)} min</span>}
      </div>
    </div>
  );
}
