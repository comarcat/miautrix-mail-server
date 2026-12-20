# R8 review evidence

Compact behavior uses `COMPACT_LAYOUT_QUERY` in JS and matching Tailwind `compact`/`desk`/`wide-desk`/`extra-desk` variants. Production CSS emitted the desktop example `@media (width>=768px) and (((height>500px)) or (orientation:portrait)){.desk\\:flex{display:flex}}`.

Landscape screenshots captured at both 915x412 and 844x390: calendar, contacts, settings, compose, and login. At both sizes the shell stays in compact navigation, calendar has no desktop sidebar, and the settings section list remains reachable on mobile.

Visual gate (`r8-review`) results against `visual/final`:

| Screen | Before SSIM | After SSIM | Change |
|---|---:|---:|---:|
| 01 | 0.7087 | 0.7087 | +0.0000 |
| 05 | 0.6438 | 0.6438 | +0.0000 |
| 07 | 0.7872 | 0.7872 | +0.0000 |
| 11 | 0.7265 | 0.8093 | +0.0828 |
| 12 | 0.8525 | 0.7443 | -0.1082 |
| 13 | 0.8246 | 0.7722 | -0.0524 |

Screen 12 now loads and shows all settings section links on mobile, addressing the prior stuck loading state; its visual score dropped because the complete mobile section list is present. Screen 13's drop reflects the compact responsive utility conditions in the contacts layout. Screens 01 and 05 remain below the visual gate as in the baseline.

`pnpm --filter webmail build` passed. `pnpm --filter webmail lint` passed with existing warnings. `pnpm --filter webmail test` passed 116/118; the two failures are the DraftComposer “From” accessibility-name expectations and are owned by the parallel DraftComposer fix.

Landscape evidence files: `calendar-915x412.png`, `calendar-844x390.png`, `contacts-915x412.png`, `contacts-844x390.png`, `settings-915x412.png`, `settings-844x390.png`, `compose-915x412.png`, `compose-844x390.png`, `login-915x412.png`, `login-844x390.png`.
