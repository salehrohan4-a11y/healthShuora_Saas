import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useQueueStore } from '../queue.store';
import type { QueueDoctor, QueueToken } from '../types';

const schema = z.object({
  doctorId: z.string().min(1, 'Choose a doctor'),
  patientName: z.string().trim().min(2, 'Name must be 2-100 characters').max(100, 'Name must be 2-100 characters'),
  age: z.number({ invalid_type_error: 'Enter age' }).int('Whole years only').min(0, 'Age 0-130').max(130, 'Age 0-130'),
  gender: z.enum(['male', 'female', 'other']),
  reason: z.string().trim().max(200).optional(),
});
type Values = z.infer<typeof schema>;

interface Props { open: boolean; presetDoctorId?: string; doctors: QueueDoctor[]; onClose: () => void; onIssued: (t: QueueToken) => void }

function IssueForm({ presetDoctorId, doctors, onClose, onIssued }: Omit<Props, 'open'>) {
  const issueToken = useQueueStore((s) => s.issueToken);
  const [issued, setIssued] = useState<QueueToken | null>(null);
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { doctorId: presetDoctorId ?? '', gender: 'male', patientName: '', reason: '' },
  });

  const onSubmit = (v: Values) => {
    const r = issueToken(v);
    if (!r.ok) return setError('root', { message: r.error });
    if (r.token) { setIssued(r.token); onIssued(r.token); }
  };

  if (issued) {
    return (
      <div className="text-center">
        <div className="text-sm text-ink-muted">Token issued for {issued.patientName}</div>
        <div className="my-4 font-mono text-6xl font-bold tracking-tight text-accent-ink">{issued.code}</div>
        <Button onClick={onClose} className="w-full">Done</Button>
      </div>
    );
  }

  const err = (m?: string) => (m ? <p className="mt-1 text-xs text-red-500">{m}</p> : null);
  const label = 'mb-1.5 block text-sm font-medium';
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <div>
        <label htmlFor="doctorId" className={label}>Doctor</label>
        <Select id="doctorId" className="w-full" {...register('doctorId')}>
          <option value="">Select a doctor…</option>
          {doctors.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.code})</option>)}
        </Select>
        {err(errors.doctorId?.message)}
      </div>
      <div>
        <label htmlFor="patientName" className={label}>Patient name</label>
        <Input id="patientName" placeholder="Full name" {...register('patientName')} />
        {err(errors.patientName?.message)}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="age" className={label}>Age</label>
          <Input id="age" type="number" inputMode="numeric" {...register('age', { valueAsNumber: true })} />
          {err(errors.age?.message)}
        </div>
        <div>
          <label htmlFor="gender" className={label}>Gender</label>
          <Select id="gender" className="w-full" {...register('gender')}>
            <option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
          </Select>
        </div>
      </div>
      <div>
        <label htmlFor="reason" className={label}>Reason for visit (optional)</label>
        <Input id="reason" placeholder="e.g. Fever since yesterday" {...register('reason')} />
      </div>
      {errors.root && <p className="text-sm text-red-500">{errors.root.message}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit">Issue token</Button>
      </div>
    </form>
  );
}

export function IssueTokenModal({ open, ...rest }: Props) {
  return (
    <Modal open={open} onClose={rest.onClose} title="Issue token (check-in)">
      <IssueForm {...rest} />
    </Modal>
  );
}
