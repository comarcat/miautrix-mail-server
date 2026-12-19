# Webmail capture runner

`capture.mjs` uses Microsoft Edge's Chrome DevTools Protocol (CDP) over the built-in Node.js
`WebSocket` API. It has no package dependencies; use Node.js 22 or newer. Set `EDGE_PATH` or pass
`--edge` if Edge is installed outside the Windows default path.

The viewport is set with `Emulation.setDeviceMetricsOverride` before navigation and React mounts.
Mobile PNGs are real 390×884 viewports, never a mobile page embedded in a desktop iframe. After
navigation, the runner waits for the optional `readySelector`, `document.fonts.ready`, and two
animation frames. It checks the DOM language/theme/viewport, PNG signature/dimensions/non-empty
bytes, and propagates Edge, navigation, selector, timeout, and screenshot failures as a non-zero
exit. Each capture gets its own temporary Edge profile under the OS temp directory, which is
removed only after Edge exits and only when the resolved path is under that temp directory.

## Capture-list shape

`--list` accepts a JSON array:

```json
[
  {
    "name": "e5-contacts-mobile-es-dark",
    "query": "e5-preview=1&e5-screen=detail",
    "width": 390,
    "height": 884,
    "language": "es",
    "theme": "dark",
    "expectText": "Contactos",
    "readySelector": "main.app-content section[aria-label]"
  }
]
```

`language`/`theme` may be omitted when the query already contains `lang`/`e1-lang` and
`theme`/`e1-theme`; they default to Spanish/light. The default list labels the five surfaces E2
mail, E3 compose, E4 calendar, E5 contacts, and E6 settings across ES/EN, light/dark, and both
viewports. Use `--base`, `--out`, `--list`, `--edge`, and `--timeout-ms` to run a focused matrix.

## Reference visual gate

Start Vite (`pnpm --filter webmail dev`) and from the repository root run:

To avoid port clashes, run a dev server on your own port (e.g. `pnpm --filter webmail exec vite --port 5181 --strictPort`) and pass `--base http://localhost:5181/` to `visual -- capture`.

```powershell
pnpm --filter webmail visual -- capture --screens 01,02,05,06,07,08,09,10,11,12,13,14 --run baseline
pnpm --filter webmail visual -- compare --run baseline
```

Reachable fixture routes are captured at the PNG's exact dimensions; pending screens are reported
and skipped. Outputs land in `ui/v2.7-build/visual/<run>/`: per-screen heatmaps, `sheet-NN.png`
(reference | build | diff), `report.json`, and `report.md`. Adjust viewport-independent comparison
settings and screen reachability in `visual-config.json`. The initial gate blurs both inputs by 2px,
uses pixelmatch threshold 0.1, and passes at SSIM ≥ 0.85 with ≤ 12% differing pixels. Recalibrate
these provisional limits against the rebuilt shell before treating them as final.
