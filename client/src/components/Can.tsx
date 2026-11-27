import type { ReactNode } from 'react';
import { useCan } from '@/hooks/useCan';

// UI-only gate. The server always re-checks (blueprint 52.4).
export const Can = ({ permission, children }: { permission: string; children: ReactNode }) =>
  useCan(permission) ? <>{children}</> : null;
