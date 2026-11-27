import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Can } from '@/components/Can';
import { StatusBadge } from './StatusBadge';
import type { QueueDoctor, QueueToken, TokenAction } from '../types';
import { clock, genderShort, minutesSince } from '../utils';

interface Props { token: QueueToken | null; doctor?: QueueDoctor; now: number; onClose: () => void; onAction: (a: TokenAction, t: QueueToken) => void }

const Row = ({ label, value }: { label: string; value?: string | number | null }) =>
  value ? <div className="flex justify-between gap-4 py-2 text-sm"><span className="text-ink-muted">{label}</span><span className="text-right font-medium">{value}</span></div> : null;

export function TokenDrawer({ token, doctor, now, onClose, onAction }: Props) {
  return (
    <Drawer open={!!token} onClose={onClose} title="Token details">
      {token && (
        <div className="space-y-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="font-mono text-4xl font-bold tracking-tight">{token.code}</div>
              <div className="mt-1 text-sm text-ink-muted">{doctor?.name} · {doctor?.room}</div>
            </div>
            <StatusBadge status={token.status} />
          </div>

          <div>
            <div className="text-lg font-semibold">{token.patientName}</div>
            <div className="text-sm text-ink-muted">{token.age} years · {genderShort[token.gender] === 'M' ? 'Male' : genderShort[token.gender] === 'F' ? 'Female' : 'Other'}</div>
            {token.allergies.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <AlertTriangle className="size-4 text-red-500" aria-label="Allergies" />
                {token.allergies.map((a) => <Badge key={a} tone="danger">{a}</Badge>)}
              </div>
            )}
          </div>

          <div className="divide-y divide-border rounded-lg border border-border px-4">
            <Row label="Reason for visit" value={token.reason} />
            <Row label="Issued at" value={clock(token.issuedAt)} />
            {['waiting', 'called', 'skipped'].includes(token.status) && <Row label="Waiting" value={`${minutesSince(token.issuedAt, now)} min`} />}
            <Row label="Called at" value={token.calledAt && clock(token.calledAt)} />
            <Row label="Consultation started" value={token.startedAt && clock(token.startedAt)} />
            <Row label="Completed at" value={token.completedAt && clock(token.completedAt)} />
            <Row label="Cancelled as" value={token.cancelReason === 'no_show' ? 'No-show' : token.cancelReason === 'left' ? 'Patient left' : undefined} />
          </div>

          <div className="flex flex-wrap gap-2">
            {token.status === 'called' && <Can permission="queue:call_next"><Button onClick={() => onAction('start', token)}>Start consultation</Button><Button variant="secondary" onClick={() => onAction('skip', token)}>Skip</Button></Can>}
            {token.status === 'in_consultation' && <Can permission="queue:call_next"><Button onClick={() => onAction('complete', token)}>Complete consultation</Button></Can>}
            {token.status === 'skipped' && <Can permission="queue:call_next"><Button onClick={() => onAction('recall', token)}>Recall</Button></Can>}
            {['waiting', 'skipped'].includes(token.status) && (
              <Can permission="queue:issue_token">
                <Button variant="secondary" onClick={() => onAction('no_show', token)}>Mark no-show</Button>
                <Button variant="danger" onClick={() => onAction('cancel', token)}>Cancel token</Button>
              </Can>
            )}
          </div>

          <Link to="/patients" className="inline-block text-sm font-medium text-accent-ink hover:underline">Open patient profile →</Link>
        </div>
      )}
    </Drawer>
  );
}
