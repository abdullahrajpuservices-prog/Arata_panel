# ARATA PANEL — Security Architecture & Audit Summary

## 1. Two-Password Admin Authentication (Zero Client Secrets)

- **Server-Only Verification**: Both the **Global Master Key** (`ARATA_MASTER_KEY`) and the initial **Seed Admin Password** (`ARATA_SEED_ADMIN_PASSWORD`) live exclusively in Supabase Edge Function secrets (`Deno.env.get(...)`). They are never bundled in client code, `public/`, SQL migrations, or build artifacts.
- **Password Storage**: On first seed login, the admin password is hashed with **PBKDF2-SHA256** (`210,000` iterations, random per-credential salt) and saved inside `public.private_settings` (`admin_credential`), which is unreadable to `anon` and `authenticated`.
- **Mandatory First-Login Change & 3-Day Cooldown**: Signing in with `ARATA_SEED_ADMIN_PASSWORD` sets `mustChangePassword: true` in the JWT claims and locks every route/action except `change-password`. Once a custom password is set, subsequent changes using the current password enforce a **3-day** (`259,200` seconds) cooldown (`password_change_cooldown`), while authorizing with `ARATA_MASTER_KEY` allows emergency owner resets and logs `via_master_key = true`.
- **Rate Limiting & Sessions**: `login-auth` and `change-password` record failed attempts hashed by IP in `public.login_attempts` and lock after `5` failures within `15` minutes. Sessions are HS256 JWTs signed via `ARATA_SESSION_SECRET` (`jose`, 8-hour TTL).

## 2. Database Row Level Security & Data Boundary

- **Default Deny RLS**: Every `public` table enables Row Level Security and revokes write privileges (`INSERT`/`UPDATE`/`DELETE`) from `anon` and `authenticated` (`supabase/tests/rls.test.ts` verifies all `23` tables inside PGlite).
- **Private Tables Locked**: `private_settings`, `login_attempts`, `member_private` (Discord tags & notes), `audit_log`, `quizzes`, `quiz_questions`, `quiz_attempts`, and `applications` have zero `anon` policies.
- **Admin vs Visitor Reads**:
  - **Visitors (`!token`)** query only public tables via `anon`, filtered by `public.visitor_can_see(section)` (`settings.visitor_visibility`). Private fields (`discordTag`, `notes`) are never requested or returned.
  - **Admins (`token`)** read and write exclusively through `admin-api` (authenticated with Bearer JWT under `service_role`). Every mutation validates payloads with Zod (`contracts.ts`) and writes an `audit_log` row **before** applying changes.

## 3. Input Validation, CSP, CSV & Backups

- **XSS & Markup Guards**: All text inputs are constrained by strict Zod regexes rejecting `<`, `>`, quotes, backslashes, and dangerous URL protocols (`safeHttpUrlSchema` permits only `http://` and `https://`). URL share state (`?s=...`) is compressed with `lz-string`, bounded at `4096` chars, and strictly Zod-validated and numeric-clamped before state hydration.
- **CSV Formula Neutralization**: `src/lib/export/csv.ts` prefixes leading `=`, `+`, `-`, `@`, `\t`, and `\r` characters with `'` to prevent spreadsheet formula injection.
- **Signed Backup Integrity**: Exported JSON backups (`schemaVersion: 1`) include a canonical-JSON **SHA-256 checksum** verified before restore (`parseAndVerifyBackup`), rejecting tampered or malformed payloads cleanly while automatically downloading a pre-restore rollback snapshot prior to applying changes.
- **Content Security Policy**: Configured in `netlify.toml` (`default-src 'self'`, `script-src 'self'`, `img-src 'self' data: blob:`, `connect-src 'self' https://*.supabase.co`, `frame-ancestors 'none'`, `object-src 'none'`).

## 4. Environment Hygiene Reminder

- Never place an `sb_secret_...` or `service_role` key into any `VITE_*` variable (Vite inlines `VITE_*` env vars into `dist/`). If `.env.local` previously held an `sb_secret_...` key, rotate it in **Supabase Project Settings → API** and configure only your public **anon / publishable** key in `.env.local` and Netlify.
