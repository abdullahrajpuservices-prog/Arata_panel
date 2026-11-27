import { KANJI_DOUKE } from '@/design/kanji.ts';
import { cn } from '@/lib/cn.ts';

export interface KanjiWatermarkProps {
  className?: string;
}

export function KanjiWatermark({ className }: KanjiWatermarkProps) {
  return (
    <svg
      viewBox={KANJI_DOUKE.viewBox}
      aria-hidden="true"
      focusable="false"
      className={cn('pointer-events-none select-none fill-bone opacity-[0.045]', className)}
    >
      {KANJI_DOUKE.paths.map((pathData) => (
        <path key={pathData.slice(0, 24)} d={pathData} />
      ))}
    </svg>
  );
}
