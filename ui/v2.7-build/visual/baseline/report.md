# Visual comparison: baseline

Frozen fixture clock: Monday 14 December 2026, 14:20 CET. Blur radius 2px; pixelmatch threshold 0.1; pass requires SSIM ≥ 0.85 and diff ≤ 12%.

Calibration on reference 01: a synthetic 1px horizontal shift scored SSIM 0.9910; an 80px horizontal column shift scored SSIM 0.6591 with 11.14% differing pixels; reference 01 compared with different screen 05 scored SSIM -0.0756. The 1px shift is above the SSIM gate, while the different screen is below it. The 80px shift fails the combined gate. Recommendation: retain 0.85/12% as a sensible initial gate; validate again on post-rebuild captures.

## Baseline results

| Screen | SSIM | Diff | Reachability | Result |
|---|---:|---:|---|---|
| 01 | 0.3526 | 19.64% | reachable | FAIL |
| 02 | 0.2638 | 29.88% | reachable | FAIL |
| 03 | — | — | pending | PENDING |
| 04 | — | — | pending | PENDING |
| 05 | 0.3405 | 19.68% | reachable | FAIL |
| 06 | 0.2667 | 23.84% | reachable | FAIL |
| 07 | 0.5962 | 8.24% | reachable | FAIL |
| 08 | 0.5033 | 14.32% | reachable | FAIL |
| 09 | 0.6457 | 8.22% | reachable | FAIL |
| 10 | 0.4842 | 14.17% | reachable | FAIL |
| 11 | 0.6392 | 7.63% | reachable | FAIL |
| 12 | 0.5959 | 10.50% | reachable | FAIL |
| 13 | 0.5825 | 10.76% | reachable | FAIL |
| 14 | 0.4120 | 18.15% | reachable | FAIL |
| 15 | 0.2934 | 27.15% | reachable | FAIL |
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
