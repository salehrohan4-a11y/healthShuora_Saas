import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmt } from '@/features/billing/money';
import type { ChartSpec } from '../types';

const COLORS = ['var(--accent)', '#6366f1', '#f59e0b', '#ef4444'];
const compact = (minor: number) => { const v = minor / 100; return v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : String(Math.round(v)); };

export function ReportChart({ spec, label }: { spec: ChartSpec; label: string }) {
  const tick = { fill: 'var(--ink-muted)', fontSize: 12 };
  const fmtVal = (v: number) => (spec.money ? fmt(v) : v.toLocaleString('en-US'));
  const tooltip = <Tooltip cursor={{ fill: 'var(--accent-soft)' }} formatter={(v: number) => fmtVal(v)} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--ink)' }} />;
  const common = { data: spec.data, margin: { left: 0, right: 8, top: 8 } };
  const axes = (<><CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="x" tickLine={false} axisLine={false} tick={tick} interval="preserveStartEnd" minTickGap={24} /><YAxis tickLine={false} axisLine={false} tick={tick} width={spec.money ? 48 : 36} tickFormatter={(v: number) => (spec.money ? compact(v) : String(v))} />{tooltip}{spec.series.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}</>);
  return (
    <div className="h-72" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        {spec.kind === 'line' ? (
          <LineChart {...common}>{axes}{spec.series.map((s, i) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={COLORS[i % COLORS.length]} strokeWidth={2} strokeDasharray={s.dashed ? '5 4' : undefined} dot={false} />)}</LineChart>
        ) : (
          <BarChart {...common}>{axes}{spec.series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={COLORS[i % COLORS.length]} stackId={spec.kind === 'stacked' ? 'a' : undefined} radius={spec.kind === 'stacked' ? 0 : [6, 6, 0, 0]} />)}</BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
