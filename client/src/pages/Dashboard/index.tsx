import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarDays, ListOrdered, UserPlus, Wallet } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useAuthStore } from '@/stores/auth.store';
import { cn } from '@/lib/cn';

// SAMPLE DATA - replaced by API queries once the backend exists.
const kpis = [
  { label: "Today's appointments", value: '42', delta: '+6 vs yesterday', icon: CalendarDays },
  { label: 'Patients waiting', value: '8', delta: 'Avg wait 12 min', icon: ListOrdered },
  { label: 'Revenue today', value: 'Rs 128,500', delta: '+9.4% vs last week', icon: Wallet },
  { label: 'New patients', value: '11', delta: 'This week: 47', icon: UserPlus },
];
const weekly = [
  { day: 'Mon', visits: 38 }, { day: 'Tue', visits: 45 }, { day: 'Wed', visits: 41 },
  { day: 'Thu', visits: 52 }, { day: 'Fri', visits: 47 }, { day: 'Sat', visits: 33 }, { day: 'Sun', visits: 12 },
];
const upcoming = [
  { time: '09:30', patient: 'Ayesha Khan', doctor: 'Dr. Imran', status: 'Confirmed' },
  { time: '10:00', patient: 'Bilal Ahmed', doctor: 'Dr. Sana', status: 'Checked in' },
  { time: '10:15', patient: 'Hina Raza', doctor: 'Dr. Imran', status: 'Confirmed' },
  { time: '10:45', patient: 'Usman Ali', doctor: 'Dr. Farah', status: 'Scheduled' },
  { time: '11:00', patient: 'Sara Malik', doctor: 'Dr. Sana', status: 'Scheduled' },
];
const statusStyle: Record<string, string> = {
  Confirmed: 'bg-accent-soft text-accent-ink',
  'Checked in': 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  Scheduled: 'bg-slate-500/10 text-ink-muted',
};

export function Component() {
  const name = useAuthStore((s) => s.user?.name.split(' ')[0]);
  return (
    <>
      <PageHeader title={`Good morning, ${name}`} description="Here's what's happening at your clinic today. (Sample data)"
        actions={<><Button variant="secondary">New patient</Button><Button>Book appointment</Button></>} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ label, value, delta, icon: Icon }) => (
          <Card key={label} className="p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-sm text-ink-muted">{label}</div>
                <div className="mt-2 text-2xl font-semibold tracking-tight">{value}</div>
              </div>
              <span className="grid size-10 place-items-center rounded-lg bg-accent-soft text-accent-ink"><Icon className="size-5" aria-hidden /></span>
            </div>
            <div className="mt-3 text-xs text-ink-muted">{delta}</div>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-5">
        <Card className="p-5 xl:col-span-3">
          <h2 className="font-semibold">Visits this week</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly} margin={{ left: -20 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: 'var(--ink-muted)', fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--ink-muted)', fontSize: 12 }} />
                <Tooltip cursor={{ fill: 'var(--accent-soft)' }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--ink)' }} />
                <Bar dataKey="visits" fill="var(--accent)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 xl:col-span-2">
          <h2 className="font-semibold">Upcoming appointments</h2>
          <ul className="mt-3 divide-y divide-border">
            {upcoming.map((a) => (
              <li key={a.time + a.patient} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <span className="w-12 text-sm font-medium text-accent-ink">{a.time}</span>
                  <div className="leading-tight">
                    <div className="text-sm font-medium">{a.patient}</div>
                    <div className="text-xs text-ink-muted">{a.doctor}</div>
                  </div>
                </div>
                <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', statusStyle[a.status])}>{a.status}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
