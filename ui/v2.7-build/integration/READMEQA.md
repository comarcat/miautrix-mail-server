# v2.7 integration QA preview

Screenshot gallery: [`index.html`](./index.html) (70 PNGs across the full matrix, targeted updates, and manual states).

## Scope and reproducibility

- Integration source revision for post-fix samples: `e422e47`. The 47-row full matrix was first captured on baseline `9a56647`; targeted affected views were recaptured on the updated source.
- Preview: `http://127.0.0.1:5196/` (Vite strict port from this integration worktree).
- [`captures.json`](./captures.json) has 47 runnable rows: 40 core combinations plus 7 representative routes. E2 mail, E3 compose, E4 month, E5 contacts list, and E6 settings each have all 8 combinations of ES/EN × light/dark × 1280×1024/390×884. Additional rows capture E4 week/agenda, E5 detail/create, logged-out login, and the E7 iOS install prompt.
- Primary gallery: [`artifacts/e8-final`](./artifacts/e8-final/) (47 PNGs, one per configured row). Post-fix targeted gallery: [`artifacts/e8-postfix-targeted`](./artifacts/e8-postfix-targeted/) (8 PNGs: E4 mobile week × ES/EN × light/dark and E6 Spanish settings × desktop/mobile × light/dark).
- The 47-case matrix passed at baseline `9a56647`. The 8 targeted captures passed at source revision `e422e47`; they validate the local calendar contrast/spacing and settings label fixes without repeating all 47 cases. The `e8-final` folder contains refreshed post-fix versions of E4 week EN/dark, E6 settings ES/mobile/light, and the E7 PWA prompt; other full-matrix PNGs remain the `9a56647` capture.
- Login's two declarative matrix PNGs (`login-frame-03-desktop-es-light` and `login-frame-04-mobile-en-dark`) have also been replaced with post-logo-fix captures from `manual/` at `e422e47`. E2 captured the complete login matrix in `manual/Login-{desktop|mobile}-{en|es}-{light|dark}.png`; all eight have their exact configured viewport dimensions.
- Run the full matrix from the integration worktree root with:

  ```powershell
  node webmail/scripts/capture.mjs --base http://127.0.0.1:5196/ --out ui/v2.7-build/integration/artifacts/e8-final --list ui/v2.7-build/integration/captures.json --timeout-ms 20000
  ```

- The harness applies viewport and touch emulation before navigation/React mount, waits for each configured `readySelector`, then fonts and rendering frames. It checks PNG dimensions, DOM language/theme, and configured expected text. It does not automate between-screen interactions.
- Routes use existing DEV fixtures only: E2 `mock=e2`; E3 `mockComposer=1`; E4 `e4-preview=1`; E5 `e5-preview=1`; E6 `mock=1`; E7 iOS install prompt `pwaPreview=ios`. No production API or mailbox is used. Fake MFA codes/QR and contacts/events are fixture values.

## Captured states and manual QA

