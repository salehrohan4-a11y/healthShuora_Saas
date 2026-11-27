import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useCan } from '@/hooks/useCan';
import { InvoiceFormBody } from '@/features/billing/components/InvoiceFormBody';

export function Component() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const allowed = useCan('billing:invoice_create');
  if (!allowed) {
    return (
      <Card className="mx-auto max-w-md p-10 text-center"><div className="font-medium">You can&apos;t create invoices</div>
        <p className="mt-1 text-sm text-ink-muted">Your role does not include billing. Ask the clinic owner for access.</p><Link to="/invoices"><Button className="mt-4">Back to invoices</Button></Link></Card>
    );
  }
  const initial = { patientId: params.get('patientId') ?? undefined, appointmentId: params.get('appointmentId') ?? undefined };
  return (
    <>
      <PageHeader title="Create invoice" description={initial.appointmentId ? 'Pre-filled from the completed visit. Adjust the lines, then save a draft or issue it.' : 'Add the services billed, then save a draft or issue the invoice.'} />
      <InvoiceFormBody mode="create" variant="page" initial={initial} onCancel={() => navigate('/invoices')}
        onDone={(inv, issued) => navigate(`/invoices/${inv.id}`, { state: { flash: issued ? `Issued as ${inv.number}. You can record payment now.` : 'Draft saved.' } })} />
    </>
  );
}
