import { useState } from 'react';
import { m, useReducedMotion } from 'motion/react';
import { clampValue, findTopStatIds, normalizeValue } from '@/lib/scale/index.ts';
import { ChartDataTable } from './ChartDataTable.tsx';
import { ChartTooltipBox } from './ChartTooltipBox.tsx';
import {
  SVG_COLORS,
  formatStatValue,
  styleForSeries,
  type StatsChartProps,
} from './chart-types.ts';

const VIEW_W = 680;
const VIEW_H = 540;
const CX = VIEW_W / 2;
const CY = VIEW_H / 2 + 8;
const MAX_R = 165;

function wedgePath(startAngle: number, endAngle: number, radius: number): string {
  const inner = 8;
  const r = Math.max(inner + 4, radius);
  const x1 = CX + Math.cos(startAngle) * r;
  const y1 = CY + Math.sin(startAngle) * r;
  const x2 = CX + Math.cos(endAngle) * r;
  const y2 = CY + Math.sin(endAngle) * r;
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${CX} ${CY} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
}

function arcPath(startAngle: number, endAngle: number, radius: number): string {
  const r = Math.max(12, radius);
  const x1 = CX + Math.cos(startAngle) * r;
  const y1 = CY + Math.sin(startAngle) * r;
  const x2 = CX + Math.cos(endAngle) * r;
  const y2 = CY + Math.sin(endAngle) * r;
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export function PolarAreaChart({
  stats,
  values,
  scale,
  series,
  playerName = 'Player',
  ringCount = 5,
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

  const count = Math.max(1, stats.length);
  const sliceSpan = (Math.PI * 2) / count;
  const gap = 0.035;
  const rings = Math.max(2, Math.min(10, ringCount));
  const focusedStat = activeIndex !== null ? stats[activeIndex] : undefined;

  return (
    <div className="relative w-full">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={`Polar area chart comparing ${stats.length} stats for ${activeSeries.map((s) => s.name).join(', ')}`}
        className="mx-auto h-auto w-full max-w-[680px] select-none"
      >
        {Array.from({ length: rings }, (_, idx) => {
          const factor = (idx + 1) / rings;
          const r = MAX_R * factor;
          const tickVal = scale.min + (scale.max - scale.min) * factor;
          return (
            <g key={idx}>
              <circle
                cx={CX}
                cy={CY}
                r={r}
                fill="none"
                stroke={idx === rings - 1 ? SVG_COLORS.ash : 'rgba(201, 201, 206, 0.25)'}
                strokeWidth={idx === rings - 1 ? 1.5 : 1}
              />
              <text
                x={CX + 6}
                y={CY - r + 4}
                fill={SVG_COLORS.ash}
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
                fontWeight={600}
              >
                {formatStatValue(tickVal)}
              </text>
            </g>
          );
        })}

        {stats.map((stat, idx) => {
          const baseStart = -Math.PI / 2 + idx * sliceSpan;
          const startAngle = baseStart + gap;
          const endAngle = baseStart + sliceSpan - gap;
          const midAngle = (startAngle + endAngle) / 2;
          const primaryNorm = normalizeValue(
            primaryValues[stat.id] ?? scale.min,
            scale.min,
            scale.max,
          );
          const primaryR = MAX_R * primaryNorm;
          const isTop = topStats.has(stat.id);
          const cos = Math.cos(midAngle);
          const sin = Math.sin(midAngle);
          const lx = CX + cos * (MAX_R + 24);
          const ly = CY + sin * (MAX_R + 24) + (sin > 0.35 ? 10 : sin < -0.35 ? -2 : 4);
          const anchor = cos > 0.2 ? 'start' : cos < -0.2 ? 'end' : 'middle';
          const valueText = formatStatValue(
            clampValue(primaryValues[stat.id] ?? scale.min, scale.min, scale.max),
          );

          return (
            <g key={stat.id}>
              <line
                x1={CX}
                y1={CY}
                x2={CX + Math.cos(baseStart) * MAX_R}
                y2={CY + Math.sin(baseStart) * MAX_R}
                stroke="rgba(201, 201, 206, 0.22)"
                strokeWidth={1}
              />

              <m.path
                initial={false}
                animate={{ d: wedgePath(startAngle, endAngle, primaryR) }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.2, 0.9, 0.2, 1] }}
                fill={isTop ? 'rgba(255, 196, 0, 0.28)' : 'rgba(227, 21, 26, 0.34)'}
                stroke={isTop ? SVG_COLORS.gold : SVG_COLORS.crimson}
                strokeWidth={isTop ? 2.6 : 2}
              />

              {activeSeries.slice(1).map((compSeries, cIdx) => {
                const style = styleForSeries(cIdx + 1, compSeries.kind);
                const cNorm = normalizeValue(
                  compSeries.values[stat.id] ?? scale.min,
                  scale.min,
                  scale.max,
                );
                const cr = MAX_R * cNorm;
                const mx = CX + Math.cos(midAngle) * cr;
                const my = CY + Math.sin(midAngle) * cr;
                return (
                  <g key={`${compSeries.id}-${stat.id}`}>
                    <path
                      d={arcPath(startAngle, endAngle, cr)}
                      fill="none"
                      stroke={style.stroke}
                      strokeWidth={style.strokeWidth}
                      strokeDasharray={style.dashArray}
                    />
                    {style.marker === 'square' ? (
                      <rect
                        x={mx - 4}
                        y={my - 4}
                        width={8}
                        height={8}
                        fill={style.stroke}
                        stroke={SVG_COLORS.ink}
                        strokeWidth={1.2}
                      />
                    ) : (
                      <circle
                        cx={mx}
                        cy={my}
                        r={4}
                        fill={style.stroke}
                        stroke={SVG_COLORS.ink}
                        strokeWidth={1.2}
                      />
                    )}
                  </g>
                );
              })}

              <text
                x={lx}
                y={ly}
                textAnchor={anchor}
                fill={isTop ? SVG_COLORS.gold : SVG_COLORS.bone}
                fontSize={13}
                fontFamily="Chakra Petch, sans-serif"
                fontWeight={isTop ? 700 : 600}
                letterSpacing="0.06em"
              >
                {stat.name.toUpperCase()}
              </text>

              <path
                tabIndex={0}
                role="button"
                aria-label={`${stat.name}: ${valueText}`}
                d={wedgePath(startAngle, endAngle, MAX_R)}
                fill="transparent"
                stroke={activeIndex === idx ? SVG_COLORS.gold : 'none'}
                strokeWidth={activeIndex === idx ? 2 : 0}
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
        caption={`${playerName} polar area chart values`}
        stats={stats}
        series={activeSeries}
        scale={scale}
      />
    </div>
  );
}
