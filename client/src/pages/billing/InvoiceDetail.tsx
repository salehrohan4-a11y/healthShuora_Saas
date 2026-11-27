import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/features/queue/components/Notice';
import { usePatientsStore } from '@/features/patients/patients.store';
import { useBillingStore } from '@/features/billing/billing.store';
import { InvoiceView } from '@/features/billing/components/InvoiceView';

export function Component() {
  const { id } = useParams();
  const flash = (useLocation().state as { flash?: string } | null)?.flash;
  const invoice = useBillingStore((s) => s.invoices.find((i) => i.id === id));
  const patient = usePatientsStore((s) => s.patients.find((p) => p.id === invoice?.patientId));
  if (!invoice) {
    return (
      <Card className="mx-auto max-w-md p-10 text-center"><div className="font-medium">Invoice not found</div>
        <p className="mt-1 text-sm text-ink-muted">It may have been voided, or the link is incorrect.</p><Link to="/invoices"><Button className="mt-4">Back to invoices</Button></Link></Card>
    );
  }
  return (
    <>
      <Link to="/invoices" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" />Invoices</Link>
      <PageHeader title={invoice.number ?? 'Draft invoice'} description={`${patient?.name ?? 'Patient'}${invoice.creditNoteFor ? ' · credit note' : ''}`} />
      <Notice notice={flash ? { type: 'success', text: flash } : null} />
      <InvoiceView invoiceId={invoice.id} variant="page" />
    </>
  );
}
