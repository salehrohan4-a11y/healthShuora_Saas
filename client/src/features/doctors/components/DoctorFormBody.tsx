import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MultiSelect } from '@/components/ui/MultiSelect';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/stores/auth.store';
import { moneyToInput, parseMoney } from '@/features/billing/money';
import { generateDoctorCode } from '../code';
import { useDoctorsStore, PLAN, activeCount } from '../doctors.store';
import { departments, SPECIALIZATIONS, type BookableDoctor, type DoctorSignature } from '../mock';
import { checkSignatureFile, validateDoctor, type DoctorInput } from '../validation';

interface Q { key: number; degree: string; institution: string; year: string }
interface Props { mode: 'create' | 'edit'; doctor?: BookableDoctor; variant: 'page' | 'modal'; onDone: (d: BookableDoctor, created: boolean) => void; onCancel: () => void }

let qk = 0;
const num = (s: string): number | null => (s.trim() === '' || !/^-?\d+$/.test(s.trim()) ? null : Number(s));
const lbl = 'mb-1.5 block text-sm font-medium';
const er = (m?: string) => (m ? <p className="mt-1 text-xs text-red-500">{m}</p> : null);

export function DoctorFormBody({ mode, doctor, variant, onDone, onCancel }: Props) {
  const user = useAuthStore((s) => s.user);
  const doctors = useDoctorsStore((s) => s.doctors);
  const create = useDoctorsStore((s) => s.create);
  const update = useDoctorsStore((s) => s.update);
  const edit = mode === 'edit';

  const [name, setName] = useState(doctor?.name ?? '');
  const [specialty, setSpecialty] = useState(doctor?.specialty ?? '');
  const [deps, setDeps] = useState<string[]>(doctor?.departmentIds ?? []);
  const [room, setRoom] = useState(doctor?.room ?? '');
  const [quals, setQuals] = useState<Q[]>(() => (doctor?.qualifications.length ? doctor.qualifications.map((q) => ({ key: ++qk, degree: q.degree, institution: q.institution, year: q.year ? String(q.year) : '' })) : [{ key: ++qk, degree: '', institution: '', year: '' }]));
  const [reg, setReg] = useState(doctor?.registrationNumber ?? '');
  const [exp, setExp] = useState(doctor?.experienceYears != null ? String(doctor.experienceYears) : '');
  const [phone, setPhone] = useState(doctor?.phone ?? '+92');
  const [email, setEmail] = useState(doctor?.email ?? '');
  const [fee, setFee] = useState(doctor ? moneyToInput(doctor.consultationFee) : '');
  const [followFee, setFollowFee] = useState(doctor?.followUpFee != null ? moneyToInput(doctor.followUpFee) : '');
  const [followDays, setFollowDays] = useState(String(doctor?.followUpDays ?? 14));
  const [slot, setSlot] = useState(String(doctor?.slotDurationMinutes ?? 15));
  const [buffer, setBuffer] = useState(String(doctor?.bufferMinutes ?? 0));
  const [max, setMax] = useState(doctor?.maxPatientsPerDay != null ? String(doctor.maxPatientsPerDay) : '');
  const [signature, setSignature] = useState<DoctorSignature | null>(doctor?.signature ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const file = useRef<HTMLInputElement>(null);
  const limitReached = !edit && activeCount(doctors) >= PLAN.doctorLimit;

  const code = useMemo(() => (edit && doctor ? doctor.code : generateDoctorCode(name || 'Doctor', doctors.map((d) => d.code))), [edit, doctor, name, doctors]);

  const pickSignature = async (f?: File) => {
    if (!f) return;
    const r = await checkSignatureFile(f); // content-sniffed, not trusted by extension
    if (!r.ok) return setErrors((x) => ({ ...x, signature: r.error }));
    setErrors((x) => ({ ...x, signature: '' })); setSignature(r.signature);
  };

  const submit = () => {
    const feeMinor = fee.trim() === '' ? null : parseMoney(fee);
    const followMinor = followFee.trim() === '' ? null : parseMoney(followFee);
    const input: DoctorInput = {
      name, specialty, departmentIds: deps, room, registrationNumber: reg, experienceYears: num(exp), phone: phone.trim() === '+92' ? '' : phone, email,
      qualifications: quals.filter((q) => q.degree.trim() || q.institution.trim() || q.year.trim()).map((q) => ({ degree: q.degree, institution: q.institution, year: q.year.trim() === '' ? null : Number(q.year) })),
      consultationFee: feeMinor, followUpFee: followMinor, followUpDays: num(followDays), slotDurationMinutes: num(slot), bufferMinutes: num(buffer), maxPatientsPerDay: max.trim() === '' ? null : num(max), signature,
    };
    const found = validateDoctor(input);
    if (fee.trim() !== '' && feeMinor === null) found.consultationFee = 'Enter a valid amount, e.g. 1500 or 1500.50';
    if (followFee.trim() !== '' && followMinor === null) found.followUpFee = 'Enter a valid amount.';
    setErrors(found);
    if (Object.keys(found).length) return;
    const actor = { id: user?.id ?? '', role: user?.role ?? '' };
    const r = edit && doctor ? update(doctor.id, input, actor) : create(input, actor);
    if (!r.ok) return setErrors({ ...(r.fields ?? {}), form: r.error, ...(r.code === 'PLAN_LIMIT' ? { plan: '1' } : {}) });
    onDone(r.data, !edit);
  };

  const card = 'rounded-xl border border-border bg-surface p-5';
  const initials = name.replace(/^dr\.?\s*/i, '').split(' ').filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className={cn('space-y-4', variant === 'page' && 'mx-auto max-w-3xl')}>
      {limitReached && <p role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">Your {PLAN.name} plan allows {PLAN.doctorLimit} active doctors and you have {activeCount(doctors)}. <Link to="/subscription" className="font-medium text-accent-ink hover:underline">Upgrade the plan</Link> or deactivate a doctor to add another.</p>}

      <section className={card}>
        <h2 className="mb-4 font-semibold">Profile</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-center gap-4 sm:col-span-2">
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-accent-soft text-lg font-semibold text-accent-ink" aria-hidden>{initials || 'Dr'}</span>
            <div className="min-w-0 flex-1"><label htmlFor="dr-name" className={lbl}>Full name</label><Input id="dr-name" value={name} maxLength={100} placeholder="Dr. Full Name" aria-invalid={!!errors.name} onChange={(e) => { setName(e.target.value); setErrors({}); }} />{er(errors.name)}</div>
          </div>
          <div><div className={lbl}>Doctor code</div><div className="flex h-10 items-center gap-2 rounded-lg border border-border bg-canvas px-3 text-sm"><span className="font-mono font-semibold">{code}</span><span className="text-xs text-ink-muted">{edit ? 'permanent (used on tokens)' : 'generated from the name'}</span></div></div>
          <div><label htmlFor="dr-spec" className={lbl}>Specialization</label><Input id="dr-spec" list="specs" value={specialty} aria-invalid={!!errors.specialty} onChange={(e) => { setSpecialty(e.target.value); setErrors({}); }} /><datalist id="specs">{SPECIALIZATIONS.map((s) => <option key={s} value={s} />)}</datalist>{er(errors.specialty)}</div>
          <div><div className={lbl}>Departments</div><MultiSelect label="Departments" allLabel="Choose departments" value={deps} onChange={(v) => { setDeps(v); setErrors({}); }} options={departments.map((d) => ({ value: d.id, label: d.name }))} />{er(errors.departmentIds)}</div>
          <div><label htmlFor="dr-room" className={lbl}>Room (optional)</label><Input id="dr-room" maxLength={30} value={room} onChange={(e) => setRoom(e.target.value)} />{er(errors.room)}</div>
          <div><label htmlFor="dr-reg" className={lbl}>Registration number</label><Input id="dr-reg" maxLength={40} placeholder="e.g. PMDC-12345" value={reg} onChange={(e) => setReg(e.target.value)} />{er(errors.registrationNumber)}</div>
          <div><label htmlFor="dr-exp" className={lbl}>Experience (years)</label><Input id="dr-exp" inputMode="numeric" value={exp} aria-invalid={!!errors.experienceYears} onChange={(e) => { setExp(e.target.value); setErrors({}); }} />{er(errors.experienceYears)}</div>
        </div>
      </section>

      <section className={card}>
        <h2 className="mb-1 font-semibold">Qualifications</h2><p className="mb-3 text-xs text-ink-muted">Printed on prescriptions under the doctor&apos;s name.</p>
        <div className="space-y-2">
          {quals.map((q, k) => (
            <div key={q.key} className="grid gap-2 sm:grid-cols-[1fr_1.3fr_90px_auto]">
              <div><Input aria-label={`Degree ${k + 1}`} placeholder="Degree, e.g. MBBS" value={q.degree} onChange={(e) => setQuals(quals.map((x) => (x.key === q.key ? { ...x, degree: e.target.value } : x)))} />{er(errors[`qualifications.${k}.degree`])}</div>
              <Input aria-label={`Institution ${k + 1}`} placeholder="Institution" value={q.institution} onChange={(e) => setQuals(quals.map((x) => (x.key === q.key ? { ...x, institution: e.target.value } : x)))} />
              <div><Input aria-label={`Year ${k + 1}`} inputMode="numeric" placeholder="Year" value={q.year} onChange={(e) => setQuals(quals.map((x) => (x.key === q.key ? { ...x, year: e.target.value.replace(/\D/g, '').slice(0, 4) } : x)))} />{er(errors[`qualifications.${k}.year`])}</div>
              <Button type="button" variant="ghost" size="sm" aria-label={`Remove qualification ${k + 1}`} onClick={() => setQuals(quals.length > 1 ? quals.filter((x) => x.key !== q.key) : [{ key: ++qk, degree: '', institution: '', year: '' }])}><Trash2 className="size-4" /></Button>
            </div>
          ))}
        </div>
        <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setQuals([...quals, { key: ++qk, degree: '', institution: '', year: '' }])}><Plus className="size-4" />Add qualification</Button>
      </section>

      <section className={card}>
        <h2 className="mb-4 font-semibold">Contact and fees</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="dr-phone" className={lbl}>Phone</label><Input id="dr-phone" inputMode="tel" value={phone} aria-invalid={!!errors.phone} onChange={(e) => { setPhone(e.target.value); setErrors({}); }} />{er(errors.phone)}</div>
          <div><label htmlFor="dr-email" className={lbl}>Email (optional)</label><Input id="dr-email" type="email" value={email} aria-invalid={!!errors.email} onChange={(e) => { setEmail(e.target.value); setErrors({}); }} />{er(errors.email)}</div>
          <div><label htmlFor="dr-fee" className={lbl}>Consultation fee</label><div className="flex items-center gap-2"><span className="text-sm text-ink-muted">Rs</span><Input id="dr-fee" inputMode="decimal" className="text-right" value={fee} aria-invalid={!!errors.consultationFee} onChange={(e) => { if (/^\d*\.?\d{0,2}$/.test(e.target.value)) { setFee(e.target.value); setErrors({}); } }} /></div>{er(errors.consultationFee)}</div>
          <div><label htmlFor="dr-ffee" className={lbl}>Follow-up fee (optional)</label><div className="flex items-center gap-2"><span className="text-sm text-ink-muted">Rs</span><Input id="dr-ffee" inputMode="decimal" className="text-right" value={followFee} onChange={(e) => { if (/^\d*\.?\d{0,2}$/.test(e.target.value)) { setFollowFee(e.target.value); setErrors({}); } }} /></div>{er(errors.followUpFee)}</div>
          <div><label htmlFor="dr-fdays" className={lbl}>Follow-up window (days)</label><Input id="dr-fdays" inputMode="numeric" value={followDays} aria-invalid={!!errors.followUpDays} onChange={(e) => { setFollowDays(e.target.value); setErrors({}); }} />{er(errors.followUpDays)}</div>
        </div>
      </section>

      <section className={card}>
        <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Slots</h2>{edit && <Badge tone="neutral">Managed on Availability</Badge>}</div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><label htmlFor="dr-slot" className={lbl}>Slot length (min)</label><Input id="dr-slot" inputMode="numeric" disabled={edit} value={slot} aria-invalid={!!errors.slotDurationMinutes} onChange={(e) => { setSlot(e.target.value); setErrors({}); }} />{er(errors.slotDurationMinutes)}</div>
          <div><label htmlFor="dr-buf" className={lbl}>Buffer (min)</label><Input id="dr-buf" inputMode="numeric" disabled={edit} value={buffer} aria-invalid={!!errors.bufferMinutes} onChange={(e) => { setBuffer(e.target.value); setErrors({}); }} />{er(errors.bufferMinutes)}</div>
          <div><label htmlFor="dr-max" className={lbl}>Max patients / day</label><Input id="dr-max" inputMode="numeric" disabled={edit} placeholder="No cap" value={max} aria-invalid={!!errors.maxPatientsPerDay} onChange={(e) => { setMax(e.target.value); setErrors({}); }} />{er(errors.maxPatientsPerDay)}</div>
        </div>
        <p className="mt-3 text-xs text-ink-muted">{edit && doctor ? <>Changing slot settings can affect booked appointments, so they are edited on the <Link className="font-medium text-accent-ink hover:underline" to={`/doctors/${doctor.id}/availability`}>Availability</Link> page, where bookings are checked first.</> : 'A new doctor has no working hours yet. You will set their weekly availability next, and they become bookable once you do.'}</p>
      </section>

      <section className={card}>
        <h2 className="mb-1 font-semibold">Signature</h2><p className="mb-3 text-xs text-ink-muted">Printed on prescriptions. PNG or JPG, up to 1 MB.</p>
        {signature ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"><img src={signature.url} alt="Signature preview" className="max-h-16 rounded bg-white p-1" /><div className="min-w-0 flex-1 truncate text-sm">{signature.name}</div><Button type="button" variant="ghost" size="sm" aria-label="Remove signature" onClick={() => setSignature(null)}><Trash2 className="size-4" /></Button></div>
        ) : (
          <button type="button" onClick={() => file.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 py-5 text-sm text-ink-muted hover:border-accent hover:text-ink"><ImagePlus className="size-4" aria-hidden />Upload a signature image</button>
        )}
        <input ref={file} type="file" hidden accept="image/png,image/jpeg" onChange={(e) => { void pickSignature(e.target.files?.[0]); e.target.value = ''; }} />
        {er(errors.signature)}
      </section>

      {errors.form && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{errors.form}{errors.plan && <> <Link to="/subscription" className="font-medium underline">View plans</Link></>}</p>}
      <div className={cn('flex justify-end gap-2', variant === 'page' && 'sticky bottom-0 -mx-6 -mb-6 border-t border-border bg-surface px-6 py-3')}>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button onClick={submit} disabled={limitReached}>{edit ? 'Save changes' : 'Add doctor'}</Button>
      </div>
    </div>
  );
}
