import type { ReactNode } from 'react';
import { cn } from '@/lib/cn.ts';

export interface ChipProps {
  active?: boolean | undefined;
  disabled?: boolean | undefined;
  onClick?: (() => void) | undefined;
  title?: string | undefined;
  className?: string | undefined;
  children: ReactNode;
}

export function Chip({
  active = false,
  disabled = false,
  onClick,
  title,
  className,
  children,
}: ChipProps) {
  const baseClass = cn(
    'clip-corners clip-corners-sm inline-flex min-h-[44px] items-center gap-2 border-2 px-3 py-1.5 text-xs font-semibold tracking-wider uppercase transition-colors duration-150',
    active
      ? 'border-gold bg-crimson-deep text-bone'
      : 'border-ash/35 bg-slate text-ash hover:border-ash hover:text-bone',
    disabled && 'cursor-not-allowed opacity-45',
    onClick && !disabled && 'cursor-pointer',
    className,
  );

  if (!onClick) {
    return (
      <span title={title} className={baseClass}>
        {children}
      </span>
    );
  }

  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      aria-pressed={active}
      onClick={onClick}
      className={baseClass}
    >
      {children}
    </button>
  );
}
