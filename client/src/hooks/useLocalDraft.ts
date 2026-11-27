/** Keeps an unsaved form draft in sessionStorage so a failed save never loses what was typed. */
export const draftStore = {
  read<T>(key: string): T | null {
    try { const raw = sessionStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : null; } catch { return null; }
  },
  write(key: string, value: unknown) { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } },
  clear(key: string) { try { sessionStorage.removeItem(key); } catch { /* ignore */ } },
};
