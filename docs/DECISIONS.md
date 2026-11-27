# ARATA PANEL — Architecture & Design Decisions

## Phase 0

- **PGlite for SQL / RLS testing**: Docker and the Supabase CLI are not installed in this environment, so `supabase/tests/rls.test.ts` runs both real migration SQL files directly inside `@electric-sql/pglite` (in-process Postgres WASM) after creating Supabase's `anon`, `authenticated`, and `service_role` roles.
- **Deno Edge Function typecheck**: Verified with `npx -y deno check` (`deno 2.9.6`, `typescript 6.0.3`) against `login-auth/index.ts`, `change-password/index.ts`, and `admin-api/index.ts` (exited `0`). Also typechecked in Node via `tsc -b` with `supabase/functions/deno-ambient.d.ts`.
- **Logo transparency vs manga plate**: Flood-fill from outer edges with near-white tolerance plus light-fringe erosion and speckle removal produced clean transparency on `#0A0A0D`, `#808080`, and `#E3151A` without halos. The interior mask face remains opaque white; the symmetric gutters between horns and cheeks stay transparent. Retained transparent PNGs rather than falling back to a bone-white paper plate.
- **SVG trace kept as optional master**: `imagetracerjs` produced a clean 94 KB `public/brand/arata-mask.svg` (< 120 KB threshold). App surfaces and PNG share-card exports use the transparent PNG variants (`arata-mask-*.png`) to avoid SVG canvas-taint edge cases.
- **`kanji.ts` extraction**: Extracted `道化` paths using `opentype.js` from `@fontsource/noto-sans-jp` WOFF slice 114 (weight 900) rather than shipping a full Japanese webfont (`1,962` bytes total).
- **WebCrypto `CryptoKey` for `jose`**: `jose`'s webapi build rejects cross-realm `Uint8Array` instances inside jsdom tests; importing the 32+ byte HMAC key via `crypto.subtle.importKey` before calling `SignJWT` / `jwtVerify` works identically across Deno, browsers, and jsdom.
- **Router module separation**: Kept React Router `createBrowserRouter` route objects and lazy loaders in pure TypeScript (`src/app/router.ts`) with `ErrorBoundary` and `HydrateFallback` components separated so `react-refresh/only-export-components` stays strictly enforced without exceptions.
- **`crimson-offset` wrapper rule**: CSS `clip-path` clips `filter: drop-shadow` on the same node, so clipped panels place `.crimson-offset` on an unclipped outer wrapper around `.clip-corners`.
- **Master key vs seed login behavior**: Signing in with the initial seed password forces `mustChangePassword = true` and blocks every other route/action until changed. Signing in with the master key sets `viaMasterKey = true` and displays a persistent in-panel banner directing the admin to set a custom password, even if the seed password has not yet been rotated.
- **No-secret local dev adapter**: `VITE_DATA_MODE=local` stores hashed credentials, failures, settings, and audit logs in IndexedDB (`idb`) and reads dev credentials exclusively from runtime env vars (`VITE_LOCAL_DEV_PASSWORD`, `VITE_LOCAL_DEV_MASTER_KEY`). Production builds fail immediately (`scripts/build-guard.ts`) if `VITE_DATA_MODE=local` or `--mode local` is set.
- **Game defaults**: Ishin game mechanics are unknown; starter stats, roles, and result fields are generic defaults stored in Postgres seeds and editable by admins in later phases.

## Phase 1

- **3-day custom password change cooldown**: Added `lastChangedAtMs` to `CredentialRecord` and enforced `PASSWORD_CHANGE_COOLDOWN_SECONDS` (259,200 s / 3 days) inside `auth-service.ts`. Initial forced change from seed (`mustChangePassword: true`) and emergency resets using `ARATA_MASTER_KEY` bypass the cooldown.
- **Explicit SVG styles for canvas export**: Charts use explicit hex colors (`SVG_COLORS`) and inline SVG `fontFamily` attributes (rather than relying on CSS variables) and `share-card.ts` inlines same-origin `/brand/...` `<image>` nodes as data URLs so exported `16:9` and `1:1` PNG share cards never taint or drop labels/crest artwork.
- **Zero-Docker workflow**: Both Phase 0 and Phase 1 run completely without Docker via Vite, Node, `@electric-sql/pglite`, Playwright, Netlify, and hosted Supabase (SQL migrations can be pushed via CLI or pasted directly into Supabase SQL Editor).
- **Route & chart code splitting**: `/panel/stats` (`StatsLabPage`, `@dnd-kit`, `lz-string`, SVG charts, PNG export) is lazy-loaded so the first-load JS bundle remains under the 200 KB gzipped budget.

## Phases 2–6 (Final Delivery)

- **Streamlined third-party/backend scope (per user request)**: Omitted external Roblox HTTP avatar fetching, Discord webhook delivery, separate quiz Edge Function (`quiz-submit`), member-code tier, and anonymous recruitment application intake. Unused database tables remain protected by default-deny RLS. Member cards use local deterministic monogram badges overlaid on the Arata mask crest (`MemberCrest`) with zero external network requests.
- **Admin read actions through `admin-api`**: Because Postgres RLS properly hides private data (`member_private`, `audit_log`) and visitor-toggled sections from `anon`, authenticated admin sessions fetch panel snapshots (`admin.readPanelData`) and audit logs (`audit.list`) via `admin-api` using read-only action branches that verify JWT claims without polluting `audit_log`.
- **Canonical SHA-256 backups with rollback guard**: Backups sort object keys canonically before hashing (`crypto.subtle.digest('SHA-256')`) and automatically download the live state before invoking `backup.restore`.
- **Contrast-safe custom role foregrounds**: Updated default `Recruit` swatch from Slate `#26262E` to Ash-Grey `#9A9AA4` and added `readableRoleColor()` so any low-luminance custom role hex falls back to `#C9C9CE` on dark panel backgrounds.
