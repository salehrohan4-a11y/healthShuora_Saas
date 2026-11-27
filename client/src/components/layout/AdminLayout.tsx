import { Outlet } from 'react-router-dom';

// Separate shell for the Super Admin platform console (blueprint 49.3)
export function AdminLayout() {
  return <div className="p-6"><h2 className="mb-4 text-lg font-semibold">Platform Console</h2><Outlet /></div>;
}
