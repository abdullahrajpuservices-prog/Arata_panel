# ARATA PANEL — Brand Assets

## Source Asset

- Original logo: `assets/ARATA_2.0.png` (1000×1000 PNG, never modified).
- Recorded SHA-256: `EFFA08FE0302ACC1B06FB5D35178B131CAC40D42FFB43E3AC7D13ABF4BFE48BA`.
- Working copy: `public/brand/arata-original.png`.

## Transparency Extraction (`scripts/brand/build-mask.mjs`)

- Flood-fill from all 4 image edges treating alpha `<= 8` or `min(R,G,B) >= 240` as exterior white.
- Edge halo cleanup: erode semi-transparent light fringe (`alpha in 1..254`, `min(R,G,B) >= 200`) adjacent to exterior, strip tiny speckles (`< 40` pixels), and keep enclosed interior mask regions opaque white (`#FFFFFF`).
- Gutters between the crimson/charcoal horns and grey cheeks connect to the exterior and clear cleanly, reading intentionally as negative space on `#0A0A0D` and `#E3151A`.
- Verified visually against `#0A0A0D`, `#808080`, and `#E3151A` (including 3× zoomed edge crops) with no white fringe halo. Transparency kept directly rather than falling back to a bone paper plate.

## SVG Trace Decision (`scripts/brand/build-svg.mjs`)

- Tested `imagetracerjs` (`imagedataToSVG`) with a 7-entry posterised logo palette (`ltres: 0.75`, `qtres: 0.75`, `pathomit: 12`, `roundcoords: 1`).
- Produced `public/brand/arata-mask.svg` at 94,173 bytes (< 120 KB threshold), visually verified crisp on `#0A0A0D`.
- App surfaces and PNG share-cards use the transparent PNG variants (`arata-mask-*.png`) to avoid any SVG canvas taint edge cases; `arata-mask.svg` is retained as a clean vector master.

## Derived Files in `public/brand/`

| File                    | Dimensions | Purpose                                 |
| ----------------------- | ---------- | --------------------------------------- |
| `arata-original.png`    | 1000×1000  | Untouched copy of source                |
| `arata-mask.png`        | 1000×1000  | Full transparent mask                   |
| `arata-mask-512.png`    | 512×512    | Gate / share card size                  |
| `arata-mask-256.png`    | 256×256    | Header / medium emblem                  |
| `arata-mask-128.png`    | 128×128    | Compact rail / empty state              |
| `arata-mask-left.png`   | 1000×1000  | Left split (`x < 500`) for gate intro   |
| `arata-mask-right.png`  | 1000×1000  | Right split (`x >= 500`) for gate intro |
| `favicon-16.png`        | 16×16      | Tight-cropped transparent favicon       |
| `favicon-32.png`        | 32×32      | Tight-cropped transparent favicon       |
| `favicon.ico`           | 16/32/48   | Multi-size PNG-in-ICO container         |
| `apple-touch-icon.png`  | 180×180    | Opaque `#0A0A0D` iOS touch icon         |
| `icon-192.png`          | 192×192    | PWA icon on `#0A0A0D`                   |
| `icon-512.png`          | 512×512    | PWA icon on `#0A0A0D`                   |
| `icon-maskable-512.png` | 512×512    | Mask constrained inside 80% safe circle |
| `og-image.png`          | 1200×630   | Social preview card                     |
| `site.webmanifest`      | —          | Web app manifest                        |

## Kanji Watermark (`src/design/kanji.ts`)

- Generated via `scripts/brand/build-kanji.mjs` from `@fontsource/noto-sans-jp` (`noto-sans-jp-114-900-normal.woff`, SIL Open Font License) using `opentype.js`.
- Exports `KANJI_DOUKE` (`viewBox` and 2 inline SVG path strings for `道化`, ~2 KB total, well below the 30 KB limit).

## Regeneration & Verification

```bash
node scripts/brand/build-mask.mjs
node scripts/brand/build-icons.mjs
node scripts/brand/build-svg.mjs
node scripts/brand/build-kanji.mjs
node scripts/brand/build-og.mjs
node scripts/brand/verify-brand.mjs
```

## Font Licenses

- **Big Shoulders Display**, **Chakra Petch**, **JetBrains Mono**, and **Noto Sans JP** (all via `@fontsource/*`): SIL Open Font License 1.1 (OFL).
