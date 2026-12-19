# R5a settings acceptance report

Branch: `comarcat/v27r-r5`  
Visual run: `r5`, captured from the real app at `http://localhost:5185/`  
Visual policy: SSIM ≥ 0.75 and diff ≤ 12%; scores below the strict 0.85 gate are accepted only with the structural checklist and listed remaining differences.

## Per-screen results

| Screen | SSIM | Diff | Policy result | Evidence |
|---|---:|---:|---|---|
| 11 | 0.8801 | 3.74% | Pass | [sheet](sheet-11.png) |
| 12 | 0.8520 | 4.06% | Pass | [sheet](sheet-12.png) |
| 20 | 0.7832 | 5.40% | Conditional pass | [sheet](sheet-20.png), [cropped sheet](cropped-sheet-20.png) |
| 25 | 0.8052 | 4.95% | Conditional pass | [sheet](sheet-25.png), [cropped sheet](cropped-sheet-25.png) |
| 26 | 0.5374 | 9.75% | Approved deviation | [sheet](sheet-26.png), [cropped sheet](cropped-sheet-26.png) |

Screen 26’s cropped comparison is 0.5749 SSIM and 9.64% diff (cropped build/reference images are in the linked sheet). The reference shows a compose popup over the inbox. The production compose view is full page on desktop; the coordinator directed this task to keep that real production layout and prohibited a DEV-only overlay, so the approved deviation remains below the 0.75 visual target.

## Structural checklist

- [x] The production Settings view renders the rebuilt general, signature, folder, device, and out-of-office panels.
- [x] Viewport layout uses responsive Tailwind breakpoints; settings and identity components contain no `visual_screen`, `readPreviewFixture`, `stitchFixture`, or `visualIdentityPicker` switches.
- [x] Folder deletion uses the production `ConfirmDialog`; the screen 25 mock opens that dialog without deleting the folder.
- [x] Visible settings copy uses English and Spanish i18n keys; UI icons resolve through `components/ui/icons.ts` to Lucide.
- [x] Screen 12 has one mobile sign-out row inside the production settings list, wired to the logout handler; the shell duplicate is removed.
- [x] Screen 20 has the production signature CRUD panel, out-of-office Sieve vacation panel, editor toolbar, default marker/switch behavior, and header toggle.
- [x] Screen 25 uses the real folder list and confirmation dialog with the reference edit/delete fixture state.
- [x] Screen 26 uses the real production composer; the identity picker opens from state seeded by the development mock.
- [x] Each rebuilt settings component has a render and interaction test: general settings, signatures, folders, out of office, connected devices, and mobile sign out.
- [x] Existing assertions were retained; only selectors were updated for the new controls.

## Remaining visible differences

- Screen 20’s production settings navigation includes the real Folders section, which is absent from that Stitch reference; the Flag Alerts section is included because the feature and API exist. These extra rows shift the active signatures row down.
- Screen 25’s navigation also includes real Devices and Flag Alerts sections that are absent from its reference.
- Screen 26 keeps the full-page production composer instead of the reference popup over the inbox, as noted above.
- The remaining screens differ in icon shape and small font/spacing details.

## Verification

- `pnpm --filter webmail test` — passed: 28 files, 106 tests.
- `pnpm --filter webmail build` — passed: `tsc -b && vite build`.
- `pnpm --filter webmail lint` — passed with three existing `ComposerView.tsx` React ref warnings (lines 515 and 525); no lint errors.
- Legacy CSS selectors removed in this follow-up: 0; no `legacy.css` selectors were added or changed.

Step 5 commit: `806324d` (`Port settings layouts to Stitch references`).
