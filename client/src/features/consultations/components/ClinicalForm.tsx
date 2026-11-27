import type { ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { useDoctorRecents } from '../hooks';
import type { ConsultationContent } from '../types';
import { DiagnosisSection } from './DiagnosisSection';
import { PrescriptionBuilder } from './PrescriptionBuilder';
import { SymptomChips } from './SymptomChips';
import { FollowUpFields, TestsAdvised } from './TestsAndFollowUp';
import { VitalsRow } from './VitalsRow';

export type SetField = <K extends keyof ConsultationContent>(key: K, value: ConsultationContent[K]) => void;
interface Props { content: ConsultationContent; setField: SetField; readOnly: boolean; errors: Partial<Record<'chiefComplaint' | 'diagnoses' | 'items', string>>; attempted: boolean; doctorId: string; patientId: string; startedAt: number }

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <Card className="p-5"><div className="mb-3 flex items-baseline justify-between gap-3"><h2 className="font-semibold">{title}</h2>{hint && <span className="text-xs text-ink-muted">{hint}</span>}</div>{children}</Card>;
}
const Count = ({ n, max }: { n: number; max: number }) => <span className={`text-[11px] ${n > max * 0.9 ? 'text-amber-600' : 'text-ink-muted'}`}>{n}/{max}</span>;

export function ClinicalForm({ content: c, setField, readOnly, errors, attempted, doctorId, patientId, startedAt }: Props) {
  const recents = useDoctorRecents(doctorId);
  const area = (id: string, label: string, key: 'historyOfPresentIllness' | 'examination' | 'clinicalNotes' | 'treatmentPlan' | 'generalInstructions', max: number, rows = 3) => (
    <div>
      <div className="mb-1.5 flex items-center justify-between"><label htmlFor={id} className="text-sm font-medium">{label}</label>{!readOnly && <Count n={c[key].length} max={max} />}</div>
      <Textarea id={id} rows={rows} maxLength={max} readOnly={readOnly} value={c[key]} onChange={(e) => setField(key, e.target.value)} />
    </div>
  );
  return (
    <div className="space-y-4">
      <Section title="Complaint" hint="Required to complete">
        <div className="space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between"><label htmlFor="cc" className="text-sm font-medium">Chief complaint</label>{!readOnly && <Count n={c.chiefComplaint.length} max={300} />}</div>
            <Input id="cc" maxLength={300} readOnly={readOnly} value={c.chiefComplaint} aria-invalid={!!errors.chiefComplaint} onChange={(e) => setField('chiefComplaint', e.target.value)} autoFocus={!readOnly && !c.chiefComplaint} />
            {errors.chiefComplaint && <p className="mt-1 text-xs text-red-500">{errors.chiefComplaint}</p>}
          </div>
          <div><div className="mb-1.5 text-sm font-medium">Symptoms</div><SymptomChips symptoms={c.symptoms} onChange={(s) => setField('symptoms', s)} suggestions={recents.symptoms} readOnly={readOnly} /></div>
          {area('hpi', 'History of present illness', 'historyOfPresentIllness', 2000)}
        </div>
      </Section>
      <Section title="Vitals" hint="Out-of-range values warn, never block"><VitalsRow vitals={c.vitals} onChange={(v) => setField('vitals', v)} readOnly={readOnly} /></Section>
      <Section title="Examination">{area('exam', 'Examination findings', 'examination', 3000)}</Section>
      <Section title="Diagnosis" hint="At least one required to complete">
        <DiagnosisSection diagnoses={c.diagnoses} onChange={(d) => setField('diagnoses', d)} recents={recents.diagnoses} readOnly={readOnly} error={errors.diagnoses} />
        <div className="mt-4 space-y-4">{area('notes', 'Clinical notes', 'clinicalNotes', 5000)}{area('plan', 'Treatment plan', 'treatmentPlan', 3000)}</div>
      </Section>
      <Section title="Prescription" hint="A transcription tool: no interaction or dose checking">
        <PrescriptionBuilder items={c.items} onChange={(i) => setField('items', i)} doctorId={doctorId} patientId={patientId} readOnly={readOnly} error={errors.items} attempted={attempted} />
        <div className="mt-4">{area('gi', 'General instructions (printed below the medicines)', 'generalInstructions', 1000, 2)}</div>
      </Section>
      <Section title="Tests advised"><TestsAdvised tests={c.testsAdvised} onChange={(t) => setField('testsAdvised', t)} readOnly={readOnly} /></Section>
      <Section title="Follow-up"><FollowUpFields value={c.followUp} onChange={(v) => setField('followUp', v)} startedAt={startedAt} readOnly={readOnly} /></Section>
    </div>
  );
}
