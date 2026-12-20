# HANDOFF v2.7: visual rebuild (2026-12-19)

**Status:** visual rebuild integrated on the local branch `v27-rebuild` @ `fd944cc`. It has not been pushed or merged into main, it has no PR, and it has not been deployed. This document supersedes the visual status in `HANDOFF-v2.7.md`; that file's scope rules still apply.

## Why
The owner rejected the visual QA of v2.7 (`v27-integration` @ 5ff0474) because the UI did not resemble the Stitch references. A review scored fidelity at about 1.5/5:
- The old `AppShell` and `webmail.css` overrode the new design.
- Views had been restyled, not rebuilt.
- QA only checked text, never compared against the references.

## What changed
- **R0a:** fixtures matching the references, with the clock frozen at 14 Dec 2026 14:20 CET. Mock entry is `?mock=1&screen=NN`. Visual gate: `pnpm --filter webmail visual -- capture|compare --run X --base http://localhost:PORT/` (SSIM and pixel diff, contact sheets).
- **R0b:** new shell in `app/Shell.tsx` and `app/shell/{TopBar,Sidebar,BottomNav,MobileDrawer}`. `App.tsx` is split into `app/routes.tsx` and `app/useSession.ts`. The folder sidebar, the Redactar FAB and the mobile TopBar appear only on the mail tab.
- **R1–R6:** each screen ported from the Stitch HTML into the production components.
  - R1: mail, reader, states, search, attachments, multiselect.
  - R2: compose.
  - R3: calendar, with week as the default view.
  - R4: contacts.
  - R5a: settings.
  - R5b: MFA, tokens, rules, password.
  - R6: login, PWA, notices.
- **R7:** `legacy.css` (717 lines) and `pwa.css` deleted. Only two hooks remain, in `index.css`: `.sanitization-banner` and `.contact-picker-badge`.
- Behaviour, API calls and security (message sanitising, sandbox/CSP, show-once secrets) were preserved and reviewed per package. No server changes.

## Checks (fd944cc)
- Build, 115 tests (29 files) and lint pass. The three existing ComposerView ref warnings are false positives.
- Main bundle is 328.9 kB, under the 500 kB threshold. `dist` contains no fixture strings.

## Visual gate (SSIM ≥ 0.75 and diff ≤ 12%)
Gallery: `ui/v2.7-build/visual/final/index.html`; reproduction steps in `ui/v2.7-build/visual/final/README.md`.

| Result | Screens (SSIM) |
|---|---|
| PASS | 02 (0.91), 03 (0.91), 04 (0.83), 06 (0.82), 07 (0.79), 09 (0.77), 12 (0.85), 13 (0.82), 14 (0.86), 18 (0.85) |
| Close, owner to judge | 01 (0.71), 08 (0.74), 11 (0.73; was 0.88 before R7), 19 (0.74), 20 (0.71), 21 (0.75 with diff OK), 25 (0.74) |
| Below, owner review | 05 (0.64), 10 (0.66), 15 (0.62), 16 (0.55), 17 (0.56), 22 (0.58), 23 (0.48), 24 (0.33), 27 (0.36), 28 (0.64), 29 (0.63), 31 (0.58) |
| Approved deviation | 26: production compose is a full page, not a popup over the inbox |

Text rendering alone costs about 0.1 SSIM, so the practical ceiling is about 0.80–0.85. Some designed elements need APIs that don't exist yet, which are v2.8 items. These are shown as disabled or in an unavailable state:
- sessions list
- contact groups and import
- forgot password
- multi-calendar colours and sharing
- rule ordering
- notification setup

## Next steps
1. The owner reviews the gallery and a live mock session (`pnpm --filter webmail dev`, then `?mock=1&screen=01`). Their comments become one R8 polish round, starting with 01, 05 and 11.
2. Then decide: replace `v27-integration` with `v27-rebuild`, update the QA preview, PR and deploy only with owner approval.

## Records
- Briefs and fix rounds: Orca chat scratch `v27r/` (owner's machine).
- Orca run: `run_eafc6b936656`; worktrees `v27r-*`.
- Per-package reports: `ui/v2.7-build/visual/r*/`.

## R8 — owner QA rounds (2026-12-20 UTC)

The owner tested the preview at /qa-v27/ against real data on a desktop and an Android phone. The fixes, from commits c94a12d to d559825, are:

- **Panes and splitter.** The inbox and contacts 3-column panes no longer overlap. The splitter drives the list track and clamps to the container width.
- **Reader width.** The reader is fluid, and the contacts header spans the full width.
- **Compact layout.** One rule decides compact mode: `COMPACT_LAYOUT_QUERY` in `app/useCompactLayout.ts`. The Tailwind variants `compact`, `desk`, `wide-desk` and `extra-desk` in `styles/tokens.css` replace `md:` and `lg:`. Phone landscape now renders the mobile layout.
- **Mobile.** The reader scrolls past the fixed footer. Settings scrolls and has a section list. The search field and the filter chips no longer overlap.
- **Update banner.** It compares the running bundle with `${BASE_URL}version.json`, which a Vite plugin emits and the service worker does not cache, instead of the API sha. Dismissing it applies only to that deployed build.
- **Notifications.** The prompt's "Later" choice persists. "Enable" requests permission, with a Safari callback fallback.
- **Install app.** Settings has an "Install app" row.
- **Dark theme.** HTML email is shown on a light canvas. The Settings panels are fixed. A contrast audit script finds 0 offenders.
- **Background refresh.** It runs on the auto-refresh interval (5 minutes by default) and after send, delete, move, archive, spam and bulk actions. It pauses while hidden or offline, coalesces overlapping refreshes, and drops stale or other-folder responses.

**Status:** 141/141 tests pass; build and lint are green. The preview at /qa-v27/ is at d559825; earlier previews are kept as `qa-v27.prev-*`.

**Next:**
1. The owner does the final check and closes v2.7.
2. With approval: push `v27-rebuild`, open a PR to main, and run a production deploy with `deploy-release.ps1`, dry run first.
3. Upload the ITFlow notes in `docs/itflow-pending/` (on main's working tree).
