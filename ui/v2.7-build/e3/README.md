# E3 — Composer captures

Capturas visuales del compositor E3 tras el arreglo responsive/contraste, tomadas en desarrollo
con `?mockComposer=1`. El asunto y el cuerpo son datos mock, no mensajes de producción.

- Worktree/código capturado: `v27-e3-compose`, base `b318abb6c5390aacea293209f28cefa8e2920971` más un diff CSS sin commit en `webmail/src/webmail.css`.
- Página: `http://127.0.0.1:5177/?mockComposer=1`.
- Matriz: escritorio y móvil; tema claro y oscuro; idioma español e inglés.
- Viewports y PNG comprobados: escritorio `1280×1024` (1×), móvil `390×884` (1×). Ocho PNG legibles y con dimensiones exactas.
- `document.documentElement.lang` coincidió con `es`/`en`; en oscuro `.dark` estaba activo y en claro inactivo.
- El texto mock del editor y los controles estaban renderizados al capturar, tras esperar `document.fonts.ready` y dos animation frames.

## Reproducción

Con Vite sirviendo la página anterior, abre la URL en Orca. Para cada variante, configura
`localStorage` (`miautrix.lang` = `es` o `en`; `miautrix.theme` = `light` o `dark`) y recarga.
Después de cargar, aplica el viewport indicado con `orca viewport` (usa `--mobile` en el
viewport móvil), espera `document.fonts.ready` y dos animation frames, y guarda con
`orca screenshot`. Comprueba que el archivo PNG mida exactamente lo indicado arriba. El compositor se habilita por el query
`mockComposer=1`; es una vista mock de desarrollo.

## Hallazgos visuales

- En móvil, el selector «De / From» ocupa 286 px y muestra parte del valor seleccionado.
- Cc y Cco/Bcc quedan completos y accesibles en una línea móvil separada. Se hizo click real en
  Cco y apareció el textbox Cco; el documento mantuvo `scrollWidth=390` en viewport 390.
- Contactos/Contacts usa el token `--primary` según el tema. En dark se observó texto
  `rgb(176, 200, 235)` sobre card `rgb(0, 15, 33)`; en light `rgb(0, 15, 34)` sobre blanco.
- En escritorio, los controles y el cuerpo caben en el viewport; queda bastante espacio vacío
  alrededor del panel. No se detectó recorte del cuerpo ni del pie en las ocho capturas.

## Verificación E3

- `pnpm --filter webmail test`: 50/50 passed.
- `pnpm --filter webmail build`: exit 0.
- `pnpm --filter webmail lint`: exit 0, 18 advertencias existentes del paquete.

## Revisión del arnés E1

Leído en `webmail/scripts/capture.mjs` del worktree E1 (`v27-e1-base`):

- Líneas 19–25 etiquetan Compose como `e2-compose`; Contacts y Calendar aparecen como E3.
- Líneas 27–46 generan únicamente ES: escritorio claro/oscuro y móvil claro. No cubren EN ni
  la matriz móvil oscura.
- Líneas 116–123 montan la vista móvil en un `iframe` de 390×884 dentro de una ventana de
  1280×1024. Así, el PNG resultante es el marco de escritorio, no un PNG de viewport móvil.
- Líneas 131–140 comprueban el código de salida de Edge e imprimen la ruta, pero no verifican
  que exista un PNG legible ni sus dimensiones tras una salida 0.

La carpeta `index.html` compara cada captura con las referencias Stitch 07 (web) y 08 (móvil).
