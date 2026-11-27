import type { ReactNode } from 'react';
import { cn } from '@/lib/cn.ts';

export type BadgeVariant = 'neutral' | 'crimson' | 'gold' | 'outline';

export interface BadgeProps {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Readonly<Record<BadgeVariant, string>> = {
  neutral: 'bg-slate text-bone border-ash/40',
  crimson: 'bg-crimson-deep text-bone border-crimson',
  gold: 'bg-gold text-ink border-ink font-bold',
  outline: 'bg-ink text-ash border-ash/50',
};

export function Badge({ variant = 'neutral', className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'clip-corners clip-corners-sm inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-semibold tracking-[0.12em] uppercase',
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
