import type { QueueToken, TokenStatus } from '../types';

const order: { key: TokenStatus; label: string }[] = [
  { key: 'waiting', label: 'Waiting' }, { key: 'called', label: 'Called' }, { key: 'in_consultation', label: 'In consultation' },
  { key: 'completed', label: 'Completed' }, { key: 'skipped', label: 'Skipped' }, { key: 'cancelled', label: 'Cancelled' },
];

export function StatusFooter({ tokens }: { tokens: QueueToken[] }) {
  return (
    <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm">
      {order.map(({ key, label }) => (
        <div key={key} className="flex items-center gap-2">
          <span className="text-ink-muted">{label}</span>
          <span className="font-semibold">{tokens.filter((t) => t.status === key).length}</span>
        </div>
      ))}
    </div>
  );
}
