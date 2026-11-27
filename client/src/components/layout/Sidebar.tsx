import { NavLink } from 'react-router-dom';
import { primaryNav } from './navigation';
import { useAuthStore } from '@/stores/auth.store';
import { hasPermission } from '@/lib/permissions';
import { cn } from '@/lib/cn';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { BRAND } from '@/lib/brand';

export function Sidebar() {
  const granted = useAuthStore((s) => s.user?.permissions ?? []);
  const items = primaryNav.filter((i) => hasPermission(granted, i.permission)); // filtered, never disabled
  return (
    <aside className="hidden w-64 shrink-0 flex-col bg-sidebar text-sidebar-ink md:flex">
      <div className="px-5 pb-4 pt-5">
        <BrandLogo tone="onDark" className="h-10 w-auto" />
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2">
          <span className="size-2 rounded-full bg-accent" aria-hidden />
          <div className="leading-tight">
            <div className="text-sm font-semibold text-white">{BRAND.product}</div>
            <div className="text-[11px] text-sidebar-ink">{BRAND.productTagline}</div>
          </div>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {items.map(({ label, to, icon: Icon }) => (
          <NavLink key={to} to={to}
            className={({ isActive }) => cn(
              'group flex items-center gap-3 rounded-lg border-l-[3px] px-3 py-2 text-sm transition-colors',
              isActive
                ? 'border-accent bg-white/10 font-medium text-white'
                : 'border-transparent hover:bg-white/5 hover:text-white')}>
            <Icon className="size-4 shrink-0" aria-hidden /> {label}
          </NavLink>
        ))}
      </nav>
      <div className="m-3 rounded-lg border border-white/10 bg-white/5 p-3 text-xs">
        <div className="font-medium text-white">Free trial</div>
        <div className="mt-0.5">14 days remaining</div>
      </div>
    </aside>
  );
}
