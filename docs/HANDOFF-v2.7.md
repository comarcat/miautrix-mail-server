# HANDOFF v2.7: nueva UI del webmail (en curso)

Fecha: 2026-12-14. Estado: **en pausa por cupo semanal; todos los workers terminaron su turno, no hay nada corriendo**. El dueño revisa el sábado 2026-12-19.

## Decisiones del dueño (vinculantes)
- La 2.7 es **solo UI**: webmail sobre la API existente. Sin cambios de servidor, sin migraciones.
- Todo lo que necesite servidor pasa a la **2.8**, incluidas la revisión de ediciones (se mantienen 4: Community, Standard, Enterprise, MSP) y la personalización de marca. Lista completa en `docs/PLAN-v2.7.md` ("Pasa a la 2.8").
- Idioma ES/EN en Ajustes (en 2.7 se guarda en el dispositivo).
- Plan: `docs/PLAN-v2.7.md`. Diseño: `ui/v2.7-stitch/` (31 pantallas, `DESIGN.md`, revisión en `ANALISIS.md`). Proyecto Stitch "Miautrix Webmail PWA" (id 13943730707049118549; la API de Stitch no permite generar pantallas en este proyecto, solo leer).
- Commit con diseño y plan: `3f79676` (en `main` y `origin/main`).

