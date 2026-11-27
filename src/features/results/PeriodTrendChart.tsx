import { SVG_COLORS } from '@/features/stats-lab/charts/chart-types.ts';

export interface PeriodTrendPoint {
  periodKey: string;
  memberScore: number | null;
  clanAverage: number | null;
}

export interface PeriodTrendChartProps {
  points: readonly PeriodTrendPoint[];
  memberLabel: string;
}

const FONT_DISPLAY = '"Big Shoulders Display", sans-serif';
const FONT_UI = '"Chakra Petch", sans-serif';
const FONT_MONO = '"JetBrains Mono", monospace';

export function PeriodTrendChart({ points, memberLabel }: PeriodTrendChartProps) {
  if (points.length === 0) {
    return (
      <p className="m-0 text-sm text-ash">
        Record results across periods to visualize grade progression over time.
      </p>
    );
  }

  const width = 640;
  const height = 260;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 28;
  const padBottom = 46;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const xForIndex = (index: number) =>
    points.length === 1
      ? padLeft + innerW / 2
      : padLeft + (index / Math.max(1, points.length - 1)) * innerW;

  const yForScore = (score: number) =>
    padTop + ((100 - Math.max(0, Math.min(100, score))) / 100) * innerH;

  const memberCoords = points
    .map((pt, idx) =>
      pt.memberScore !== null ? { x: xForIndex(idx), y: yForScore(pt.memberScore), pt } : null,
    )
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const avgCoords = points
    .map((pt, idx) =>
      pt.clanAverage !== null ? { x: xForIndex(idx), y: yForScore(pt.clanAverage), pt } : null,
    )
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const memberLine = memberCoords.map((c) => `${c.x},${c.y}`).join(' ');
  const avgLine = avgCoords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs uppercase">
        <span className="inline-flex items-center gap-2 text-bone">
          <span className="inline-block h-1 w-6 bg-crimson" />
          <span>{memberLabel}</span>
        </span>
        <span className="inline-flex items-center gap-2 text-ash">
          <span className="inline-block h-0.5 w-6 border-b-2 border-dashed border-ash" />
          <span>Clan Average</span>
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Grade trend chart for ${memberLabel}`}
        className="w-full border-2 border-ink bg-ink"
      >
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = yForScore(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke={SVG_COLORS.slate}
                strokeWidth={1}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill={SVG_COLORS.ash}
                fontSize={10}
                fontFamily={FONT_MONO}
              >
                {tick}
              </text>
            </g>
          );
        })}

        {avgCoords.length > 1 ? (
          <polyline
            fill="none"
            stroke={SVG_COLORS.ash}
            strokeWidth={2}
            strokeDasharray="6 4"
            points={avgLine}
          />
        ) : null}

        {avgCoords.map((coord) => (
          <circle
            key={`avg-${coord.pt.periodKey}`}
            cx={coord.x}
            cy={coord.y}
            r={4}
            fill={SVG_COLORS.ink}
            stroke={SVG_COLORS.ash}
            strokeWidth={2}
          />
        ))}

        {memberCoords.length > 1 ? (
          <polyline fill="none" stroke={SVG_COLORS.crimson} strokeWidth={3} points={memberLine} />
        ) : null}

        {memberCoords.map((coord) => (
          <g key={`mem-${coord.pt.periodKey}`}>
            <polygon
              points={`${coord.x},${coord.y - 6} ${coord.x + 6},${coord.y} ${coord.x},${coord.y + 6} ${coord.x - 6},${coord.y}`}
              fill={SVG_COLORS.gold}
              stroke={SVG_COLORS.ink}
              strokeWidth={1.5}
            />
            <text
              x={coord.x}
              y={coord.y - 10}
              textAnchor="middle"
              fill={SVG_COLORS.gold}
              fontSize={10}
              fontFamily={FONT_MONO}
            >
              {coord.pt.memberScore}%
            </text>
          </g>
        ))}

        {points.map((pt, idx) => (
          <text
            key={`label-${pt.periodKey}`}
            x={xForIndex(idx)}
            y={height - 16}
            textAnchor="middle"
            fill={SVG_COLORS.bone}
            fontSize={11}
            fontFamily={FONT_UI}
          >
            {pt.periodKey}
          </text>
        ))}

        <text
          x={padLeft}
          y={16}
          fill={SVG_COLORS.crimsonText}
          fontSize={13}
          fontFamily={FONT_DISPLAY}
        >
          PERIOD GRADE PROGRESSION (0 - 100%)
        </text>
      </svg>

      <table className="visually-hidden">
        <caption>{memberLabel} grade trend data</caption>
        <thead>
          <tr>
            <th>Period</th>
            <th>Member Score</th>
            <th>Clan Average</th>
          </tr>
        </thead>
        <tbody>
          {points.map((pt) => (
            <tr key={pt.periodKey}>
              <td>{pt.periodKey}</td>
              <td>{pt.memberScore ?? 'N/A'}</td>
              <td>{pt.clanAverage ?? 'N/A'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
