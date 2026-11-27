import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { usePatientsStore, type Patient } from '@/features/patients/patients.store';

const schema = z.object({
  name: z.string().trim().min(2, 'Name must be 2-100 characters').max(100, 'Name must be 2-100 characters'),
  phone: z.string().regex(/^\+[1-9]\d{7,14}$/, 'Use international format, e.g. +923001234567'),
  gender: z.enum(['male', 'female', 'other']),
  age: z.number({ invalid_type_error: 'Enter age' }).int().min(0, 'Age 0-130').max(130, 'Age 0-130'),
});
type Values = z.infer<typeof schema>;

function Form({ onDone, onClose }: { onDone: (p: Patient) => void; onClose: () => void }) {
  const add = usePatientsStore((s) => s.addPatient);
  const { register, handleSubmit, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { gender: 'male', phone: '+92' } });
  const err = (m?: string) => (m ? <p className="mt-1 text-xs text-red-500">{m}</p> : null);
  const label = 'mb-1.5 block text-sm font-medium';
  return (
    <form onSubmit={handleSubmit((v) => onDone(add(v)))} noValidate className="space-y-4">
      <div><label htmlFor="qr-name" className={label}>Full name</label><Input id="qr-name" {...register('name')} />{err(errors.name?.message)}</div>
      <div><label htmlFor="qr-phone" className={label}>Phone</label><Input id="qr-phone" inputMode="tel" {...register('phone')} />{err(errors.phone?.message)}</div>
      <div className="grid grid-cols-2 gap-3">
        <div><label htmlFor="qr-age" className={label}>Age</label><Input id="qr-age" type="number" {...register('age', { valueAsNumber: true })} />{err(errors.age?.message)}</div>
        <div><label htmlFor="qr-gender" className={label}>Gender</label>
          <Select id="qr-gender" className="w-full" {...register('gender')}><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></Select></div>
      </div>
      <p className="text-xs text-ink-muted">Quick register: the full profile can be completed later from Patients.</p>
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">Register patient</Button></div>
    </form>
  );
}

export function QuickRegisterModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (p: Patient) => void }) {
  return <Modal open={open} onClose={onClose} title="Register new patient"><Form onDone={onDone} onClose={onClose} /></Modal>;
}
