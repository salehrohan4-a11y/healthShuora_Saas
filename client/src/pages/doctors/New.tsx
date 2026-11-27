import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useCan } from '@/hooks/useCan';
import { DoctorFormBody } from '@/features/doctors/components/DoctorFormBody';

export function Component() {
  const navigate = useNavigate();
  const allowed = useCan('doctor:create');
  if (!allowed) {
    return <Card className="mx-auto max-w-md p-10 text-center"><div className="font-medium">You can&apos;t add doctors</div><p className="mt-1 text-sm text-ink-muted">Only the clinic owner can add a doctor.</p><Link to="/doctors"><Button className="mt-4">Back to doctors</Button></Link></Card>;
  }
  return (
    <>
      <Link to="/doctors" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" />Doctors</Link>
      <PageHeader title="Add doctor" description="Create the profile first. You will set weekly hours next, and the doctor becomes bookable once you do." />
      <DoctorFormBody mode="create" variant="page" onCancel={() => navigate('/doctors')}
        onDone={(d) => navigate(`/doctors/${d.id}/availability`, { state: { flash: `${d.name} was added with code ${d.code}. Set their weekly hours so patients can be booked.` } })} />
    </>
  );
}
