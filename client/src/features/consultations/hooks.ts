import { useMemo } from 'react';
import { useConsultationsStore } from './consultations.store';
import type { MedicineSearchContext } from './reference';

/** Usage counters that rank medicine search results: this doctor first, then the clinic, then global frequency. */
export function useMedicineContext(doctorId: string): MedicineSearchContext {
  const prescriptions = useConsultationsStore((s) => s.prescriptions);
  const clinic = useConsultationsStore((s) => s.clinicMedicines);
  return useMemo(() => {
    const doctorUsage: Record<string, number> = {}, clinicUsage: Record<string, number> = {};
    prescriptions.forEach((p) => p.items.forEach((i) => {
      const k = i.medicineName.toLowerCase();
      clinicUsage[k] = (clinicUsage[k] ?? 0) + 1;
      if (p.doctorId === doctorId) doctorUsage[k] = (doctorUsage[k] ?? 0) + 1;
    }));
    return { clinic, doctorUsage, clinicUsage };
  }, [prescriptions, clinic, doctorId]);
}

/** Symptom and diagnosis suggestions drawn from this doctor's own recent consultations. */
export function useDoctorRecents(doctorId: string) {
  const consultations = useConsultationsStore((s) => s.consultations);
  return useMemo(() => {
    const mine = consultations.filter((c) => c.doctorId === doctorId).sort((a, b) => b.startedAt - a.startedAt);
    const sym = new Map<string, number>(); const dx = new Map<string, { name: string; code?: string }>();
    mine.forEach((c) => {
      c.symptoms.forEach((s) => sym.set(s, (sym.get(s) ?? 0) + 1));
      c.diagnoses.forEach((d) => { if (!dx.has(d.name)) dx.set(d.name, { name: d.name, code: d.icd10Code }); });
    });
    return { symptoms: [...sym.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s), diagnoses: [...dx.values()] };
  }, [consultations, doctorId]);
}
