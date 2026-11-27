import { SVG_COLORS } from './chart-types.ts';

export function SeriesFillPatterns() {
  return (
    <defs>
      <pattern id="arata-pat-crimson" width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" fill={SVG_COLORS.crimson} />
      </pattern>
      <pattern
        id="arata-pat-bone-stripe"
        width="8"
        height="8"
        patternTransform="rotate(45 0 0)"
        patternUnits="userSpaceOnUse"
      >
        <rect width="8" height="8" fill={SVG_COLORS.slate} />
        <line x1="0" y1="0" x2="0" y2="8" stroke={SVG_COLORS.bone} strokeWidth="4" />
      </pattern>
      <pattern id="arata-pat-ash-dots" width="7" height="7" patternUnits="userSpaceOnUse">
        <rect width="7" height="7" fill={SVG_COLORS.ink} />
        <circle cx="3.5" cy="3.5" r="1.8" fill={SVG_COLORS.ash} />
      </pattern>
    </defs>
  );
}
