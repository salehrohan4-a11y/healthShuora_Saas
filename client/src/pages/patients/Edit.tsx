import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { useCan } from '@/hooks/useCan';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { usePatientsStore } from '@/features/patients/patients.store';
import { PatientForm } from '@/features/patients/components/PatientForm';

function FormSkeleton() {
  return (
    <div className="space-y-4" aria-busy aria-label="Loading patient">
      {[4, 6, 5].map((rows, i) => (
        <Card key={i} className="p-5">
          <div className="mb-4 h-5 w-32 animate-pulse rounded bg-border" />
          <div className="grid gap-4 sm:grid-cols-2">{Array.from({ length: rows }, (_, j) => <div key={j} className="h-10 animate-pulse rounded-lg bg-border" />)}</div>
        </Card>
      ))}
    </div>
  );
}

export function Component() {
  const { id } = useParams();
  const patient = usePatientsStore((s) => s.patients.find((p) => p.id === id));
  const loading = useSimulatedLoad(id ?? '');
  const allowed = useCan('patient:update');

  if (!allowed) {
    return (
      <Card className="mx-auto max-w-md p-10 text-center">
        <div className="font-medium">You can&apos;t edit patients</div>
        <p className="mt-1 text-sm text-ink-muted">Your role does not include editing patient records.</p>
        <Link to={`/patients/${id}`}><Button className="mt-4">Back to profile</Button></Link>
      </Card>
    );
  }
  if (!loading && (!patient || patient.isDeleted)) {
    return (
      <Card className="mx-auto max-w-md p-10 text-center">
        <div className="font-medium">Patient not found</div>
        <p className="mt-1 text-sm text-ink-muted">This record may have been removed.</p>
        <Link to="/patients"><Button className="mt-4">Back to patients</Button></Link>
      </Card>
    );
  }

  return (
    <>
      <Link to={`/patients/${id}`} className="mb-3 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" />Back to profile</Link>
      <PageHeader title={patient ? `Edit ${patient.name}` : 'Edit patient'} description="Update demographics, contact and medical details."
        actions={patient && <Badge tone="neutral" className="font-mono" title="The MRN never changes">{patient.mrn}</Badge>} />
      {loading || !patient ? <FormSkeleton /> : <PatientForm mode="edit" patient={patient} />}
    </>
  );
}
