import type { ReactNode } from 'react';

interface Props { title: string; description?: string; actions?: ReactNode; breadcrumb?: ReactNode }

export function PageHeader({ title, description, actions, breadcrumb }: Props) {
  return (
    <div className="mb-6 flex items-start justify-between gap-4">
      <div>
        {breadcrumb && <div className="mb-1 text-xs text-ink-muted">{breadcrumb}</div>}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
