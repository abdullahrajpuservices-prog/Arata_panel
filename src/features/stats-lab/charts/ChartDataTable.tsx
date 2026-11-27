import { clampValue } from '@/lib/scale/index.ts';
import {
  formatStatValue,
  type ChartAxis,
  type ChartScale,
  type ChartSeries,
} from './chart-types.ts';

export interface ChartDataTableProps {
  caption: string;
  stats: readonly ChartAxis[];
  series: readonly ChartSeries[];
  scale: ChartScale;
}

export function ChartDataTable({ caption, stats, series, scale }: ChartDataTableProps) {
  return (
    <table className="visually-hidden">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Stat</th>
          {series.map((item) => (
            <th key={item.id} scope="col">
              {item.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {stats.map((stat) => (
          <tr key={stat.id}>
            <th scope="row">{stat.name}</th>
            {series.map((item) => {
              const val = clampValue(item.values[stat.id] ?? scale.min, scale.min, scale.max);
              return <td key={item.id}>{formatStatValue(val)}</td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
