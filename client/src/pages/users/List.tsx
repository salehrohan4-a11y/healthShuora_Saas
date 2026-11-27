import { useMemo, useState } from 'react';
import { Eye, Mail, MoreHorizontal, Pencil, Plus, Search, ShieldCheck, UserCheck, UserMinus, UsersRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { useUsersStore } from '@/features/users/users.store';
import type { AppUser, UserRole, UserStatus } from '@/features/users/types';
import { USER_ROLES } from '@/features/users/types';

const roleLabel = (role: UserRole) => USER_ROLES.find((r) => r.value === role)?.label ?? role;
const statusTone: Record<UserStatus, Tone> = { active: 'success', invited: 'info', suspended: 'danger' };
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();

export function Component() {
  const navigate = useNavigate();
  const users = useUsersStore((s) => s.users);
  const setStatus = useUsersStore((s) => s.setStatus);
  const deleteUser = useUsersStore((s) => s.deleteUser);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatusFilter] = useState('');
  const [deleting, setDeleting] = useState<AppUser | null>(null);

  const filtered = useMemo(() => users.filter((u) => {
    const needle = q.trim().toLowerCase();
    const matchesQ = !needle || [u.name, u.email, u.phone].some((v) => v.toLowerCase().includes(needle));
    return matchesQ && (!role || u.role === role) && (!status || u.status === status);
  }), [users, q, role, status]);

  const active = users.filter((u) => u.status === 'active').length;
  const invited = users.filter((u) => u.status === 'invited').length;
  const suspended = users.filter((u) => u.status === 'suspended').length;

  const columns: Column<AppUser>[] = [
    { key: 'name', header: 'User', sortable: true, sortValue: (u) => u.name, cell: (u) => (
      <div className="flex min-w-[220px] items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-ink">{initials(u.name)}</span>
        <div className="min-w-0"><div className="truncate font-medium">{u.name}</div><div className="truncate text-xs text-ink-muted">{u.email}</div></div>
      </div>
    ) },
    { key: 'role', header: 'Role', sortable: true, sortValue: (u) => roleLabel(u.role), cell: (u) => <Badge tone="neutral">{roleLabel(u.role)}</Badge> },
    { key: 'status', header: 'Status', sortable: true, cell: (u) => <Badge tone={statusTone[u.status]}>{u.status[0].toUpperCase() + u.status.slice(1)}</Badge> },
    { key: 'phone', header: 'Phone', cell: (u) => <span className="whitespace-nowrap">{u.phone || '—'}</span>, hideBelow: 'lg' },
    { key: 'lastActive', header: 'Last active', sortable: true, sortValue: (u) => u.lastActiveAt ? new Date(u.lastActiveAt).getTime() : 0, cell: (u) => u.lastActiveAt ? new Date(u.lastActiveAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : <span className="text-ink-muted">Not active yet</span>, hideBelow: 'xl' },
  ];

  const actions: RowAction<AppUser>[] = [
    { key: 'view', label: 'View details', icon: Eye, inline: true, onClick: (u) => navigate(`/users/${u.id}`) },
    { key: 'edit', label: 'Edit user', icon: Pencil, onClick: (u) => navigate(`/users/${u.id}?edit=1`) },
    { key: 'status', label: 'Suspend user', icon: UserMinus, tone: 'danger', hidden: (u) => u.status !== 'active', onClick: (u) => setStatus(u.id, 'suspended') },
    { key: 'activate', label: 'Activate user', icon: UserCheck, hidden: (u) => u.status === 'active', onClick: (u) => setStatus(u.id, 'active') },
    { key: 'resend', label: 'Resend invitation', icon: Mail, hidden: (u) => u.status !== 'invited', onClick: () => window.alert('Invitation queued for delivery.') },
    { key: 'delete', label: 'Delete user', tone: 'danger', onClick: setDeleting },
  ];

  return (
    <>
      <PageHeader title="Users" description="Manage people who can access your clinic workspace."
        actions={<Button onClick={() => navigate('/users/new')}><Plus className="size-4" />New user</Button>} />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-3 p-4"><span className="grid size-10 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600"><UserCheck className="size-5" /></span><div><div className="text-xs text-ink-muted">Active users</div><div className="text-xl font-semibold">{active}</div></div></Card>
        <Card className="flex items-center gap-3 p-4"><span className="grid size-10 place-items-center rounded-lg bg-blue-500/10 text-blue-600"><Mail className="size-5" /></span><div><div className="text-xs text-ink-muted">Pending invites</div><div className="text-xl font-semibold">{invited}</div></div></Card>
        <Card className="flex items-center gap-3 p-4"><span className="grid size-10 place-items-center rounded-lg bg-red-500/10 text-red-600"><ShieldCheck className="size-5" /></span><div><div className="text-xs text-ink-muted">Suspended</div><div className="text-xl font-semibold">{suspended}</div></div></Card>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or phone…" className="pl-9" aria-label="Search users" />
        </div>
        <Select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role">
          <option value="">All roles</option>{USER_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </Select>
        <Select value={status} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option><option value="active">Active</option><option value="invited">Invited</option><option value="suspended">Suspended</option>
        </Select>
        {(q || role || status) && <Button variant="ghost" size="sm" onClick={() => { setQ(''); setRole(''); setStatusFilter(''); }}>Clear filters</Button>}
      </div>

      <DataTable<AppUser> label="Users" title="All users" data={filtered} rowKey={(u) => u.id} columns={columns} actions={actions}
        onRowClick={(u) => navigate(`/users/${u.id}`)} paginate pageSizes={[10, 25, 50]}
        empty={<EmptyState icon={UsersRound} title="No users found" hint={q || role || status ? 'Try changing your filters.' : 'Invite your first user to give someone access to this workspace.'} action={<Button onClick={() => navigate('/users/new')}><Plus className="size-4" />New user</Button>} />}
        mobileCard={(u, menu) => <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-ink">{initials(u.name)}</span><div className="min-w-0 flex-1"><div className="font-medium">{u.name}</div><div className="text-xs text-ink-muted">{u.email} · {roleLabel(u.role)}</div><div className="mt-1"><Badge tone={statusTone[u.status]}>{u.status}</Badge></div></div>{menu}</div>} />

      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Delete user" description={deleting ? `Remove ${deleting.name} from this workspace?` : undefined}>
        <p className="text-sm text-ink-muted">This removes the user from the local workspace. In production, the API should also revoke active sessions and access tokens.</p>
        <div className="mt-6 flex justify-end gap-2"><Button variant="secondary" onClick={() => setDeleting(null)}>Cancel</Button><Button variant="danger" onClick={() => { if (deleting) deleteUser(deleting.id); setDeleting(null); }}>Delete user</Button></div>
      </Modal>
    </>
  );
}
