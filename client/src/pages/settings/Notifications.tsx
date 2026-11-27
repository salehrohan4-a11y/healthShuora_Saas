import { useRef, useState } from 'react';
import { Info, RotateCcw } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { cn } from '@/lib/cn';
import { useCan } from '@/hooks/useCan';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { SaveBar, SettingsShell, useActor } from '@/features/settings/components/SettingsShell';
import {
  CHANNELS, DEFAULT_TEMPLATES, EVENTS, SAMPLE, TEMPLATE_KEYS, TEMPLATE_LABEL, TEMPLATE_PLACEHOLDERS, renderTemplate, smsSegments, validateNotifications, validateTemplate,
  type Channel, type EventDef, type NotificationSettings, type Recipient, type TemplateKey,
} from '@/features/settings/notifications';
import { useSettingsStore } from '@/features/settings/settings.store';

const GROUPS: { key: Recipient; title: string; hint: string }[] = [
  { key: 'patient', title: 'Patients', hint: 'Messages sent to the patient.' }, { key: 'doctor', title: 'Doctors', hint: 'Alerts for the doctor on duty.' }, { key: 'owner', title: 'Owner', hint: 'Business alerts for the clinic owner.' },
];
const er = (m?: string) => (m ? <p className="mt-1 text-xs text-red-500">{m}</p> : null);
const clone = (n: NotificationSettings): NotificationSettings => JSON.parse(JSON.stringify(n));

