# R8b visual run

Captured the requested visual gate screens against Vite on port 5192. Screens 01, 05, 07, 09, and 28 are 1280×1080; screen 27 is 390×884. Full comparison data is in `report.json` and `report.md`.

Additional dark-mode captures are `html-email-dark-desktop.png`, `html-email-dark-mobile.png`, `install-sheet-dark.png`, `mobile-inbox-search-update-banner.png`, and `settings-install-row.png`. `contrast.md` contains the contrast audit and before/after findings.

| Screen | Before SSIM | R8b SSIM | Diff | Result |
|---|---:|---:|---:|---|
| 01 | 0.7087 | 0.7087 | 9.65% | FAIL |
| 05 | 0.6438 | 0.6059 | 15.76% | FAIL |
| 07 | 0.7872 | 0.7872 | 4.33% | PASS |
| 09 | 0.7690 | 0.7613 | 7.71% | PASS |
| 27 | 0.3589 | 0.3615 | 24.73% | FAIL |
| 28 | 0.6435 | 0.6414 | 23.63% | FAIL |

Screen 05 drops by 0.0379 because the message HTML now renders on a white, dark-text canvas in dark mode; this is the deliberate reader legibility fix requested by QA. The other scores change by less than 0.03.
