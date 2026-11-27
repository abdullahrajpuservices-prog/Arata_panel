import {
  clampValue,
  computeCompositeScore,
  findTopStatIds,
  normalizeValue,
  previewGradeLetter,
} from '@/lib/scale/index.ts';
import { ChartDataTable } from './ChartDataTable.tsx';
import { SVG_COLORS, formatStatValue, type StatsChartProps } from './chart-types.ts';

const VIEW_W = 680;
const VIEW_H = 510;

function hexPoints(cx: number, cy: number, rx: number, ry: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 3;
    pts.push(`${(cx + Math.cos(angle) * rx).toFixed(1)},${(cy + Math.sin(angle) * ry).toFixed(1)}`);
  }
  return pts.join(' ');
}

export function HexPlayerCard({
  stats,
  values,
  scale,
  series,
  playerName = 'Player',
  svgRef,
}: StatsChartProps) {
  const activeSeries =
    series.length > 0
      ? series
      : [{ id: 'primary', name: playerName, values, kind: 'primary' as const }];
  const primaryValues = activeSeries[0]?.values ?? values;
  const statIds = stats.map((s) => s.id);
  const topStats = findTopStatIds(primaryValues, statIds, scale.min);
  const composite = computeCompositeScore(primaryValues, statIds, scale.min, scale.max);
  const grade = previewGradeLetter(composite);

  const miniCx = 128;
  const miniCy = 328;
  const miniR = 76;
  const count = Math.max(1, stats.length);
  const miniPoly = stats
    .map((stat, idx) => {
      const angle = -Math.PI / 2 + (idx * Math.PI * 2) / count;
      const norm = normalizeValue(primaryValues[stat.id] ?? scale.min, scale.min, scale.max);
      const r = Math.max(6, miniR * norm);
      return `${(miniCx + Math.cos(angle) * r).toFixed(1)},${(miniCy + Math.sin(angle) * r).toFixed(1)}`;
    })
    .join(' ');

  const rowsPerCol = Math.ceil(stats.length / 2);

  return (
    <div className="relative w-full">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={`Hex player card for ${playerName}, composite ${composite.toFixed(1)}% (${grade})`}
        className="mx-auto h-auto w-full max-w-[680px] select-none"
      >
        <polygon points="26,12 672,12 672,474 646,502 12,502 12,38" fill={SVG_COLORS.crimson} />
        <polygon
          points="20,6 664,6 664,468 638,494 6,494 6,30"
          fill={SVG_COLORS.charcoal}
          stroke={SVG_COLORS.ink}
          strokeWidth={3}
        />

        <polygon points="20,6 664,6 664,126 20,126" fill={SVG_COLORS.ink} />
        <polygon points="20,6 226,6 186,126 20,126" fill={SVG_COLORS.crimsonDeep} />

        <image href="/brand/arata-mask-128.png" x="34" y="20" width="84" height="84" />

        <text
          x="212"
          y="42"
          fill={SVG_COLORS.crimsonText}
          fontSize={13}
          fontFamily="Chakra Petch, sans-serif"
          fontWeight={700}
          letterSpacing="0.18em"
        >
          ARATA // ISHIN DOSSIER
        </text>

        <text
          x="212"
          y="96"
          fill={SVG_COLORS.bone}
          fontSize={44}
          fontFamily="Big Shoulders Display, sans-serif"
          fontWeight={800}
        >
          {playerName.toUpperCase()}
        </text>

        <polygon
          points={hexPoints(586, 66, 56, 48)}
          fill={SVG_COLORS.charcoal}
          stroke={grade === 'S' ? SVG_COLORS.gold : SVG_COLORS.crimson}
          strokeWidth={3}
        />
        <text
          x="586"
          y="50"
          textAnchor="middle"
          fill={SVG_COLORS.ash}
          fontSize={9}
          fontFamily="Chakra Petch, sans-serif"
          fontWeight={700}
          letterSpacing="0.12em"
        >
          PREVIEW
        </text>
        <text
          x="586"
          y="86"
          textAnchor="middle"
          fill={grade === 'S' ? SVG_COLORS.gold : SVG_COLORS.bone}
          fontSize={36}
          fontFamily="Big Shoulders Display, sans-serif"
          fontWeight={800}
        >
          {grade}
        </text>

        <rect
          x="24"
          y="148"
          width="208"
          height="320"
          fill={SVG_COLORS.ink}
          stroke={SVG_COLORS.slate}
          strokeWidth={2}
        />

        <text
          x="128"
          y="180"
          textAnchor="middle"
          fill={SVG_COLORS.ash}
          fontSize={12}
          fontFamily="Chakra Petch, sans-serif"
          fontWeight={700}
          letterSpacing="0.14em"
        >
          COMPOSITE INDEX
        </text>
        <text
          x="128"
          y="214"
          textAnchor="middle"
          fill={SVG_COLORS.gold}
          fontSize={28}
          fontFamily="JetBrains Mono, monospace"
          fontWeight={700}
        >
          {composite.toFixed(1)}%
        </text>

        {[0.33, 0.66, 1].map((factor) => (
          <polygon
            key={factor}
            points={hexPoints(miniCx, miniCy, miniR * factor, miniR * factor)}
            fill="none"
            stroke="rgba(201, 201, 206, 0.25)"
            strokeWidth={1}
          />
        ))}
        <polygon
          points={miniPoly}
          fill="rgba(227, 21, 26, 0.34)"
          stroke={SVG_COLORS.crimson}
          strokeWidth={2.2}
        />

        <text
          x="252"
          y="168"
          fill={SVG_COLORS.gold}
          fontSize={13}
          fontFamily="Chakra Petch, sans-serif"
          fontWeight={700}
          letterSpacing="0.16em"
        >
          AXIS BREAKDOWN ({scale.min} - {scale.max})
        </text>

        {stats.map((stat, idx) => {
          const col = idx < rowsPerCol ? 0 : 1;
          const row = idx < rowsPerCol ? idx : idx - rowsPerCol;
          const cellX = 252 + col * 202;
          const cellY = 186 + row * 56;
          const val = clampValue(primaryValues[stat.id] ?? scale.min, scale.min, scale.max);
          const norm = normalizeValue(val, scale.min, scale.max);
          const isTop = topStats.has(stat.id);

          return (
            <g key={stat.id}>
              <rect
                x={cellX}
                y={cellY}
                width="192"
                height="46"
                fill={SVG_COLORS.slate}
                stroke={isTop ? SVG_COLORS.gold : SVG_COLORS.ink}
                strokeWidth={isTop ? 2 : 1.4}
              />
              <text
                x={cellX + 10}
                y={cellY + 20}
                fill={isTop ? SVG_COLORS.gold : SVG_COLORS.bone}
                fontSize={11}
                fontFamily="Chakra Petch, sans-serif"
                fontWeight={700}
              >
                {stat.name.toUpperCase()}
              </text>
              <text
                x={cellX + 182}
                y={cellY + 20}
                textAnchor="end"
                fill={isTop ? SVG_COLORS.gold : SVG_COLORS.ash}
                fontSize={12}
                fontFamily="JetBrains Mono, monospace"
                fontWeight={700}
              >
                {formatStatValue(val)}
              </text>
              <rect x={cellX + 10} y={cellY + 30} width="172" height="6" fill={SVG_COLORS.ink} />
              <rect
                x={cellX + 10}
                y={cellY + 30}
                width={Math.max(4, 172 * norm)}
                height="6"
                fill={isTop ? SVG_COLORS.gold : SVG_COLORS.crimson}
              />
            </g>
          );
        })}
      </svg>

      <ChartDataTable
        caption={`${playerName} hex player card values`}
        stats={stats}
        series={activeSeries}
        scale={scale}
      />
    </div>
  );
}
