# v2.7 final visual run

## Reproduce

From the repository root, start the server:

```powershell
pnpm --filter webmail exec vite --port 5190 --strictPort
```

Then capture and compare:

```powershell
pnpm --filter webmail visual -- capture --screens 01,02,03,04,05,06,07,08,09,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,31 --run final --base http://localhost:5190/
pnpm --filter webmail visual -- compare --run final
```

The gate is SSIM ≥ 0.75 and diff ≤ 12%. Extra captures are 01, 07, 09, 11 and 13 in dark theme and 01 and 11 in English; these are not compared. Screen 26 is an approved deviation because production compose is a full page while its reference is a popup. Owner review is requested for below-gate screens. v2.8 backend scope includes sessions, groups, forgot password, and multi-calendar sharing. The security package records that the production security section is unconditional and sessions remain a backend feature.

## Per-screen results

| # | Screen | SSIM | Diff | Status | Reason |
|---|---|---:|---:|---|---|
| 01 | Desktop inbox (light) | 0.7087 | 9.65% | DEFERRED TO OWNER REVIEW | Desktop inbox is below the visual gate; deferred to owner review. |
| 02 | Mobile inbox (light) | 0.9067 | 4.39% | PASS | Meets both visual thresholds. |
| 03 | Desktop MFA login | 0.4130 | 19.87% | DEFERRED TO OWNER REVIEW | Below the visual gate; authentication recovery/forgot-password remains v2.8 backend scope. |
| 04 | Mobile MFA login | 0.3931 | 24.33% | DEFERRED TO OWNER REVIEW | Below the visual gate; authentication recovery/forgot-password remains v2.8 backend scope. |
| 05 | Desktop inbox (dark) | 0.6438 | 10.61% | DEFERRED TO OWNER REVIEW | Dark desktop inbox is below the visual gate; deferred to owner review. |
| 06 | Mobile inbox (dark) | 0.8236 | 6.70% | PASS | Meets both visual thresholds. |
| 07 | Desktop compose | 0.6748 | 6.65% | DEFERRED TO OWNER REVIEW | Below the visual gate; deferred to owner review. |
| 08 | Mobile compose | 0.7398 | 7.75% | DEFERRED TO OWNER REVIEW | Below the visual gate; deferred to owner review. |
| 09 | Desktop calendar | 0.7690 | 6.35% | PASS | Meets both visual thresholds. |
| 10 | Mobile calendar | 0.6580 | 11.05% | DEFERRED TO OWNER REVIEW | Calendar mobile layout remains for owner review; multi-calendar sharing is v2.8 backend scope. |
| 11 | Desktop settings | 0.6838 | 7.20% | DEFERRED TO OWNER REVIEW | Below the visual gate; deferred to owner review. |
| 12 | Mobile settings | 0.6115 | 8.37% | DEFERRED TO OWNER REVIEW | Below the visual gate; deferred to owner review. |
| 13 | Desktop contacts | 0.8246 | 5.31% | PASS | Meets both visual thresholds; groups and contact import remain unavailable in the current API (v2.8 scope). |
| 14 | Mobile contacts | 0.7623 | 6.74% | PASS | Meets both visual thresholds. |
| 15 | Mobile message reader | 0.6236 | 14.41% | DEFERRED TO OWNER REVIEW | Secondary mail reading layout remains for owner review; reference thread structure differs. |
| 16 | MFA enrollment | 0.5537 | 9.23% | DEFERRED TO OWNER REVIEW | Production security section renders unconditionally; the full shared layout lowers similarity. Active sessions are a v2.8 backend feature. |
| 17 | Calendar event creation | 0.5598 | 36.76% | DEFERRED TO OWNER REVIEW | Calendar event creation differs from the reference; production controls are live, while multi-calendar sharing is v2.8 backend scope. |
| 18 | Device token | 0.8524 | 5.18% | PASS | Meets both visual thresholds. |
| 19 | Empty inbox state | 0.7420 | 5.57% | DEFERRED TO OWNER REVIEW | Below the visual gate; deferred to owner review. |
| 20 | Out of office settings | 0.5521 | 8.72% | DEFERRED TO OWNER REVIEW | Below the visual gate; deferred to owner review. |
| 21 | Filtering rules | 0.6646 | 6.28% | DEFERRED TO OWNER REVIEW | Below the visual gate; deferred to owner review. |
| 22 | Search results | 0.5835 | 10.48% | DEFERRED TO OWNER REVIEW | Secondary search screen remains for owner review. |
| 23 | Attachment viewer | 0.4821 | 27.78% | DEFERRED TO OWNER REVIEW | Secondary attachment viewer remains for owner review. |
| 24 | Bulk move | 0.3314 | 39.39% | DEFERRED TO OWNER REVIEW | Secondary bulk move screen remains for owner review. |
| 25 | Folder settings | 0.6840 | 6.73% | DEFERRED TO OWNER REVIEW | Below the visual gate; deferred to owner review. |
| 26 | Production compose | 0.5377 | 9.75% | APPROVED DEVIATION | Production compose is a full page while the reference is a popup; retain the real production layout as directed. |
| 27 | PWA install sheet | 0.3589 | 24.80% | DEFERRED TO OWNER REVIEW | PWA install and notification presentation remains for owner review. |
| 28 | System notices | 0.6435 | 23.55% | DEFERRED TO OWNER REVIEW | System notice layout remains for owner review. |
| 29 | Calendar event details | 0.6325 | 11.85% | DEFERRED TO OWNER REVIEW | Calendar event details differ from the reference; production actions are live, while multi-calendar sharing is v2.8 backend scope. |
| 31 | Security and sessions | 0.5841 | 8.84% | DEFERRED TO OWNER REVIEW | Production security section renders unconditionally; the full shared layout lowers similarity. Active sessions are a v2.8 backend feature. |

## Production safety checks

- Fixture-string scan of `webmail/dist` for `Carlos Ruiz`, `Norte S.A.` and `miautrix_webmail_mock`: zero hits.
- Main JavaScript bundle: 328.90 kB; Vite's 500 kB chunk warning threshold remains in effect.
- `localStorage` mock-key and `visual_screen` scans in source outside `src/dev` and tests: zero hits. The `miautrix_webmail_visual_screen` fixture key is written only by `src/dev/mockApi.ts`.
- `wm-`, `msg-` and `compose-header-action` scan in TSX: zero hits. The remaining live legacy class hooks are `.sanitization-banner` and `.contact-picker-badge`, retained in the documented component layer in `src/index.css`.
- Development-only code search hits outside `src/dev` and tests: `main.tsx:8`; `app/routes.tsx:57,64,71,130-177,343,1299-1307`; `app/shell/TopBar.tsx:112`; `components/SieveRulesView.tsx:56`; `components/compose/ComposeIdentityHeader.tsx:16`; `components/mail/useInboxController.ts:90`; `components/mail/ReadingPane.tsx:33`; `i18n/provider.tsx:14,25`; `pwa/usePwaRuntime.ts:22,25,65`. These are DEV-gated screenshot-fixture loaders/seeds, dev locale and state selection, or the service-worker development guard; Vite removes DEV branches from production output.
- Verification: `pnpm --filter webmail build` passed; `pnpm --filter webmail test` passed (29 files, 115 tests); `pnpm --filter webmail lint` exited 0 with three existing React ref warnings in `ComposerView.tsx`.
