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
const VIEW_H = 460;
const LEFT_PAD = 64;
const RIGHT_PAD = 24;
const TOP_PAD = 36;
const BOTTOM_PAD = 112;
const PLOT_W = VIEW_W - LEFT_PAD - RIGHT_PAD;
const PLOT_H = VIEW_H - TOP_PAD - BOTTOM_PAD;

export function ColumnBarsChart({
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

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const groupSlotW = PLOT_W / Math.max(1, stats.length);
  const seriesCount = activeSeries.length;
  const innerGroupW = Math.min(groupSlotW * 0.78, 72);
  const barGap = seriesCount > 1 ? 3 : 0;
  const barW = Math.max(8, (innerGroupW - barGap * (seriesCount - 1)) / seriesCount);
  const rotateLabels = stats.length > 4;
  const focusedStat = activeIndex !== null ? stats[activeIndex] : undefined;

  return (
    <div className="relative w-full">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={`Column bar chart comparing ${stats.length} stats`}
        className="mx-auto h-auto w-full max-w-[680px] select-none"
      >
        <SeriesFillPatterns />

        {ticks.map((factor) => {
          const y = TOP_PAD + PLOT_H * (1 - factor);
          const tickVal = scale.min + (scale.max - scale.min) * factor;
          return (
            <g key={factor}>
              <line
                x1={LEFT_PAD}
                y1={y}
                x2={VIEW_W - RIGHT_PAD}
                y2={y}
                stroke={factor === 0 ? SVG_COLORS.ash : 'rgba(201, 201, 206, 0.25)'}
                strokeWidth={factor === 0 ? 1.6 : 1}
                strokeDasharray={factor === 0 ? undefined : '4 4'}
              />
              <text
                x={LEFT_PAD - 10}
                y={y + 4}
                textAnchor="end"
                fill={SVG_COLORS.ash}
                fontSize={11}
                fontFamily="JetBrains Mono, monospace"
                fontWeight={600}
              >
                {formatStatValue(tickVal)}
              </text>
            </g>
          );
        })}

        {stats.map((stat, idx) => {
          const slotStart = LEFT_PAD + idx * groupSlotW;
          const groupLeft =
            slotStart + (groupSlotW - (barW * seriesCount + barGap * (seriesCount - 1))) / 2;
          const centerX = slotStart + groupSlotW / 2;
          const isTop = topStats.has(stat.id);
          const primaryVal = clampValue(primaryValues[stat.id] ?? scale.min, scale.min, scale.max);
          const labelY = TOP_PAD + PLOT_H + 22;

          return (
            <g key={stat.id}>
              {activeSeries.map((seriesItem, sIdx) => {
                const style = styleForSeries(sIdx, seriesItem.kind);
                const rawVal = clampValue(
                  seriesItem.values[stat.id] ?? scale.min,
                  scale.min,
                  scale.max,
                );
                const norm = normalizeValue(rawVal, scale.min, scale.max);
                const barH = Math.max(2, PLOT_H * norm);
                const x = groupLeft + sIdx * (barW + barGap);
                const y = TOP_PAD + PLOT_H - barH;

                return (
                  <g key={`${seriesItem.id}-${stat.id}`}>
                    <m.rect
                      initial={false}
                      animate={{ y, height: barH }}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.22,
                        ease: [0.2, 0.9, 0.2, 1],
                      }}
                      x={x}
                      width={barW}
                      fill={`url(#${style.patternId})`}
                      stroke={sIdx === 0 && isTop ? SVG_COLORS.gold : SVG_COLORS.ink}
                      strokeWidth={sIdx === 0 && isTop ? 2 : 1.4}
                    />
                    {sIdx === 0 ? (
                      <text
                        x={x + barW / 2}
                        y={y - 7}
                        textAnchor="middle"
                        fill={isTop ? SVG_COLORS.gold : SVG_COLORS.bone}
                        fontSize={11}
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight={600}
                      >
                        {formatStatValue(rawVal)}
                      </text>
                    ) : null}
                  </g>
                );
              })}

              <text
                x={centerX}
                y={labelY}
                textAnchor={rotateLabels ? 'end' : 'middle'}
                transform={rotateLabels ? `rotate(-28 ${centerX} ${labelY})` : undefined}
                fill={isTop ? SVG_COLORS.gold : SVG_COLORS.bone}
                fontSize={12}
                fontFamily="Chakra Petch, sans-serif"
                fontWeight={isTop ? 700 : 600}
                letterSpacing="0.04em"
              >
                {stat.name.toUpperCase()}
              </text>

              <rect
                tabIndex={0}
                role="button"
                aria-label={`${stat.name}: ${formatStatValue(primaryVal)}`}
                x={slotStart}
                y={TOP_PAD}
                width={groupSlotW}
                height={PLOT_H}
                fill="transparent"
                stroke={activeIndex === idx ? SVG_COLORS.gold : 'none'}
                strokeWidth={activeIndex === idx ? 1.5 : 0}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseLeave={() => setActiveIndex((prev) => (prev === idx ? null : prev))}
                onFocus={() => setActiveIndex(idx)}
                onBlur={() => setActiveIndex((prev) => (prev === idx ? null : prev))}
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
        caption={`${playerName} column bar chart values`}
        stats={stats}
        series={activeSeries}
        scale={scale}
      />
    </div>
  );
}
