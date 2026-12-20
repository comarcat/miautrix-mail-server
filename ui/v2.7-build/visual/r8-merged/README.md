# R8 merged verification

The merge keeps R8a's `useCompactLayout()` and the matching Tailwind `compact`/`desk`/`wide-desk`/`extra-desk` variants. No responsive `md:`, `max-md:`, `lg:`, or `xl:` utility variants remain in `webmail/src` (the grep only matches unrelated `*-md`/`*-lg` design tokens). The mobile header uses R8b's content-driven minimum height and gap. Settings has one install row, and the wide/mobile layout variants remain gated by the compact query.

## Visual gate

Captured with `pnpm --filter webmail visual -- capture --screens 01,05,07,09,11,12,13,27,28 --run r8-merged --base http://localhost:5191/`, then compared with `pnpm --filter webmail visual -- compare --run r8-merged`.

| Screen | Before SSIM | Merged SSIM | Change |
|---|---:|---:|---:|
| 01 | 0.7087 | 0.7087 | +0.0000 |
| 05 | 0.6438 | 0.6694 | +0.0256 |
| 07 | 0.7872 | 0.7872 | +0.0000 |
| 09 | 0.7690 | 0.7541 | -0.0149 |
| 11 | 0.7265 | 0.7221 | -0.0044 |
| 12 | 0.8525 | 0.7443 | -0.1082 |
| 13 | 0.8246 | 0.7741 | -0.0505 |
| 27 | 0.3589 | 0.3615 | +0.0026 |
| 28 | 0.6435 | 0.6414 | -0.0021 |

Screens 12 and 13 dropped by more than 0.03. Screen 12 now renders the complete settings section list so every section is reachable on mobile; the additional rows account for its visual difference. Screen 13 reflects the owner-requested fluid detail header/field layout and compact responsive spacing. The 01/05 desktop inbox scores remain below the gate, as they were at baseline.

Additional Playwright captures: `html-email-dark-desktop.png`, `html-email-dark-mobile.png`, and `mobile-inbox-search-update-banner.png`. Both email screenshots show the dark HTML canvas; the banner capture shows the compact stacked header with the update banner.

## Checks

- `pnpm --filter webmail test`: 31 files, 127 tests passed.
- `pnpm --filter webmail build`: passed; generated `dist/version.json` with a build id.
- `pnpm --filter webmail lint`: exited 0 with existing warnings in `build-final-gallery.mjs` and ComposerView refs.
