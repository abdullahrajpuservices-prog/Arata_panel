import type { ReactNode } from 'react';

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="crimson-offset">
      <div className="clip-corners flex flex-col items-start gap-4 border-2 border-ink bg-charcoal p-6">
        <div className="flex items-center gap-4">
          <img
            src="/brand/arata-mask-128.png"
            alt="Arata crest"
            width={56}
            height={56}
            className="h-14 w-14 shrink-0 object-contain"
          />
          <div>
            <h2 className="text-2xl text-bone">{title}</h2>
            <p className="mt-1 max-w-prose text-sm text-ash">{description}</p>
          </div>
        </div>
        {action ? <div>{action}</div> : null}
      </div>
    </div>
  );
}
