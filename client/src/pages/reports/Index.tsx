import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Bookmark, Lock } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { useCan } from '@/hooks/useCan';
import { cn } from '@/lib/cn';
import { hasPermission } from '@/lib/permissions';
import { useAuthStore } from '@/stores/auth.store';
import { REPORTS, getReport, type ReportDef } from '@/features/reports/catalogue';
import { useExportAudit } from '@/features/reports/exporter';
import { loadViews } from '@/features/reports/views';

function ReportCard({ def, allowed }: { def: ReportDef; allowed: boolean }) {
  const Icon = def.icon;
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={cn('grid size-10 place-items-center rounded-lg', allowed ? 'bg-accent-soft text-accent-ink' : 'bg-canvas text-ink-muted')}><Icon className="size-5" aria-hidden /></span>
        {!allowed && <Badge tone="neutral"><Lock className="size-3" aria-hidden />Restricted</Badge>}
      </div>
      <h3 className="mt-3 font-semibold">{def.title}</h3>
      <p className="mt-1 text-sm text-ink-muted">{def.question}</p>
    </>
  );
  return allowed
    ? <Link to={`/reports/${def.key}`} className="block rounded-xl border border-border bg-surface p-5 shadow-card transition hover:border-accent hover:shadow-lg">{body}</Link>
    : <div aria-disabled className="cursor-not-allowed rounded-xl border border-border bg-surface p-5 opacity-60" title={`Needs the ${def.permission} permission`}>{body}</div>;
}

export function Component() {
  const granted = useAuthStore((s) => s.user?.permissions ?? []);
  const canAudit = useCan('audit:read');
  const exports = useExportAudit((s) => s.entries);
  const views = useMemo(() => loadViews(), []);
  const groups: { key: ReportDef['group']; title: string; hint: string }[] = [
    { key: 'operational', title: 'Operational', hint: 'How the clinic is running day to day.' }, { key: 'financial', title: 'Financial', hint: 'Money in, money out, and who still owes.' },
  ];
  return (
    <>
      <PageHeader title="Reports" description="Ten standard reports, each with filters, charts, drill-through and export." />
      <div className="space-y-8">
        {groups.map((g) => (
          <section key={g.key} aria-labelledby={`g-${g.key}`}>
            <div className="mb-3"><h2 id={`g-${g.key}`} className="text-lg font-semibold">{g.title}</h2><p className="text-sm text-ink-muted">{g.hint}</p></div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {REPORTS.filter((r) => r.group === g.key).map((r) => <ReportCard key={r.key} def={r} allowed={hasPermission(granted, r.permission)} />)}
            </div>
          </section>
        ))}

        {views.length > 0 && (
          <section aria-labelledby="saved">
            <h2 id="saved" className="mb-3 text-lg font-semibold">Saved views</h2>
            <Card className="divide-y divide-border">
              {views.map((v) => (
                <Link key={`${v.report}-${v.name}`} to={`/reports/${v.report}?${v.query}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-accent-soft">
                  <span className="flex items-center gap-2"><Bookmark className="size-4 text-ink-muted" aria-hidden /><span className="font-medium">{v.name}</span></span><span className="text-ink-muted">{getReport(v.report)?.title}</span>
                </Link>
              ))}
            </Card>
          </section>
        )}

        {canAudit && exports.length > 0 && (
          <section aria-labelledby="exports">
            <h2 id="exports" className="mb-1 text-lg font-semibold">Recent exports</h2><p className="mb-3 text-sm text-ink-muted">Every export is recorded: who, which report, which filters and how many rows.</p>
            <Card className="divide-y divide-border">
              {exports.slice(0, 8).map((e) => (
                <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                  <div><div className="font-medium">{e.report} <Badge tone="neutral">{e.format.toUpperCase()}</Badge></div><div className="text-xs text-ink-muted">{e.filters}</div></div>
                  <div className="text-right text-xs text-ink-muted"><div>{e.by} · {e.rows} rows</div><div>{format(new Date(e.at), 'd MMM yyyy, h:mm a')}</div></div>
                </div>
              ))}
            </Card>
          </section>
        )}
      </div>
    </>
  );
}
