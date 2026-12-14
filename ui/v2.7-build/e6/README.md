# Evidencia E6 — ajustes, acceso y seguridad

Estado al 2026-12-14. Worktree `v27-e6-settings`, rama `comarcat/v27-e6-settings`. E6 quedó comprometido en `a146f98` y fast-forwarded a `v27-integration` desde E3 `1f52ce9`. Esta documentación corresponde a la evidencia de ese port.

## Alcance portado

- Login 03/04: formulario, preferencias, estados visuales de MFA y clases responsive/tokens claro-oscuro.
- Ajustes 11/12: General y navegación móvil lista→detalle.
- Seguridad 16/31: flujo de configuración MFA de dos pasos y cambio de contraseña.
- Dispositivos 18: lista y modal de token de un solo uso.
- Firmas/fuera de oficina 20; reglas 21; carpetas 25.
- El modelo/API de producción no se cambió. La pantalla Carpetas ya usaba Tailwind y no se modificó en este port.

## Capturas

Las capturas se hicieron con Orca sobre el Vite de este worktree (`http://localhost:5177/`), después de `document.fonts.ready` y dos `requestAnimationFrame`. Viewports exactos: desktop 1280×1024 y móvil 390×884. Hay 32 PNG: ocho estados de Ajustes (ES/EN × claro/oscuro × desktop/móvil), muestras de cada panel desktop claro, y estados representativos de Login/MFA, password, devices/token y paneles en español oscuro. La matriz de ocho corresponde a Ajustes; Login tiene muestras representativas, no una matriz de ocho.

Los ajustes usan `?mock=1&view=settings&lang=es|en&theme=light|dark`. Para la muestra de enrolamiento MFA se añadió `mfa=setup` al fixture DEV, se pulsó «Configurar autenticación» y se completó el paso de verificación con el código de prueba `123456`. La muestra MFA de Login usa una respuesta `mfa_required` falsa instalada en el contexto de esa pestaña Orca. El token de dispositivo (`dev-only-one-time-token`), la clave TOTP, código de recuperación, cuenta y URLs localhost son datos de demostración. No son credenciales ni datos de producción.

La verificación de estado comprobó dimensiones, `document.documentElement.lang`, clase `.dark`, ancho de viewport y `scrollWidth` para las muestras revisadas. La lista móvil General y Login MFA midieron 390 px sin desbordamiento horizontal. La vista desktop de reglas midió 1280 px; el valor largo del nombre se ve truncado por el ancho del input, pero permanece en el control editable. El modal de dispositivo, QR y acciones caben en desktop.

## Verificaciones

- `pnpm --filter webmail test`: 54/54.
- `pnpm --filter webmail build`: exit 0; Vite muestra el aviso de chunk >500 kB.
- `pnpm --filter webmail lint`: exit 0; 10 warnings en `WebmailApiClient.test.ts`, `SanitizedMessageBody.tsx` e `InboxView.tsx`.
- `git diff --check`: limpio.
- Se inspeccionó `webmail/dist/assets` tras build de producción: no aparecen las cadenas sentinel `dev-only-one-time-token`, `JBSWY3DPEHPK3PXP`, `MAUI-TRIX-2027` ni `Elena Vargas`.

No se probó exhaustivamente la funcionalidad de E6 ni se revisó cada estado de cada pantalla. Capturas, datos y flujos de autenticación/MFA son locales de desarrollo. No se integró E6 ni se hizo deploy.

## Comparación

El índice incluye enlaces a las referencias Stitch 03, 04, 11, 12, 16, 18, 20, 21, 25 y 31.

