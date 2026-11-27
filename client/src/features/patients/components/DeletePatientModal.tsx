import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { formatMoney } from '@/lib/format';
import { usePatientsStore } from '../patients.store';
import type { Patient } from '../types';

function Body({ patient, onClose, onDeleted }: { patient: Patient; onClose: () => void; onDeleted: (name: string) => void }) {
  const softDelete = usePatientsStore((s) => s.softDelete);
  const [error, setError] = useState('');
  const blocked = patient.outstandingBalance > 0;
  const confirm = () => { const r = softDelete(patient.id); if (r.ok) { onDeleted(patient.name); onClose(); } else setError(r.error); };
  return (
    <div className="space-y-4">
      {blocked ? (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <p className="font-medium">This patient cannot be deleted yet</p>
          <p className="mt-1 text-ink-muted">{patient.name} has an unpaid balance of {formatMoney(patient.outstandingBalance)}. Financial history must stay accurate, so settle the outstanding invoices first.</p>
          <Link to={`/invoices?patientId=${patient.id}`} className="mt-2 inline-block font-medium text-accent-ink hover:underline">View outstanding invoices →</Link>
        </div>
      ) : (
        <p className="text-sm text-ink-muted">{patient.name} ({patient.mrn}) will disappear from lists and search. Appointments, visits and invoices stay in place and remain reportable. The MRN is never reused.</p>
      )}
      {error && !blocked && <p className="text-sm text-red-500">{error}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>{blocked ? 'Close' : 'Keep patient'}</Button>{!blocked && <Button variant="danger" onClick={confirm}>Delete patient</Button>}</div>
    </div>
  );
}

export function DeletePatientModal({ patient, onClose, onDeleted }: { patient: Patient | null; onClose: () => void; onDeleted: (name: string) => void }) {
  return (
    <Modal open={!!patient} onClose={onClose} title="Delete patient">
      {patient && <Body key={patient.id} patient={patient} onClose={onClose} onDeleted={onDeleted} />}
    </Modal>
  );
}
