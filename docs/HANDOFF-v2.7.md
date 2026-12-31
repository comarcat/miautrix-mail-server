# HANDOFF v2.7.0: nueva UI del webmail + PWA

**Estado:** DESPLEGADA en producción el 2026-12-20 04:10 UTC como `v2.7.0-a1d5adc-202612200407`, cerrada por el dueño tras la QA en `/qa-v27/` (escritorio y Android, con la app instalada). `main` = `origin/main`. Sin migraciones, sin cambios de `.env` y sin cambios de servidor. Antes de cambiar de versión se sacó un backup de la base: `/opt/miautrix-mail/backups/20261220T041024Z_v2.6.0-570323f-202612131248.dump`. Rollback: v2.6.0 (`v2.6.0-570323f-202612131248`, `scripts/deploy-release.ps1 -Rollback`).

> **Actualización 2026-12-31:** v2.7.1 (hotfix de licencia y `/health`) y v2.7.2 (paquetes Community Windows/Linux, seeder) ya están desplegadas. Estado vigente en [`HANDOFF-v2.7.2.md`](HANDOFF-v2.7.2.md).

Este documento reemplaza el estado anterior (2026-12-14, `v27-integration`). El detalle de la reconstrucción está en [`HANDOFF-v2.7-rebuild.md`](HANDOFF-v2.7-rebuild.md) y el alcance en [`PLAN-v2.7.md`](PLAN-v2.7.md).

## Qué se entregó
- **Webmail nuevo** portado de las 31 pantallas Stitch (`ui/v2.7-stitch/`): shell nuevo (TopBar, Sidebar, BottomNav, MobileDrawer), Correo, Redacción, Calendario, Contactos, Ajustes, Seguridad/MFA, Login, PWA y avisos. Tailwind v4 con tokens de diseño, tema claro/oscuro, ES/EN.
- **PWA instalable** (manifest, iconos, service worker solo con assets versionados) y fila "Instalar app" en Ajustes. Avisos de sin conexión, sesión caducada y nueva versión.
- **Aviso de nueva versión** basado en `version.json` del bundle publicado (generado por un plugin de Vite y excluido del service worker). Corrige el bug del backlog de v2.6, en el que el aviso comparaba con el SHA del API y no se quitaba nunca.
- **Layout responsive** con una sola regla de modo compacto (`COMPACT_LAYOUT_QUERY` en `app/useCompactLayout.ts`, variantes Tailwind `compact`, `desk`, `wide-desk` y `extra-desk` en `styles/tokens.css`). El teléfono en horizontal usa la vista móvil.
- **Refresco asíncrono** de la lista y de los contadores: cada N minutos según el ajuste (5 por defecto) y después de enviar, eliminar, mover, archivar, marcar como spam o aplicar acciones masivas. Se pausa con la pestaña oculta o sin conexión, y descarta las respuestas viejas o de otra carpeta.
- **Tema oscuro legible:** los correos HTML se muestran sobre lienzo claro. Una auditoría automática de contraste (`webmail/scripts/`) da 0 problemas.
- `legacy.css` y `pwa.css` eliminados. Vistas con carga diferida; bundle principal de unos 332 kB.

## Verificación
- `pnpm --filter webmail test`: 141/141 (33 archivos). Build y lint correctos; las advertencias de lint son las preexistentes.
- Gate visual (SSIM ≥ 0.75, diff ≤ 12 %): galería en `ui/v2.7-build/visual/final/`, con las evidencias de las rondas R8 en `ui/v2.7-build/visual/r8*/`. La pantalla 26 (redacción a página completa) es una desviación aprobada. Las pantallas que quedaron por debajo del gate las aceptó el dueño en la QA en vivo.
- QA del dueño con datos reales en `/qa-v27/`: escritorio, Android en vertical y horizontal, y la PWA instalada en Android.
- 3 revisiones de código con Sonnet (layout, PWA/avisos y refresco); todos los hallazgos se corrigieron.

## Pasa a v2.8 (necesita servidor)
Lista de sesiones, grupos e importación de contactos, contraseña olvidada, colores y compartición de calendarios múltiples, orden de reglas, push real de notificaciones, contraseñas de aplicación, firma por identidad, fechas de fuera de oficina, reenvío con adjuntos originales, límite de tamaño de adjuntos expuesto, personalización de marca y revisión de ediciones. Detalle en `PLAN-v2.7.md` ("Pasa a la 2.8").

## Despliegue
- Hecho el 2026-12-20: dry run y luego despliegue real sin `-RunMigrations`. Verificado después: servicios `miautrix-mail` y `miautrix-mail-worker` activos, puertos SMTP/IMAP escuchando, `/` y `/health` con 200, y `/version.json` = `a1d5adc`.
- El preview `/qa-v27/` vivía dentro del directorio webmail del release v2.6.0. Con el release nuevo deja de estar publicado; ya no hace falta.
- Después de desplegar, los usuarios con la PWA o la pestaña abiertas verán el aviso "Hay una nueva versión", que se resuelve con Recargar.

## Registros
- Orca run `run_eafc6b936656` (worktrees `v27r-*`); las specs están en el scratch del chat de Orca `v27r/`.
- ITFlow: los borradores de notas para los tickets 19 y 20 están en `docs/itflow-pending/` (README con el orden de carga), pendientes de subir con `itflow-mail`. El dueño resuelve los tickets en la UI.
- Roles: código Orca Codex gpt-6-luna medium; decisiones Claude Opus; revisiones Claude Sonnet; lecturas Claude Haiku.
