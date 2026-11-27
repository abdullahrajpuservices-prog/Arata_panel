# Code standards

- TypeScript `strict`, no `any`, ES modules, named exports, function components only.
- Self-documenting code: precise names, small pure functions, feature-folder layout.
- Comments are forbidden except to explain genuinely complex logic or a critical architectural decision. No line-by-line comments, no commented-out code, no section banners.
- Zod schemas are the single source of truth. Infer types from them. Share schemas between client and Edge Functions.
- Current React and current stable libraries. No deprecated APIs. Verify packages with `npm view` before installing.
- Batch network traffic: debounce slider persistence (about 400 ms), one batched upsert per edit session. Use TanStack Query caching and dedupe.
- Budgets: first-load JS at most 200 KB gzipped (gate and shell), every route lazy-loaded, charts code-split, lists over 100 rows virtualized, LCP under 2.5 s on a mid-range phone, no font-induced layout shift (self-host, `font-display: swap`, preload only the display font).
- Accessibility: WCAG 2.2 AA, keyboard use, gold focus ring, `prefers-reduced-motion`, 44×44 px targets, skip link, hidden data table for every chart.
- Tooling: Vitest, Playwright, ESLint, Prettier. `npm run check` runs typecheck, lint, tests, build.
- Data access goes through `DataPort` and `AuthPort` in `src/data/ports`. `LocalDevAdapter` only with `VITE_DATA_MODE=local`; the production build must fail if local mode is enabled.
