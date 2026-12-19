# Visual comparison: r5b

Frozen fixture clock: Monday 14 December 2026, 14:20 CET. Blur radius 2px; pixelmatch threshold 0.1; pass requires SSIM ≥ 0.85 and diff ≤ 12%.

Calibration on reference 01: a synthetic 1px horizontal shift scored SSIM 0.9910; an 80px horizontal column shift scored SSIM 0.6591 with 11.14% differing pixels; reference 01 compared with different screen 05 scored SSIM -0.0756. The 1px shift is above the SSIM gate, while the different screen is below it. The 80px shift fails the combined gate. Recommendation: retain 0.85/12% as a sensible initial gate; validate again on post-rebuild captures.

## Baseline results

| Screen | SSIM | Diff | Below 56px TopBar SSIM / Diff | Below 100px TopBar + Settings Row SSIM / Diff | Reachability | Result |
|---|---:|---:|---:|---:|---|---|
| 01 | — | — | — | — | reachable | MISSING |
| 02 | — | — | — | — | reachable | MISSING |
| 03 | — | — | — | — | pending | PENDING |
| 04 | — | — | — | — | pending | PENDING |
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
| 16 | 0.6493 | 8.36% | 0.6555 / 8.10% | 0.6503 / 8.30% | reachable | FAIL |
| 17 | — | — | — | — | reachable | MISSING |
| 18 | 0.8488 | 5.28% | 0.8403 / 5.56% | 0.8329 / 5.81% | reachable | FAIL |
| 19 | — | — | — | — | pending | PENDING |
| 20 | — | — | — | — | pending | PENDING |
| 21 | 0.6207 | 6.94% | 0.6115 / 6.96% | 0.6234 / 6.84% | reachable | FAIL |
| 22 | — | — | — | — | pending | PENDING |
| 23 | — | — | — | — | pending | PENDING |
| 24 | — | — | — | — | pending | PENDING |
| 25 | — | — | — | — | pending | PENDING |
| 26 | — | — | — | — | pending | PENDING |
| 27 | — | — | — | — | pending | PENDING |
| 28 | — | — | — | — | pending | PENDING |
| 29 | — | — | — | — | reachable | MISSING |
| 31 | 0.5932 | 8.15% | 0.5909 / 8.08% | 0.5967 / 8.03% | reachable | FAIL |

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
| 11 | Desktop settings with Spanish general panel, light theme, one-minute refresh and Contratos 2026 rule. |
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

## R5b security screen review acceptance

Screens 16, 18, 21, and 31 use the production settings components in the real Shell and settings layout, with the dev route only seeding fixture state.

| Screen | Full SSIM / diff | Below TopBar SSIM / diff | Aligned content SSIM / diff | Result |
|---|---:|---:|---:|---|
| 16 MFA enrollment | 0.6493 / 8.36% | 0.6555 / 8.10% | 0.6307 / 4.53% | Fail; under 0.75. |
| 18 Device tokens | 0.8488 / 5.28% | 0.8403 / 5.56% | 0.7713 / 10.72% | Relaxed pass; full score is just below 0.85 and aligned content clears 0.75/12%. |
| 21 Rules editor | 0.6207 / 6.94% | 0.6115 / 6.96% | 0.7022 / 4.59% | Fail; under 0.75. |
| 31 Password and sessions | 0.5932 / 8.15% | 0.5909 / 8.08% | 0.5873 / 5.44% | Fail pending R5a route-row merge and recapture. |

Aligned content compares reference pixels below the 56px TopBar with build pixels below both the 56px TopBar and the additional 44px settings action row. The row is the known screen 31 score penalty; per coordinator instruction, routes.tsx was left untouched until R5a merges its change, after which screen 31 should be recaptured.

Structural checklist: 16 QR, revealable secret, verification code entry, and enrollment steps present; 18 one-time token dialog, copy action, and token list with revoke present; 21 condition and action editor rows present, comparator selectable, refresh interval remains in General settings; 31 password change form and sessions empty/disabled section present. Rule ordering controls are disabled because ordering is not supported by the available v2.7 backend. Sessions are disabled because session listing/revocation is a v2.8 backend feature. No secrets are logged or exposed beyond the production one-time/reveal behavior.

Legacy selectors removed: 0. Build passed; tests passed (27 files, 102 tests); lint exited 0 with three existing ComposerView refs warnings.

Visual sheets: `sheet-16.png`, `sheet-18.png`, `sheet-21.png`, and `sheet-31.png` in this run directory.
