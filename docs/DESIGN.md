# ARATA PANEL — Design System & Skill Notes

## Authoritative System (`ARATA_MASTER_PROMPT.md` Section 3)

Section 3 overrides any third-party or generated recommendation whenever there is a conflict.

### Color Palette (`src/design/tokens.css`)

| Token            | Hex       | Role                                                                  |
| ---------------- | --------- | --------------------------------------------------------------------- |
| `--ink`          | `#0A0A0D` | Page background, 2px panel ink borders                                |
| `--charcoal`     | `#1C1C22` | Panel surfaces                                                        |
| `--slate`        | `#26262E` | Raised surfaces, form inputs                                          |
| `--ash`          | `#C9C9CE` | Secondary copy, structural dividers, watermark (`~70%` opacity)       |
| `--crimson`      | `#E3151A` | Primary accent, gate split, large display elements, offset shadows    |
| `--crimson-text` | `#FF4A4D` | Small crimson text (passes WCAG 4.5:1 on ink, charcoal, and slate)    |
| `--crimson-deep` | `#9E0F13` | Pressed states, crimson primary buttons with `--bone` text (`7.22:1`) |
| `--bone`         | `#F2EFE8` | Primary text                                                          |
| `--gold`         | `#FFC400` | Ranks, S-grade, achievements, visible focus ring (`3px solid`)        |

All 19 active foreground/background pairs are verified automatically by `npm run check:contrast` (`scripts/check-contrast.mjs`).

### Typography

- **Display / Headings**: `Big Shoulders Display` (`@fontsource/big-shoulders-display`, weight 800, uppercase, tight tracking), fallback `Anton`.
- **UI / Body**: `Chakra Petch` (`@fontsource/chakra-petch`, weights 400/600/700).
- **Numbers / Tabular Metrics**: `JetBrains Mono` (`@fontsource/jetbrains-mono`, weight 600, `tabular-nums`).
- **Kanji Watermark (`道化`)**: Vector SVG paths extracted into `src/design/kanji.ts` (`1,962` bytes) from `@fontsource/noto-sans-jp` (OFL).

### Manga-Ink Visual Rules

- Clipped panel corners via `clip-path` (`.clip-corners`), hard `2px` ink frames, crimson offset drop-shadows (`.crimson-offset` applied to outer wrapper so `clip-path` never clips the shadow), harlequin `4%` fixed grid, halftone dot screens on dark/crimson shadows, CSS ink slashes, and CSS-only `.speed-lines` on hover.
- Single icon set: `lucide-react`. Zero emoji, zero sound, zero purple/blue/teal gradients, zero glassmorphism/blur, zero uniform rounded cards.

---

## How `ui-ux-pro-max` Influenced Decisions

Installed via `uipro init --ai antigravity` into `.agents/skills/ui-ux-pro-max/`. Searches executed in Phase 0:

1. **`--design-system` ("esports clan dashboard dark manga anime")**
   - _Adopted_: Explicit dark foreground hierarchy, visible ring discipline, and dense dashboard spacing cues.
   - _Rejected / Overridden_: The skill suggested a purple/rose palette (`#7C3AED` / `#F43F5E`), `3D & Hyperrealism` WebGL/3D effects, and `Russo One` display font. Section 3 explicitly bans purple/blue gradients and locks the ink/crimson/gold manga palette and `Big Shoulders Display`.
2. **`--domain typography` ("esports clan dashboard dark manga anime")**
   - _Adopted_: Confirmed `Chakra Petch` as a strong gaming/esports body face alongside `JetBrains Mono` for HUD/tabular numbers.
   - _Rejected / Overridden_: `Inter` (`Modern Dark Cinema`), `Orbitron`, `Russo One`, and loading full `Noto Sans JP` CSS (replaced with the sub-2 KB extracted inline SVG path constant in `src/design/kanji.ts`).
3. **`--domain chart` ("radar comparison stats esports")**
   - _Adopted for Phase 1_: Cap radar overlays at 2–3 datasets and 5–8 readable axes (configurable up to 10 by admin), distinguish series using line styles + point shapes + direct labels rather than color alone, and pair every chart with an accessible keyboard summary / raw data table fallback.
   - _Rejected_: Chart.js / Recharts defaults — Phase 1 builds custom SVG charts styled to Section 3.
4. **`--domain ux` ("keyboard focus modal", "touch target size", "reduced motion animation")**
   - _Adopted_: Visible `--gold` focus rings unobscured by fixed overlays (`scroll-padding-bottom` accounts for `--bottom-nav-height`), `>= 44×44 px` minimum interactive targets with `>= 8px` gaps, `prefers-reduced-motion` bypass on the Gate intro (`useReducedMotion()`) and CSS transitions, and shared motion duration tokens (`150–300ms`).
