import { formatStatValue, SVG_COLORS, type ChartSeries } from './chart-types.ts';
import { clampValue } from '@/lib/scale/index.ts';

export interface ChartTooltipBoxProps {
  statId: string;
  statName: string;
  series: readonly ChartSeries[];
  min: number;
  max: number;
}

export function ChartTooltipBox({ statId, statName, series, min, max }: ChartTooltipBoxProps) {
  return (
    <div
      role="status"
      className="clip-corners clip-corners-sm pointer-events-none border-2 border-gold bg-ink/95 px-3 py-2 text-xs shadow-[3px_3px_0_#E3151A]"
    >
      <p className="m-0 font-bold tracking-wider text-gold uppercase">{statName}</p>
      <div className="mt-1 space-y-0.5">
        {series.map((item, idx) => {
          const val = clampValue(item.values[statId] ?? min, min, max);
          const color =
            idx === 0 ? SVG_COLORS.crimsonText : idx === 1 ? SVG_COLORS.bone : SVG_COLORS.ash;
          return (
            <div key={item.id} className="flex items-center justify-between gap-4">
              <span style={{ color }}>{item.name}</span>
              <span className="tabular font-bold text-bone">{formatStatValue(val)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
