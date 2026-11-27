import { create } from 'zustand';
import type { Role } from '@/lib/permissions';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  permissions: string[];
}

export interface StoredAccount { user: AuthUser; passwordHash: string; }

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  login: (user: AuthUser, token?: string, remember?: boolean) => void;
  logout: () => void;
  refresh: () => void;
}

const ACCOUNTS_KEY = 'healthshoura.auth.accounts.v2';
const SESSION_KEY = 'healthshoura.auth.session.v2';
const PERSIST_KEY = 'healthshoura.auth.persist.v2';
const RESET_KEY = 'healthshoura.auth.reset.v1';

const defaultAccount: StoredAccount = {
  user: { id: 'owner-001', name: 'HealthShoura Admin', email: 'admin@healthshoura.com', role: 'owner', permissions: ['*'] },
  passwordHash: '1e796b41e94be78fbd37b3655009357178ae309c054c152655e3edf06a0773fd',
};

const readAccounts = (): StoredAccount[] => {
  if (typeof window === 'undefined') return [defaultAccount];
  const raw = localStorage.getItem(ACCOUNTS_KEY);
  if (!raw) { localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([defaultAccount])); return [defaultAccount]; }
  try { return JSON.parse(raw) as StoredAccount[]; } catch { localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([defaultAccount])); return [defaultAccount]; }
};
const saveAccounts = (accounts: StoredAccount[]) => localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));

const readStoredUser = (): AuthUser | null => {
  if (typeof window === 'undefined') return null;
  const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(PERSIST_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as AuthUser; } catch { return null; }
};
const persistUser = (user: AuthUser, remember: boolean) => {
  const value = JSON.stringify(user);
  sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(PERSIST_KEY);
  (remember ? localStorage : sessionStorage).setItem(remember ? PERSIST_KEY : SESSION_KEY, value);
};

export const hashPassword = async (password: string) => {
  const data = new TextEncoder().encode(password);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
};

export const getStoredAccounts = () => readAccounts();
export const getStoredAccount = () => readAccounts()[0] ?? null;

export const authenticate = async (email: string, password: string) => {
  const account = readAccounts().find((a) => a.user.email.toLowerCase() === email.trim().toLowerCase());
  if (!account) return null;
  return (await hashPassword(password)) === account.passwordHash ? account.user : null;
};

export const registerAccount = async (name: string, email: string, password: string) => {
  const accounts = readAccounts();
  if (accounts.some((a) => a.user.email.toLowerCase() === email.trim().toLowerCase())) return { ok: false, error: 'An account with this email already exists.' };
  const user: AuthUser = { id: `user-${Date.now()}`, name: name.trim(), email: email.trim().toLowerCase(), role: 'owner', permissions: ['*'] };
  accounts.push({ user, passwordHash: await hashPassword(password) });
  saveAccounts(accounts);
  return { ok: true, user };
};

export const changePassword = async (currentPassword: string, nextPassword: string) => {
  const accounts = readAccounts();
  const currentUser = readStoredUser();
  if (!currentUser) return false;
  const index = accounts.findIndex((a) => a.user.id === currentUser.id);
  if (index < 0 || (await hashPassword(currentPassword)) !== accounts[index].passwordHash) return false;
  accounts[index].passwordHash = await hashPassword(nextPassword); saveAccounts(accounts); return true;
};

export const createPasswordReset = (email: string) => {
  const account = readAccounts().find((a) => a.user.email.toLowerCase() === email.trim().toLowerCase());
  if (!account) return null;
  const token = crypto.randomUUID();
  localStorage.setItem(RESET_KEY, JSON.stringify({ token, userId: account.user.id, expiresAt: Date.now() + 15 * 60 * 1000 }));
  return token;
};

export const resetPassword = async (token: string, nextPassword: string) => {
  if (typeof window === 'undefined') return false;
  try {
    const reset = JSON.parse(localStorage.getItem(RESET_KEY) || 'null');
    if (!reset || reset.token !== token || reset.expiresAt < Date.now()) return false;
    const accounts = readAccounts();
    const index = accounts.findIndex((a) => a.user.id === reset.userId);
    if (index < 0) return false;
    accounts[index].passwordHash = await hashPassword(nextPassword); saveAccounts(accounts); localStorage.removeItem(RESET_KEY); return true;
  } catch { return false; }
};

export const useAuthStore = create<AuthState>((set) => ({
  user: readStoredUser(), accessToken: null,
  login: (user, token, remember = false) => { persistUser(user, remember); set({ user, accessToken: token ?? null }); },
  logout: () => { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(PERSIST_KEY); set({ user: null, accessToken: null }); },
  refresh: () => set({ user: readStoredUser() }),
}));

export const devUser: AuthUser = defaultAccount.user;
