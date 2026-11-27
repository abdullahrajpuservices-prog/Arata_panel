import { styleForSeries, type ChartSeries } from './chart-types.ts';

export interface ChartLegendProps {
  series: readonly ChartSeries[];
}

export function ChartLegend({ series }: ChartLegendProps) {
  if (series.length === 0) return null;

  return (
    <ul
      aria-label="Chart series legend"
      className="m-0 flex list-none flex-wrap items-center gap-4 p-0 text-xs font-semibold tracking-wider uppercase"
    >
      {series.map((item, index) => {
        const style = styleForSeries(index, item.kind);
        return (
          <li key={item.id} className="flex items-center gap-2 text-bone">
            <svg width="28" height="14" viewBox="0 0 28 14" aria-hidden="true">
              <line
                x1="2"
                y1="7"
                x2="26"
                y2="7"
                stroke={style.stroke}
                strokeWidth={2.5}
                strokeDasharray={style.dashArray}
              />
              {style.marker === 'diamond' ? (
                <polygon points="14,2 19,7 14,12 9,7" fill={style.stroke} />
              ) : style.marker === 'square' ? (
                <rect x="10" y="3" width="8" height="8" fill={style.stroke} />
              ) : (
                <circle cx="14" cy="7" r="4" fill={style.stroke} />
              )}
            </svg>
            <span>{item.name}</span>
          </li>
        );
      })}
    </ul>
  );
}
