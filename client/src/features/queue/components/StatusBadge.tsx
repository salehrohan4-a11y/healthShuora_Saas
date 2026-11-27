import { Badge, type Tone } from '@/components/ui/Badge';
import type { TokenStatus } from '../types';

const map: Record<TokenStatus, { label: string; tone: Tone }> = {
  waiting: { label: 'Waiting', tone: 'info' },
  called: { label: 'Called', tone: 'warn' },
  in_consultation: { label: 'In consultation', tone: 'accent' },
  completed: { label: 'Completed', tone: 'success' },
  skipped: { label: 'Skipped', tone: 'warn' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const StatusBadge = ({ status }: { status: TokenStatus }) => <Badge tone={map[status].tone}>{map[status].label}</Badge>;
