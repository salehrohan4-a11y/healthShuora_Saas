import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { AppointmentForm } from '@/features/appointments/components/AppointmentForm';

export function Component() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // calendar "click an empty slot" and patient screens pre-fill these
  const initial = { patientId: params.get('patientId') ?? undefined, doctorId: params.get('doctorId') ?? undefined, date: params.get('date') ?? undefined, time: params.get('time') ?? undefined };
  return (
    <>
      <PageHeader title="Book appointment" description="Book a slot, or create a walk-in that joins the queue immediately." />
      <AppointmentForm initial={initial} onCancel={() => navigate('/appointments')} onDone={(a, flash) => navigate(`/appointments/${a.id}`, { state: { flash } })} />
    </>
  );
}
