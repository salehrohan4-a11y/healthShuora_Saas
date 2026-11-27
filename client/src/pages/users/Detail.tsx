import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Clock3, Edit3, Mail, Phone, ShieldCheck, UserCheck, UserMinus, X } from 'lucide-react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { PERMISSION_GROUPS, USER_ROLES, type UserRole, type UserStatus } from '@/features/users/types';
import { permissionsForRole, useUsersStore } from '@/features/users/users.store';
import type { AppUser } from '@/features/users/types';

const statusTone: Record<UserStatus, Tone> = { active: 'success', invited: 'info', suspended: 'danger' };
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
const label = 'mb-1.5 block text-xs font-medium text-ink-muted';

function UserForm({ user, onDone }: { user: AppUser; onDone: () => void }) {
  const updateUser = useUsersStore((s) => s.updateUser);
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [role, setRole] = useState<UserRole>(user.role);
  const [permissions, setPermissions] = useState(user.permissions);
  const roleDefaults = useMemo(() => permissionsForRole(role), [role]);

  useEffect(() => { if (role !== user.role) setPermissions(roleDefaults); }, [role, roleDefaults, user.role]);

  const toggle = (p: string) => { if (permissions.includes('*')) return; setPermissions((x) => x.includes(p) ? x.filter((v) => v !== p) : [...x, p]); };

  return <div className="space-y-5">
    <div className="grid gap-4 sm:grid-cols-2">
      <div><label className={label} htmlFor="edit-name">Full name</label><Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div><label className={label} htmlFor="edit-email">Email</label><Input id="edit-email" value={user.email} disabled /></div>
      <div><label className={label} htmlFor="edit-phone">Phone</label><Input id="edit-phone" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
      <div><label className={label} htmlFor="edit-role">Role</label><Select id="edit-role" value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="w-full">{USER_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select></div>
    </div>
    <div><div className="mb-2 text-sm font-semibold">Permissions</div>{permissions.includes('*') ? <div className="rounded-lg bg-accent-soft p-3 text-sm text-accent-ink">Full access</div> : <div className="grid gap-3 sm:grid-cols-2">{PERMISSION_GROUPS.map((g) => <div key={g.label} className="rounded-lg border border-border p-3"><div className="mb-2 text-sm font-medium">{g.label}</div>{g.items.map((p) => <label key={p} className="flex items-center gap-2 py-1 text-xs text-ink-muted"><input type="checkbox" className="size-4 accent-[var(--accent)]" checked={permissions.includes(p)} onChange={() => toggle(p)} />{p}</label>)}</div>)}</div>}</div>
    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onDone}>Cancel</Button><Button onClick={() => { updateUser(user.id, { name: name.trim() || user.name, phone: phone.trim(), role, permissions }); onDone(); }}>Save changes</Button></div>
  </div>;
}

