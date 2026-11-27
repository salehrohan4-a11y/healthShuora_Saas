import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { BRAND } from '@/lib/brand';

export function AppShell() {
  return (
    <div className="flex h-full">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 overflow-y-auto p-6"><Outlet /></main>
        <footer className="border-t border-border bg-surface px-6 py-2 text-xs text-ink-muted">
          © {BRAND.year} {BRAND.company}. All rights reserved.
        </footer>
      </div>
    </div>
  );
}
