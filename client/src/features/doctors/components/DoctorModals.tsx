import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { CalendarClock, CalendarPlus, ExternalLink, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Can } from '@/components/Can';
import { fmt } from '@/features/billing/money';
import { departments, type BookableDoctor } from '../mock';
import { upcomingFor } from '../doctors.store';

export const initialsOf = (name: string) => name.replace(/^dr\.?\s*/i, '').split(' ').filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
export const DoctorAvatar = ({ name, size = 'size-9' }: { name: string; size?: string }) => <span className={`grid ${size} shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-ink`} aria-hidden>{initialsOf(name)}</span>;

const Row = ({ label, children }: { label: string; children?: React.ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-border py-2 text-sm last:border-b-0"><dt className="text-ink-muted">{label}</dt><dd className="text-right font-medium">{children || '—'}</dd></div>
);

export const depNames = (d: BookableDoctor) => d.departmentIds.map((id) => departments.find((x) => x.id === id)?.name ?? id);

export function DoctorViewModal({ doctor: d, onClose, onEdit }: { doctor: BookableDoctor | null; onClose: () => void; onEdit: (d: BookableDoctor) => void }) {
  return (
    <Modal open={!!d} onClose={onClose} title={d?.name ?? ''} description={d ? `${d.specialty} · code ${d.code}` : undefined} className="max-w-xl">
      {d && (
        <div className="space-y-5">
          <div className="flex items-center gap-2">{d.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}{!d.userId && <Badge tone="neutral">No login</Badge>}</div>
          <dl className="rounded-lg border border-border px-4">
            <Row label="Qualifications">{d.qualifications.map((q) => q.degree).join(', ')}</Row><Row label="Registration">{d.registrationNumber}</Row>
            <Row label="Experience">{d.experienceYears != null ? `${d.experienceYears} years` : undefined}</Row><Row label="Departments">{depNames(d).join(', ')}</Row><Row label="Room">{d.room}</Row>
            <Row label="Phone">{d.phone}</Row><Row label="Email">{d.email}</Row>
            <Row label="Consultation fee">{fmt(d.consultationFee)}</Row><Row label="Follow-up fee">{d.followUpFee != null ? `${fmt(d.followUpFee)} within ${d.followUpDays} days` : undefined}</Row>
            <Row label="Slots">{d.slotDurationMinutes} min{d.bufferMinutes ? ` + ${d.bufferMinutes} buffer` : ''}{d.maxPatientsPerDay ? ` · max ${d.maxPatientsPerDay}/day` : ''}</Row>
          </dl>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <Link to={`/doctors/${d.id}`}><Button variant="ghost" size="sm"><ExternalLink className="size-4" />Open profile</Button></Link>
            <div className="flex flex-wrap gap-2">
              <Can permission="doctor:availability"><Link to={`/doctors/${d.id}/availability`}><Button variant="secondary" size="sm"><CalendarClock className="size-4" />Availability</Button></Link></Can>
              {d.isActive && <Can permission="appointment:create"><Link to={`/appointments/new?doctorId=${d.id}`}><Button variant="secondary" size="sm"><CalendarPlus className="size-4" />Book</Button></Link></Can>}
              <Can permission="doctor:update"><Button size="sm" onClick={() => onEdit(d)}><Pencil className="size-4" />Edit</Button></Can>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function SetActiveModal({ doctor: d, activate, onClose, onConfirm }: { doctor: BookableDoctor | null; activate: boolean; onClose: () => void; onConfirm: (d: BookableDoctor) => void }) {
  const upcoming = d && !activate ? upcomingFor(d.id) : [];
  return (
    <Modal open={!!d} onClose={onClose} title={activate ? 'Reactivate this doctor?' : 'Deactivate this doctor?'} description={d ? `${d.name} (${d.code})` : undefined}>
      {d && (
        <div className="space-y-4">
          <p className="text-sm text-ink-muted">{activate ? 'They become bookable again, using their saved weekly hours.' : 'They stop appearing for new bookings. Every past appointment, consultation and invoice stays exactly as it is, and you can reactivate them at any time.'}</p>
          {upcoming.length > 0 && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
              <p className="font-medium">{upcoming.length} upcoming appointment{upcoming.length === 1 ? '' : 's'} remain with this doctor.</p>
              <p className="mt-1 text-xs text-ink-muted">Deactivating does not move or cancel them. Reschedule or cancel them from the appointments list.</p>
              <Link to={`/appointments?doctor=${d.id}&from=${format(new Date(), 'yyyy-MM-dd')}&to=${format(new Date(Date.now() + 90 * 86_400_000), 'yyyy-MM-dd')}`} className="mt-1 inline-block text-xs font-medium text-accent-ink hover:underline">Review them →</Link>
            </div>
          )}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={activate ? 'primary' : 'danger'} onClick={() => { onConfirm(d); onClose(); }}>{activate ? 'Reactivate' : 'Deactivate'}</Button></div>
        </div>
      )}
    </Modal>
  );
}
