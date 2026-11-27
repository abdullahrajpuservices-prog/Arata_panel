# Security rules

- Never place passwords, `ARATA_MASTER_KEY`, service-role keys or webhook URLs in client code, the repo, or any file the browser can fetch.
- Initial secrets come only from environment variables: `ARATA_SEED_ADMIN_PASSWORD`, `ARATA_MASTER_KEY`, `ARATA_SESSION_SECRET` (32+ random bytes).
- Commit only `.env.example`. `.gitignore` excludes every `.env*` except `.env.example`.
- Password hashing: PBKDF2-SHA256 through WebCrypto, per-record random salt, at least 210,000 iterations, constant-time compare.
- Login rate limit: 5 failures per 15 minutes per hashed client IP, then a 15-minute lock. One generic error for every failure. Failures recorded in `login_attempts`.
- Master key login is audited with `via_master_key = true` and shows a persistent banner asking for a new password.
- Seed-password login sets `mustChangePassword = true` and blocks everything except the password change. New passwords need 10 or more characters. A change requires the current password or the master key.
- Session token: HS256 via `jose`, claims `sub`, `tier`, `perms[]`, `mustChangePassword`, `exp` 8 hours. Held in memory with `sessionStorage` fallback, never `localStorage`.
- All writes go through `admin-api`: verify token, verify permission, validate with Zod, write audit entry, then write with the service role.
- RLS enabled on every table. `anon` may read only visitor-safe data. `member_private`, `private_settings`, `audit_log`, `login_attempts`, quiz answer keys and applications are unreadable by `anon`.
- Strict CSP and security headers. No `dangerouslySetInnerHTML`. Length-limit and escape all user strings.
- Discord webhook stays server-side; clients receive `configured: true` only. Host must be `discord.com` or `discordapp.com`, path must start with `/api/webhooks/`.
- Roblox avatar proxy: hard-coded hosts, usernames match `^[A-Za-z0-9_]{3,20}$`, never fetch a client-supplied URL.
- Never run anything that uploads project files or secrets to an external service.
