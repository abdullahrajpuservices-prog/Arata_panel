# ARATA PANEL

Web management and analytics panel for **Arata**, a clan in the Roblox game **Ishin**. Built with a manga-ink aesthetic (`#0A0A0D` / `#E3151A` / `#FFC400` / `#F2EFE8`), strict server-verified admin authentication, and zero-Docker deployment for **Netlify** + **Supabase**.

## Modules Implemented

- **Clan Gate & 2-Password Admin Auth (`/`, `/login`, `/change-password`)**: Diagonal manga split Gate with skippable intro, read-only Visitor flow, and server-verified Admin login supporting both a **Global Master Key** (`ARATA_MASTER_KEY` Edge secret) and a **Custom Admin Password** (seeded initially via `ARATA_SEED_ADMIN_PASSWORD`, hashed with PBKDF2-SHA256, and subject to a 3-day cooldown between custom rotations unless reset using the Global Master Key).
- **Command Overview (`/panel`)**: Live KPI counters (active members, hierarchy roles, war record, top period rank), visitor visibility toggles, and module launchers.
- **Stats Lab (`/panel/stats`)**: Five hand-built SVG charts (`RadarChart`, `PolarAreaChart`, `HorizontalBarsChart`, `ColumnBarsChart`, `HexPlayerCard`) with synced sliders/number inputs, `3–8` (configurable up to `10`) `@dnd-kit` reorderable axes, 3 greyscale-distinguishable comparison series, named stat sets (`Ishin Core`), read-only Visitor Sandbox (`SANDBOX — NOTHING IS SAVED`), compressed Zod-validated `?s=...` share URLs, and `16:9` / `1:1` untainted PNG share-card exports.
- **Members & Dossiers (`/panel/members`, `/panel/members/:memberId`)**: Search, role/status/tag filtering, sort modes, grouping by role hierarchy, chunked large-roster rendering, formula-safe CSV export, soft delete with 10-second Undo, private admin-only Discord tag and officer notes (stripped for visitors), and member detail dossiers with stat charts and period trends.
- **Roles & Permissions (`/panel/roles`)**: Discord-style drag-and-drop & keyboard role hierarchy, curated/hex colors, SVG icons, permissions, and safe role deletion with member reassignment.
- **Results & Grading (`/panel/results`)**: Pure weighted normalization engine (`S/A/B/C/D`), batched period result entry across 5 field types (`number`, `rating`, `duration`, `boolean`, `dropdown`), field/weight editor, editable grade bands, and member-vs-clan-average SVG period trends.
- **Wars & Achievements (`/panel/wars`)**: War log cards, per-participant notes, auto-syncing `Wars joined` / `Wars won` period counters, custom SVG achievement emblems, and idempotent rule-based award evaluation with admin revoke/restore.
- **Hall of Fame (`/panel/leaderboard`)**: Top-3 manga podium and ranked standings filtered by period and role.
- **Settings, Audit & Backups (`/panel/settings`)**: All 8 visitor visibility switches, max axis limit (`3–10`), inline custom password rotation, paginated/filterable server `audit_log` viewer, and SHA-256 checksummed JSON export + verified restore with diff preview and automatic pre-restore rollback snapshot download.

## Streamlined Scope Decisions

Per project streamlining for rapid hosted deployment:

- External third-party APIs (Roblox avatar HTTP proxy, Discord webhooks) and standalone quiz/member-code/application intake routes were omitted; member cards use local monogram + Arata mask crests and remain zero-external-request & CSP-safe.

## Commands

```powershell
# Local UI development (IndexedDB adapter, no Supabase/Docker needed)
npm run dev:local

# Full check suite (typecheck, eslint, prettier, WCAG contrast, unit + PGlite RLS tests, build, local-mode guard)
npm run check

# Playwright end-to-end tests
npm run test:e2e

# Edge Function typecheck (Deno)
npx -y deno check --config supabase/functions/login-auth/deno.json supabase/functions/login-auth/index.ts supabase/functions/change-password/index.ts supabase/functions/admin-api/index.ts
```

## Hosting & Setup

See [docs/SETUP.md](docs/SETUP.md) for the complete step-by-step zero-Docker deployment guide (Supabase migrations + Edge Functions + Netlify) and [docs/SECURITY.md](docs/SECURITY.md) for the security architecture.
