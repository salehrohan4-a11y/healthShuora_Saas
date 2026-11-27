import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { USER_ROLES, PERMISSION_GROUPS, type UserRole } from '@/features/users/types';
import { permissionsForRole, useUsersStore } from '@/features/users/users.store';

const label = 'mb-1.5 block text-xs font-medium text-ink-muted';

export function Component() {
  const navigate = useNavigate();
  const addUser = useUsersStore((s) => s.addUser);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('reception');
  const [customPermissions, setCustomPermissions] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const permissions = customPermissions ?? permissionsForRole(role);
  const roleInfo = USER_ROLES.find((r) => r.value === role)!;

  const togglePermission = (permission: string) => {
    if (permissions.includes('*')) return;
    setCustomPermissions((current) => {
      const base = current ?? permissionsForRole(role);
      return base.includes(permission) ? base.filter((p) => p !== permission) : [...base, permission];
    });
  };

  const resetPermissions = () => setCustomPermissions(null);

  const permissionCount = useMemo(() => permissions.includes('*') ? 'All permissions' : `${permissions.length} permissions`, [permissions]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError('Enter the user’s full name.');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.');
    if (phone.trim().length < 7) return setError('Enter a valid phone number.');
    setError('');
    const user = addUser({ name: name.trim(), email: email.trim(), phone: phone.trim(), role, status: 'invited', permissions });
    navigate(`/users/${user.id}`, { state: { flash: `Invitation created for ${user.email}.` } });
  };

  return (
    <>
      <PageHeader title="New user" description="Invite a team member and define what they can access."
        breadcrumb={<button type="button" className="inline-flex items-center gap-1 hover:text-ink" onClick={() => navigate('/users')}><ArrowLeft className="size-3" />Users</button>} />

      <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <Card className="p-5">
            <div className="mb-5 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-lg bg-accent-soft text-accent-ink"><UserPlus className="size-5" /></span><div><h2 className="font-semibold">Account details</h2><p className="text-sm text-ink-muted">The invitation will be sent to this email address.</p></div></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className={label} htmlFor="name">Full name</label><Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Dr. Sara Ahmed" /></div>
              <div><label className={label} htmlFor="email">Email address</label><Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></div>
              <div><label className={label} htmlFor="phone">Phone</label><Input id="phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+92 300 1234567" /></div>
              <div><label className={label} htmlFor="role">Role</label><Select id="role" value={role} onChange={(e) => { setRole(e.target.value as UserRole); resetPermissions(); }} className="w-full"><option value="" disabled>Select role</option>{USER_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select></div>
            </div>
            {error && <p className="mt-4 rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-2 text-sm text-red-600" role="alert">{error}</p>}
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Permissions</h2><p className="mt-1 text-sm text-ink-muted">Start with the role defaults, then fine-tune access if needed.</p></div><div className="flex items-center gap-2"><Badge tone="accent">{permissionCount}</Badge><Button type="button" variant="ghost" size="sm" onClick={resetPermissions}>Reset to role</Button></div></div>
            {permissions.includes('*') ? (
              <div className="flex items-start gap-3 rounded-lg border border-border bg-accent-soft p-4"><ShieldCheck className="mt-0.5 size-5 text-accent-ink" /><div><div className="font-medium">Full access</div><p className="mt-1 text-sm text-ink-muted">This role has full access. Individual permission overrides are not required.</p></div></div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {PERMISSION_GROUPS.map((group) => <div key={group.label} className="rounded-lg border border-border p-3"><div className="mb-2 text-sm font-semibold">{group.label}</div><div className="space-y-2">{group.items.map((permission) => <label key={permission} className="flex cursor-pointer items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={permissions.includes(permission)} onChange={() => togglePermission(permission)} /><span className="break-all text-ink-muted">{permission}</span></label>)}</div></div>)}
              </div>
            )}
          </Card>
        </div>

        <div>
          <Card className="sticky top-4 p-5">
            <h2 className="font-semibold">Invitation summary</h2>
            <div className="mt-4 space-y-4 text-sm">
              <div className="flex items-start gap-3"><Mail className="mt-0.5 size-4 text-ink-muted" /><div><div className="font-medium">{email || 'Email address'}</div><div className="text-xs text-ink-muted">Invitation recipient</div></div></div>
              <div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 size-4 text-ink-muted" /><div><div className="font-medium">{roleInfo.label}</div><div className="text-xs text-ink-muted">{roleInfo.description}</div></div></div>
            </div>
            <div className="mt-6 flex flex-col gap-2"><Button type="submit"><Mail className="size-4" />Create invitation</Button><Button type="button" variant="secondary" onClick={() => navigate('/users')}><ArrowLeft className="size-4" />Cancel</Button></div>
            <p className="mt-4 flex gap-2 text-xs text-ink-muted"><Check className="mt-0.5 size-3.5 shrink-0" />The user will remain in <strong className="font-medium text-ink">Invited</strong> status until they accept.</p>
          </Card>
        </div>
      </form>
    </>
  );
}
