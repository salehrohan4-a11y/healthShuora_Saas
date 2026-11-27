import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppointmentsStore } from './appointments.store';
import { useConsultationsStore } from '@/features/consultations/consultations.store';
import type { AppointmentAction } from './actions';
import type { Appointment, Result } from './types';
import { CancelModal, RescheduleModal } from './components/AppointmentDialogs';

type Notify = (type: 'success' | 'error', text: string) => void;

/** Runs lifecycle actions for any screen; simple ones execute immediately, cancel/reschedule open their dialog. */
export function useAppointmentFlows(notify: Notify) {
  const navigate = useNavigate();
  const [cancelFor, setCancelFor] = useState<Appointment | null>(null);
  const [moveFor, setMoveFor] = useState<Appointment | null>(null);

  const report = useCallback((r: Result<unknown>, okText: string) => { if (r.ok) notify('success', okText); else notify('error', r.error); }, [notify]);

  const act = useCallback((action: AppointmentAction, a: Appointment) => {
    const s = useAppointmentsStore.getState();
    switch (action) {
      case 'confirm': return report(s.confirm(a.id), `${a.code} confirmed`);
      case 'check_in': { const r = s.checkIn(a.id); return report(r, r.ok ? `Checked in. Token ${r.data.tokenCode}` : ''); }
      case 'start': { // starting a visit opens its consultation (one per appointment)
        const r = useConsultationsStore.getState().startFromAppointment(a.id);
        if (r.ok) return navigate(`/consultations/${r.data.id}`);
        return notify('error', r.error);
      }
      case 'no_show': return report(s.noShow(a.id), `${a.code} marked as no-show`);
      case 'undo_no_show': return report(s.undoNoShow(a.id), `${a.code} restored`);
      case 'cancel': return setCancelFor(a);
      case 'reschedule': return setMoveFor(a);
      case 'invoice': return navigate(`/invoices/new?appointmentId=${a.id}`);
    }
  }, [report, navigate]);

  const dialogs = (
    <>
      <CancelModal appointment={cancelFor} onClose={() => setCancelFor(null)}
        onSubmit={(reason, note) => { const r = useAppointmentsStore.getState().cancel(cancelFor?.id ?? '', reason, note); if (r.ok) notify('success', `${r.data.code} cancelled. The slot is free again.`); return r; }} />
      <RescheduleModal appointment={moveFor} onClose={() => setMoveFor(null)}
        onSubmit={(date, time, reason) => { const r = useAppointmentsStore.getState().reschedule(moveFor?.id ?? '', date, time, reason || undefined); if (r.ok) notify('success', `${r.data.code} rescheduled`); return r; }} />
    </>
  );

  return { act, dialogs };
}
