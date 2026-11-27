import { create } from 'zustand';

interface UIState { theme: 'light' | 'dark'; sidebarOpen: boolean; toggleTheme: () => void; toggleSidebar: () => void }

export const useUIStore = create<UIState>((set, get) => ({
  theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  sidebarOpen: true,
  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', next === 'dark');
    try { localStorage.setItem('hs-theme', next); } catch { /* ignore */ }
    set({ theme: next });
  },
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
}));
