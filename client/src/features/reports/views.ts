export interface SavedView { name: string; report: string; query: string }
const KEY = 'hs:report-views';

/** Saved filter combinations. Kept on this device; the server version stores them per user. */
export function loadViews(): SavedView[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedView[]; } catch { return []; }
}
export function saveView(v: SavedView) {
  try { const rest = loadViews().filter((x) => !(x.report === v.report && x.name === v.name)); localStorage.setItem(KEY, JSON.stringify([...rest, v])); } catch { /* storage unavailable */ }
}
export function deleteView(report: string, name: string) {
  try { localStorage.setItem(KEY, JSON.stringify(loadViews().filter((x) => !(x.report === report && x.name === name)))); } catch { /* ignore */ }
}
