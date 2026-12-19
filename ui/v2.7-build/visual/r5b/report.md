# Visual comparison: r5b

Frozen fixture clock: Monday 14 December 2026, 14:20 CET. Blur radius 2px; pixelmatch threshold 0.1; pass requires SSIM ≥ 0.85 and diff ≤ 12%.

Calibration on reference 01: a synthetic 1px horizontal shift scored SSIM 0.9910; an 80px horizontal column shift scored SSIM 0.6591 with 11.14% differing pixels; reference 01 compared with different screen 05 scored SSIM -0.0756. The 1px shift is above the SSIM gate, while the different screen is below it. The 80px shift fails the combined gate. Recommendation: retain 0.85/12% as a sensible initial gate; validate again on post-rebuild captures.

## Baseline results

| Screen | SSIM | Diff | Reachability | Result |
|---|---:|---:|---|---|
| 01 | — | — | reachable | MISSING |
| 02 | — | — | reachable | MISSING |
| 03 | — | — | pending | PENDING |
| 04 | — | — | pending | PENDING |
| 05 | — | — | reachable | MISSING |
| 06 | — | — | reachable | MISSING |
| 07 | — | — | reachable | MISSING |
| 08 | — | — | reachable | MISSING |
| 09 | — | — | reachable | MISSING |
| 10 | — | — | reachable | MISSING |
| 11 | — | — | reachable | MISSING |
| 12 | — | — | reachable | MISSING |
| 13 | — | — | reachable | MISSING |
| 14 | — | — | reachable | MISSING |
| 15 | — | — | reachable | MISSING |
| 16 | 0.7849 | 6.33% | reachable | FAIL |
| 17 | — | — | pending | PENDING |
| 18 | 0.8021 | 7.42% | reachable | FAIL |
| 19 | — | — | pending | PENDING |
| 20 | — | — | pending | PENDING |
| 21 | 0.7891 | 4.20% | reachable | FAIL |
| 22 | — | — | pending | PENDING |
| 23 | — | — | pending | PENDING |
| 24 | — | — | pending | PENDING |
| 25 | — | — | pending | PENDING |
| 26 | — | — | pending | PENDING |
| 27 | — | — | pending | PENDING |
| 28 | — | — | pending | PENDING |
| 29 | — | — | pending | PENDING |
| 31 | 0.7110 | 5.89% | reachable | FAIL |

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
| 09 | Desktop calendar week 14–20 Dec; reference deployment, security, PWA, weekly close and maintenance events. |
| 10 | Mobile calendar week; deployment invitation, organizer, room and TLS audit events. |
| 11 | Desktop settings with Spanish general panel, light theme, one-minute refresh and Contratos 2026 rule. |
| 12 | Mobile settings with Spanish/light preferences, PWA notifications and account/security sections. |
| 13 | Desktop personal contacts (28); Carlos Ruiz selected with email, organization, department and phone. |
| 14 | Mobile contacts with 28 personal and 142 company-directory contacts; reference first three rows. |
| 15 | Mobile reading pane; selected audit subject, SPF/DKIM/DMARC checks, attachment and Spanish body copy; the reference three-message thread is represented by its selected message only. |
| 16 | Pending state recorded for a later package. |
| 17 | Pending state recorded for a later package. |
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
| 29 | Pending state recorded for a later package. |
| 31 | Pending state recorded for a later package. |

## R5b package results

Captures use the Stitch-provided desktop Spanish/light references (1280×1080); the security reference set contains no separate mobile or dark PNGs.

| Screen | SSIM | Diff | Policy result | Sheet |
|---|---:|---:|---|---|
| 16 MFA enrollment | 0.7849 | 6.33% | Pass under relaxed threshold (≥0.75 and ≤12%); strict 0.85 comparison fails | `sheet-16.png` |
| 18 Device/app token | 0.8021 | 7.42% | Pass under relaxed threshold; strict comparison fails | `sheet-18.png` |
| 21 Rules editor | 0.7891 | 4.20% | Pass under relaxed threshold; strict comparison fails | `sheet-21.png` |
| 31 Password/sessions | 0.7110 | 5.89% | Fail: below 0.75 relaxed threshold | `sheet-31.png` |

### Structural checklist

- [x] 16: QR code, revealable secret, code input, and enrollment/recovery steps are rendered by the production MFA component.
- [x] 18: generated app token is displayed once with copy action; production device list and revoke actions remain available.
- [x] 21: production Sieve rule state and handlers render condition/action rows with enable/edit/delete controls.
- [x] 31: production change-password form renders current/new/confirm fields, strength and validation guidance.

### Approved deviations and remaining visual differences

- Screen 21: the current rule model supports one condition and one action per rule; extra-row controls and ordering controls are disabled because the API/model does not support them. No reorder interaction was added.
- Screen 31: the v2.8 sessions API/data is unavailable in this frontend build. The screen shows an empty/unavailable sessions state and no fabricated session records; the missing three reference session rows are the main reason its score is below threshold.
- Screen 16: QR code rendering and top shell/header marks differ from the reference; remaining diff is 6.33%.
- Screen 18: shell/header and minor spacing/icon rendering differ; token, copy control, and device list structure are present; remaining diff is 7.42%.
- Screen 21: shell/header and typography/icon rendering differ; rule editor structure is present; remaining diff is 4.20%.
- Legacy CSS selectors removed: 0 (no new selectors or CSS files were added).

### Verification

- `pnpm --filter webmail build` — passed.
- `pnpm --filter webmail test -- --run` — passed, 27 files / 98 tests.
- `pnpm --filter webmail lint` — passed.
- The visual comparator's strict threshold reports screens 16, 18, 21, and 31 as FAIL; 16, 18, and 21 meet the task's relaxed threshold with the listed visible differences, while 31 is an explained fail.
