import { useAuthStore } from '@/stores/auth.store';
import { hasPermission } from '@/lib/permissions';

export const useCan = (permission?: string) =>
  hasPermission(useAuthStore((s) => s.user?.permissions ?? []), permission);
