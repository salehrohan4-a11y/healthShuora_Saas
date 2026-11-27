import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { CalendarPlus, ExternalLink, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Can } from '@/components/Can';
import { formatMoney } from '@/lib/format';
import { AllergyChips } from './AllergyChips';
import type { Patient } from '../types';
import type { PatientStats } from '../usePatientStats';

const Row = ({ label, children }: { label: string; children?: React.ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-border py-2 text-sm last:border-b-0"><dt className="text-ink-muted">{label}</dt><dd className="text-right font-medium">{children || '—'}</dd></div>
);

export function PatientViewModal({ patient: p, stats, onClose, onEdit }: { patient: Patient | null; stats?: PatientStats; onClose: () => void; onEdit: (p: Patient) => void }) {
  return (
    <Modal open={!!p} onClose={onClose} title={p?.name ?? ''} description={p ? `${p.mrn} · ${p.age} years${p.dobIsApproximate ? ' (approx.)' : ''}` : undefined} className="max-w-xl">
      {p && (
        <div className="space-y-5">
          <AllergyChips allergies={p.allergies} />
          <dl className="rounded-lg border border-border px-4">
            <Row label="Gender">{p.gender === 'undisclosed' ? undefined : p.gender[0].toUpperCase() + p.gender.slice(1)}</Row>
            <Row label="Phone">{p.phone}</Row><Row label="Email">{p.email}</Row>
            <Row label="Address">{[p.address.line1, p.address.city].filter(Boolean).join(', ')}</Row>
            <Row label="Blood group">{p.bloodGroup === 'unknown' ? undefined : p.bloodGroup}</Row>
            <Row label="Registered">{format(new Date(p.createdAt), 'd MMM yyyy')}</Row>
            <Row label="Visits">{stats?.totalVisits ?? 0}</Row>
            <Row label="Last visit">{stats?.lastVisitAt ? format(new Date(stats.lastVisitAt), 'd MMM yyyy') : undefined}</Row>
            <Row label="Outstanding balance">{p.outstandingBalance > 0 ? <span className="text-amber-600 dark:text-amber-400">{formatMoney(p.outstandingBalance)}</span> : 'None'}</Row>
          </dl>
          {p.conditions.length > 0 && <div className="flex flex-wrap gap-1.5">{p.conditions.map((c) => <Badge key={c.name} tone={c.status === 'active' ? 'warn' : 'success'}>{c.name}</Badge>)}</div>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Link to={`/patients/${p.id}`}><Button variant="secondary"><ExternalLink className="size-4" />Open full profile</Button></Link>
            <Can permission="appointment:create"><Link to={`/appointments/new?patientId=${p.id}`}><Button variant="secondary"><CalendarPlus className="size-4" />Book</Button></Link></Can>
            <Can permission="patient:update"><Button onClick={() => onEdit(p)}><Pencil className="size-4" />Edit</Button></Can>
          </div>
        </div>
      )}
    </Modal>
  );
}
