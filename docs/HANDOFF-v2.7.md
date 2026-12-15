# Handoff — Miautrix Webmail v2.7 UI

**Status:** E2–E7 are integrated; E8 source fixes and focused visual/offline evidence are accepted on `v27-integration` at `e422e47`. UI scope is nearly complete; this is not a formal release readiness sign-off because production-backend QA remains. No backend/API/migration work was added, and nothing has been merged to `main` or deployed.

## Resume here

1. Use `C:/Users/miauadmin/orca/workspaces/miautrix-mail-server/v27-integration`, branch `v27-integration`.
2. Current source is `e422e47` (`Fix E8 base path and offline view recovery`), on `9a56647` (`Split authenticated webmail views for v2.7`), after E7 merge `06f360f` and capture harness merge `e94f667`.
3. The QA gallery and evidence live under `ui/v2.7-build/integration/`; see `index.html` and `READMEQA.md`. E4's 47 baseline screenshots and 8 focused post-fix captures are complete; E2 added 8 post-logo Login captures and offline→online lazy-view recovery evidence.
4. Remaining work is review/coverage only: manual screenshots for E2 search/attachment/bulk, per-panel E6 visual evidence, MFA against a real backend account, service-worker update-banner lifecycle, and a writable shared-sender fixture. Do not call those verified.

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

## Verification at `e422e47`

- `pnpm --filter webmail test`: 96/96 tests pass, including four BASE_URL normalization cases and an offline lazy-import error-boundary test.
- `pnpm --filter webmail build` with `WEBMAIL_BASE_PATH=/webmail`: exit 0. Main entry 357.39 kB; feature chunks remain under 60 kB; no chunk exceeds 500 kB and no ineffective dynamic import warning remains.
- `pnpm --filter webmail lint`: exit 0.
- `git diff --check`: exit 0. Production bundle contains the normalized `/webmail/` logo URL and `dist/images/LogoIcon.png` exists. E2 confirmed `GET /webmail/images/LogoIcon.png` → `200 image/png`, 65,743 bytes; browser natural size 167×198.
- Production JavaScript scan of all generated `dist/assets/*.js`: absent `e1-mock-session-token`, `dev-only-one-time-token`, `JBSWY3DPEHPK3PXP`, `MAUI-TRIX-2027`, `Elena Vargas`, fixture event `Quarterly Planning Event`, DEV route keys `pwaPreview`, `mock=e2`, `mockComposer`, `e4-preview=1`, and `e5-preview=1`.
- Production asset scan: no checked DEV fixture sentinels (`e1-mock-session-token`, `dev-only-one-time-token`, `JBSWY3DPEHPK3PXP`, `MAUI-TRIX-2027`, fixture contact/calendar strings) found.
- Manual Orca checks on the current integration preview (`http://127.0.0.1:5196/`): E2 search filters to the matching invoice, PDF preview opens an isolated viewer, bulk selection reveals actions, and the From control switches to the fixture alias. E6 Settings → Security & MFA and Devices & PWA load through the lazy settings view. E3 Cco reveals the Bcc textbox. These were browser interactions at Orca's 1935×1289 desktop viewport; target-size screenshots remain in E4's matrix.
- Combined E2/E3/E4/E5 direct preview routes mounted with expected fixture text and requested language/theme after lazy loading.

## E8 coverage and known limits

The gallery contains 47 declarative matrix PNGs (base `9a56647`, with affected rows refreshed), 8 targeted E4/E6 captures at `e422e47`, 8 post-logo Login variants, and 15 manual states including E2 mobile read and PWA offline→online recovery evidence. Each matrix PNG is exactly 1280×1024 or 390×884; the configured `lang`/theme and text were validated by the harness. E4's affected mobile-week titles still show only about 4–6 characters per 7-day cell at 390px; agenda view shows full titles and the page has no horizontal root overflow.

The E2 local mock mailbox is read-only and exposes the primary identity plus an alias; primary→alias selection was exercised. The writable shared-mailbox identity shown in Stitch frame 26 was unavailable, so that option was not tested. Search, isolated PDF preview and bulk toolbar were exercised on the fixture, but only the mobile reading case has a dedicated stored manual screenshot. E6 Security/MFA and Devices/PWA navigation was interacted with using fake data, but dedicated per-panel screenshot states and real-backend MFA validation remain outstanding. No production update-banner/SW-upgrade lifecycle was tested; the worker cache remains static-assets only. Frame 30 is v2.8 and excluded.

## Base-path and offline checks

The approved logo fix normalizes Vite base values `/`, `./`, `/webmail`, and `/webmail/`; the production build emits `/webmail/images/LogoIcon.png`. E7 confirmed manifest and service-worker paths under `/webmail/`, with service-worker scope `/webmail/`. E2 verified the image over the production subpath and recaptured all 8 login variants. E2 also verified a real lazy-tab failure while offline and successful reload/re-entry when online; the app keeps its shell and offers an online-only reload fallback.

## Evidence and records

- Stitch source screens: `ui/v2.7-stitch/`.
- E2–E7 reviewed artifacts: `ui/v2.7-build/e2/` through `e7/`.
- E8 QA list/notes/PNG: `ui/v2.7-build/integration/` (maintained by E4 until artifact handoff).
- Current project plan: `docs/PLAN-v2.7.md`; changes are listed in `CHANGELOG.md` under `[Unreleased] — v2.7`.
- Offline ITFlow development note: `docs/itflow-pending/t20-itf-p2-v27-t20-n3.txt` in the main repository. Keep `operation_id=itf-p2-v27-t20-n3`, mark it PENDIENTE NO ENVIADO until the authorized manual upload. The note must stay under 20,000 characters; human hours were not supplied, so do not add a time entry.

## Remaining release gates

1. Review the complete gallery and the exact coverage gaps in `ui/v2.7-build/integration/READMEQA.md`; no full 47-case rerun is needed for documentation-only changes.
2. If later source changes occur, rerun tests/build/lint, inspect production assets for DEV sentinels, and retain the 500 kB warning threshold.
3. Update offline ticket note #3 with any final integration hash/review status. The note stays PENDIENTE NO ENVIADO; do not submit or deploy from this branch.
