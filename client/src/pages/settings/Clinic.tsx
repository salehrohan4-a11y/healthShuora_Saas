import { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useCan } from '@/hooks/useCan';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { checkSignatureFile } from '@/features/doctors/validation';
import { SaveBar, SettingsShell, useActor } from '@/features/settings/components/SettingsShell';
import { useSettingsStore } from '@/features/settings/settings.store';
import { validateClinic, type ClinicInput } from '@/features/settings/validation';

const lbl = 'mb-1.5 block text-sm font-medium';
const er = (m?: string) => (m ? <p className="mt-1 text-xs text-red-500">{m}</p> : null);

export function Component() {
  const actor = useActor();
  const mayEdit = useCan('settings:clinic');
  const saved = useSettingsStore((s) => s.clinic);
  const save = useSettingsStore((s) => s.saveClinic);
  const { notice, show } = useNotice(6000);
  const [draft, setDraft] = useState<ClinicInput>(() => ({ ...saved, address: { ...saved.address } }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const file = useRef<HTMLInputElement>(null);
  const strip = (c: ClinicInput) => JSON.stringify({ ...c, clinicCode: undefined });
  const dirty = strip(draft) !== strip(saved);
  const set = (p: Partial<ClinicInput>) => { setDraft((d) => ({ ...d, ...p })); setErrors({}); };
  const addr = (k: keyof ClinicInput['address'], v: string) => { setDraft((d) => ({ ...d, address: { ...d.address, [k]: v } })); setErrors({}); };

  const pickLogo = async (f?: File) => {
    if (!f) return;
    const r = await checkSignatureFile(f); // magic-byte check, not the file name
    if (!r.ok) return setErrors((x) => ({ ...x, logo: r.error }));
    set({ logo: r.signature });
  };
  const submit = () => {
    const found = validateClinic(draft);
    setErrors(found);
    if (Object.keys(found).length) return;
    const r = save(draft, actor);
    if (!r.ok) { setErrors(r.fields ?? {}); return show('error', r.error); }
    show('success', 'Clinic profile saved. New invoices and prescriptions use these details; documents already issued keep theirs.');
  };

  return (
    <SettingsShell title="Clinic profile" description="Your clinic's name and contact details, as they appear on invoices, receipts and prescriptions." section="clinic">
      <Notice notice={notice} />
      {!mayEdit && <p className="rounded-lg border border-border bg-canvas px-4 py-2.5 text-sm text-ink-muted">You can view the clinic profile but not change it.</p>}

      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Identity</h2><Badge tone="neutral" title="Permanent: it prefixes patient numbers">Clinic code <span className="ml-1 font-mono">{saved.clinicCode}</span></Badge></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="c-name" className={lbl}>Clinic name</label><Input id="c-name" disabled={!mayEdit} value={draft.name} maxLength={100} aria-invalid={!!errors.name} onChange={(e) => set({ name: e.target.value })} />{er(errors.name)}</div>
          <div><label htmlFor="c-legal" className={lbl}>Legal name</label><Input id="c-legal" disabled={!mayEdit} value={draft.legalName} maxLength={150} onChange={(e) => set({ legalName: e.target.value })} />{er(errors.legalName)}</div>
          <div><label htmlFor="c-reg" className={lbl}>Registration number</label><Input id="c-reg" disabled={!mayEdit} value={draft.registrationNumber} maxLength={60} onChange={(e) => set({ registrationNumber: e.target.value })} />{er(errors.registrationNumber)}</div>
          <div>
            <div className={lbl}>Logo</div>
            {draft.logo ? (
              <div className="flex items-center gap-3 rounded-lg border border-border p-2"><img src={draft.logo.url} alt="Clinic logo" className="h-10 rounded bg-white p-1" /><span className="min-w-0 flex-1 truncate text-sm">{draft.logo.name}</span>{mayEdit && <Button variant="ghost" size="sm" aria-label="Remove logo" onClick={() => set({ logo: null })}><Trash2 className="size-4" /></Button>}</div>
            ) : (
              <button type="button" disabled={!mayEdit} onClick={() => file.current?.click()} className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border text-sm text-ink-muted hover:border-accent hover:text-ink disabled:opacity-60"><ImagePlus className="size-4" aria-hidden />Upload PNG or JPG (1 MB)</button>
            )}
            <input ref={file} type="file" hidden accept="image/png,image/jpeg" onChange={(e) => { void pickLogo(e.target.files?.[0]); e.target.value = ''; }} />{er(errors.logo)}
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="mb-4 font-semibold">Contact</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="c-phone" className={lbl}>Phone</label><Input id="c-phone" inputMode="tel" disabled={!mayEdit} value={draft.phone} aria-invalid={!!errors.phone} onChange={(e) => set({ phone: e.target.value })} />{er(errors.phone)}</div>
          <div><label htmlFor="c-email" className={lbl}>Email</label><Input id="c-email" type="email" disabled={!mayEdit} value={draft.email} onChange={(e) => set({ email: e.target.value })} />{er(errors.email)}</div>
          <div className="sm:col-span-2"><label htmlFor="c-web" className={lbl}>Website</label><Input id="c-web" disabled={!mayEdit} placeholder="https://" value={draft.website} onChange={(e) => set({ website: e.target.value })} />{er(errors.website)}</div>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="mb-4 font-semibold">Address</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><label htmlFor="c-l1" className={lbl}>Address line 1</label><Input id="c-l1" disabled={!mayEdit} value={draft.address.line1} aria-invalid={!!errors.line1} onChange={(e) => addr('line1', e.target.value)} />{er(errors.line1)}</div>
          <div className="sm:col-span-2"><label htmlFor="c-l2" className={lbl}>Address line 2</label><Input id="c-l2" disabled={!mayEdit} value={draft.address.line2} onChange={(e) => addr('line2', e.target.value)} />{er(errors.line2)}</div>
          <div><label htmlFor="c-city" className={lbl}>City</label><Input id="c-city" disabled={!mayEdit} value={draft.address.city} aria-invalid={!!errors.city} onChange={(e) => addr('city', e.target.value)} />{er(errors.city)}</div>
          <div><label htmlFor="c-state" className={lbl}>Province / state</label><Input id="c-state" disabled={!mayEdit} value={draft.address.state} onChange={(e) => addr('state', e.target.value)} />{er(errors.state)}</div>
          <div><label htmlFor="c-zip" className={lbl}>Postal code</label><Input id="c-zip" disabled={!mayEdit} value={draft.address.postalCode} onChange={(e) => addr('postalCode', e.target.value)} />{er(errors.postalCode)}</div>
          <div><label htmlFor="c-country" className={lbl}>Country</label><Input id="c-country" disabled={!mayEdit} value={draft.address.country} onChange={(e) => addr('country', e.target.value)} />{er(errors.country)}</div>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 font-semibold">How it looks on documents</h2>
        <div className="rounded-lg border border-border bg-white p-4 text-slate-900">
          <div className="flex items-center gap-3">{draft.logo && <img src={draft.logo.url} alt="" className="h-10" />}<div><div className="text-base font-bold">{draft.name || 'Clinic name'}</div>
            <div className="text-xs text-slate-600">{[draft.address.line1, draft.address.line2, draft.address.city, draft.address.postalCode].filter(Boolean).join(', ') || 'Address'} · {draft.phone || 'Phone'}</div></div></div>
        </div>
        <p className="mt-2 text-xs text-ink-muted">Changes apply to documents created from now on. Invoices and prescriptions already issued keep the details they were issued with.</p>
      </Card>

      {mayEdit && <SaveBar dirty={dirty} onSave={submit} onDiscard={() => { setDraft({ ...saved, address: { ...saved.address } }); setErrors({}); }} />}
    </SettingsShell>
  );
}
