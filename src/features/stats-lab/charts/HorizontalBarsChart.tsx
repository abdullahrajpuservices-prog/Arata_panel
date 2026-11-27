import { useState } from 'react';
import { m, useReducedMotion } from 'motion/react';
import { clampValue, findTopStatIds, normalizeValue } from '@/lib/scale/index.ts';
import { ChartDataTable } from './ChartDataTable.tsx';
import { ChartTooltipBox } from './ChartTooltipBox.tsx';
import { SeriesFillPatterns } from './SeriesFillPatterns.tsx';
import {
  SVG_COLORS,
  formatStatValue,
  styleForSeries,
  type StatsChartProps,
} from './chart-types.ts';

const VIEW_W = 680;
const LABEL_COL_W = 178;
const RIGHT_PAD = 64;
const BAR_TRACK_W = VIEW_W - LABEL_COL_W - RIGHT_PAD;
const TOP_PAD = 42;
const BOTTOM_PAD = 20;

export function HorizontalBarsChart({
  stats,
  values,
  scale,
  series,
  playerName = 'Player',
  svgRef,
}: StatsChartProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const activeSeries =
    series.length > 0
      ? series
      : [{ id: 'primary', name: playerName, values, kind: 'primary' as const }];
  const primaryValues = activeSeries[0]?.values ?? values;
  const topStats = findTopStatIds(
    primaryValues,
    stats.map((s) => s.id),
    scale.min,
  );

  const seriesCount = activeSeries.length;
  const barHeight = seriesCount === 1 ? 22 : seriesCount === 2 ? 14 : 11;
  const barGap = 4;
  const groupHeight = seriesCount * barHeight + Math.max(0, seriesCount - 1) * barGap;
  const rowHeight = Math.max(46, groupHeight + 22);
  const viewH = TOP_PAD + stats.length * rowHeight + BOTTOM_PAD;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const focusedStat = activeIndex !== null ? stats[activeIndex] : undefined;

  return (
    <div className="relative w-full">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${viewH}`}
        role="img"
        aria-label={`Horizontal bar chart comparing ${stats.length} stats`}
        className="mx-auto h-auto w-full max-w-[680px] select-none"
      >
        <SeriesFillPatterns />

        {ticks.map((factor) => {
          const x = LABEL_COL_W + BAR_TRACK_W * factor;
          const labelVal = scale.min + (scale.max - scale.min) * factor;
          return (
            <g key={factor}>
              <line
                x1={x}
                y1={TOP_PAD - 10}
                x2={x}
                y2={viewH - BOTTOM_PAD}
                stroke={factor === 0 ? SVG_COLORS.ash : 'rgba(201, 201, 206, 0.25)'}
                strokeWidth={factor === 0 ? 1.5 : 1}
                strokeDasharray={factor === 0 ? undefined : '4 4'}
              />
              <text
                x={x}
                y={TOP_PAD - 16}
                textAnchor="middle"
                fill={SVG_COLORS.ash}
                fontSize={11}
                fontFamily="JetBrains Mono, monospace"
                fontWeight={600}
              >
                {formatStatValue(labelVal)}
              </text>
            </g>
          );
        })}

        {stats.map((stat, rowIdx) => {
          const rowTop = TOP_PAD + rowIdx * rowHeight;
          const groupTop = rowTop + (rowHeight - groupHeight) / 2;
          const isTop = topStats.has(stat.id);
          const primaryVal = clampValue(primaryValues[stat.id] ?? scale.min, scale.min, scale.max);

          return (
            <g key={stat.id}>
              <rect
                x={0}
                y={rowTop}
                width={VIEW_W}
                height={rowHeight}
                fill={activeIndex === rowIdx ? 'rgba(255, 196, 0, 0.08)' : 'transparent'}
              />

              <text
                x={LABEL_COL_W - 14}
                y={rowTop + rowHeight / 2 + 4}
                textAnchor="end"
                fill={isTop ? SVG_COLORS.gold : SVG_COLORS.bone}
                fontSize={13}
                fontFamily="Chakra Petch, sans-serif"
                fontWeight={isTop ? 700 : 600}
                letterSpacing="0.04em"
              >
                {stat.name.toUpperCase()}
              </text>

              {activeSeries.map((seriesItem, sIdx) => {
                const style = styleForSeries(sIdx, seriesItem.kind);
                const rawVal = clampValue(
                  seriesItem.values[stat.id] ?? scale.min,
                  scale.min,
                  scale.max,
                );
                const norm = normalizeValue(rawVal, scale.min, scale.max);
                const barW = Math.max(2, BAR_TRACK_W * norm);
                const y = groupTop + sIdx * (barHeight + barGap);

                return (
                  <g key={`${seriesItem.id}-${stat.id}`}>
                    <rect
                      x={LABEL_COL_W}
                      y={y}
                      width={BAR_TRACK_W}
                      height={barHeight}
                      fill="rgba(38, 38, 46, 0.65)"
                    />
                    <m.rect
                      initial={false}
                      animate={{ width: barW }}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.22,
                        ease: [0.2, 0.9, 0.2, 1],
                      }}
                      x={LABEL_COL_W}
                      y={y}
                      height={barHeight}
                      fill={`url(#${style.patternId})`}
                      stroke={sIdx === 0 && isTop ? SVG_COLORS.gold : SVG_COLORS.ink}
                      strokeWidth={sIdx === 0 && isTop ? 2 : 1.4}
                    />
                    {sIdx === 0 ? (
                      <text
                        x={LABEL_COL_W + BAR_TRACK_W + 10}
                        y={y + barHeight / 2 + 4}
                        fill={isTop ? SVG_COLORS.gold : SVG_COLORS.bone}
                        fontSize={12}
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight={600}
                      >
                        {formatStatValue(rawVal)}
                      </text>
                    ) : null}
                  </g>
                );
              })}

              <rect
                tabIndex={0}
                role="button"
                aria-label={`${stat.name}: ${formatStatValue(primaryVal)}`}
                x={0}
                y={rowTop}
                width={VIEW_W}
                height={rowHeight}
                fill="transparent"
                stroke={activeIndex === rowIdx ? SVG_COLORS.gold : 'none'}
                strokeWidth={activeIndex === rowIdx ? 1.5 : 0}
                onMouseEnter={() => setActiveIndex(rowIdx)}
                onMouseLeave={() => setActiveIndex((prev) => (prev === rowIdx ? null : prev))}
                onFocus={() => setActiveIndex(rowIdx)}
                onBlur={() => setActiveIndex((prev) => (prev === rowIdx ? null : prev))}
                className="cursor-pointer focus:outline-none"
              />
            </g>
          );
        })}
      </svg>

      {focusedStat ? (
        <div className="absolute top-3 right-3 z-20">
          <ChartTooltipBox
            statId={focusedStat.id}
            statName={focusedStat.name}
            series={activeSeries}
            min={scale.min}
            max={scale.max}
          />
        </div>
      ) : null}

      <ChartDataTable
        caption={`${playerName} horizontal bar chart values`}
        stats={stats}
        series={activeSeries}
        scale={scale}
      />
    </div>
  );
}
