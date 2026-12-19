# R1 visual comparison

Frozen fixture clock: Monday 14 December 2026, 14:20 CET. Compared with 2 px blur, pixel threshold 0.1; gate is SSIM >= 0.85 and diff <= 12%.

## Screen results

| Screen | SSIM | Diff | Result | Contact sheet |
|---|---:|---:|---|---|
| 01 | 0.5386 | 15.86% | FAIL | [sheet-01.png](sheet-01.png) |
| 02 | 0.4811 | 23.45% | FAIL | [sheet-02.png](sheet-02.png) |
| 05 | 0.4591 | 16.96% | FAIL | [sheet-05.png](sheet-05.png) |
| 06 | 0.4542 | 19.56% | FAIL | [sheet-06.png](sheet-06.png) |
| 15 | 0.4334 | 24.63% | FAIL | [sheet-15.png](sheet-15.png) |
| 19 | 0.6430 | 8.39% | FAIL | [sheet-19.png](sheet-19.png) |
| 22 | 0.4080 | 18.43% | FAIL | [sheet-22.png](sheet-22.png) |
| 23 | 0.4500 | 29.41% | FAIL | [sheet-23.png](sheet-23.png) |
| 24 | 0.4186 | 38.65% | FAIL | [sheet-24.png](sheet-24.png) |

## Structural checklist

| Screen | Implemented structure | Evidence |
|---|---|---|
| 01 / 05 | Mail list and reading pane; in-list icon toolbar; desktop rows without avatars; sender unread dot; date groups; right-side flag and attachment icons; thread count, sender avatar, auth chip, action icons, spam strip, invite card from headers/ICS, remote image banner and attachment row. | InboxView, InboxToolbar, InboxMessageRows, ReadingPane |
| 02 / 06 | Filter chips under top bar; rows without avatars and with unread dot; selection available from row interactions. | InboxMessageListControls, InboxMessageRows |
| 15 | Full-screen mobile reader; own back/thread/calendar/delete/more header; subject, sender, body and fixed reply-all/reply/forward bar; Shell mobile chrome hidden while reader is open. | Shell, ReadingPane |
| 19 | Mock screen selects the InboxView state fixture; empty/loading/error/offline panels render in the actual InboxView route. | InboxView, mockApi.ts |
| 22 | Search query chip/header, matching rows and highlighted query text. | InboxView, InboxMessageRows |
| 23 | Viewer title, download, new tab, zoom, close, attachment navigation and rendered small SVG page fixture under the PDF filename. | AttachmentViewer, mockApi.ts |
| 24 | Selection count header, check-circle rows, fixed mobile actions and BottomSheet folder chooser. | InboxView, InboxMessageRows, BulkMoveDialog |

The structural items above are implemented, but the visual gate is not accepted: screens 01/02/05/06 are below the requested 0.75 SSIM and above the 12% diff cap. The remaining visible differences appear in the contact sheets. Screen 19's diff is under the cap but its SSIM also misses the threshold.

## Deviations

- “No es spam” and calendar RSVP actions are disabled because no matching API actions exist.
- Screen 23's mock response is an SVG image page so the fixture has renderable page content; the file remains named Contrato_servicios_2027.pdf.

No legacy `.wm-*` or `.msg-*` markup remains in the mail components. Removed 154 obsolete legacy CSS selector rules for rebuilt mail screens.
