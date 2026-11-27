import { AlertTriangle } from 'lucide-react';
import { useDataLayer } from '@/data/data-layer-context.ts';

export function LocalDevBanner() {
  const { mode } = useDataLayer();
  if (import.meta.env.VITE_DATA_MODE !== 'local' || mode !== 'local') return null;

  return (
    <div
      role="status"
      data-testid="local-dev-banner"
      className="flex min-h-[36px] items-center justify-center gap-2 border-b-2 border-ink bg-gold px-4 py-1 text-xs font-bold tracking-[0.16em] text-ink uppercase"
    >
      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>LOCAL DEV MODE — NOT SECURE</span>
    </div>
  );
}