## Forma de trabajo
- El arquitecto (Claude) revisa; el código lo escriben workers de Orca: Codex `gpt-6-luna`, esfuerzo medio.
- Run de Orca: `run_d8dc063d1049`. Specs y reglas comunes: `%TEMP%\2\claude\s\187861056764\scratchpad\v27\` (`common.md`, `e*-full.md`, `*-continue*.md`). Si el scratchpad se borró, las reglas están resumidas aquí y en `docs/v2.7-ui-conventions.md` (rama `v27-integration`).
- Regla visual clave (aprendida): los workers deben **portar el HTML de Stitch** (`ui/v2.7-stitch/NN-*.html`) a JSX conservando las clases Tailwind. Las aproximaciones con CSS viejo salieron mal.
- Los workers de Codex tienden a entregar parcial: pedir el trabajo en pasos numerados con un commit por paso y revisar las capturas antes de aceptar.
- El sandbox de los workers no puede abrir Edge headless. Las capturas las corre el arquitecto con el arnés (ver E1).

## Ramas (locales, nada subido salvo `main`)
| Rama / worktree | Contenido | Estado |
|---|---|---|
| `v27-integration` | E1 base aceptado + fix de tokens (`e12f682`) | Base para todos |
| `comarcat/v27-e1-base` (`orca/workspaces/miautrix-mail-server/v27-e1-base`) | E1 + arnés de capturas en curso | Ver abajo |
| `v27-e2-mail` worktree | E2 correo | En curso |
| `v27-e3-compose` worktree | E3 redacción (`9e50536`, `b318abb`) | Entregado; falta revisión visual |
| `v27-e6-settings` worktree | E6 ajustes + login | En curso (port de Stitch) |

## Estado por bloque
- **E1 base: aceptado.**
  - Tailwind v4 compilado con los tokens del diseño (nombres idénticos a Stitch), variante `dark:`, CSS viejo remapeado a la paleta nueva.
  - Fuentes locales vía @fontsource, i18n ES/EN propio (`webmail/src/i18n`), `brand.ts`, shell responsive con navegación inferior, primitivas en `components/ui`.
  - Arnés de capturas **entregado en `255fe7d`** (rama `comarcat/v27-e1-base`, todavía sin revisar ni pasar a `v27-integration`). Uso: `pnpm --filter webmail dev` y luego `node webmail/scripts/capture.mjs --out ui/v2.7-build/<bloque>`. Contenido: Modo DEV `?mock=1` con fixtures y deep links (`view`, `section`, `theme`, `lang`), más `webmail/scripts/capture.mjs`. Al terminar: hacer fast-forward de `v27-integration` y avisar a E2/E3/E6.
- **E2 correo: pausado** (último reporte 2026-12-14: `6e82093`, `6b22173`, `6606c6c`; 51 pruebas, lint de mail limpio, capturas en `ui/v2.7-build/e2/`. En `v27-integration` no había Aceptar/Rechazar de iMIP en el correo, así que no se perdió nada. Falta: dejar `InboxView` (aún 1.600+ líneas) como contenedor delgado y el port completo de Stitch. Reanudar con `orca orchestration send --to dispatch:ctx_00aa3efd995b`).
  - Hecho: paginación con cursor, búsqueda en el servidor, buzones compartidos con solo lectura, acciones de lectura, visor de adjuntos, acciones masivas.
  - Falta: terminar de dividir `InboxView`, portar el markup de Stitch (01/02/05/06/15/22/23/24), traducir textos viejos, corte de fecha en móvil y conservar Aceptar/Rechazar de invitaciones si ya existían.
- **E3 redacción: entregado, pendiente de revisión visual.** Chips, identidad y firma, texto plano, arrastrar adjuntos, descartar con confirmación, ES/EN, 50 pruebas. Pasa a 2.8: reenviar con adjuntos originales y límite de tamaño expuesto.
- **E6 ajustes + login: pausado** (último reporte 2026-12-14: Stitch portado en carpetas, menú de ajustes y MFA en `14f9f3e`, `f3241ef`, `268d8ea`; 49 pruebas OK. Falta portar contraseña, dispositivos, reglas, firmas/fuera de oficina, alertas y login, y regenerar capturas. Reanudar con `orca orchestration send --to dispatch:ctx_98395b38933f`).
  - Hecho (funcional): menú único, carpetas CRUD, contraseña, MFA en dos pasos, dispositivos (token una vez, QR sin token), reglas con carpetas reales, firmas sanitizadas, fuera de oficina, textos traducidos.
  - Falta: portar el markup de Stitch (las capturas salían con el estilo viejo), móvil lista → detalle y login con el diseño 03/04.
  - Pasa a 2.8: contraseñas de aplicación, firma por identidad y fechas de fuera de oficina.
- **E4 calendario, E5 contactos, E7 PWA, E8 pruebas: no iniciados.**

## Próximos pasos (para el siguiente agente)
1. Leer los reportes finales de los workers activos: `orca orchestration check --run run_d8dc063d1049 …` o `orca orchestration inbox --terminal run:run_d8dc063d1049 --limit 50`.
2. Cuando E1 entregue el arnés: revisar, mover `v27-integration` a ese commit y correr `capture.mjs` para E2, E3 y E6. Comparar con `ui/v2.7-stitch/png/`.
3. Aceptar o devolver cada bloque. Al aceptar, mergear su rama en `v27-integration` (orden sugerido E6 → E3 → E2; conflictos probables en `App.tsx` y `i18n/*.ts`).
4. Lanzar E4 + E5 en paralelo, luego E7 (PWA: manifest, instalación con variante iPhone, avisos) y E8 (QA ES/EN, claro/oscuro, 390/1280).
5. Release: `pnpm --filter webmail lint/test/build`, CHANGELOG `## [Unreleased] — v2.7`, merge a `main` y deploy solo con orden del dueño (`deploy-release.ps1 -DryRun` y luego el real, sin migraciones).

## ITFlow (solo `itflow-mail`, proyecto 2, solo notas, nunca resolver)
- Ticket 19 (MST-15, 2.7 definición): nota 104.
- Ticket 20 (MST-16, 2.7 desarrollo): notas 105 (#1) y 108 (#2). La siguiente es la #3, op id `itf-p2-v27-t20-n3`, con horas, agente y modelo.
- ITFlow agrega solo una línea "MCP-REF" a cada nota; no la escribimos nosotros.

## Cierre de documentación — 2026-12-16

- UI 2.7 integrada en `e422e47`; los reportes locales registran 96 pruebas, build y lint en verde. No se repitieron en este cierre documental.
- Preview temporal publicado y verificado en `https://mail.miautrix.tech/qa-v27/` bajo la excepción aprobada. Smoke manual en Chrome del dueño: “Veo el buzón correctamente” (2026-12-16 01:04:37 UTC). Esto solo confirma visualización del buzón; búsqueda, adjuntos, calendario, contactos, MFA, envío e instalación/actualización PWA siguen pendientes de feedback/prueba.
- `docs/itflow-pending/qa-real-20261215.txt` y su README son borradores offline; `itf-p2-v27-t20-n4` sigue **PENDIENTE NO ENVIADO**. No registrar un resultado de QA completa.
- El repositorio principal continúa en `main`; no se creó ni se encontró un PR abierto para v2.7 (solo se comprobó previamente la lista abierta vacía). Este commit es documental local: no hacer push a `main`, no mergear ni declarar release.
- La raíz productiva no cambió según el informe de publicación: 185 hashes del preview coinciden y el `index.html` raíz conserva su hash. Los logs de Nginx/referrer no se verificaron.

Siguiente paso: recoger el feedback manual pendiente, cubrir los flujos indicados y después preparar una rama/PR de revisión; no presentar este handoff como aprobación de release.
