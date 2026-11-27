# ARATA PANEL — Setup & Deployment Guide

Follow these steps in order to deploy the backend and frontend. Never commit `.env.local` or share live secrets in chat or client bundles.

## 1. Prerequisites

- Node.js `>= 22.22.0` and npm
- Git
- A free [Supabase](https://supabase.com) account and project
- A hosting account on [Netlify](https://www.netlify.com) (configured by `netlify.toml`)
- Supabase CLI (not pre-installed in this workspace). Install it per the official Supabase CLI docs, or invoke via `npx supabase@latest ...`.

## 2. Create the Supabase Project

1. Sign in to the Supabase Dashboard and create a new project (choose a region close to your clan members and record the database password).
2. Open **Project Settings → API** and copy:
   - **Project URL** (`https://<project-ref>.supabase.co`)
   - **anon public** key (or `sb_publishable_...` publishable key)
   > **Security warning:** Never put a `service_role` or `sb_secret_...` key into `VITE_SUPABASE_ANON_KEY`! That key bypasses Row Level Security and would expose private tables in browser bundles. If an `sb_secret_` key was placed in `.env.local`, rotate/revoke it in Supabase and switch `VITE_SUPABASE_ANON_KEY` to the public `anon` / publishable key.
3. **Expected result:** You have the project reference ID, URL, and public `anon` key ready.

## 3. Configure Local Client Environment (`.env.local`)

1. Copy `.env.example` to `.env.local` in the repo root:
   ```powershell
   Copy-Item .env.example .env.local
   ```
2. Fill in only the browser-safe values in `.env.local`:
   ```env
   VITE_DATA_MODE=supabase
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```
3. **Expected result:** `.env.local` is ignored by Git (`git status` does not list it). Never put `ARATA_*` secrets or `SUPABASE_SERVICE_ROLE_KEY` into `VITE_*` variables.

## 4. Push Database Migrations (No Docker Required)

You do **not** need Docker to deploy or run the database:

- **Option A — Supabase CLI:**
  ```powershell
  npx supabase login
  npx supabase link --project-ref <your-project-ref>
  npx supabase db push
  ```
- **Option B — Supabase Dashboard SQL Editor (zero CLI needed):**
  1. Open **SQL Editor** in the Supabase Dashboard.
  2. Paste and run `supabase/migrations/20261126000001_foundation_schema.sql`.
  3. Paste and run `supabase/migrations/20261126000002_default_content.sql`.

**Expected result:** All 23 `public` tables exist with Row Level Security enabled, `public.visitor_can_see(text)` created, and default `Ishin Core` stats, starter roles, starter result fields, starter achievements, and grade bands seeded.

## 5. Generate and Set Edge Function Secrets

> **Security warning:** Choose your own `ARATA_SEED_ADMIN_PASSWORD`, and **generate a brand-new `ARATA_MASTER_KEY`** (never reuse any key that was ever pasted into chat).

1. Generate two 32+ byte random secrets:
   - **Windows PowerShell:**
     ```powershell
     Add-Type -AssemblyName System.Security
     [Convert]::ToBase64String((New-Object byte[] 32 | ForEach-Object { $rng=[System.Security.Cryptography.RandomNumberGenerator]::Create(); $b=New-Object byte[] 32; $rng.GetBytes($b); $b } | Select-Object -Last 32))
     ```
     Or simpler with Node:
     ```powershell
     node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
     ```
   - **macOS / Linux:**
     ```bash
     openssl rand -base64 32
     ```
2. Set the four secrets on Supabase (`ARATA_ALLOWED_ORIGINS` must list your production site URL and `http://localhost:5173` comma-separated):
   ```powershell
   npx supabase secrets set `
     ARATA_SEED_ADMIN_PASSWORD="choose-a-strong-initial-password" `
     ARATA_MASTER_KEY="<newly-generated-32-byte-master-key>" `
     ARATA_SESSION_SECRET="<newly-generated-32-byte-session-secret>" `
     ARATA_ALLOWED_ORIGINS="https://your-site.netlify.app,http://localhost:5173"
   ```
3. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically by Supabase inside Edge Functions.
4. **Expected result:** `npx supabase secrets list` shows `ARATA_SEED_ADMIN_PASSWORD`, `ARATA_MASTER_KEY`, `ARATA_SESSION_SECRET`, and `ARATA_ALLOWED_ORIGINS`.

## 6. Deploy the Edge Functions

`supabase/config.toml` sets `verify_jwt = false` for `login-auth`, `change-password`, and `admin-api` because they verify Arata Panel's custom HS256 session tokens (`jose`) rather than Supabase Auth user JWTs. Deploy each function with `--no-verify-jwt`:

```powershell
npx supabase functions deploy login-auth --no-verify-jwt
npx supabase functions deploy change-password --no-verify-jwt
npx supabase functions deploy admin-api --no-verify-jwt
```

**Expected result:** All three functions deploy with status `ACTIVE` in the Supabase Dashboard.

## 7. Frontend and Hosting (Netlify)

`netlify.toml` is configured in the repository root with the build command (`npm run build`), publish directory (`dist`), SPA fallback (`/* -> /index.html`), and strict Content-Security-Policy & security headers.

1. Connect your Git repository in Netlify (or deploy via `netlify deploy`).
2. In **Netlify Site Settings → Environment Variables**, add ONLY:
   - `VITE_DATA_MODE` = `supabase`
   - `VITE_SUPABASE_URL` = `https://your-project-ref.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = `your-supabase-anon-key`
3. Trigger a production deploy.
4. **Expected result:** Visiting the deployed URL opens the Gate screen with `Made By @its_blaze7` visible bottom-right. Clicking **Enter Visitor Panel** loads public settings without signing in.

## 8. First Admin Login & Password Change

1. Open `/login` from the Gate (`OWNER / ADMIN`).
2. Enter your display name (recorded in `audit_log`) and `ARATA_SEED_ADMIN_PASSWORD`.
3. **Expected result:** You are immediately redirected to `/change-password`. Every other admin action and `/panel` route is blocked until you choose a custom password of at least 10 characters (different from the seed password and master key).
4. Once updated, future logins use your custom password and land directly on `/panel`.
5. **3-Day Password Cooldown:** After setting a custom password, subsequent custom password changes are rate-locked for **3 days** (`72` hours). Signing in with `ARATA_MASTER_KEY` bypasses the cooldown for emergency resets.

## 9. Rotating the Master Key

`ARATA_MASTER_KEY` lives exclusively in Supabase secrets and is never persisted in the database or UI:

```powershell
npx supabase secrets set ARATA_MASTER_KEY="<new-master-key>"
```

No migration or frontend rebuild is required. Signing in with the master key always writes `via_master_key = true` to `audit_log` and displays a persistent banner inside the panel reminding the admin to set a custom password.

## 10. Running Local Dev Mode (No Supabase Required)

For offline UI development using IndexedDB (`LocalDevAdapter`):

1. Put temporary throwaway credentials in `.env.local` (never commit):
   ```env
   VITE_LOCAL_DEV_PASSWORD=dev-seed-password
   VITE_LOCAL_DEV_MASTER_KEY=dev-master-key
   ```
2. Start the local server:
   ```powershell
   npm run dev:local
   ```
3. **Expected result:** A permanent gold **`LOCAL DEV MODE — NOT SECURE`** banner appears at the top of the page. Running `npm run build` with `VITE_DATA_MODE=local` fails intentionally so local mode can never ship to production.
