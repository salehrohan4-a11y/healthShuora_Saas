import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { formatMoney } from '@/lib/format';
import { usePatientsStore } from '../patients.store';

/** Deleting several patients: anyone with an unpaid balance is skipped and listed, never silently dropped. */
export function BulkDeleteModal({ keys, onClose, onDone }: { keys: string[] | null; onClose: () => void; onDone: (deleted: number, skipped: number) => void }) {
  const patients = usePatientsStore((s) => s.patients);
  const softDelete = usePatientsStore((s) => s.softDelete);
  const chosen = (keys ?? []).map((id) => patients.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p && !p.isDeleted);
  const blocked = chosen.filter((p) => p.outstandingBalance > 0);
  const ok = chosen.filter((p) => p.outstandingBalance === 0);
  const confirm = () => { ok.forEach((p) => softDelete(p.id)); onDone(ok.length, blocked.length); onClose(); };
  return (
    <Modal open={!!keys} onClose={onClose} title={`Delete ${ok.length} patient${ok.length === 1 ? '' : 's'}?`} description="Their appointments, visits and invoices stay in place. MRNs are never reused.">
      <div className="space-y-4">
        {ok.length > 0 && <ul className="max-h-40 space-y-1 overflow-auto rounded-lg border border-border p-3 text-sm">{ok.map((p) => <li key={p.id} className="flex justify-between"><span>{p.name}</span><span className="font-mono text-xs text-ink-muted">{p.mrn}</span></li>)}</ul>}
        {blocked.length > 0 && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            <p className="font-medium">{blocked.length} will be skipped (unpaid balance)</p>
            <ul className="mt-1 text-xs text-ink-muted">{blocked.map((p) => <li key={p.id}>{p.name}: {formatMoney(p.outstandingBalance)}</li>)}</ul>
          </div>
        )}
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" disabled={ok.length === 0} onClick={confirm}>Delete {ok.length}</Button></div>
      </div>
    </Modal>
  );
}
