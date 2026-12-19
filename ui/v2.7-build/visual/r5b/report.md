# Visual comparison: r5b

Frozen fixture clock: Monday 14 December 2026, 14:20 CET. Blur radius 2px; pixelmatch threshold 0.1; pass requires SSIM ≥ 0.75 and diff ≤ 12%. Cropped comparisons for screens 17 and 29 crop the full dialog/popover boxes and normalize them to a common size specified in visual-config.json.

Calibration on reference 01: a synthetic 1px horizontal shift scored SSIM 0.9910; an 80px horizontal column shift scored SSIM 0.6591 with 11.14% differing pixels; reference 01 compared with different screen 05 scored SSIM -0.0756. The 1px shift is above the SSIM gate, while the different screen is below it. The 80px shift fails the combined gate.

## Baseline results

| Screen | SSIM | Diff | Crop SSIM | Crop diff | Reachability | Result |
|---|---:|---:|---:|---:|---|---|
| 01 | — | — | — | — | reachable | MISSING |
| 02 | — | — | — | — | reachable | MISSING |
| 03 | — | — | — | — | reachable | MISSING |
| 04 | — | — | — | — | reachable | MISSING |
| 05 | — | — | — | — | reachable | MISSING |
| 06 | — | — | — | — | reachable | MISSING |
| 07 | — | — | — | — | reachable | MISSING |
| 08 | — | — | — | — | reachable | MISSING |
| 09 | — | — | — | — | reachable | MISSING |
| 10 | — | — | — | — | reachable | MISSING |
| 11 | — | — | — | — | reachable | MISSING |
| 12 | — | — | — | — | reachable | MISSING |
| 13 | — | — | — | — | reachable | MISSING |
| 14 | — | — | — | — | reachable | MISSING |
| 15 | — | — | — | — | reachable | MISSING |
| 16 | 0.6604 | 8.58% | — | — | reachable | FAIL |
| 17 | — | — | — | — | reachable | MISSING |
| 18 | 0.8488 | 5.28% | — | — | reachable | PASS |
| 19 | — | — | — | — | reachable | MISSING |
| 20 | — | — | — | — | reachable | MISSING |
| 21 | 0.7954 | 4.13% | — | — | reachable | PASS |
| 22 | — | — | — | — | reachable | MISSING |
| 23 | — | — | — | — | reachable | MISSING |
| 24 | — | — | — | — | reachable | MISSING |
| 25 | — | — | — | — | reachable | MISSING |
| 26 | — | — | — | — | reachable | MISSING |
| 27 | — | — | — | — | reachable | MISSING |
| 28 | — | — | — | — | reachable | MISSING |
| 29 | — | — | — | — | reachable | MISSING |
| 31 | 0.7306 | 5.95% | — | — | reachable | FAIL |

## R1 structural checklist

| Screens | Implemented structure |
|---|---|
| 01 / 05 | Shell, list toolbar/order, rows, reader, authentication, spam/invite cards and attachments. |
| 02 / 06 | Mobile filters, inbox rows, selection and reader chrome. |
| 15 | Full-screen mobile reader and bottom reply actions. |
| 19 | Real InboxView empty/loading/error/offline states seeded through mock API. |
| 22 / 23 / 24 | Search results, attachment viewer, selection actions and move sheet. |

## Fixture coverage

| Screen | Fixture state |
|---|---|
| 01 | Desktop light inbox; reference sender/subject/snippet/time rows, folder counts and names; audit message selected in reading pane. |
| 02 | Mobile light inbox; same reference rows, unread count and selected audit row. |
| 03 | Pending: login with MFA verification and recovery dialog. |
| 04 | Pending: mobile login and TOTP state. |
| 05 | Desktop dark inbox; same reference rows and selected audit message. |
| 06 | Mobile dark inbox; same reference rows. |
| 07 | Desktop compose; Elena sender, Carlos Ruiz and Sofía Navarro recipients, Spanish v2.7 checklist, signature and 640 KB PDF. |
| 08 | Mobile compose; Elena sender, Carlos Ruiz recipient, Spanish maintenance copy and 640 KB PDF. |
| 09 | Desktop calendar week 14–20 Dec; Monday–Friday time grid, all-day maintenance, pending deployment, colleague availability, PWA review, weekly close, today highlight and current-time line. |
| 10 | Mobile week strip with selected-day agenda cards, long readable titles, calendar FAB and shell bottom navigation. |
| 11 | Desktop settings with Spanish general panel, light theme, five-minute refresh and Contratos 2026 rule. |
| 12 | Mobile settings with Spanish/light preferences, PWA notifications and account/security sections. |
| 13 | Desktop personal contacts (28); Carlos Ruiz selected with email, organization, department and phone. |
| 14 | Mobile contacts with 28 personal and 142 company-directory contacts; reference first three rows. |
| 15 | Mobile reading pane; selected audit subject, SPF/DKIM/DMARC checks, attachment and Spanish body copy; the reference three-message thread is represented by its selected message only. |
| 16 | Pending state recorded for a later package. |
| 17 | Production Shell and calendar view with the production SchedulingActivitiesDialog opened in its initial fixture state; event fields and API-backed invite/availability controls are live. |
| 18 | Pending state recorded for a later package. |
| 19 | Pending state recorded for a later package. |
| 20 | Pending state recorded for a later package. |
| 21 | Pending state recorded for a later package. |
| 22 | Pending state recorded for a later package. |
| 23 | Pending state recorded for a later package. |
| 24 | Pending state recorded for a later package. |
| 25 | Pending state recorded for a later package. |
| 26 | Pending state recorded for a later package. |
| 27 | Pending state recorded for a later package. |
| 28 | Pending state recorded for a later package. |
| 29 | Production Shell and calendar view with the production event-detail dialog open on the Acme fixture; five attendees with response statuses, recurrence, location, description and RSVP actions. |
| 31 | Pending state recorded for a later package. |

## R5b security screens — merged branch recapture

| Screen | SSIM | Diff | Result | Sheet |
|---|---:|---:|---|---|
| 16 MFA enrollment | 0.6604 | 8.58% | FAIL (below SSIM target) | `ui/v2.7-build/visual/r5b/sheet-16.png` |
| 18 device/app token | 0.8488 | 5.28% | PASS | `ui/v2.7-build/visual/r5b/sheet-18.png` |
| 21 Sieve rules | 0.7954 | 4.13% | PASS | `ui/v2.7-build/visual/r5b/sheet-21.png` |
| 31 password and sessions | 0.7306 | 5.95% | FAIL (below SSIM target) | `ui/v2.7-build/visual/r5b/sheet-31.png` |

Screen 16 follows the two-step enrollment flow with QR, one-time fixture secret, verification input and recovery-code confirmation. Screen 18 uses the production token dialog and one-time token fixture; screen 21 uses the production Settings layout and editable Sieve rule comparator. Screen 31 uses the production password form and reference sessions section; session data and revoke APIs are not available, so disabled unavailable-state rows are shown as the approved v2.8 backend deviation. Rules ordering is not available and is not presented as functional.

The new production Settings layout, R5b security screens, fixtures, icons and visual configuration were merged from `v27-rebuild`; no new legacy CSS selectors were added. Checks: `pnpm --filter webmail build` passed; `pnpm --filter webmail test -- --run` passed (28 files, 114 tests); `pnpm --filter webmail lint` exited 0 with three existing ComposerView ref warnings.