export function Component() {
  const actor = useActor();
  const mayEdit = useCan('settings:clinic');
  const saved = useSettingsStore((s) => s.notifications);
  const save = useSettingsStore((s) => s.saveNotifications);
  const { notice, show } = useNotice(6000);
  const [d, setD] = useState<NotificationSettings>(() => clone(saved));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tpl, setTpl] = useState<TemplateKey>('appointment_booked');
  const area = useRef<HTMLTextAreaElement>(null);
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);

  const setEvent = (key: EventDef['key'], p: Partial<NotificationSettings['events'][EventDef['key']]>) => { setD((x) => ({ ...x, events: { ...x.events, [key]: { ...x.events[key], ...p } } })); setErrors({}); };
  const toggleChannel = (ev: EventDef, c: Channel) => { const cur = d.events[ev.key].channels; setEvent(ev.key, { channels: cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c] }); };
  const insert = (name: string) => {
    const el = area.current; const text = `{{${name}}}`; const body = d.templates[tpl];
    const at = el ? el.selectionStart : body.length;
    setD((x) => ({ ...x, templates: { ...x.templates, [tpl]: body.slice(0, at) + text + body.slice(el ? el.selectionEnd : at) } }));
  };
  const submit = () => {
    const found = validateNotifications(d);
    setErrors(found);
    if (Object.keys(found).length) { const t = TEMPLATE_KEYS.find((k) => found[`template.${k}`]); if (t) setTpl(t); return show('error', Object.values(found)[0]); }
    const r = save(d, actor);
    if (!r.ok) return show('error', r.error);
    show('success', 'Notification settings saved. In-app alerts follow them now; email and SMS will use them when those channels go live.');
  };

  const body = d.templates[tpl];
  const rendered = renderTemplate(body);
  const seg = smsSegments(rendered);
  const tplErr = errors[`template.${tpl}`] ?? validateTemplate(tpl, body);

  return (
    <SettingsShell title="Notifications" description="Who is told what, through which channel, and what the messages say." section="notifications">
      <Notice notice={notice} />
      <p className="flex items-start gap-2 rounded-lg border border-border bg-accent-soft px-4 py-3 text-sm"><Info className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />In-app alerts work today. Email and SMS delivery start in Release 2.0 and WhatsApp in Release 3.0. Your choices are saved now, so nothing needs to be set up again when a channel goes live.</p>
      {!mayEdit && <p className="rounded-lg border border-border bg-canvas px-4 py-2.5 text-sm text-ink-muted">You can view notification settings but not change them.</p>}

      <Card className="flex flex-wrap items-center gap-2 p-4"><span className="mr-1 text-sm font-medium">Channels</span>
        {CHANNELS.map((c) => <Badge key={c.key} tone={c.live ? 'success' : 'neutral'}>{c.label}: {c.live ? 'live' : c.note}</Badge>)}</Card>

      {GROUPS.map((g) => (
        <Card key={g.key} className="overflow-hidden">
          <div className="border-b border-border px-5 py-3"><h2 className="font-semibold">{g.title}</h2><p className="text-xs text-ink-muted">{g.hint}</p></div>
          <ul className="divide-y divide-border">
            {EVENTS.filter((e) => e.recipient === g.key).map((ev) => {
              const p = d.events[ev.key];
              return (
                <li key={ev.key} className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_auto] md:items-center">
                  <div><label className="flex cursor-pointer items-start gap-3"><input type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" disabled={!mayEdit} checked={p.enabled} onChange={(e) => setEvent(ev.key, { enabled: e.target.checked })} /><span><span className="block text-sm font-medium">{ev.label}</span><span className="text-xs text-ink-muted">{ev.hint}</span></span></label></div>
                  <div className={cn('flex flex-wrap gap-1.5', !p.enabled && 'opacity-50')}>
                    {ev.channels.map((c) => {
                      const def = CHANNELS.find((x) => x.key === c);
                      const on = p.channels.includes(c);
                      return <button key={c} type="button" disabled={!mayEdit || !p.enabled} aria-pressed={on} onClick={() => toggleChannel(ev, c)} title={def?.live ? undefined : `${def?.label} starts in ${def?.note}`}
                        className={cn('rounded-full border px-3 py-1 text-xs font-medium transition', on ? 'border-accent bg-accent-soft text-accent-ink' : 'border-border text-ink-muted hover:border-accent')}>{def?.label}{!def?.live && <span className="ml-1 opacity-60">· {def?.note}</span>}</button>;
                    })}
                    {er(errors[`channels.${ev.key}`])}
                  </div>
                  {ev.param && p.param !== undefined && (
                    <div className={cn('flex items-center gap-2 text-sm', !p.enabled && 'opacity-50')}><span className="text-ink-muted">{ev.param.label}</span>
                      <Input aria-label={`${ev.label}: ${ev.param.unit}`} inputMode="numeric" className="h-9 w-16 text-right" disabled={!mayEdit || !p.enabled} value={String(p.param)} aria-invalid={!!errors[`param.${ev.key}`]}
                        onChange={(e) => setEvent(ev.key, { param: e.target.value === '' ? NaN : Number(e.target.value.replace(/\D/g, '')) })} /><span className="whitespace-nowrap text-ink-muted">{ev.param.unit}</span></div>
                  )}
                  {ev.param && errors[`param.${ev.key}`] && <p className="text-xs text-red-500 md:col-span-3">{errors[`param.${ev.key}`]}</p>}
                </li>
              );
            })}
          </ul>
        </Card>
      ))}

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Quiet hours</h2><p className="text-xs text-ink-muted">Patient messages are held and sent when quiet hours end. Urgent staff alerts are not delayed.</p></div>
          <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--accent)]" disabled={!mayEdit} checked={d.quiet.enabled} onChange={(e) => { setD((x) => ({ ...x, quiet: { ...x.quiet, enabled: e.target.checked } })); setErrors({}); }} />Hold patient messages</label></div>
        {d.quiet.enabled && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><input type="time" aria-label="Quiet hours start" className="h-9 rounded-md border border-border bg-surface px-2" disabled={!mayEdit} value={d.quiet.start} onChange={(e) => { setD((x) => ({ ...x, quiet: { ...x.quiet, start: e.target.value } })); setErrors({}); }} />
            <span className="text-ink-muted">to</span><input type="time" aria-label="Quiet hours end" className="h-9 rounded-md border border-border bg-surface px-2" disabled={!mayEdit} value={d.quiet.end} onChange={(e) => { setD((x) => ({ ...x, quiet: { ...x.quiet, end: e.target.value } })); setErrors({}); }} /></div>
        )}
        {er(errors.quiet)}
      </Card>

      <Card className="p-5">
        <h2 className="mb-1 font-semibold">Patient messages</h2><p className="mb-3 text-xs text-ink-muted">Write the text patients receive. Use the placeholders below; unknown ones are rejected so no message ever goes out with a hole in it.</p>
        <div role="tablist" aria-label="Message templates" className="mb-3 flex flex-wrap gap-1">
          {TEMPLATE_KEYS.map((k) => <button key={k} role="tab" aria-selected={tpl === k} onClick={() => setTpl(k)} className={cn('rounded-lg px-3 py-1.5 text-sm transition', tpl === k ? 'bg-accent-soft font-medium text-accent-ink' : 'text-ink-muted hover:bg-accent-soft', errors[`template.${k}`] && 'ring-1 ring-red-500')}>{TEMPLATE_LABEL[k]}</button>)}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <Textarea ref={area} aria-label={`${TEMPLATE_LABEL[tpl]} message`} rows={6} maxLength={600} disabled={!mayEdit} value={body} aria-invalid={!!tplErr} onChange={(e) => { setD((x) => ({ ...x, templates: { ...x.templates, [tpl]: e.target.value } })); setErrors({}); }} />
            <div className="mt-2 flex flex-wrap gap-1.5">{TEMPLATE_PLACEHOLDERS[tpl].map((p) => <button key={p} type="button" disabled={!mayEdit} onClick={() => insert(p)} className="rounded-md border border-border px-2 py-0.5 font-mono text-[11px] hover:border-accent">{`{{${p}}}`}</button>)}</div>
            {er(tplErr ?? undefined)}
            {mayEdit && body !== DEFAULT_TEMPLATES[tpl] && <Button variant="ghost" size="sm" className="mt-2" onClick={() => setD((x) => ({ ...x, templates: { ...x.templates, [tpl]: DEFAULT_TEMPLATES[tpl] } }))}><RotateCcw className="size-4" />Reset to the default message</Button>}
          </div>
          <div>
            <div className="mb-1.5 text-sm font-medium">Preview</div>
            <div className="rounded-2xl rounded-tl-sm bg-accent-soft px-4 py-3 text-sm">{rendered}</div>
            <p className="mt-2 text-xs text-ink-muted">{seg.chars} characters · {seg.segments} SMS message{seg.segments === 1 ? '' : 's'} ({seg.encoding}). Sample: {SAMPLE.patientName}, {SAMPLE.doctorName}.</p>
          </div>
        </div>
      </Card>

      {mayEdit && <SaveBar dirty={dirty} onSave={submit} onDiscard={() => { setD(clone(saved)); setErrors({}); }} />}
    </SettingsShell>
  );
}
