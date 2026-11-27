import { useRouteError } from 'react-router-dom';

export function RouteError() {
  const err = useRouteError() as Error | undefined;
  return <div className="p-6"><h2 className="text-lg font-semibold">Something went wrong</h2><p className="text-sm text-ink-muted">{err?.message}</p></div>;
}
