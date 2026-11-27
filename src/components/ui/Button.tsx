import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn.ts';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Readonly<Record<ButtonVariant, string>> = {
  primary:
    'bg-crimson-deep text-bone border-2 border-ink crimson-offset speed-lines hover:bg-crimson active:translate-x-[2px] active:translate-y-[2px]',
  secondary:
    'bg-slate text-bone border-2 border-ash/60 hover:border-bone hover:bg-charcoal active:translate-x-[1px] active:translate-y-[1px]',
  ghost:
    'bg-transparent text-ash border-2 border-transparent hover:border-ash/40 hover:text-bone hover:bg-charcoal',
  danger:
    'bg-ink text-crimson-text border-2 border-crimson hover:bg-crimson-deep hover:text-bone active:translate-x-[1px] active:translate-y-[1px]',
};

const SIZE_CLASSES: Readonly<Record<ButtonSize, string>> = {
  sm: 'min-h-[44px] px-4 py-2 text-sm tracking-wider',
  md: 'min-h-[44px] px-5 py-2.5 text-base tracking-wider',
  lg: 'min-h-[52px] px-7 py-3 text-lg tracking-widest',
};

export function Button({
  variant = 'primary',
  size = 'md',
  leadingIcon,
  trailingIcon,
  fullWidth = false,
  className,
  type = 'button',
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={cn(
        'clip-corners clip-corners-sm inline-flex cursor-pointer items-center justify-center gap-2.5 font-semibold uppercase transition-colors duration-150 select-none disabled:cursor-not-allowed disabled:opacity-45',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {leadingIcon ? (
        <span className="shrink-0" aria-hidden="true">
          {leadingIcon}
        </span>
      ) : null}
      <span className="relative z-10">{children}</span>
      {trailingIcon ? (
        <span className="shrink-0" aria-hidden="true">
          {trailingIcon}
        </span>
      ) : null}
    </button>
  );
}