- Core rows cover the five main views across language, theme, and viewport. They do not claim every Stitch frame or every interaction state.
- Existing direct previews cover E4 month/week/agenda, E5 list/detail/create, E6 general settings, logged-out login, and the E7 iOS install prompt. The `mfa=setup` parameter changes DEV mock status but does not select the MFA settings panel; it is not counted as MFA evidence.
- E2 mailbox fixtures do not encode read/search/attachment/bulk interaction state in a query. A real Orca probe verified mobile reading (evidence at [`e2-read-mobile-390x884.png`](./manual/e2-read-mobile-390x884.png)), desktop search (`Factura` returned the matching invoice), isolated PDF preview, bulk toolbar, and primary→alias From switching. Only the mobile reading state has a saved manual screenshot; search, attachment and bulk screenshot evidence remains uncovered.
- **Identity, frame 26:** the primary→alias From selector was exercised, but this fixture exposes no writable shared-mailbox identity. The Stitch writable-shared sender option remains uncovered; no mock API response was invented.
- **E6 settings frames 16/18/20/21/25/31 and MFA:** Security & MFA and Devices & PWA were interactively opened with fixture data, but the matrix screenshots are of General settings and do not provide per-panel visual evidence. MFA enrollment was not verified against a real account/backend; keep individual section screenshots and real MFA integration out of the claims.
- **PWA frames 27/28:** the E7 DEV route captures the iOS install prompt. Open “Cómo instalar” to capture the instructions sheet manually; use Orca/DevTools offline emulation for the offline notice because the capture-list schema does not set network state. Frame 30 is the v2.8 calendar share flow and is out of v2.7 scope.
- **Login frames 03/04:** E2 recaptured all eight logged-out variants after the logo correction. Desktop images are 1280×1024; mobile images are 390×884. Sample inspection confirmed the logo is visible.
- **Lazy view offline recovery:** E2 used only a fake authenticated fixture and the isolated production preview. With the Contacts chunk not yet cached and the server stopped, the view shows an accessible load error, offline notice, navigation and PWA install notice; the retry button is disabled and the root remains non-empty. After server restart, retry enables a real reload; Inbox returns and navigating to Contacts fetches `ContactsView` with HTTP 200 and renders the real Contacts view (empty fake data). Evidence: [`pwa-offline-lazy-recovery-fallback.png`](./manual/pwa-offline-lazy-recovery-fallback.png) and [`pwa-online-lazy-contacts-recovered.png`](./manual/pwa-online-lazy-contacts-recovered.png). The prior blank-root capture `pwa-offline-unvisited-contacts-blank.png` is pre-fix reproduction evidence only.

## Post-fix visual review

- E4 week mobile: contrast improved in both themes and text remains inside the viewport. Seven day columns are narrow at 390 px, so event chips show only about 4–6 title characters; the full titles are visible in the captured agenda view at `e8-final/e4-calendar-agenda-mobile-es-dark.png`.
- E6 settings Spanish: “Set up on iPhone/Mac” is now localized as “Configurar en iPhone/Mac” in all four targeted viewport/theme variants.
- Logo subpath smoke: `GET /webmail/images/LogoIcon.png` returns HTTP 200 `image/png` (65,743 bytes), and the login image reports natural dimensions 167×198. This result came from E2's isolated production-base preview; the Vite preview in the integration worktree does not mount the subpath correctly and its HTML fallback is not counted as image evidence.
- E2 Spanish: `e2ScreenshotMock` provides English system-folder `name` values (Inbox/Sent/Drafts/Archive/Spam/Trash). Treat these as fixture API data; the screenshots do not establish whether the production role labels are localized.
- The E2 desktop shared-mailbox badge appears shortened at the sidebar/list divider; check this separately in Orca before describing it as confirmed clipping.
- Text from fixture subjects, names, and event titles is data, not a UI translation label. Report actual controls that remain untranslated to the integration owner.

## Gates and limits

- The integration owner reports 96/96 webmail tests, build, and lint passing at `e422e47`; I did not rerun those gates. Earlier baseline `91533f9` had 74/74 tests and a 592.79 kB JavaScript chunk warning; the lazy view split was integrated afterward.
- This is fixture-backed UI review, not end-to-end validation against a mail server. E2 completed the isolated offline→online lazy-view recovery test and saved evidence above. A production service-worker upgrade/update-banner cycle, MFA against a real account/backend, and a writable shared-mailbox identity remain unverified. Frame 30 remains v2.8 scope; static asset caching does not claim mail read/write offline support.

## Production preview smoke (2026-12-16)

The owner confirmed in their normal Chrome session: “Veo el buzón correctamente” at `https://mail.miautrix.tech/qa-v27/` (2026-12-16 01:04:37 UTC). This is a manual Inbox visibility smoke only; it does not verify search, attachments, calendar, contacts, MFA, sending, or PWA installation/update. The preview publication report records 185/185 file hashes matching the artifact and an unchanged production-root `index.html`. Nginx/referrer logs were not verified. Offline ITFlow draft `itf-p2-v27-t20-n4` remains **PENDING / NOT SENT**. No v2.7 PR is open; this documentation update is local and is not a release approval.
