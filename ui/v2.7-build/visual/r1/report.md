# Visual comparison: r1

Frozen fixture clock: Monday 14 December 2026, 14:20 CET. Blur radius 2px; pixelmatch threshold 0.1; pass requires SSIM ≥ 0.85 and diff ≤ 12%.

Calibration on reference 01: a synthetic 1px horizontal shift scored SSIM 0.9910; an 80px horizontal column shift scored SSIM 0.6591 with 11.14% differing pixels; reference 01 compared with different screen 05 scored SSIM -0.0756. The 1px shift is above the SSIM gate, while the different screen is below it. The 80px shift fails the combined gate. Recommendation: retain 0.85/12% as a sensible initial gate; validate again on post-rebuild captures.

## Results

| Screen | SSIM | Diff | Reachability | Result | Contact sheet |
|---|---:|---:|---|---|---|
| 01 | 0.4352 | 17.46% | reachable | FAIL | [sheet-01.png](sheet-01.png) |
| 02 | 0.5439 | 16.59% | reachable | FAIL | [sheet-02.png](sheet-02.png) |
| 03 | — | — | pending | PENDING | — |
| 04 | — | — | pending | PENDING | — |
| 05 | 0.3924 | 18.03% | reachable | FAIL | [sheet-05.png](sheet-05.png) |
| 06 | 0.5156 | 16.45% | reachable | FAIL | [sheet-06.png](sheet-06.png) |
| 07 | — | — | reachable | MISSING | — |
| 08 | — | — | reachable | MISSING | — |
| 09 | — | — | reachable | MISSING | — |
| 10 | — | — | reachable | MISSING | — |
| 11 | — | — | reachable | MISSING | — |
| 12 | — | — | reachable | MISSING | — |
| 13 | — | — | reachable | MISSING | — |
| 14 | — | — | reachable | MISSING | — |
| 15 | 0.2614 | 32.94% | reachable | FAIL | [sheet-15.png](sheet-15.png) |
| 16 | — | — | pending | PENDING | — |
| 17 | — | — | pending | PENDING | — |
| 18 | — | — | pending | PENDING | — |
| 19 | 0.5748 | 9.61% | reachable | FAIL | [sheet-19.png](sheet-19.png) |
| 20 | — | — | pending | PENDING | — |
| 21 | — | — | pending | PENDING | — |
| 22 | 0.4315 | 19.06% | reachable | FAIL | [sheet-22.png](sheet-22.png) |
| 23 | 0.4650 | 29.15% | reachable | FAIL | [sheet-23.png](sheet-23.png) |
| 24 | 0.3950 | 38.60% | reachable | FAIL | [sheet-24.png](sheet-24.png) |
| 25 | — | — | pending | PENDING | — |
| 26 | — | — | pending | PENDING | — |
| 27 | — | — | pending | PENDING | — |
| 28 | — | — | pending | PENDING | — |
| 29 | — | — | pending | PENDING | — |
| 31 | — | — | pending | PENDING | — |

## R1 structural checklist

| Screen | Structural status | Evidence |
|---|---|---|
| 01 / 05 | Implemented: shell, message list, reader card, in-list toolbar order, row states, auth chips, spam warning and attachments. | InboxView, InboxToolbar, InboxMessageRows, ReadingPane |
| 02 / 06 | Implemented: filter chips below shell bar, mobile rows, reader navigation and responsive selection actions. | InboxMessageListControls, InboxMessageRows |
| 15 | Implemented: mobile back control, subject/sender/body and bottom actions. | ReadingPane |
| 19 | Implemented: empty/loading/error/offline states. | MailStatesView |
| 22 | Implemented: query header, result rows and highlighted matches. | InboxView, InboxMessageRows |
| 23 | Implemented: dark viewer bar, attachment controls, page area, footer navigation. | AttachmentViewer |
| 24 | Implemented: selection count, mobile bottom action bar and folder move sheet. | InboxMessageListControls, BulkMoveDialog |

Numeric visual acceptance is not met: no scoped screen reaches SSIM 0.75; screen 19 reaches diff ≤ 12% but remains below the SSIM requirement. Remaining visible differences include shell/view proportions and the unavailable PDF blob preview.

## Approved deviations

- Conversation/thread count is unavailable in the existing message API data; the mobile reading screen shows the selected message only.
- The audit fixture has no calendar attachment, so its calendar invite card stays hidden as required for missing message data.
- Mock attachment blobs do not contain the reference PDF; the viewer shows the real attachment preview surface and reports loading/error rather than fabricated document content.

## Legacy markup and CSS

No legacy .wm-* or .msg-* class markup remains in the mail components. Removed 154 obsolete legacy CSS selector rules for rebuilt mail screens; retained shared compose selectors still used elsewhere.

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
| 19 | Real inbox state component in the app shell; empty, loading, error and offline cards shown together. The gallery fixture differs from the single-state layout in the reference. |
| 20 | Pending state recorded for a later package. |
| 21 | Pending state recorded for a later package. |
| 22 | Real inbox search state with Spanish query, highlighted matching text and fixture results. |
| 23 | Real attachment viewer dialog opened over the selected message in the app shell; name, download, close and attachment navigation are interactive. |
| 24 | Real mobile inbox with three fixture messages selected and the bulk move sheet open. |
| 25 | Pending state recorded for a later package. |
| 26 | Pending state recorded for a later package. |
| 27 | Pending state recorded for a later package. |
| 28 | Pending state recorded for a later package. |
| 29 | Pending state recorded for a later package. |
| 31 | Pending state recorded for a later package. |
