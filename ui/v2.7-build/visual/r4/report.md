# Visual comparison: r4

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
| 13 | 0.6967 | 7.98% | reachable | FAIL |
| 14 | 0.7384 | 13.69% | reachable | FAIL |
| 15 | — | — | reachable | MISSING |
| 16 | — | — | pending | PENDING |
| 17 | — | — | pending | PENDING |
| 18 | — | — | pending | PENDING |
| 19 | — | — | pending | PENDING |
| 20 | — | — | pending | PENDING |
| 21 | — | — | pending | PENDING |
| 22 | — | — | pending | PENDING |
| 23 | — | — | pending | PENDING |
| 24 | — | — | pending | PENDING |
| 25 | — | — | pending | PENDING |
| 26 | — | — | pending | PENDING |
| 27 | — | — | pending | PENDING |
| 28 | — | — | pending | PENDING |
| 29 | — | — | pending | PENDING |
| 31 | — | — | pending | PENDING |

## R4 acceptance notes

| Screen | Structural checklist | Visual result | Sheet |
|---|---|---|---|
| 13 | Ticked: sidebar create action, address books and groups availability note, search, contact rows, left-aligned identity, send/edit/vCard/delete actions, two-column detail cards; no oversized page title or centered hero. | FAIL at current shell: SSIM 0.6967, diff 7.98%. | `sheet-13.png` |
| 14 | Ticked: mobile address-book switcher, search control, alphabet-grouped contact rows, add-contact action, responsive detail view with back arrow. | FAIL at current shell: SSIM 0.7384, diff 13.69%. | `sheet-14.png` |

Known capture offset: the pre-R3 application shell still renders its 260px mail-folder sidebar on Contacts. This shifts the entire three-pane desktop Contacts workspace right and reduces its detail width; the mobile capture also includes the current shell header. The visual scores above are the measured results before the shell change is merged and should be recaptured after it lands.

Approved deviations: contact groups and import are unavailable in the current API, so the sidebar shows an availability note and import is disabled. Birthday/address values are reference-only fixture content because the contact API does not expose those fields.

Legacy cleanup: removed 13 contact-picker selectors across 11 legacy CSS rules; the picker now uses Tailwind classes and shared UI primitives.

Checks: `pnpm --filter webmail build` passed; `pnpm --filter webmail test` passed (27 files, 97 tests); `pnpm --filter webmail lint` passed. The Contacts screenshots and comparison report were captured with the dev server on port 5184 using `--run r4`.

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
