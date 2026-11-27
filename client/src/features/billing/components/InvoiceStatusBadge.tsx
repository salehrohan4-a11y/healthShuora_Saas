import { Badge, type Tone } from '@/components/ui/Badge';
import type { Invoice, InvoiceStatus } from '../types';

const map: Record<InvoiceStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' }, issued: { label: 'Issued', tone: 'info' }, partially_paid: { label: 'Partially paid', tone: 'warn' },
  paid: { label: 'Paid', tone: 'success' }, void: { label: 'Void', tone: 'neutral' }, refunded: { label: 'Refunded', tone: 'danger' },
};
export function InvoiceStatusBadge({ invoice }: { invoice: Pick<Invoice, 'status' | 'creditNoteFor' | 'creditedBy'> }) {
  if (invoice.creditNoteFor) return <Badge tone="danger">Credit note</Badge>;
  if (invoice.creditedBy) return <Badge tone="neutral">Credited</Badge>;
  return <Badge tone={map[invoice.status].tone}>{map[invoice.status].label}</Badge>;
}
