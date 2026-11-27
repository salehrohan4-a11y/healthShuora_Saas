import { Bell, LogOut, Moon, Search, Sun } from 'lucide-react';
import { useUIStore } from '@/stores/ui.store';
import { useAuthStore } from '@/stores/auth.store';
import { Button } from '@/components/ui/Button';

const initials = (name = '') => name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

export function TopBar() {
  const { theme, toggleTheme } = useUIStore();
  const { user, logout } = useAuthStore();
  return (
    <header className="flex h-16 items-center justify-between gap-4 border-b border-border bg-surface px-6">
      <div className="relative w-full max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
        <input placeholder="Search patients, appointments…" aria-label="Search"
          className="h-10 w-full rounded-lg border border-border bg-canvas pl-9 pr-3 text-sm outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/40" />
      </div>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" aria-label="Notifications" className="relative">
          <Bell className="size-4" />
          <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-accent" aria-hidden />
        </Button>
        <Button variant="ghost" size="sm" onClick={toggleTheme} aria-label="Toggle theme">
          {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </Button>
        <div className="mx-2 h-6 w-px bg-border" aria-hidden />
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-fg">{initials(user?.name)}</span>
          <div className="hidden leading-tight sm:block">
            <div className="text-sm font-medium">{user?.name}</div>
            <div className="text-[11px] capitalize text-ink-muted">{user?.role}</div>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={logout} aria-label="Log out"><LogOut className="size-4" /></Button>
      </div>
    </header>
  );
}
