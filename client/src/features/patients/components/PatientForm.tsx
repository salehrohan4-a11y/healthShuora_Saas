import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { draftStore } from '@/hooks/useLocalDraft';
import { parseLocal } from '@/features/appointments/utils';
import { checkDuplicate } from '../duplicates';
import { BLOOD_GROUPS, E164, MARITAL, patientSchema, type PatientFormValues } from '../schemas';
import { usePatientsStore } from '../patients.store';
import { usePatientStats } from '../usePatientStats';
import type { Patient, PatientInput } from '../types';
import { ModerateDuplicateNote, SimilarPatients, StrongDuplicatePanel } from './DuplicateWarning';

const DRAFT_KEY = 'hs-patient-draft';
const blankAllergy = { substance: '', reaction: '', severity: 'unknown' as const };
const blankCondition = { name: '', icd10Code: '', since: '', status: 'active' as const, notes: '' };

const blank: PatientFormValues = {
  name: '', phone: '+92', gender: 'male', ageMode: 'age', age: '', dateOfBirth: '', bloodGroup: 'unknown', maritalStatus: 'undisclosed',
  nationalId: '', occupation: '', phoneAlt: '', email: '', line1: '', line2: '', city: '', state: '', postalCode: '',
  ecName: '', ecRelation: '', ecPhone: '', allergies: [blankAllergy], conditions: [blankCondition], notes: '',
};

const fromPatient = (p: Patient): PatientFormValues => ({
  name: p.name, phone: p.phone, gender: p.gender, ageMode: p.dobIsApproximate ? 'age' : 'dob', age: String(p.age), dateOfBirth: p.dateOfBirth,
  bloodGroup: p.bloodGroup, maritalStatus: p.maritalStatus, nationalId: p.nationalId ?? '', occupation: p.occupation ?? '', phoneAlt: p.phoneAlt ?? '', email: p.email ?? '',
  line1: p.address.line1 ?? '', line2: p.address.line2 ?? '', city: p.address.city ?? '', state: p.address.state ?? '', postalCode: p.address.postalCode ?? '',
  ecName: p.emergencyContact.name ?? '', ecRelation: p.emergencyContact.relation ?? '', ecPhone: p.emergencyContact.phone ?? '',
  allergies: p.allergies.length ? p.allergies.map((a) => ({ substance: a.substance, reaction: a.reaction ?? '', severity: a.severity })) : [blankAllergy],
  conditions: p.conditions.length ? p.conditions.map((c) => ({ name: c.name, icd10Code: c.icd10Code ?? '', since: c.since ?? '', status: c.status, notes: c.notes ?? '' })) : [blankCondition],
  notes: p.notes ?? '',
});

const toInput = (v: PatientFormValues): PatientInput => ({
  name: v.name, phone: v.phone, gender: v.gender, ...(v.ageMode === 'age' ? { age: Number(v.age) } : { dateOfBirth: v.dateOfBirth }),
  bloodGroup: v.bloodGroup, maritalStatus: v.maritalStatus, nationalId: v.nationalId, occupation: v.occupation, phoneAlt: v.phoneAlt, email: v.email,
  address: { line1: v.line1, line2: v.line2, city: v.city, state: v.state, postalCode: v.postalCode },
  emergencyContact: { name: v.ecName, relation: v.ecRelation, phone: v.ecPhone },
  allergies: v.allergies.filter((a) => a.substance).map((a) => ({ substance: a.substance, reaction: a.reaction, severity: a.severity })),
  conditions: v.conditions.filter((c) => c.name).map((c) => ({ name: c.name, icd10Code: c.icd10Code || undefined, since: c.since || undefined, status: c.status, notes: c.notes || undefined })),
  notes: v.notes,
});

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <Card className="p-5"><h2 className="mb-4 font-semibold">{title}</h2><div className="grid gap-4 sm:grid-cols-2">{children}</div></Card>;
}
function Field({ id, label, error, children, wide }: { id: string; label: string; error?: string; children: ReactNode; wide?: boolean }) {
  return <div className={wide ? 'sm:col-span-2' : ''}><label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>{children}{error && <p className="mt-1 text-xs text-red-500">{error}</p>}</div>;
}

interface FormProps { mode: 'create' | 'edit'; patient?: Patient; variant?: 'page' | 'modal'; onSaved?: (p: Patient, thenBook: boolean, flash: string) => void; onCancel?: () => void }

