import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { cn } from '@/lib/cn';
import { useCan } from '@/hooks/useCan';
import { CLINIC } from '@/features/billing/money';
import { bookableDoctors } from '@/features/doctors/mock';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { PAPER_WIDTH, type PaperSize, type RxLayout } from '@/features/settings/prescription';
import { SaveBar, SettingsShell, useActor } from '@/features/settings/components/SettingsShell';
import { useSettingsStore } from '@/features/settings/settings.store';
import { validatePrescription } from '@/features/settings/validation';

const lbl = 'mb-1.5 block text-sm font-medium';
const er = (m?: string) => (m ? <p className="mt-1 text-xs text-red-500">{m}</p> : null);

function Toggle({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled: boolean }) {
  return <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--accent)]" disabled={disabled} checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}

export function Component() {
  const actor = useActor();
  const mayEdit = useCan('settings:clinic');
  const saved = useSettingsStore((s) => s.prescription);
  const clinic = useSettingsStore((s) => s.clinic);
  const save = useSettingsStore((s) => s.savePrescription);
  const { notice, show } = useNotice(6000);
  const [d, setD] = useState<RxLayout>({ ...saved });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  const set = (p: Partial<RxLayout>) => { setD((x) => ({ ...x, ...p })); setErrors({}); };
  const doctor = bookableDoctors.find((x) => x.isActive) ?? bookableDoctors[0];

  const submit = () => {
    const found = validatePrescription(d);
    setErrors(found);
    if (Object.keys(found).length) return;
    const r = save(d, actor);
    if (!r.ok) { setErrors(r.fields ?? {}); return show('error', r.error); }
    show('success', 'Prescription layout saved. New prescriptions use it; prescriptions already issued reprint exactly as they were issued.');
  };

  return (
    <SettingsShell title="Prescription" description="The header, footer and paper size on printed prescriptions, with a live preview." section="prescription">
      <Notice notice={notice} />
      {!mayEdit && <p className="rounded-lg border border-border bg-canvas px-4 py-2.5 text-sm text-ink-muted">You can view the prescription layout but not change it.</p>}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Layout</h2>
          <div><label htmlFor="rx-head" className={lbl}>Tagline under the clinic name</label><Input id="rx-head" disabled={!mayEdit} maxLength={120} value={d.headerLine} aria-invalid={!!errors.headerLine} onChange={(e) => set({ headerLine: e.target.value })} />{er(errors.headerLine)}<p className="mt-1 text-xs text-ink-muted">The clinic name, address and phone come from the <a href="/settings/clinic" className="text-accent-ink hover:underline">clinic profile</a>.</p></div>
          <div><label htmlFor="rx-foot" className={lbl}>Footer</label><Textarea id="rx-foot" rows={2} disabled={!mayEdit} maxLength={200} value={d.footer} onChange={(e) => set({ footer: e.target.value })} />{er(errors.footer)}</div>
          <div><label htmlFor="rx-disc" className={lbl}>Disclaimer</label><Textarea id="rx-disc" rows={2} disabled={!mayEdit} maxLength={300} value={d.disclaimer} onChange={(e) => set({ disclaimer: e.target.value })} />{er(errors.disclaimer)}</div>
          <div><label htmlFor="rx-paper" className={lbl}>Paper size</label><Select id="rx-paper" className="w-full" disabled={!mayEdit} value={d.paperSize} onChange={(e) => set({ paperSize: e.target.value as PaperSize })}><option value="A4">A4</option><option value="A5">A5 (half page)</option><option value="Letter">Letter</option></Select>{er(errors.paperSize)}</div>
          <div className="space-y-2 border-t border-border pt-4"><div className="text-sm font-medium">Show the doctor&apos;s</div>
            <Toggle label="Qualifications" disabled={!mayEdit} checked={d.showQualifications} onChange={(v) => set({ showQualifications: v })} />
            <Toggle label="Registration number" disabled={!mayEdit} checked={d.showRegistration} onChange={(v) => set({ showRegistration: v })} />
            <Toggle label="Signature image" disabled={!mayEdit} checked={d.showSignature} onChange={(v) => set({ showSignature: v })} /></div>
        </Card>

        <Card className="overflow-x-auto p-5">
          <h2 className="mb-3 font-semibold">Preview <span className="text-xs font-normal text-ink-muted">sample data, {d.paperSize}</span></h2>
          <div className="mx-auto rounded-lg border border-border bg-white p-6 text-sm text-slate-900 shadow-sm" style={{ width: '100%', maxWidth: PAPER_WIDTH[d.paperSize] }}>
            <div className="flex items-start justify-between border-b border-slate-300 pb-3">
              <div className="flex items-center gap-3">{clinic.logo && <img src={clinic.logo.url} alt="" className="h-10" />}<div><div className="text-lg font-bold">{clinic.name}</div>{d.headerLine && <div className="text-xs italic text-slate-500">{d.headerLine}</div>}<div className="text-xs text-slate-600">{CLINIC.address} · {CLINIC.phone}</div></div></div>
              <div className="text-right text-xs text-slate-600"><div className="font-mono">RX-KHI001-000042</div><div>12 Oct 2026</div></div>
            </div>
            <div className="border-b border-slate-300 py-2 text-xs"><div className="font-semibold">{doctor?.name} · {doctor?.specialty}</div>
              {d.showQualifications && doctor && doctor.qualifications.length > 0 && <div className="text-slate-600">{doctor.qualifications.map((q) => q.degree).join(', ')}</div>}
              {d.showRegistration && doctor?.registrationNumber && <div className="text-slate-600">Reg. no. {doctor.registrationNumber}</div>}</div>
            <div className="grid grid-cols-2 gap-2 border-b border-slate-300 py-3 text-xs"><div><span className="text-slate-500">Patient: </span><span className="font-semibold">Ayesha Khan</span></div><div><span className="text-slate-500">MRN: </span>HS-KHI001-00004</div><div><span className="text-slate-500">Age / sex: </span>34 y / female</div><div><span className="text-slate-500">Allergies: </span><span className="font-semibold">Sulfa drugs</span></div></div>
            <table className="mt-3 w-full text-xs"><thead><tr className="border-b border-slate-300 text-left text-slate-500"><th className="py-1.5">#</th><th>Medicine</th><th>Dosage</th><th>Frequency</th><th>Duration</th></tr></thead>
              <tbody><tr className="border-b border-slate-200"><td className="py-1.5">1</td><td className="font-semibold">Paracetamol 500mg</td><td>1 tablet</td><td>TDS</td><td>3 days</td></tr><tr className="border-b border-slate-200"><td className="py-1.5">2</td><td className="font-semibold">Cetirizine 10mg</td><td>1 tablet</td><td>HS</td><td>5 days</td></tr></tbody></table>
            <div className="mt-8 flex justify-end text-xs"><div className="border-t border-slate-400 pt-1 text-center" style={{ minWidth: 160 }}>{d.showSignature && <div className="mx-auto mb-1 h-8 w-24 rounded bg-slate-100 text-center text-[10px] leading-8 text-slate-400">signature</div>}{doctor?.name}</div></div>
            {(d.footer || d.disclaimer) && <div className={cn('mt-6 border-t border-slate-300 pt-2 text-center text-[11px] text-slate-500')}>{d.footer && <div>{d.footer}</div>}{d.disclaimer && <div className="mt-0.5">{d.disclaimer}</div>}</div>}
          </div>
        </Card>
      </div>
      {mayEdit && <SaveBar dirty={dirty} onSave={submit} onDiscard={() => { setD({ ...saved }); setErrors({}); }} />}
    </SettingsShell>
  );
}
