import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';

export function PagePlaceholder({ title, route }: { title: string; route: string }) {
  return (
    <>
      <PageHeader title={title} description={`Route: ${route}`} />
      <Card className="border-dashed p-10 text-center text-sm text-ink-muted">{title}: screen to be built.</Card>
    </>
  );
}
