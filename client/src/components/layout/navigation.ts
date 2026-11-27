import {
  LayoutDashboard, ListOrdered, CalendarDays, Users, Stethoscope, Receipt, Wallet,
  TrendingDown, BarChart3, UserRoundCog, Settings, UserPlus, type LucideIcon,
} from 'lucide-react';

export interface NavItem { label: string; to: string; icon: LucideIcon; permission?: string }

// Blueprint 14.2 - fixed order
export const primaryNav: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Queue', to: '/queue', icon: ListOrdered, permission: 'queue:read' },
  { label: 'Appointments', to: '/appointments', icon: CalendarDays, permission: 'appointment:read' },
  { label: 'Patients', to: '/patients', icon: Users, permission: 'patient:read' },
  { label: 'Consultations', to: '/consultations', icon: Stethoscope, permission: 'consultation:read_meta' },
  { label: 'Billing', to: '/invoices', icon: Receipt, permission: 'billing:invoice_read' },
  { label: 'Payments', to: '/payments', icon: Wallet, permission: 'payment:read' },
  { label: 'Expenses', to: '/expenses', icon: TrendingDown, permission: 'expense:read' },
  { label: 'Reports', to: '/reports', icon: BarChart3, permission: 'report:operational' },
  { label: 'Doctors', to: '/doctors', icon: UserRoundCog, permission: 'doctor:read' },
  { label: 'Settings', to: '/settings', icon: Settings, permission: 'settings:clinic' },
  { label: 'Users', to: '/users', icon: UserPlus, permission: 'user:manage' },
];
