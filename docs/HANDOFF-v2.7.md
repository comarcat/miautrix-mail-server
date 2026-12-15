# Handoff — Miautrix Webmail v2.7 UI

**Status:** E2–E7 are integrated on `v27-integration`; E8 visual QA and the approved source fixes are in progress. This is a frontend-only release. No backend/API/migration work was added, and nothing has been merged to `main` or deployed.

## Resume here

1. Use `C:/Users/miauadmin/orca/workspaces/miautrix-mail-server/v27-integration`, branch `v27-integration`.
2. The source base is `9a56647` (`Split authenticated webmail views for v2.7`) after E7 merge `06f360f` and capture harness merge `e94f667`. Approved E8 fixes are currently in the integration worktree and awaiting focused recapture/review.
3. E4 owns the declarative visual matrix and PNG artifacts under `ui/v2.7-build/integration/`; it is recapturing the affected Calendar week and Settings/Devices language cases. Its edits are coordinated separately from integration Git commits.
4. E2 owns the production-base logo and offline lazy-view smoke; do not claim release readiness until those checks and the remaining QA gaps are closed.

## Integrated scope

- E2 inbox: search, list/reading pane, attachment preview, mailbox permissions, message actions and bulk operations.
- E3 composer: recipient chips, responsive identity/recipient layout, Cc/Cco controls and signatures.
- E4 calendar: month/week/agenda and event workflows.
- E5 contacts: directory/personal contacts, details and editing workflows.
- E6 settings/auth: settings sections, password, MFA recovery, devices, rules, folders, signatures, out-of-office and alerts.
- E7 PWA: manifest/icons, base-aware service worker, install flow, offline/session-expired/update notices. The worker caches versioned static app assets only; no message content is cached.
- E8: Orca/Edge capture CLI (`webmail/scripts/capture.mjs`), explicit capture lists with ready selectors, and lazy-loaded Inbox/Composer/Contacts/Calendar/Rules views. Shell, Login and Change Password remain eager.
- E8 recovery: an authenticated-view error boundary preserves the eager shell and PWA notices if a lazy import fails. It provides localized reconnect guidance and enables a reload action only while online.
- E8 fixes: brand image URLs normalize Vite `BASE_URL`; the iPhone/Mac setup action is localized; Calendar week chips use paired light/dark text colors and improved mobile padding.

## Verification at current working tree (source base `9a56647`)

- `pnpm --filter webmail test`: 96/96 tests pass, including four BASE_URL normalization cases and an offline lazy-import error-boundary test.
- `pnpm --filter webmail build` with `WEBMAIL_BASE_PATH=/webmail`: exit 0. Main entry 357.39 kB; feature chunks remain under 60 kB; no chunk exceeds 500 kB and no ineffective dynamic import warning remains.
- `pnpm --filter webmail lint`: exit 0.
- `git diff --check`: exit 0. The production bundle contains the normalized `/webmail/` logo URL and `dist/images/LogoIcon.png` exists. The Vite preview used for local checking does not mount the base subpath and returns its SPA HTML fallback for that URL; this is not counted as an HTTP PNG smoke. E2 owns the proper subpath production smoke.
- Production asset scan: no checked DEV fixture sentinels (`e1-mock-session-token`, `dev-only-one-time-token`, `JBSWY3DPEHPK3PXP`, `MAUI-TRIX-2027`, fixture contact/calendar strings) found.
- Manual Orca checks on the current integration preview (`http://127.0.0.1:5196/`): E2 search filters to the matching invoice, PDF preview opens an isolated viewer, bulk selection reveals actions, and the From control switches to the fixture alias. E6 Settings → Security & MFA and Devices & PWA load through the lazy settings view. E3 Cco reveals the Bcc textbox. These were browser interactions at Orca's 1935×1289 desktop viewport; target-size screenshots remain in E4's matrix.
- Combined E2/E3/E4/E5 direct preview routes mounted with expected fixture text and requested language/theme after lazy loading.

## E8 coverage and known limits

The E4 matrix reached 47 successful PNGs at `9a56647`; after the visual fixes, E4 is recapturing the affected Calendar week light/dark cases and the Settings/Devices Spanish label. Keep explicit evidence for mobile message reading, search results, attachment viewing, bulk selection/move, mailbox identity selection and the remaining E6 panels. PWA/login and lazy-view offline recovery are being verified separately with fixture data.

The E2 local mock mailbox is read-only and exposes the primary identity plus an alias. The writable shared-mailbox identity shown in Stitch frame 26 was not available in that fixture, so that specific option has not been exercised; do not invent a mock API response to simulate it.

## Base-path and offline checks

The approved logo fix now normalizes Vite base values `/`, `./`, `/webmail`, and `/webmail/`; the production build emits `/webmail/images/LogoIcon.png`. E7 already confirmed manifest and service-worker paths under `/webmail/`, with service-worker scope `/webmail/`. E2 will verify the image over the production subpath and repeat the 8 login screenshots. E2 also owns a real offline lazy-tab failure/reconnect smoke; the app now keeps its shell and offers an online-only reload fallback.

## Evidence and records

- Stitch source screens: `ui/v2.7-stitch/`.
- E2–E7 reviewed artifacts: `ui/v2.7-build/e2/` through `e7/`.
- E8 QA list/notes/PNG: `ui/v2.7-build/integration/` (maintained by E4 until artifact handoff).
- Current project plan: `docs/PLAN-v2.7.md`; changes are listed in `CHANGELOG.md` under `[Unreleased] — v2.7`.
- Offline ITFlow development note: `docs/itflow-pending/t20-itf-p2-v27-t20-n3.txt` in the main repository. Keep `operation_id=itf-p2-v27-t20-n3`, mark it PENDIENTE NO ENVIADO until the authorized manual upload. The note must stay under 20,000 characters; human hours were not supplied, so do not add a time entry.

## Remaining release gates

1. Finish E4's focused recaptures and inspect representative desktop/mobile screenshots plus every fail/skip in the final matrix.
2. E2 verifies the logo's PNG response under `/webmail/`, recaptures the 8 login variants, and repeats offline lazy-view failure/recovery against its isolated production preview.
3. After any source change, rerun tests, build and lint; check production JS for DEV fixture sentinels and retain the 500 kB warning threshold.
4. Update this handoff and the offline ticket note with final integration hash, capture coverage, unresolved gaps and next owner. Only then submit the release readiness review; do not deploy from this branch.
