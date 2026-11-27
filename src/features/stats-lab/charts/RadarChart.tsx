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
const CENTER_X = VIEW_W / 2;
const CENTER_Y = VIEW_H / 2 + 8;
const RADIUS = 165;

function polarPoint(angleRad: number, radius: number): { x: number; y: number } {
  return {
    x: CENTER_X + Math.cos(angleRad) * radius,
    y: CENTER_Y + Math.sin(angleRad) * radius,
  };
}

function labelAnchorForAngle(cos: number): 'start' | 'middle' | 'end' {
  if (cos > 0.22) return 'start';
  if (cos < -0.22) return 'end';
  return 'middle';
}

function renderMarker(
  marker: 'diamond' | 'square' | 'circle',
  x: number,
  y: number,
  fill: string,
  stroke: string,
  size: number,
) {
  if (marker === 'diamond') {
    return (
      <polygon
        points={`${x},${y - size} ${x + size},${y} ${x},${y + size} ${x - size},${y}`}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.8}
      />
    );
  }
  if (marker === 'square') {
    const half = size * 0.85;
    return (
      <rect
        x={x - half}
        y={y - half}
        width={half * 2}
        height={half * 2}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.6}
      />
    );
  }
  return <circle cx={x} cy={y} r={size * 0.8} fill={fill} stroke={stroke} strokeWidth={1.6} />;
}

export function RadarChart({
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

  const rings = Math.max(2, Math.min(10, ringCount));
  const count = Math.max(1, stats.length);
  const angles = stats.map((_, idx) => -Math.PI / 2 + (idx * 2 * Math.PI) / count);

  const focusedStat = activeIndex !== null ? stats[activeIndex] : undefined;

  return (
    <div className="relative w-full">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={`Radar chart comparing ${stats.length} stats for ${activeSeries.map((s) => s.name).join(', ')}`}
        className="mx-auto h-auto w-full max-w-[680px] select-none"
      >
        {Array.from({ length: rings }, (_, ringIdx) => {
          const factor = (ringIdx + 1) / rings;
          const r = RADIUS * factor;
          const points = angles
            .map((angle) => {
              const p = polarPoint(angle, r);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          const tickVal = scale.min + (scale.max - scale.min) * factor;
          return (
            <g key={ringIdx}>
              <polygon
                points={points}
                fill={ringIdx % 2 === 0 ? 'rgba(38, 38, 46, 0.35)' : 'none'}
                stroke={ringIdx === rings - 1 ? SVG_COLORS.ash : 'rgba(201, 201, 206, 0.28)'}
                strokeWidth={ringIdx === rings - 1 ? 1.6 : 1}
              />
              <text
                x={CENTER_X + 6}
                y={CENTER_Y - r + 4}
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

        {angles.map((angle, idx) => {
          const outer = polarPoint(angle, RADIUS);
          const stat = stats[idx];
          if (!stat) return null;
          const labelPoint = polarPoint(angle, RADIUS + 24);
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const anchor = labelAnchorForAngle(cos);
          const isTop = topStats.has(stat.id);
          const dy = sin > 0.35 ? 10 : sin < -0.35 ? -2 : 4;

          return (
            <g key={stat.id}>
              <line
                x1={CENTER_X}
                y1={CENTER_Y}
                x2={outer.x}
                y2={outer.y}
                stroke="rgba(201, 201, 206, 0.35)"
                strokeWidth={1.1}
              />
              <text
                x={labelPoint.x}
                y={labelPoint.y + dy}
                textAnchor={anchor}
                fill={isTop ? SVG_COLORS.gold : SVG_COLORS.bone}
                fontSize={13}
                fontFamily="Chakra Petch, sans-serif"
                fontWeight={isTop ? 700 : 600}
                letterSpacing="0.06em"
              >
                {stat.name.toUpperCase()}
              </text>
            </g>
          );
        })}

        {[...activeSeries]
          .map((item, idx) => ({ item, idx }))
          .reverse()
          .map(({ item, idx }) => {
            const style = styleForSeries(idx, item.kind);
            const coords = stats.map((stat, statIdx) => {
              const angle = angles[statIdx] ?? -Math.PI / 2;
              const norm = normalizeValue(item.values[stat.id] ?? scale.min, scale.min, scale.max);
              return polarPoint(angle, Math.max(8, RADIUS * norm));
            });
            const polyPoints = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

            return (
              <g key={item.id}>
                <m.polygon
                  initial={false}
                  animate={{ points: polyPoints }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.22,
                    ease: [0.2, 0.9, 0.2, 1],
                  }}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeWidth={style.strokeWidth}
                  strokeDasharray={style.dashArray}
                  strokeLinejoin="miter"
                />
              </g>
            );
          })}

        {stats.map((stat, statIdx) => {
          const angle = angles[statIdx] ?? -Math.PI / 2;
          const primaryNorm = normalizeValue(
            primaryValues[stat.id] ?? scale.min,
            scale.min,
            scale.max,
          );
          const primaryPt = polarPoint(angle, Math.max(8, RADIUS * primaryNorm));
          const isTop = topStats.has(stat.id);
          const valueText = formatStatValue(
            clampValue(primaryValues[stat.id] ?? scale.min, scale.min, scale.max),
          );

          return (
            <g key={`vertex-${stat.id}`}>
              {activeSeries.map((seriesItem, sIdx) => {
                const style = styleForSeries(sIdx, seriesItem.kind);
                const norm = normalizeValue(
                  seriesItem.values[stat.id] ?? scale.min,
                  scale.min,
                  scale.max,
                );
                const pt = polarPoint(angle, Math.max(8, RADIUS * norm));
                const markerFill = sIdx === 0 && isTop ? SVG_COLORS.gold : style.stroke;
                const markerSize = sIdx === 0 && isTop ? 7 : 5;
                return (
                  <g key={`${seriesItem.id}-${stat.id}`}>
                    {renderMarker(style.marker, pt.x, pt.y, markerFill, SVG_COLORS.ink, markerSize)}
                  </g>
                );
              })}

              <g
                tabIndex={0}
                role="button"
                aria-label={`${stat.name}: ${valueText}`}
                onMouseEnter={() => setActiveIndex(statIdx)}
                onMouseLeave={() => setActiveIndex((prev) => (prev === statIdx ? null : prev))}
                onFocus={() => setActiveIndex(statIdx)}
                onBlur={() => setActiveIndex((prev) => (prev === statIdx ? null : prev))}
                className="cursor-pointer focus:outline-none"
              >
                <circle cx={primaryPt.x} cy={primaryPt.y} r={16} fill="transparent" />
                {activeIndex === statIdx ? (
                  <circle
                    cx={primaryPt.x}
                    cy={primaryPt.y}
                    r={11}
                    fill="none"
                    stroke={SVG_COLORS.gold}
                    strokeWidth={2}
                  />
                ) : null}
              </g>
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
        caption={`${playerName} radar chart values`}
        stats={stats}
        series={activeSeries}
        scale={scale}
      />
    </div>
  );
}
