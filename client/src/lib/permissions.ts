export type Role = 'owner' | 'doctor' | 'reception' | 'accountant' | 'super_admin';

export const hasPermission = (granted: string[], needed?: string) =>
  !needed || granted.includes('*') || granted.includes(needed);
