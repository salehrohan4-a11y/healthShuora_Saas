import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';

export function CompleteModal({ open, withNext, onClose, onConfirm, busy }: { open: boolean; withNext: boolean; onClose: () => void; onConfirm: () => void; busy: boolean }) {
  return (
    <Modal open={open} onClose={onClose} title={withNext ? 'Complete and call next?' : 'Complete consultation?'}>
      <p className="text-sm text-ink-muted">The record becomes read-only and can only be changed later by an amendment with a reason. {withNext ? 'The next patient in your queue is called straight away.' : ''}</p>
      <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Keep editing</Button><Button loading={busy} onClick={onConfirm}>{withNext ? 'Complete and call next' : 'Complete'}</Button></div>
    </Modal>
  );
}

function AmendBody({ onClose, onConfirm }: { onClose: () => void; onConfirm: (reason: string) => string | null }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const submit = () => { const e = onConfirm(reason); if (e) setError(e); };
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">The original record is kept and stays readable. Your changes are recorded as an amendment with this reason.</p>
      <div><label htmlFor="amend-reason" className="mb-1.5 block text-sm font-medium">Reason for amendment (at least 10 characters)</label>
        <Textarea id="amend-reason" value={reason} onChange={(e) => { setReason(e.target.value); setError(''); }} />{error && <p className="mt-1 text-xs text-red-500">{error}</p>}</div>
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}>Start amendment</Button></div>
    </div>
  );
}
export function AmendModal({ open, onClose, onConfirm }: { open: boolean; onClose: () => void; onConfirm: (reason: string) => string | null }) {
  return <Modal open={open} onClose={onClose} title="Amend consultation">{open && <AmendBody onClose={onClose} onConfirm={onConfirm} />}</Modal>;
}
