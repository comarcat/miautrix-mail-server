# Visual comparison: r5

Frozen fixture clock: Monday 14 December 2026, 14:20 CET. Blur radius 2px; pixelmatch threshold 0.1; pass requires full-frame SSIM ≥ 0.85 and diff ≤ 12%. Cropped columns show the score after removing the first 260 desktop pixels.

Calibration on reference 01: a synthetic 1px horizontal shift scored SSIM 0.9910; an 80px horizontal column shift scored SSIM 0.6591 with 11.14% differing pixels; reference 01 compared with different screen 05 scored SSIM -0.0756. The 1px shift is above the SSIM gate, while the different screen is below it. The 80px shift fails the combined gate. Recommendation: retain 0.85/12% as a sensible initial gate; validate again on post-rebuild captures.

## Screen results

| Screen | Full SSIM | Full diff | Cropped SSIM | Cropped diff | Reachability | Result |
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
| 11 | 0.7989 | 4.90% | 0.7800 | 5.72% | reachable | FAIL |
| 12 | 0.5905 | 10.24% | — | — | reachable | FAIL |
| 13 | — | — | — | — | reachable | MISSING |
| 14 | — | — | — | — | reachable | MISSING |
| 15 | — | — | — | — | reachable | MISSING |
| 16 | — | — | — | — | pending | PENDING |
| 17 | — | — | — | — | reachable | MISSING |
| 18 | — | — | — | — | pending | PENDING |
| 19 | — | — | — | — | pending | PENDING |
| 20 | 0.5441 | 8.15% | 0.4628 | 10.21% | reachable | FAIL |
| 21 | — | — | — | — | pending | PENDING |
| 22 | — | — | — | — | pending | PENDING |
| 23 | — | — | — | — | pending | PENDING |
| 24 | — | — | — | — | pending | PENDING |
| 25 | 0.6284 | 6.91% | 0.5882 | 8.51% | reachable | FAIL |
| 26 | 0.5457 | 10.57% | 0.5847 | 10.51% | reachable | FAIL |
| 27 | — | — | — | — | pending | PENDING |
| 28 | — | — | — | — | pending | PENDING |
| 29 | — | — | — | — | reachable | MISSING |
| 31 | — | — | — | — | pending | PENDING |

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
| 20 | Desktop signatures and out-of-office settings; Spanish Corporativa Miautrix signature and frozen 24 Dec–4 Jan absence fixture. |
| 21 | Pending state recorded for a later package. |
| 22 | Pending state recorded for a later package. |
| 23 | Pending state recorded for a later package. |
| 24 | Pending state recorded for a later package. |
| 25 | Desktop folder management; four locked system folders and nested Clientes, Acme, Globex and Facturas folders. |
| 26 | Desktop production compose view in App/Shell with mock mailbox identity controls; open identity picker is a known incomplete reference state. |
| 27 | Pending state recorded for a later package. |
| 28 | Pending state recorded for a later package. |
| 29 | Production Shell and calendar view with the production event-detail dialog open on the Acme fixture; five attendees with response statuses, recurrence, location, description and RSVP actions. |
| 31 | Pending state recorded for a later package. |
