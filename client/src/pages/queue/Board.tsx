import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Stethoscope } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Can } from '@/components/Can';
import { useQueue } from '@/features/queue/useQueue';
import { useQueueStore } from '@/features/queue/queue.store';
import { useTokenActions } from '@/features/queue/useTokenActions';
import { useNotice } from '@/features/queue/useNotice';
import { todayKey } from '@/features/queue/utils';
import { DoctorColumn } from '@/features/queue/components/DoctorColumn';
import { TokenDrawer } from '@/features/queue/components/TokenDrawer';
import { IssueTokenModal } from '@/features/queue/components/IssueTokenModal';
import { RefreshIndicator } from '@/features/queue/components/RefreshIndicator';
import { StatusFooter } from '@/features/queue/components/StatusFooter';
import { Notice } from '@/features/queue/components/Notice';
import type { QueueToken, TokenAction } from '@/features/queue/types';

export function Component() {
  const [date, setDate] = useState(todayKey());
  const [doctorId, setDoctorId] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [issue, setIssue] = useState<{ open: boolean; doctorId?: string }>({ open: false });
  const { notice, show } = useNotice();
  const { doctors, tokens, now, status, lastUpdated, refresh } = useQueue({ date, doctorId: doctorId || undefined });
  const { run } = useTokenActions(show);
  const storeDoctors = useQueueStore((s) => s.doctors);
  const allDoctors = useMemo(() => storeDoctors.filter((d) => d.availableToday), [storeDoctors]);

  const selected = useMemo(() => tokens.find((t) => t.id === openId) ?? null, [tokens, openId]);
  const waitingCount = tokens.filter((t) => t.status === 'waiting').length;
  const handle = (a: TokenAction, t: QueueToken) => { run(a, t); if (a === 'cancel' || a === 'no_show') setOpenId(null); };

  return (
    <>
      <PageHeader title="Live queue" description="Every waiting, in-consultation and completed token for the day, grouped by doctor."
        actions={
          <>
            <Link to="/queue/doctor"><Button variant="secondary"><Stethoscope className="size-4" />Doctor console</Button></Link>
            <Can permission="queue:issue_token"><Button onClick={() => setIssue({ open: true })}><Plus className="size-4" />Issue token</Button></Can>
          </>
        } />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value || todayKey())} aria-label="Date"
          className="h-10 rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/40" />
        <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label="Filter by doctor">
          <option value="">All doctors</option>
          {allDoctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Badge tone="accent" className="h-10 px-4 text-sm">{waitingCount} waiting</Badge>
        <div className="ml-auto"><RefreshIndicator status={status} lastUpdated={lastUpdated} now={now} onRefresh={() => void refresh()} /></div>
      </div>

      <Notice notice={notice} />

      {tokens.length === 0 && date !== todayKey() && (
        <div className="mb-4 rounded-lg border border-dashed border-border bg-surface p-4 text-sm text-ink-muted">
          No queue history for this date in the demo. Past days load from the server once the backend is connected.
        </div>
      )}

      <div className="flex flex-col gap-3 md:flex-row md:items-start md:gap-4 md:overflow-x-auto md:pb-3">
        {doctors.map((d, i) => (
          <DoctorColumn key={d.id} doctor={d} tokens={tokens} now={now} selectedId={openId} defaultOpen={i === 0}
            onOpen={(t) => setOpenId(t.id)} onAction={handle} onIssue={(id) => setIssue({ open: true, doctorId: id })} />
        ))}
      </div>

      <StatusFooter tokens={tokens} />

      <TokenDrawer token={selected} doctor={doctors.find((d) => d.id === selected?.doctorId)} now={now} onClose={() => setOpenId(null)} onAction={handle} />
      <IssueTokenModal open={issue.open} presetDoctorId={issue.doctorId} doctors={allDoctors}
        onClose={() => setIssue({ open: false })} onIssued={() => undefined} />
    </>
  );
}
