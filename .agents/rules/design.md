# Design rules (authoritative over any installed UI/UX skill output)

## Palette

| Token        | Hex       | Use                                   |
| ------------ | --------- | ------------------------------------- |
| ink          | `#0A0A0D` | page background                       |
| charcoal     | `#1C1C22` | panels                                |
| slate        | `#26262E` | raised surfaces, inputs               |
| ash          | `#C9C9CE` | secondary text, borders               |
| crimson      | `#E3151A` | accent, large text, fills, borders    |
| crimson-text | `#FF4A4D` | small crimson text                    |
| crimson-deep | `#9E0F13` | pressed states, shadows               |
| bone         | `#F2EFE8` | primary text                          |
| gold         | `#FFC400` | ranks, S-grade, focus ring, sparingly |

Every text/background pair must pass 4.5:1 (3:1 for large text and graphics). Run the contrast script.

## Typography

Big Shoulders Display for headings (uppercase, tight tracking). Chakra Petch for UI. JetBrains Mono with tabular figures for numbers. Never Inter, Roboto, Arial or system stacks as the primary face. Self-host through Fontsource. Kanji 道化 watermark only as inline SVG paths.

## Visual language

Manga-panel layouts with diagonal dividers and clipped corners. Harlequin pattern at 3–5% opacity. Halftone dots on shadows and hover. Hard edges, 2px ink border, crimson offset shadow on emphasis. CSS-only speed lines on primary-button hover. One icon set: `lucide-react`. No emoji. No sound.

## Motion

Use `motion`. Gate intro under 2.5 s and skippable. 150–300 ms interactions. Every animation has a reduced-motion alternative.

## Banned

Purple, blue or teal gradients. Glassmorphism and blur cards. Emoji icons. Uniform rounded cards. Centered hero sections. Default chart styling. Lorem ipsum. Stock gradient buttons. Admin-template layouts.

## Layout

Desktop left rail with vertical labels. Mobile bottom tab bar. Responsive from 360 to 2560 px.

## UI/UX skill

The `ui-ux-pro-max` skill is an input only. Its palette, fonts and styles never override this file. Record its influence in `docs/DESIGN.md`.
