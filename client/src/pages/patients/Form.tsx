import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useCan } from '@/hooks/useCan';
import { PatientForm } from '@/features/patients/components/PatientForm';

export function Component() {
  const allowed = useCan('patient:create');
  if (!allowed) {
    return (
      <Card className="mx-auto max-w-md p-10 text-center">
        <div className="font-medium">You can&apos;t register patients</div>
        <p className="mt-1 text-sm text-ink-muted">Your role does not include patient registration. Ask the clinic owner for access.</p>
        <Link to="/patients"><Button className="mt-4">Back to patients</Button></Link>
      </Card>
    );
  }
  return (
    <>
      <PageHeader title="Register patient" description="Four fields are enough to get started. The MRN is assigned automatically when you save." />
      <PatientForm mode="create" />
    </>
  );
}
