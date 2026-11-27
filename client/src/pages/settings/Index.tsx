import { Link } from 'react-router-dom';
import { Bell, Building2, CalendarClock, Database, DoorOpen, FileText, Globe, Layers, ListChecks, Lock, Receipt, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { hasPermission } from '@/lib/permissions';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/stores/auth.store';
import { useCatalogStore } from '@/features/settings/catalog.store';
import { useSettingsStore } from '@/features/settings/settings.store';
import { SettingsShell } from '@/features/settings/components/SettingsShell';
import { CHANNELS } from '@/features/settings/notifications';
import { DAY_NAMES } from '@/features/doctors/schedule';
import { todayStr } from '@/features/appointments/utils';

interface Tile { to?: string; title: string; summary: string; icon: LucideIcon; perm?: string; planned?: string }

export function Component() {
  const granted = useAuthStore((s) => s.user?.permissions ?? []);
  const s = useSettingsStore();
  const deps = useCatalogStore((c) => c.departments);
  const services = useCatalogStore((c) => c.services);
  const open = Object.entries(s.hours.weekly).filter(([, v]) => v.length > 0).map(([d]) => Number(d));
  const days = open.length === 0 ? 'Closed every day' : `${open.map((d) => DAY_NAMES[d].slice(0, 3)).join(', ')}`;
  const upcoming = s.hours.holidays.filter((h) => h.date >= todayStr()).length;
  const live = CHANNELS.filter((c) => c.live).length;
  const tiles: Tile[] = [
    { to: '/settings/clinic', title: 'Clinic profile', summary: `${s.clinic.name} · ${s.clinic.address.city}`, icon: Building2, perm: 'settings:clinic' },
    { to: '/settings/hours', title: 'Working hours', summary: `${days} · ${upcoming} upcoming holiday${upcoming === 1 ? '' : 's'}`, icon: CalendarClock, perm: 'settings:clinic' },
    { to: '/settings/departments', title: 'Departments', summary: `${deps.filter((d) => d.active).length} active${deps.some((d) => !d.active) ? ` · ${deps.filter((d) => !d.active).length} inactive` : ''}`, icon: Layers, perm: 'settings:clinic' },
    { to: '/settings/services', title: 'Services', summary: `${services.filter((x) => x.active).length} active in the price list`, icon: ListChecks, perm: 'settings:services' },
    { to: '/settings/billing', title: 'Billing and tax', summary: `${s.billing.currency} · ${s.billing.taxEnabled ? `${s.billing.taxName} ${s.billing.taxRateBp / 100}%` : 'No tax'} · ${s.billing.invoicePrefix} numbers`, icon: Receipt, perm: 'settings:tax' },
    { to: '/settings/prescription', title: 'Prescription', summary: `${s.prescription.paperSize} paper · ${s.prescription.showSignature ? 'signature shown' : 'no signature'}`, icon: FileText, perm: 'settings:clinic' },
    { to: '/settings/notifications', title: 'Notifications', summary: `${Object.values(s.notifications.events).filter((e) => e.enabled).length} events on · ${live} channel live`, icon: Bell, perm: 'settings:clinic' },
    { title: 'Rooms', summary: 'Consultation rooms and equipment', icon: DoorOpen, planned: 'Planned' },
    { title: 'Language and region', summary: 'Time zone, date format, languages', icon: Globe, planned: 'Planned' },
    { title: 'Data and backup', summary: 'Export everything, retention, backups', icon: Database, planned: 'Planned' },
  ];
  return (
    <SettingsShell title="Settings" description="How the clinic looks, bills and runs. Most changes apply from now on; anything already issued keeps what it was issued with.">
      <div className="grid gap-4 sm:grid-cols-2">
        {tiles.map((t) => {
          const Icon = t.icon;
          const allowed = !t.perm || hasPermission(granted, t.perm);
          const body = (
            <>
              <div className="flex items-start justify-between gap-2"><span className={cn('grid size-10 place-items-center rounded-lg', t.to && allowed ? 'bg-accent-soft text-accent-ink' : 'bg-canvas text-ink-muted')}><Icon className="size-5" aria-hidden /></span>
                {t.planned && <Badge tone="neutral">{t.planned}</Badge>}{!allowed && <Badge tone="neutral"><Lock className="size-3" aria-hidden />Restricted</Badge>}</div>
              <h3 className="mt-3 font-semibold">{t.title}</h3><p className="mt-1 text-sm text-ink-muted">{t.summary}</p>
            </>
          );
          return t.to && allowed
            ? <Link key={t.title} to={t.to} className="block rounded-xl border border-border bg-surface p-5 shadow-card transition hover:border-accent">{body}</Link>
            : <Card key={t.title} aria-disabled className="p-5 opacity-60">{body}</Card>;
        })}
      </div>
    </SettingsShell>
  );
}
