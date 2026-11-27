import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck, CalendarCheck, ReceiptText } from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { authenticate, useAuthStore } from '@/stores/auth.store';
import { BRAND } from '@/lib/brand';

const schema = z.object({
  email: z.string().min(1, 'Email is required').email('Enter a valid email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  remember: z.boolean().optional(),
});
type FormValues = z.infer<typeof schema>;

const highlights = [
  { icon: CalendarCheck, text: 'Appointments and live patient queue in one place' },
  { icon: ReceiptText, text: 'Billing, payments and daily reconciliation' },
  { icon: ShieldCheck, text: 'Role-based access with a full audit trail' },
];

export function Component() {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const [show, setShow] = useState(false);
  const [authError, setAuthError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { remember: true } });

  const onSubmit = async (values: FormValues) => {
    setAuthError('');
    const user = await authenticate(values.email, values.password);
    if (!user) {
      setAuthError('Invalid email or password. Please check your credentials and try again.');
      return;
    }
    login(user, undefined, values.remember ?? false);
    navigate('/dashboard');
  };

  return (
    <div className="grid min-h-full lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-12 text-white lg:flex">
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-accent/20 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-navy-700/60 blur-3xl" aria-hidden />
        <BrandLogo tone="onDark" className="relative h-14 w-auto self-start" />
        <div className="relative max-w-md">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            Run your clinic <span className="text-accent">smarter</span>.
          </h1>
          <p className="mt-3 text-white/70">{BRAND.product} by {BRAND.company}: everything your front desk, doctors and accounts team need.</p>
          <ul className="mt-8 space-y-4">
            {highlights.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/85">
                <span className="grid size-9 place-items-center rounded-lg bg-white/10"><Icon className="size-4 text-accent" aria-hidden /></span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/50">© {BRAND.year} {BRAND.company}</p>
      </section>

      <section className="flex items-center justify-center bg-canvas p-6">
        <div className="w-full max-w-sm">
          <BrandLogo className="mb-8 h-12 w-auto lg:hidden" />
          <h2 className="text-2xl font-semibold tracking-tight">Welcome back</h2>
          <p className="mt-1 text-sm text-ink-muted">Sign in to your {BRAND.product} account.</p>

          {authError && <div role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{authError}</div>}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
              <Input id="email" type="email" autoComplete="email" placeholder="you@clinic.com" {...register('email')} />
              {errors.email && <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>}
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium">Password</label>
                <Link to="/forgot-password" className="text-xs text-accent-ink hover:underline">Forgot password?</Link>
              </div>
              <div className="relative">
                <Input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" className="pr-10" {...register('password')} />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-ink">
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {errors.password && <p className="mt-1 text-xs text-red-500">{errors.password.message}</p>}
            </div>
            <label className="flex items-center gap-2 text-sm text-ink-muted">
              <input type="checkbox" className="size-4 accent-[var(--accent)]" {...register('remember')} /> Keep me signed in
            </label>
            <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Sign in</Button>
          </form>

          <p className="mt-6 text-center text-sm text-ink-muted">
            New clinic? <Link to="/register" className="font-medium text-accent-ink hover:underline">Create an account</Link>
          </p>
          <p className="mt-10 text-center text-xs text-ink-muted">Powered by {BRAND.company}</p>
        </div>
      </section>
    </div>
  );
}