export function PatientForm({ mode, patient, variant = 'page', onSaved, onCancel }: FormProps) {
  const navigate = useNavigate();
  const create = usePatientsStore((s) => s.create);
  const update = usePatientsStore((s) => s.update);
  const patients = usePatientsStore((s) => s.patients);
  const stats = usePatientStats();
  const [quick, setQuick] = useState(mode === 'create');
  const [showStrong, setShowStrong] = useState(false);
  const [ack, setAck] = useState(false);
  const ackRef = useRef(false);
  const strongRef = useRef<HTMLDivElement>(null);
  const [formError, setFormError] = useState('');

  const defaults = useMemo(() => (patient ? fromPatient(patient) : draftStore.read<PatientFormValues>(DRAFT_KEY) ?? blank), [patient]);
  const { register, handleSubmit, control, watch, setValue, formState: { errors, isSubmitting } } = useForm<PatientFormValues>({ resolver: zodResolver(patientSchema), defaultValues: defaults });
  const allergies = useFieldArray({ control, name: 'allergies' });
  const conditions = useFieldArray({ control, name: 'conditions' });
  const err = (m?: string) => m;

  // a failed save must never lose what was typed: keep the create draft in session storage
  useEffect(() => {
    if (mode !== 'create') return;
    const sub = watch((v) => draftStore.write(DRAFT_KEY, v));
    return () => sub.unsubscribe();
  }, [watch, mode]);

  const [name, phone, nationalId, ageMode, age, dob] = watch(['name', 'phone', 'nationalId', 'ageMode', 'age', 'dateOfBirth']);
  const birthYear = ageMode === 'age' ? (/^\d{1,3}$/.test(age) ? new Date().getFullYear() - Number(age) : undefined) : (dob ? Number(dob.slice(0, 4)) || undefined : undefined);
  const dup = useMemo(() => checkDuplicate(patients, { name, phone: E164.test(phone) ? phone : '', nationalId, birthYear, excludeId: patient?.id }), [patients, name, phone, nationalId, birthYear, patient?.id]);

  const save = (v: PatientFormValues, thenBook: boolean) => {
    if (dup.strong.length && !ackRef.current) { setShowStrong(true); setTimeout(() => strongRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0); return; }
    setFormError('');
    const done = (p: Patient, flash: string) => {
      if (onSaved) return onSaved(p, thenBook, flash); // popup mode: the caller decides what happens next
      navigate(thenBook ? `/appointments/new?patientId=${p.id}` : `/patients/${p.id}`, { state: { flash } });
    };
    if (mode === 'create') {
      const p = create(toInput(v));
      draftStore.clear(DRAFT_KEY);
      return done(p, `Patient registered. MRN ${p.mrn}.`);
    }
    const r = update(patient?.id ?? '', toInput(v));
    if (!r.ok) return setFormError(r.error);
    done(r.data, 'Patient updated.');
  };
  const submit = (thenBook: boolean) => handleSubmit((v) => save(v, thenBook));
  const proceedAnyway = () => { ackRef.current = true; setAck(true); void submit(false)(); };

  const isQuick = mode === 'create' && quick;
  useEffect(() => { if (isQuick && ageMode !== 'age') setValue('ageMode', 'age'); }, [isQuick, ageMode, setValue]); // quick mode only asks for age
  const cancelTo = patient ? `/patients/${patient.id}` : '/patients';

  return (
    <form onSubmit={submit(false)} noValidate>
      {mode === 'create' && (
        <label className="mb-4 flex w-fit cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface px-4 py-2.5 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={quick} onChange={(e) => { setQuick(e.target.checked); if (e.target.checked) setValue('ageMode', 'age'); }} />
          <span><span className="font-medium">Quick register</span> <span className="text-ink-muted">· name, phone, gender and age only. Add the rest later.</span></span>
        </label>
      )}

      <div className={cn('grid gap-4', variant === 'page' && 'lg:grid-cols-[1fr_300px]')}>
        <div className="space-y-4">
          <Section title="Identity">
            <Field id="name" label="Full name" wide error={err(errors.name?.message)}><Input id="name" autoComplete="off" aria-invalid={!!errors.name} {...register('name')} /></Field>
            <Field id="gender" label="Gender" error={err(errors.gender?.message)}>
              <Select id="gender" className="w-full" {...register('gender')}><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option><option value="undisclosed">Prefer not to say</option></Select>
            </Field>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <label htmlFor={ageMode === 'age' ? 'age' : 'dateOfBirth'} className="font-medium">{ageMode === 'age' ? 'Age' : 'Date of birth'}</label>
                {!isQuick && <button type="button" className="text-xs text-accent-ink hover:underline" onClick={() => setValue('ageMode', ageMode === 'age' ? 'dob' : 'age')}>{ageMode === 'age' ? 'Enter date of birth' : 'Enter age instead'}</button>}
              </div>
              {ageMode === 'age'
                ? <Input id="age" type="number" inputMode="numeric" min={0} max={130} aria-invalid={!!errors.age} {...register('age')} />
                : <Input id="dateOfBirth" type="date" max={new Date().toISOString().slice(0, 10)} aria-invalid={!!errors.dateOfBirth} {...register('dateOfBirth')} />}
              {(errors.age || errors.dateOfBirth) && <p className="mt-1 text-xs text-red-500">{errors.age?.message ?? errors.dateOfBirth?.message}</p>}
              {ageMode === 'age' && /^\d{1,3}$/.test(age) && <p className="mt-1 text-xs text-ink-muted">Approximate: recorded as 1 Jan {new Date().getFullYear() - Number(age)}</p>}
              {ageMode === 'dob' && dob && !errors.dateOfBirth && <p className="mt-1 text-xs text-ink-muted">Born {parseLocal(dob).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>}
            </div>
            {!isQuick && (
              <>
                <Field id="maritalStatus" label="Marital status"><Select id="maritalStatus" className="w-full capitalize" {...register('maritalStatus')}>{MARITAL.map((m) => <option key={m} value={m}>{m === 'undisclosed' ? 'Prefer not to say' : m[0].toUpperCase() + m.slice(1)}</option>)}</Select></Field>
                <Field id="nationalId" label="National ID (CNIC)" error={err(errors.nationalId?.message)}><Input id="nationalId" {...register('nationalId')} /></Field>
                <Field id="occupation" label="Occupation" error={err(errors.occupation?.message)}><Input id="occupation" {...register('occupation')} /></Field>
              </>
            )}
          </Section>

          <Section title="Contact">
            <Field id="phone" label="Phone" error={err(errors.phone?.message)}>
              <Input id="phone" inputMode="tel" aria-invalid={!!errors.phone} {...register('phone', { onBlur: () => { if (dup.strong.length) setShowStrong(true); } })} />
            </Field>
            {!isQuick && (
              <>
                <Field id="phoneAlt" label="Alternate phone" error={err(errors.phoneAlt?.message)}><Input id="phoneAlt" inputMode="tel" {...register('phoneAlt')} /></Field>
                <Field id="email" label="Email (optional)" wide error={err(errors.email?.message)}><Input id="email" type="email" {...register('email')} /></Field>
                <Field id="line1" label="Address line 1" wide error={err(errors.line1?.message)}><Input id="line1" {...register('line1')} /></Field>
                <Field id="line2" label="Address line 2" wide error={err(errors.line2?.message)}><Input id="line2" {...register('line2')} /></Field>
                <Field id="city" label="City" error={err(errors.city?.message)}><Input id="city" {...register('city')} /></Field>
                <Field id="state" label="Province / state" error={err(errors.state?.message)}><Input id="state" {...register('state')} /></Field>
                <Field id="postalCode" label="Postal code" error={err(errors.postalCode?.message)}><Input id="postalCode" {...register('postalCode')} /></Field>
              </>
            )}
          </Section>

          {showStrong && dup.strong.length > 0 && (
            <StrongDuplicatePanel ref={strongRef} matches={dup.strong} stats={stats} acknowledged={ack} proceedLabel={mode === 'create' ? 'Register anyway' : 'Save anyway'} onProceed={proceedAnyway} />
          )}

          {!isQuick && (
            <>
              <Card className="p-5">
                <h2 className="mb-4 font-semibold">Medical</h2>
                <div className="mb-5 max-w-xs"><Field id="bloodGroup" label="Blood group"><Select id="bloodGroup" className="w-full" {...register('bloodGroup')}>{BLOOD_GROUPS.map((b) => <option key={b} value={b}>{b === 'unknown' ? 'Unknown' : b}</option>)}</Select></Field></div>

                <div className="mb-2 text-sm font-medium">Allergies</div>
                <div className="space-y-3">
                  {allergies.fields.map((f, i) => (
                    <div key={f.id} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1.2fr_1.2fr_130px_auto]">
                      <div><Input aria-label={`Allergy ${i + 1} substance`} placeholder="Substance, e.g. Penicillin" {...register(`allergies.${i}.substance`)} />{errors.allergies?.[i]?.substance && <p className="mt-1 text-xs text-red-500">{errors.allergies[i]?.substance?.message}</p>}</div>
                      <Input aria-label={`Allergy ${i + 1} reaction`} placeholder="Reaction (optional)" {...register(`allergies.${i}.reaction`)} />
                      <Select aria-label={`Allergy ${i + 1} severity`} {...register(`allergies.${i}.severity`)}><option value="unknown">Unknown</option><option value="mild">Mild</option><option value="moderate">Moderate</option><option value="severe">Severe</option></Select>
                      <Button type="button" variant="ghost" size="sm" aria-label={`Remove allergy ${i + 1}`} onClick={() => allergies.remove(i)}><Trash2 className="size-4" /></Button>
                    </div>
                  ))}
                </div>
                <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => allergies.append(blankAllergy)}><Plus className="size-4" />Add allergy</Button>

                <div className="mb-2 mt-6 text-sm font-medium">Chronic conditions</div>
                <div className="space-y-3">
                  {conditions.fields.map((f, i) => (
                    <div key={f.id} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1.4fr_90px_140px_130px_auto]">
                      <div><Input aria-label={`Condition ${i + 1} name`} placeholder="Condition" {...register(`conditions.${i}.name`)} />{errors.conditions?.[i]?.name && <p className="mt-1 text-xs text-red-500">{errors.conditions[i]?.name?.message}</p>}</div>
                      <Input aria-label={`Condition ${i + 1} ICD-10`} placeholder="ICD-10" {...register(`conditions.${i}.icd10Code`)} />
                      <Input aria-label={`Condition ${i + 1} since`} type="date" {...register(`conditions.${i}.since`)} />
                      <Select aria-label={`Condition ${i + 1} status`} {...register(`conditions.${i}.status`)}><option value="active">Active</option><option value="in_remission">In remission</option><option value="resolved">Resolved</option></Select>
                      <Button type="button" variant="ghost" size="sm" aria-label={`Remove condition ${i + 1}`} onClick={() => conditions.remove(i)}><Trash2 className="size-4" /></Button>
                    </div>
                  ))}
                </div>
                <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => conditions.append(blankCondition)}><Plus className="size-4" />Add condition</Button>
              </Card>

              <Section title="Emergency contact">
                <Field id="ecName" label="Name" error={err(errors.ecName?.message)}><Input id="ecName" {...register('ecName')} /></Field>
                <Field id="ecRelation" label="Relation" error={err(errors.ecRelation?.message)}><Input id="ecRelation" {...register('ecRelation')} /></Field>
                <Field id="ecPhone" label="Phone" error={err(errors.ecPhone?.message)}><Input id="ecPhone" inputMode="tel" {...register('ecPhone')} /></Field>
                <Field id="notes" label="Administrative notes" wide error={err(errors.notes?.message)}>
                  <Textarea id="notes" maxLength={2000} {...register('notes')} />
                  <p className="mt-1 text-xs text-ink-muted">Not a clinical record. Clinical content belongs in a consultation.</p>
                </Field>
              </Section>
            </>
          )}
        </div>

        <aside className={cn('space-y-4', variant === 'page' && 'lg:sticky lg:top-0 lg:self-start')}>
          <SimilarPatients matches={dup.weak} stats={stats} />
        </aside>
      </div>

      <div className="sticky bottom-0 z-10 -mx-6 -mb-6 mt-6 border-t border-border bg-surface px-6 py-3">
        <div className="space-y-2">
          <ModerateDuplicateNote matches={dup.moderate} />
          {formError && <p role="alert" className="text-sm text-red-500">{formError}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            {onCancel ? <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button> : <Link to={cancelTo}><Button type="button" variant="secondary">Cancel</Button></Link>}
            <Button type="button" variant="secondary" disabled={isSubmitting} onClick={() => void submit(true)()}>Save &amp; book appointment</Button>
            <Button type="submit" loading={isSubmitting}>{mode === 'create' ? 'Register patient' : 'Save changes'}</Button>
          </div>
        </div>
      </div>
    </form>
  );
}
