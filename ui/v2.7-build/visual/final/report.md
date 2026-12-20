# Visual comparison: final

Frozen fixture clock: Monday 14 December 2026, 14:20 CET. Blur radius 2px; pixelmatch threshold 0.1; pass requires SSIM ≥ 0.75 and diff ≤ 12%. Cropped comparisons for screens 17 and 29 crop the full dialog/popover boxes and normalize them to a common size specified in visual-config.json.

Calibration on reference 01: a synthetic 1px horizontal shift scored SSIM 0.9910; an 80px horizontal column shift scored SSIM 0.6591 with 11.14% differing pixels; reference 01 compared with different screen 05 scored SSIM -0.0756. The 1px shift is above the SSIM gate, while the different screen is below it. The 80px shift fails the combined gate.

## Baseline results

| Screen | SSIM | Diff | Crop SSIM | Crop diff | Reachability | Result |
|---|---:|---:|---:|---:|---|---|
| 01 | 0.7087 | 9.65% | — | — | reachable | FAIL |
| 02 | 0.9067 | 4.39% | — | — | reachable | PASS |
| 03 | 0.9102 | 2.22% | — | — | reachable | PASS |
| 04 | 0.8300 | 5.96% | — | — | reachable | PASS |
| 05 | 0.6438 | 10.61% | — | — | reachable | FAIL |
| 06 | 0.8236 | 6.70% | — | — | reachable | PASS |
| 07 | 0.7872 | 4.33% | — | — | reachable | PASS |
| 08 | 0.7398 | 7.75% | — | — | reachable | FAIL |
| 09 | 0.7690 | 6.35% | — | — | reachable | PASS |
| 10 | 0.6580 | 11.05% | — | — | reachable | FAIL |
| 11 | 0.7265 | 6.63% | — | — | reachable | FAIL |
| 12 | 0.8525 | 4.07% | — | — | reachable | PASS |
| 13 | 0.8246 | 5.31% | — | — | reachable | PASS |
| 14 | 0.8559 | 4.54% | — | — | reachable | PASS |
| 15 | 0.6236 | 14.41% | — | — | reachable | FAIL |
| 16 | 0.5537 | 9.23% | — | — | reachable | FAIL |
| 17 | 0.5598 | 36.76% | 0.3643 | 18.30% | reachable | FAIL |
| 18 | 0.8524 | 5.18% | — | — | reachable | PASS |
| 19 | 0.7420 | 5.57% | — | — | reachable | FAIL |
| 20 | 0.7083 | 5.41% | — | — | reachable | FAIL |
| 21 | 0.7496 | 4.94% | — | — | reachable | FAIL |
| 22 | 0.5835 | 10.48% | — | — | reachable | FAIL |
| 23 | 0.4821 | 27.78% | — | — | reachable | FAIL |
| 24 | 0.3314 | 39.39% | — | — | reachable | FAIL |
| 25 | 0.7370 | 5.55% | — | — | reachable | FAIL |
| 26 | 0.5377 | 9.75% | — | — | reachable | FAIL |
| 27 | 0.3589 | 24.80% | — | — | reachable | FAIL |
| 28 | 0.6435 | 23.55% | — | — | reachable | FAIL |
| 29 | 0.6325 | 11.85% | 0.5003 | 17.30% | reachable | FAIL |
| 31 | 0.5841 | 8.84% | — | — | reachable | FAIL |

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
| 03 | Desktop Spanish logged-out LoginView, MFA state with login controls and install action. |
| 04 | Mobile Spanish logged-out LoginView, MFA state with compact footer and install action. |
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
| 20 | Desktop settings signatures and out-of-office fixture. |
| 21 | Desktop production settings shell with editable Sieve rule, reorder and remove controls. |
| 22 | Pending state recorded for a later package. |
| 23 | Pending state recorded for a later package. |
| 24 | Pending state recorded for a later package. |
| 25 | Desktop settings folders fixture with personal and system folder actions. |
| 26 | Pending state recorded for a later package. |
| 27 | Pending state recorded for a later package. |
| 28 | Pending state recorded for a later package. |
| 29 | Production Shell and calendar view with the production event-detail dialog open on the Acme fixture; five attendees with response statuses, recurrence, location, description and RSVP actions. |
| 31 | Pending state recorded for a later package. |
