# R8b visual run

Captured the requested visual gate screens at 1280×1080 (screen 27 at 390×884) against Vite on port 5192. The PNGs are `01.png`, `05.png`, `07.png`, `09.png`, `27.png`, and `28.png`; full comparison data is in `report.json` and `report.md`.

| Screen | Before SSIM | R8b SSIM | Diff | Result |
|---|---:|---:|---:|---|
| 01 | 0.7087 | 0.3880 | 21.01% | FAIL |
| 05 | 0.6438 | 0.3406 | 26.80% | FAIL |
| 07 | 0.7872 | 0.7872 | 4.33% | PASS |
| 09 | 0.7690 | 0.7690 | 6.35% | PASS |
| 27 | 0.3589 | 0.3615 | 24.73% | FAIL |
| 28 | 0.6435 | 0.5761 | 27.77% | FAIL |

The custom dark install sheet, HTML reader desktop/mobile, settings install row, and automated contrast audit were not captured in this run.
