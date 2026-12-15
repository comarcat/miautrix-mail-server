# E7 PWA evidence

E7 adds a base-path-aware web app manifest and an app-shell-only service worker, browser/iOS install guidance, an offline status, and a sign-in notice after the existing auth-expired event. It reuses the existing version update banner.

The offline experience does **not** cache email or attachments, queue sends, or add push notifications. API and auth responses are outside the worker's allowlist.

## Production smoke

- Worktree: `v27-e7-pwa`, branch `comarcat/v27-e7-pwa`, base commit `1f52ce9`.
- Production build used `WEBMAIL_BASE_PATH=/webmail/` and was served from `http://127.0.0.1:5197/webmail/`.
- Browser parsed `manifest.webmanifest`; `start_url` and `scope` are `./`, resolving to `/webmail/`.
- The active worker scope and script were `/webmail/` and `/webmail/service-worker.js`.
- Cache `miautrix-webmail-static-v1` contained 85 same-origin shell/static entries (HTML shell, manifest, favicon, logo, hashed JS/CSS, compiled fonts and PWA assets). The inspected `nonStatic` list was empty; no API, auth, message, attachment, or download URL was cached.
- The desktop install CTA was exercised by dispatching a synthetic `beforeinstallprompt` event in the production preview. The iOS instructions were opened with an iPhone 15 user-agent emulation. Offline and session-expired screens used synthetic browser events; no login or backend request was made.

## Screenshots

All images came from Orca's real browser viewport. The desktop viewport was 1935×1289 CSS px at DPR 1. iPhone 15 screenshots were 393×852 CSS px at DPR 3. The rendered theme was dark (`System`); language is recorded per image. Temporary autofilled sign-in inputs were hidden for the offline/session screenshots.

| Image | State | Language / viewport |
|---|---|---|
| `install-desktop-en.png` | Install card on the signed-out screen | English, 1935×1289, DPR 1 |
| `install-ios-en.png` | iOS Add to Home Screen instructions | English, 393×852, DPR 3 |
| `offline-ios-es.png` | Offline status and install card | Spanish, 393×852, DPR 3 |
| `session-expired-ios-es.png` | Offline status and expired-session sign-in notice | Spanish, 393×852, DPR 3 |

## Gates

- `pnpm --filter webmail test`: 67 tests passed.
- `WEBMAIL_BASE_PATH=/webmail/ pnpm --filter webmail build`: passed.
- `pnpm --filter webmail lint`: exit 0; existing warnings remain in unrelated files (`InboxView`, `Sieve*`, `SanitizedMessageBody`, `WebmailApiClient.test`).
- `git diff --check`: passed.
