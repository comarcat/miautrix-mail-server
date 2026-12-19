# v2.7 shell rebuild — R0b report

Branch: `comarcat/v27r-r0b` (base `5ff0474`). No push performed.

## Structural checklist

- [x] Desktop top bar: Miautrix logo, 4 short navigation tabs, permanent centered search pill, PWA chip, account avatar menu.
- [x] Sidebar: `Nuevo mensaje`, localized system folders, unread counts, active folder state.
- [x] Mobile top bar: folder drawer button, logo, localized folder title and unread badge, avatar menu.
- [x] Mobile bottom navigation: 4 items with active state.
- [x] Mobile compose FAB.
- [x] Authenticated install prompt is nested in the PWA chip menu; there is no install banner above the inbox.
- [x] Dark mode follows the document `.dark` class and Tailwind `dark:` variant.
- [x] `AppShell.tsx` and `shell.css` deleted; replacement lives in `app/Shell.tsx`.
- [x] `webmail.css` moved to `styles/legacy.css` and wrapped in `@layer legacy`; layer order is declared before Tailwind utilities. The old shell stylesheet's 90 CSS blocks were removed; `legacy.css` contains no old `.app-shell`, `.app-header`, `.brand-lockup`, `.desktop-nav`, `.mobile-nav`, or account-menu selectors.
- [x] `App.tsx` reduced from 1194 lines to 1 line; route composition is in `app/routes.tsx` and session state in `app/useSession.ts`.
- [x] One lucide mapping table is in `components/ui/icons.ts`.

## Capture evidence

Reference PNG sizes were verified as 1280×1080 (desktop) and 390×884 (mobile). Each pair below is `reference | build`.

- [Desktop light](side-by-side/web-light.png)
- [Mobile light](side-by-side/mobile-light.png)
- [Desktop dark](side-by-side/web-dark.png)
- [Mobile dark](side-by-side/mobile-dark.png)

Build captures are in `build/`; the reproducible harness list is `capture-list.json`. Captures used `mock=e2` and the existing `webmail/scripts/capture.mjs` runner.

## Verification

- `pnpm --filter webmail build` — passed; Vite output reports `index-*.js 370.53 kB` (existing warning threshold unchanged; no size warning emitted).
- `pnpm --filter webmail test` — passed: 27 files, 96 tests.
- `pnpm --filter webmail lint` — passed: `oxlint`.

## Existing API limits

The client only exposes mailbox/folder-scoped message search. The permanent shell search submits to the existing Inbox folder search; it cannot search across all mailboxes or folders without a server-wide search endpoint. The PWA chip only offers installation instructions when the browser runtime reports an installable prompt or iOS support.
