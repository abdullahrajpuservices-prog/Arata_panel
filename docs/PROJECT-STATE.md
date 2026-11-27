# ARATA PANEL — Project State

**Current Status:** Complete & Hosting-Ready (Phases 0–4 + streamlined Phase 5/6 QA)
**Last Updated:** 2026-11-27

## Completed Scope

- **Foundation & Auth**: Tooling, rules, design tokens (`19/19` WCAG contrast checks), processed logo variants (`public/brand/*`), `DeveloperWatermark`, Gate screen, 2-password server-side admin login (`ARATA_MASTER_KEY` + customizable password with 3-day cooldown), `23`-table RLS migrations + PGlite verification, Edge Functions (`login-auth`, `change-password`, `admin-api`), and local-mode production build guard.
- **Stats Lab (`/panel/stats`)**: Five hand-built SVG charts (`RadarChart`, `PolarAreaChart`, `HorizontalBarsChart`, `ColumnBarsChart`, `HexPlayerCard`), `3–8` (up to `10`) `@dnd-kit` axes, synced sliders & numbers, 3-series comparison, named stat sets, visitor sandbox, compressed Zod-validated share URLs, and `16:9` / `1:1` PNG exports.
- **Members & Roles (`/panel/members`, `/panel/members/:memberId`, `/panel/roles`)**: Member CRUD, search/filter/sort, role grouping, large-list progressive rendering, bulk status/role updates, formula-safe CSV export, soft delete with 10 s undo, admin-only private notes/Discord tags, member stat charts/trends dossiers, Discord-style `@dnd-kit` & keyboard role hierarchy, color/icon pickers, permissions, and safe deletion reassignment.
- **Results, Grading & Audit (`/panel/results`, `/panel/settings`)**: Weighted grading engine (`S/A/B/C/D`), period result entry across 5 field types, fields/weights editor, live-preview editable grade bands, multi-period SVG trend chart vs Clan Average, and paginated admin audit log viewer.
- **Wars, Achievements, Leaderboard & Backups (`/panel/wars`, `/panel/leaderboard`, `/panel/settings`)**: War logging with participant notes and period counter sync, rule-based achievements with SVG emblems & auto-award evaluation, manga Top-3 podium Hall of Fame, and SHA-256 checksummed JSON export/restore with diff preview and automatic pre-restore rollback snapshot.

## Intentionally Skipped External Integrations

- External Roblox avatar proxy (`roblox-avatar`), Discord outgoing webhooks, standalone quiz `quiz-submit` Edge Function, member-code logins, and anonymous application intake (replaced by local `MemberCrest` badges; unused tables stay locked down by default-deny RLS).
