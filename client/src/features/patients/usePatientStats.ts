import { useMemo } from 'react';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';

export interface PatientStats { totalVisits: number; lastVisitAt?: number }

/** Derived live from completed appointments (the real API denormalises these onto the patient, blueprint 19.3.4). */
export function usePatientStats() {
  const appointments = useAppointmentsStore((s) => s.appointments);
  return useMemo(() => {
    const stats: Record<string, PatientStats> = {};
    for (const a of appointments) {
      if (a.status !== 'completed') continue;
      const s = (stats[a.patientId] ??= { totalVisits: 0 });
      s.totalVisits += 1;
      const when = a.completedAt ?? a.scheduledAt ?? a.createdAt;
      if (!s.lastVisitAt || when > s.lastVisitAt) s.lastVisitAt = when;
    }
    return stats;
  }, [appointments]);
}
