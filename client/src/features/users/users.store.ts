import { create } from 'zustand';
import type { AppUser, UserRole, UserStatus } from './types';

const now = new Date();
const iso = (daysAgo: number) => new Date(now.getTime() - daysAgo * 86400000).toISOString();

const rolePermissions: Record<UserRole, string[]> = {
  owner: ['*'],
  super_admin: ['*'],
  doctor: ['patient:read', 'patient:update', 'appointment:read', 'consultation:read_meta', 'consultation:create', 'prescription:read', 'queue:read', 'queue:call_next', 'report:operational'],
  reception: ['patient:read', 'patient:create', 'patient:update', 'appointment:read', 'appointment:create', 'queue:read', 'queue:call_next'],
  accountant: ['patient:read', 'billing:invoice_read', 'billing:invoice_create', 'payment:read', 'payment:reconcile', 'expense:read', 'report:operational'],
};

const seed: AppUser[] = [
  { id: 'u-001', name: 'Dev Owner', email: 'owner@healthshoura.com', phone: '+92 300 0000001', role: 'owner', status: 'active', permissions: ['*'], createdAt: iso(90), lastActiveAt: iso(0) },
  { id: 'u-002', name: 'Dr. Ayesha Khan', email: 'ayesha.khan@healthshoura.com', phone: '+92 300 0000002', role: 'doctor', status: 'active', permissions: rolePermissions.doctor, createdAt: iso(72), lastActiveAt: iso(0.2) },
  { id: 'u-003', name: 'Muhammad Hamza', email: 'hamza@healthshoura.com', phone: '+92 300 0000003', role: 'reception', status: 'active', permissions: rolePermissions.reception, createdAt: iso(48), lastActiveAt: iso(1) },
  { id: 'u-004', name: 'Sara Ahmed', email: 'sara@healthshoura.com', phone: '+92 300 0000004', role: 'accountant', status: 'active', permissions: rolePermissions.accountant, createdAt: iso(35), lastActiveAt: iso(2) },
  { id: 'u-005', name: 'Ali Raza', email: 'ali.raza@healthshoura.com', phone: '+92 300 0000005', role: 'doctor', status: 'invited', permissions: rolePermissions.doctor, createdAt: iso(2), lastActiveAt: null },
];

interface UsersState {
  users: AppUser[];
  addUser: (input: Omit<AppUser, 'id' | 'createdAt' | 'lastActiveAt'>) => AppUser;
  updateUser: (id: string, patch: Partial<AppUser>) => void;
  setStatus: (id: string, status: UserStatus) => void;
  deleteUser: (id: string) => void;
}

export const permissionsForRole = (role: UserRole) => rolePermissions[role];

export const useUsersStore = create<UsersState>((set) => ({
  users: seed,
  addUser: (input) => {
    const user: AppUser = { ...input, id: `u-${Date.now()}`, createdAt: new Date().toISOString(), lastActiveAt: null };
    set((s) => ({ users: [user, ...s.users] }));
    return user;
  },
  updateUser: (id, patch) => set((s) => ({ users: s.users.map((u) => u.id === id ? { ...u, ...patch } : u) })),
  setStatus: (id, status) => set((s) => ({ users: s.users.map((u) => u.id === id ? { ...u, status } : u) })),
  deleteUser: (id) => set((s) => ({ users: s.users.filter((u) => u.id !== id) })),
}));
