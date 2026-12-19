# R5a acceptance notes

Branch: `comarcat/v27r-r5`. The R3 shell merge is included. Visual run: `r5`, Vite port 5185, real App/Shell routes via `?mock=1&screen=NN`; each sheet is `sheet-NN.png` in this directory. Full-screen gate is SSIM >= 0.85 and diff <= 12%; desktop crop scores are informational only after the shell merge.

## Visual gate

| Screen | Full SSIM | Full diff | Content crop SSIM | Content crop diff | Result |
|---|---:|---:|---:|---:|---|
| 11 Settings web | 0.7989 | 4.90% | 0.7800 | 5.72% | FAIL |
| 12 Settings mobile | 0.5905 | 10.24% | n/a | n/a | FAIL |
| 20 Signatures/OOO web | 0.5441 | 8.15% | 0.4628 | 10.21% | FAIL |
| 25 Folders web | 0.6284 | 6.91% | 0.5882 | 8.51% | FAIL |
| 26 Mailbox identity web | 0.5457 | 10.57% | 0.5847 | 10.51% | FAIL |

## Structural checklist

- [x] 11 uses Stitch section navigation, row cards and settings controls; filter rules list links to the editor; connected devices card is present.
- [x] 12 uses Stitch mobile preferences and account/security navigation with mobile header and sign-out action.
- [x] 20 uses Stitch signature list/editor/preview plus existing out-of-office editor and API handlers.
- [x] 25 uses settings section navigation, system and nested personal folders, plus existing create/rename/move/delete handlers.
- [x] 26 renders in production App/Shell and opens the mailbox identity picker in the mock fixture.
- [x] No new CSS files or legacy selectors. The prior R5a commit removed 12 legacy selector rules for the obsolete fixed-width settings layout; this continuation adds none.
- [x] R5b MFA, device token, Sieve/rules editor and password/session components were not modified in this continuation.

## Deviations

- All five screens fail the full-screen SSIM target; each sheet records the remaining difference. Screen 12 retains the shell's mobile sign-out strip in addition to the settings action. Screen 20's signature and OOO cards and screen 25's folder controls still differ in sizing/placement from Stitch.
- Screen 26 opens the identity picker with mocked identities, but the reference also shows the inbox list behind the compose surface. The production compose route is rendered in App/Shell without that simultaneous inbox pane, which accounts for substantial SSIM loss.
- `pnpm --filter webmail lint` exits 0 with three existing `react(refs)` warnings in `ComposerView.tsx` from merged R3 work.
