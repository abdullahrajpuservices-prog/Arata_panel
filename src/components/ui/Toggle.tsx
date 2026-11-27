import { useId } from 'react';
import { cn } from '@/lib/cn.ts';

export interface ToggleProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function Toggle({ label, description, checked, onChange, disabled = false }: ToggleProps) {
  const labelId = useId();
  const descId = description ? `${labelId}-desc` : undefined;

  return (
    <div className="flex min-h-[44px] items-center justify-between gap-4">
      <div className="flex flex-col">
        <span id={labelId} className="text-sm font-semibold text-bone">
          {label}
        </span>
        {description ? (
          <span id={descId} className="text-xs text-ash">
            {description}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={descId}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex min-h-[44px] min-w-[60px] shrink-0 cursor-pointer items-center px-1.5 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45',
        )}
      >
        <span
          className={cn(
            'clip-corners clip-corners-sm flex h-7 w-13 items-center border-2 p-0.5 transition-colors duration-150',
            checked
              ? 'border-gold bg-crimson-deep justify-end'
              : 'border-ash/50 bg-slate justify-start',
          )}
        >
          <span className={cn('h-4 w-4', checked ? 'bg-gold' : 'bg-ash')} />
        </span>
      </button>
    </div>
  );
}
