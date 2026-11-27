export type UserRole = 'owner' | 'doctor' | 'reception' | 'accountant' | 'super_admin';
export type UserStatus = 'active' | 'invited' | 'suspended';

export interface AppUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  permissions: string[];
  createdAt: string;
  lastActiveAt: string | null;
}

export const USER_ROLES: { value: UserRole; label: string; description: string }[] = [
  { value: 'owner', label: 'Owner', description: 'Full clinic access and administration.' },
  { value: 'super_admin', label: 'Super admin', description: 'Full operational and user-management access.' },
  { value: 'doctor', label: 'Doctor', description: 'Clinical workflows, consultations and patient records.' },
  { value: 'reception', label: 'Reception', description: 'Appointments, queue and patient registration.' },
  { value: 'accountant', label: 'Accountant', description: 'Billing, payments, expenses and financial reports.' },
];

export const PERMISSION_GROUPS = [
  { label: 'Patients', items: ['patient:read', 'patient:create', 'patient:update', 'patient:delete', 'patient:export'] },
  { label: 'Appointments', items: ['appointment:read', 'appointment:create'] },
  { label: 'Clinical', items: ['consultation:read_meta', 'consultation:create', 'prescription:read'] },
  { label: 'Billing', items: ['billing:invoice_read', 'billing:invoice_create', 'payment:read', 'payment:reconcile', 'expense:read'] },
  { label: 'Operations', items: ['queue:read', 'queue:call_next', 'doctor:read', 'doctor:create', 'doctor:availability', 'report:operational'] },
  { label: 'Administration', items: ['settings:clinic', 'settings:services', 'settings:tax', 'user:manage', 'user:permissions', 'audit:read'] },
];

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.items);
