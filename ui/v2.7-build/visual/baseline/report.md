# Visual comparison: baseline

Blur radius 2px; pixelmatch threshold 0.1; pass requires SSIM ≥ 0.85 and diff ≤ 12%.

Calibration on reference 01: a synthetic 1px horizontal shift scored SSIM 0.9910; reference 01 compared with different screen 05 scored SSIM -0.0756. The shift score is above the SSIM gate, while the cross-screen score is below it. These probes show the chosen threshold separates capture noise from a different screen; keep the 0.85/12% values provisional and recalibrate against the rebuilt shell.

| Screen | SSIM | Diff | Reachability | Result |
|---|---:|---:|---|---|
| 01 | 0.4870 | 14.79% | reachable | FAIL |
| 02 | 0.5152 | 14.47% | reachable | FAIL |
| 03 | — | — | pending | PENDING |
| 04 | — | — | pending | PENDING |
| 05 | 0.5244 | 13.74% | reachable | FAIL |
| 06 | 0.5103 | 17.64% | reachable | FAIL |
| 07 | 0.6540 | 6.40% | reachable | FAIL |
| 08 | 0.5331 | 13.00% | reachable | FAIL |
| 09 | 0.6750 | 8.29% | reachable | FAIL |
| 10 | 0.4843 | 15.80% | reachable | FAIL |
| 11 | 0.7060 | 6.00% | reachable | FAIL |
| 12 | 0.6412 | 10.33% | reachable | FAIL |
| 13 | 0.7049 | 8.08% | reachable | FAIL |
| 14 | 0.6312 | 11.53% | reachable | FAIL |
| 15 | — | — | pending | PENDING |
| 16 | — | — | pending | PENDING |
| 17 | — | — | pending | PENDING |
| 18 | — | — | pending | PENDING |
| 19 | — | — | pending | PENDING |
| 20 | — | — | pending | PENDING |
| 21 | — | — | pending | PENDING |
| 22 | — | — | pending | PENDING |
| 23 | — | — | pending | PENDING |
| 24 | — | — | pending | PENDING |
| 25 | — | — | pending | PENDING |
| 26 | — | — | pending | PENDING |
| 27 | — | — | pending | PENDING |
| 28 | — | — | pending | PENDING |
| 29 | — | — | pending | PENDING |
| 31 | — | — | pending | PENDING |
