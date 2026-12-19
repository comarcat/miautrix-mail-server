# R5a acceptance notes

Branch: `comarcat/v27r-r5`. Visual run: `r5` using Vite on port 5185, real App and Shell, `?mock=1&screen=NN`.

## Visual gate

| Screen | Result | SSIM | Diff | Sheet |
|---|---|---:|---:|---|
| 11 Settings web | FAIL | 0.5662 | 8.86% | `sheet-11.png` |
| 12 Settings mobile | FAIL | 0.5770 | 10.93% | `sheet-12.png` |
| 20 Signatures/OOO web | FAIL | 0.3951 | 12.28% | `sheet-20.png` |
| 25 Folders web | FAIL | 0.5491 | 8.33% | `sheet-25.png` |
| 26 Mailbox identity web | FAIL | 0.5118 | 11.09% | `sheet-26.png` |

Gate thresholds: SSIM >= 0.85 and diff <= 12%. Results below 0.75 are failures. The shared shell retains the mailbox folder sidebar on the settings route, shifting the production settings section nav/content relative to Stitch. Screen 26 now renders the production compose view inside App/Shell instead of the former dev-only page; its identity selection state and fixture still do not reproduce the Stitch open identity picker.

## Structural checklist

- [x] 11 has left settings section navigation and row-based language/theme/refresh controls; recent filter rule list links to the editor and connected devices are represented. Mobile app sidebar remains visible in this desktop screenshot and causes a mismatch.
- [x] 12 settings navigation switches between list and detail on mobile; settings header and preferences are rendered by settings view. TopBar remains the real Shell TopBar.
- [x] 20 signature editor, sanitized preview, default switch, and OOO settings wired to existing APIs. Stitch layout differs in card arrangement and shell offset.
- [x] 25 system and nested personal folder lists with create/rename/move/delete wired to existing APIs and Select primitive.
- [ ] 26 Stitch open identity picker: production compose view renders, but open picker is not reproduced and fixture identities do not yet match reference.
- [x] No screen uses a new stylesheet; settings styling uses Tailwind tokens and existing UI primitives.
- [x] No new legacy.css selectors. Removed 8 obsolete selector rules (the E6 settings layout override block).

## Deviations and outstanding work

- The R3 shell behavior stated in the task context (folder sidebar only on mail tab) is not present in the current shared `Shell`; changing shell files is outside R5a ownership. This materially lowers all settings screen scores.
- Screen 26 uses the production app's compose route and shared `ComposeIdentityHeader`; its reference identity fixture/menu still needs to be ported into that component.
- Screens 11, 12, 20, and 25 have structural implementations but all fail the SSIM threshold. Screen 20 also exceeds the diff threshold.
- R5b-owned MFA, device token, rules editor and password/session components were not edited in this follow-up.
