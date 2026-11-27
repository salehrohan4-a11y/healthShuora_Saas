import { Navigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth.store';
import { AppShell } from './AppShell';

export function ProtectedLayout() {
  const user = useAuthStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell />;
}
