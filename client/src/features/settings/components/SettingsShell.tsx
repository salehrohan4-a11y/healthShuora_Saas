import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { Bell, Building2, CalendarClock, FileText, Layers, LayoutGrid, ListChecks, Receipt, Save, RotateCcw } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { hasPermission } from '@/lib/permissions';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/stores/auth.store';
import { useSettingsStore, type Actor, type SettingsSection } from '../settings.store';
import { format } from 'date-fns';

export const useActor = (): Actor => {
  const u = useAuthStore((s) => s.user);
  return { id: u?.id ?? '', name: u?.name ?? '', role: u?.role ?? '', permissions: u?.permissions ?? [] };
};

const NAV = [
  { to: '/settings', label: 'Overview', icon: LayoutGrid, end: true, perm: 'settings:clinic' },
  { to: '/settings/clinic', label: 'Clinic profile', icon: Building2, perm: 'settings:clinic' },
  { to: '/settings/hours', label: 'Working hours', icon: CalendarClock, perm: 'settings:clinic' },
  { to: '/settings/departments', label: 'Departments', icon: Layers, perm: 'settings:clinic' },
  { to: '/settings/services', label: 'Services', icon: ListChecks, perm: 'settings:services' },
  { to: '/settings/billing', label: 'Billing and tax', icon: Receipt, perm: 'settings:tax' },
  { to: '/settings/prescription', label: 'Prescription', icon: FileText, perm: 'settings:clinic' },
  { to: '/settings/notifications', label: 'Notifications', icon: Bell, perm: 'settings:clinic' },
] as const;

interface Props { title: string; description: string; section?: SettingsSection; children: ReactNode; actions?: ReactNode }

/** Two-column settings layout: a section list on the left, the section on the right (blueprint 17.6). */
export function SettingsShell({ title, description, section, children, actions }: Props) {
  const granted = useAuthStore((s) => s.user?.permissions ?? []);
  const changed = useSettingsStore((s) => (section ? s.changed[section] : undefined));
  return (
    <>
      <PageHeader title={title} description={description} actions={actions} />
      <div className="grid gap-6 lg:grid-cols-[210px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto lg:flex-col lg:self-start">
          {NAV.filter((n) => hasPermission(granted, n.perm)).map(({ to, label, icon: Icon, ...rest }) => (
            <NavLink key={to} to={to} end={'end' in rest} className={({ isActive }) => cn('flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors', isActive ? 'bg-accent-soft font-medium text-accent-ink' : 'text-ink-muted hover:bg-accent-soft hover:text-ink')}>
              <Icon className="size-4" aria-hidden />{label}
            </NavLink>
          ))}
        </nav>
        <div className="min-w-0 space-y-4">
          {children}
          {changed && <p className="text-xs text-ink-muted">Last changed by {changed.by}, {format(new Date(changed.at), 'd MMM yyyy, h:mm a')}.</p>}
        </div>
      </div>
    </>
  );
}

/** Sticky save bar: Save stays disabled until something changed, and Discard puts the saved values back. */
export function SaveBar({ dirty, onSave, onDiscard, saving, note }: { dirty: boolean; onSave: () => void; onDiscard: () => void; saving?: boolean; note?: string }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-card">
      <span className={cn('text-sm', dirty ? 'font-medium text-amber-700 dark:text-amber-400' : 'text-ink-muted')} role="status">{dirty ? 'You have unsaved changes.' : note ?? 'All changes are saved.'}</span>
      <div className="flex gap-2"><Button variant="secondary" disabled={!dirty} onClick={onDiscard}><RotateCcw className="size-4" />Discard</Button><Button disabled={!dirty} loading={saving} onClick={onSave}><Save className="size-4" />Save changes</Button></div>
    </div>
  );
}
