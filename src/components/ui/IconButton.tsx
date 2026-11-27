import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn.ts';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'default' | 'crimson' | 'ghost';
  children: ReactNode;
}

const VARIANT_CLASSES: Readonly<Record<NonNullable<IconButtonProps['variant']>, string>> = {
  default: 'bg-slate text-bone border-2 border-ink hover:border-ash hover:text-gold',
  crimson: 'bg-crimson-deep text-bone border-2 border-ink hover:bg-crimson',
  ghost: 'bg-transparent text-ash border-2 border-transparent hover:border-ash/40 hover:text-bone',
};

export function IconButton({
  label,
  variant = 'default',
  className,
  type = 'button',
  children,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'clip-corners clip-corners-sm inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
