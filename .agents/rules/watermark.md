# Developer watermark

- Exact text: `Made By @its_blaze7`.
- Fixed in the bottom-right of every screen: gate, login, all panel routes, error pages, print view.
- One `DeveloperWatermark` component, mounted once at the app root.
- CSS: `position: fixed; right: max(12px, env(safe-area-inset-right)); bottom: max(8px, env(safe-area-inset-bottom)); pointer-events: none;`
- 11–12 px, Chakra Petch, letter-spaced, ash at about 70% opacity.
- On mobile, lift above the bottom navigation with the CSS variable `--bottom-nav-height`.
- Must appear in the bottom-right of every PNG share-card export.
- An e2e test asserts the text exists and is visible on every route at 360 px and 1280 px.
