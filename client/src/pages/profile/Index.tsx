import { useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useAuthStore, changePassword } from '@/stores/auth.store';

export function Component() {
  const user = useAuthStore((s) => s.user);
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setMessage('');
    setError('');
    if (nextPassword.length < 8) return setError('New password must be at least 8 characters.');
    if (nextPassword !== confirmPassword) return setError('New password and confirmation do not match.');
    setSaving(true);
    const ok = await changePassword(currentPassword, nextPassword);
    setSaving(false);
    if (!ok) return setError('Current password is incorrect.');
    setCurrentPassword('');
    setNextPassword('');
    setConfirmPassword('');
    setMessage('Password changed successfully.');
  };

  return (
    <div className="space-y-6">
      <PageHeader title="My profile" description="Manage your account and sign-in security." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <div className="grid size-14 place-items-center rounded-full bg-accent/10 text-accent-ink font-semibold">{user?.name.slice(0, 1)}</div>
            <div>
              <h2 className="font-semibold">{user?.name}</h2>
              <p className="text-sm text-ink-muted">{user?.email}</p>
            </div>
          </div>
          <div className="mt-6 flex items-center gap-2 rounded-lg bg-surface-subtle p-3 text-sm">
            <ShieldCheck className="size-4 text-accent-ink" />
            <span className="capitalize">{user?.role.replace('_', ' ')}</span>
            <span className="ml-auto text-ink-muted">Full access</span>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-lg bg-accent/10"><KeyRound className="size-5 text-accent-ink" /></div>
            <div><h2 className="font-semibold">Change password</h2><p className="text-sm text-ink-muted">Use at least 8 characters.</p></div>
          </div>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <Input type="password" placeholder="Current password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            <Input type="password" placeholder="New password" value={nextPassword} onChange={(e) => setNextPassword(e.target.value)} />
            <Input type="password" placeholder="Confirm new password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            {error && <p className="text-sm text-red-600">{error}</p>}
            {message && <p className="flex items-center gap-2 text-sm text-emerald-600"><CheckCircle2 className="size-4" />{message}</p>}
            <Button type="submit" loading={saving}>Update password</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
