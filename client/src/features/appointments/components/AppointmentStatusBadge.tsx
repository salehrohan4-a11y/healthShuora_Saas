import { Badge } from '@/components/ui/Badge';
import type { AppointmentStatus } from '../types';
import { statusLabel, statusTone } from '../utils';

export const AppointmentStatusBadge = ({ status }: { status: AppointmentStatus }) => <Badge tone={statusTone[status]}>{statusLabel[status]}</Badge>;
