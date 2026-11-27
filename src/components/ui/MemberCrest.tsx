import { cn } from '@/lib/cn.ts';

export interface MemberCrestProps {
  name: string;
  accentColor?: string | undefined;
  size?: 'sm' | 'md' | 'lg' | undefined;
}

function extractInitials(name: string): string {
  const tokens = name.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 'AR';
  const first = tokens[0]?.[0] ?? 'A';
  const second = tokens[1]?.[0] ?? tokens[0]?.[1] ?? '';
  return `${first}${second}`.toUpperCase();
}

const SIZE_MAP = {
  sm: 'h-10 w-10 text-sm',
  md: 'h-12 w-12 text-base',
  lg: 'h-16 w-16 text-xl',
} as const;

export function MemberCrest({ name, accentColor = '#E3151A', size = 'md' }: MemberCrestProps) {
  return (
    <div
      style={{ borderColor: accentColor }}
      className={cn(
        'clip-corners clip-corners-sm relative flex shrink-0 items-center justify-center overflow-hidden border-2 bg-ink font-display tracking-wider text-bone select-none',
        SIZE_MAP[size],
      )}
      aria-hidden="true"
    >
      <img
        src="/brand/arata-mask-128.png"
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-contain opacity-25"
      />
      <span className="relative z-10">{extractInitials(name)}</span>
    </div>
  );
}
