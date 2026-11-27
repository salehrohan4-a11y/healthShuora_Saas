import { format } from 'date-fns';
import { Printer } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { CLINIC } from '@/features/billing/money';
import { getDoctor } from '@/features/doctors/mock';
import type { Patient } from '@/features/patients/types';
import { PAPER_WIDTH, RX_LAYOUT, type RxSnapshot } from '@/features/settings/prescription';
import { useConsultationsStore } from '../consultations.store';
import type { Consultation, ConsultationContent } from '../types';
import { itemBlank } from '../validation';

interface Props { open: boolean; onClose: () => void; consultation: Consultation; content: ConsultationContent; patient: Patient }

/**
 * Print preview of the prescription sheet. An issued prescription prints with the layout it was issued with (settings are
 * copied at issue time); a draft preview uses the current Settings > Prescription layout.
 */
export function PrintPreview({ open, onClose, consultation: c, content, patient }: Props) {
  const rx = useConsultationsStore((s) => s.prescriptions.find((p) => p.id === c.prescriptionId));
  const markPrinted = useConsultationsStore((s) => s.markPrinted);
  const doctor = getDoctor(c.doctorId);
  const L: RxSnapshot = rx?.layout ?? { ...RX_LAYOUT, clinicName: CLINIC.name, clinicAddress: CLINIC.address, clinicPhone: CLINIC.phone };
  const items = content.items.filter((i) => !itemBlank(i));
  const dx = (content.diagnoses.find((d) => d.type === 'primary') ?? content.diagnoses[0])?.name;
  const print = () => { if (rx) markPrinted(rx.id); window.print(); };
  return (
    <Modal open={open} onClose={onClose} title="Print preview" className="max-w-4xl">
      <div className="overflow-x-auto">
        <div className="print-area mx-auto rounded-lg border border-border bg-white p-6 text-sm text-slate-900" style={{ width: '100%', maxWidth: PAPER_WIDTH[L.paperSize] }}>
          <div className="flex items-start justify-between border-b border-slate-300 pb-3">
            <div><div className="text-lg font-bold">{L.clinicName}</div>{L.headerLine && <div className="text-xs italic text-slate-500">{L.headerLine}</div>}<div className="text-xs text-slate-600">{L.clinicAddress} · {L.clinicPhone}</div></div>
            <div className="text-right text-xs text-slate-600"><div className="font-mono">{rx?.number ?? 'DRAFT: not yet issued'}</div><div>{format(new Date(c.completedAt ?? Date.now()), 'd MMM yyyy')}</div></div>
          </div>
          <div className="border-b border-slate-300 py-2 text-xs"><div className="font-semibold">{doctor?.name} · {doctor?.specialty}</div>
            {L.showQualifications && doctor && doctor.qualifications.length > 0 && <div className="text-slate-600">{doctor.qualifications.map((q) => q.degree).join(', ')}</div>}
            {L.showRegistration && doctor?.registrationNumber && <div className="text-slate-600">Reg. no. {doctor.registrationNumber}</div>}</div>
          <div className="grid grid-cols-2 gap-2 border-b border-slate-300 py-3 text-xs">
            <div><span className="text-slate-500">Patient: </span><span className="font-semibold">{patient.name}</span></div><div><span className="text-slate-500">MRN: </span>{patient.mrn}</div>
            <div><span className="text-slate-500">Age / sex: </span>{patient.age} y / {patient.gender}</div>
            {patient.allergies.length > 0 && <div><span className="text-slate-500">Allergies: </span><span className="font-semibold">{patient.allergies.map((a) => a.substance).join(', ')}</span></div>}
          </div>
          {dx && <div className="py-3 text-xs"><span className="text-slate-500">Diagnosis: </span>{dx}</div>}
          <table className="w-full text-xs">
            <thead><tr className="border-b border-slate-300 text-left text-slate-500"><th className="py-1.5">#</th><th>Medicine</th><th>Dosage</th><th>Frequency</th><th>Duration</th><th>Instructions</th></tr></thead>
            <tbody>
              {items.length === 0 && <tr><td colSpan={6} className="py-4 text-center text-slate-500">No medicines</td></tr>}
              {items.map((i, n) => (
                <tr key={i.id} className="border-b border-slate-200 align-top">
                  <td className="py-1.5">{n + 1}</td><td className="font-semibold">{i.medicineName}{i.strength && ` ${i.strength}`}{i.form && ` (${i.form})`}</td><td>{i.dosage}</td><td>{i.frequency}</td><td>{i.duration}</td>
                  <td>{[i.timing !== 'any' ? i.timing.replace('_', ' ') : '', i.instructions].filter(Boolean).join('. ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {content.generalInstructions && <p className="pt-3 text-xs"><span className="text-slate-500">Instructions: </span>{content.generalInstructions}</p>}
          {content.followUp.date && <p className="pt-2 text-xs"><span className="text-slate-500">Follow-up: </span>{format(new Date(content.followUp.date), 'd MMM yyyy')}{content.followUp.instructions && ` · ${content.followUp.instructions}`}</p>}
          <div className="mt-8 flex justify-end text-xs"><div className="border-t border-slate-400 pt-1 text-center" style={{ minWidth: 160 }}>
            {L.showSignature && doctor?.signature && <img src={doctor.signature.url} alt="Signature" className="mx-auto mb-1 max-h-12" />}{doctor?.name}</div></div>
          {(L.footer || L.disclaimer) && <div className="mt-6 border-t border-slate-300 pt-2 text-center text-[11px] text-slate-500">{L.footer && <div>{L.footer}</div>}{L.disclaimer && <div className="mt-0.5">{L.disclaimer}</div>}</div>}
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Close</Button><Button onClick={print}><Printer className="size-4" />Print</Button></div>
    </Modal>
  );
}
