# R8a owner QA evidence

## Fixes

1. **Inbox panes and splitter:** the grid held its first track at 380px while `MessageList` changed only its own width. `InboxLayout` now drives the first grid track from `listWidth`; existing pointer, keyboard, reset, and window resize handling continue to clamp the width. `InboxLayout.test.tsx` checks the configured grid width.
2. **Reader width and mobile footer:** the reading content and body had 3xl/prose width caps. They now fill the reader width with the existing horizontal padding. `SanitizedMessageBody` already sets its iframe to `width: 100%`. The mobile scroll area now reserves 5rem plus the safe-area inset below message content and attachments.
3. **Contacts columns:** fixed 380px list and centered 2-column field cards caused the uneven detail pane. The desktop grid now gives the list a bounded flexible track and detail cards use a fluid auto-fill grid aligned under the contact header.
4. **Settings, calendar, and contacts scrolling:** the settings root used `min-h-full` in Shell's clipped main; it now owns a full-height vertical scroll area, with the settings section aside hidden on compact viewports. Calendar now has a bounded full-height root; contacts already uses bounded columns with independently scrollable list and detail areas.
5. **Landscape compact mode:** Shell now selects compact navigation at widths below 768px or heights at or below 500px. Matching Tailwind `md` and `max-md` variants use the same width/height conditions.

## Screenshots

Screens are captured from the Vite app with the Playwright/Edge CDP repository capture script.

- Inbox and contacts at 1920×1080, 1280×800, 1024×768, 915×412, 390×844, and 360×800: `inbox-*.png`, `contacts-*.png`.
- Contacts header follow-up at 1920×1080: `contacts-1920x1080.png`. The header container now spans the detail pane, with actions right aligned and a full-width divider.
- Inbox list width set to 560px in localStorage before app load: `inbox-list-560.png`.
- Gate captures: `01.png`, `02.png`, `03.png`, `04.png`, `05.png`, `06.png`, `07.png`, `11.png`, `13.png`.
- Screen 12 previously appeared stuck because the visual runner expected “Preferencias”, while the production mobile settings screen displays “Configuración”; it also accepted Shell text before settings loaded. The capture now waits for `.settings-page` and verifies “Configuración”; `12.png` is the valid completed settings view.

## Visual gate SSIM

Before values are from `ui/v2.7-build/visual/final/README.md`; after values are from `report.md` in this run. Screen 12 has no valid after capture for the reason above.

| Screen | Before | After | Change |
|---|---:|---:|---:|
| 01 | 0.7087 | 0.7087 | 0.0000 |
| 02 | 0.9067 | 0.9067 | 0.0000 |
| 03 | 0.9102 | 0.9102 | 0.0000 |
| 04 | 0.8300 | 0.8300 | 0.0000 |
| 05 | 0.6438 | 0.6438 | 0.0000 |
| 06 | 0.8236 | 0.8236 | 0.0000 |
| 07 | 0.7872 | 0.7872 | 0.0000 |
| 11 | 0.7265 | 0.8093 | +0.0828 |
| 12 | 0.8525 | 0.8458 | -0.0067 |
| 13 | 0.8246 | 0.7722 | -0.0524 |

Screen 11 improved after settings layout changes. Screen 12 changed by less than 0.01 after correcting the capture expectation and waiting for settings content. Screen 13 fell by 0.0524 because its header and bottom divider now span the full detail pane, as requested; the 1920px capture shows the right-aligned actions and full-width divider. Screen 01/05 remain below the existing visual SSIM threshold; the 1280px gate capture has only 380px of message-list width, so the requested fluid reader expansion is primarily evidenced by the wide viewport screenshots.

## Verification

- `pnpm --filter webmail build` — passed.
- `pnpm --filter webmail exec vitest run src/tests/InboxLayout.test.tsx src/tests/Shell.test.tsx` — 7 passed.
- `pnpm --filter webmail lint` — exit 0, with existing warnings in `scripts/build-final-gallery.mjs` and `ComposerView.tsx`.
- Full `pnpm --filter webmail test` — 115 passed, 2 failed in pre-existing `DraftComposer.test.tsx` cases that look for an accessible button named “From”; composer files were outside this task scope.
- `pnpm --filter webmail visual -- compare --run r8a` — report in `report.md`; screen 12 SSIM 0.8458 (baseline 0.8525).