export function Component() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const user = useUsersStore((s) => s.users.find((u) => u.id === id));
  const setStatus = useUsersStore((s) => s.setStatus);
  const [editing, setEditing] = useState(searchParams.get('edit') === '1');
  const [confirm, setConfirm] = useState<UserStatus | null>(null);

  useEffect(() => { if (searchParams.get('edit') === '1') setEditing(true); }, [searchParams]);

  if (!user) {
    return <Card className="p-8 text-center"><h1 className="text-lg font-semibold">User not found</h1><p className="mt-1 text-sm text-ink-muted">This user may have been removed.</p><Button className="mt-5" onClick={() => navigate('/users')}><ArrowLeft className="size-4" />Back to users</Button></Card>;
  }

  const roleInfo = USER_ROLES.find((r) => r.value === user.role)!;
  const permissionGroups = PERMISSION_GROUPS.map((g) => ({ ...g, granted: g.items.filter((p) => user.permissions.includes('*') || user.permissions.includes(p)) }));
  const flash = (location.state as { flash?: string } | null)?.flash;

  return (
    <>
      <PageHeader title={user.name} description={`${roleInfo.label} · ${user.email}`}
        breadcrumb={<button type="button" className="inline-flex items-center gap-1 hover:text-ink" onClick={() => navigate('/users')}><ArrowLeft className="size-3" />Users</button>}
        actions={<><Button variant="secondary" onClick={() => setEditing(true)}><Edit3 className="size-4" />Edit</Button>{user.status === 'active' ? <Button variant="danger" onClick={() => setConfirm('suspended')}><UserMinus className="size-4" />Suspend</Button> : <Button onClick={() => setConfirm('active')}><UserCheck className="size-4" />Activate</Button>}</>} />

      {flash && <div className="mb-4 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-700"><Check className="mr-2 inline size-4" />{flash}</div>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex flex-wrap items-start gap-4">
              <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-accent-soft text-lg font-semibold text-accent-ink">{initials(user.name)}</span>
              <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-semibold">{user.name}</h2><Badge tone={statusTone[user.status]}>{user.status[0].toUpperCase() + user.status.slice(1)}</Badge></div><p className="mt-1 text-sm text-ink-muted">{roleInfo.description}</p><div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm"><span className="inline-flex items-center gap-2"><Mail className="size-4 text-ink-muted" />{user.email}</span><span className="inline-flex items-center gap-2"><Phone className="size-4 text-ink-muted" />{user.phone || 'No phone'}</span></div></div>
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="font-semibold">Permissions</h2><p className="mt-1 text-sm text-ink-muted">Access granted to this user.</p></div><Badge tone="accent">{user.permissions.includes('*') ? 'Full access' : `${user.permissions.length} permissions`}</Badge></div>
            <div className="grid gap-3 sm:grid-cols-2">{permissionGroups.map((g) => <div key={g.label} className="rounded-lg border border-border p-3"><div className="mb-2 flex items-center justify-between text-sm font-medium"><span>{g.label}</span><span className="text-xs text-ink-muted">{g.granted.length}/{g.items.length}</span></div><div className="space-y-1.5">{g.items.map((p) => <div key={p} className="flex items-center gap-2 text-xs">{g.granted.includes(p) ? <Check className="size-3.5 text-emerald-600" /> : <X className="size-3.5 text-ink-muted" />}<span className={g.granted.includes(p) ? 'text-ink' : 'text-ink-muted'}>{p}</span></div>)}</div></div>)}</div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-5"><div className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-4 text-accent-ink" />Account status</div><div className="mt-4 space-y-3 text-sm"><div className="flex justify-between gap-3"><span className="text-ink-muted">Status</span><Badge tone={statusTone[user.status]}>{user.status}</Badge></div><div className="flex justify-between gap-3"><span className="text-ink-muted">Created</span><span>{new Date(user.createdAt).toLocaleDateString()}</span></div><div className="flex justify-between gap-3"><span className="text-ink-muted">Last active</span><span>{user.lastActiveAt ? new Date(user.lastActiveAt).toLocaleDateString() : 'Not active yet'}</span></div></div></Card>
          <Card className="p-5"><div className="flex items-center gap-2 font-semibold"><Clock3 className="size-4 text-ink-muted" />Recent activity</div><div className="mt-4 space-y-3 text-sm"><div className="flex gap-3"><span className="mt-1 size-2 rounded-full bg-emerald-500" /><div><div>Account {user.status === 'invited' ? 'invitation created' : 'access'} recorded</div><div className="text-xs text-ink-muted">{new Date(user.createdAt).toLocaleString()}</div></div></div>{user.lastActiveAt && <div className="flex gap-3"><span className="mt-1 size-2 rounded-full bg-accent" /><div><div>Last sign-in</div><div className="text-xs text-ink-muted">{new Date(user.lastActiveAt).toLocaleString()}</div></div></div>}</div></Card>
        </div>
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title={`Edit ${user.name}`} description="Update profile and access settings." className="max-w-3xl">
        {editing && <UserForm user={user} onDone={() => setEditing(false)} />}
      </Modal>
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={confirm === 'suspended' ? 'Suspend user' : 'Activate user'} description={`${confirm === 'suspended' ? 'Suspend' : 'Activate'} ${user.name}'s workspace access?`}>
        <p className="text-sm text-ink-muted">{confirm === 'suspended' ? 'The user will no longer be able to access the workspace until activated again.' : 'The user will regain access with their current role and permissions.'}</p>
        <div className="mt-6 flex justify-end gap-2"><Button variant="secondary" onClick={() => setConfirm(null)}>Cancel</Button><Button variant={confirm === 'suspended' ? 'danger' : 'primary'} onClick={() => { if (confirm) setStatus(user.id, confirm); setConfirm(null); }}>{confirm === 'suspended' ? 'Suspend user' : 'Activate user'}</Button></div>
      </Modal>
    </>
  );
}
