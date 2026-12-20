# PLAN v2.7: nueva UI del webmail (solo frontend)

Estado: CERRADA — v2.7.0 cerrada por el dueño el 2026-12-19 y unida a `main`. Ver [`HANDOFF-v2.7.md`](HANDOFF-v2.7.md) y [`HANDOFF-v2.7-rebuild.md`](HANDOFF-v2.7-rebuild.md).

## Regla de la versión
- La 2.7 es **solo UI**. No hay cambios en el servidor, ni migraciones, ni endpoints nuevos.
- Cada pantalla usa solo la API que ya existe (ver `docs/WEBMAIL-CAPABILITIES.md`, sección API).
- Si una parte del diseño necesita servidor, **no se muestra** en la 2.7: no se ven botones falsos, maquetas ni datos inventados. Esa parte pasa a la 2.8.
- El diseño de referencia está en `ui/v2.7-stitch/` (`DESIGN.md`, pantallas 01–31, `ANALISIS.md`).
- Deploy: solo el frontend del webmail, con el flujo normal (`deploy-release.ps1 -DryRun` y luego el real, sin `-RunMigrations`).

## Antes de empezar (dueño, en Stitch)
Correcciones de la revisión del 2026-12-14 (detalle en `ANALISIS.md`):
1. Un solo menú de Ajustes en todas las pantallas.
2. MFA en dos pasos: primero verificar el código, después mostrar los códigos de recuperación.
3. En Búsqueda, cambiar "SPF y DKIM válidos" por el sello de cada comprobación.
4. Detalle de evento sin ser organizador: "Quitar de mi calendario" en vez de "Eliminar".
5. Carpetas: añadir Borradores y Spam a las del sistema.
6. Instalar app: variante de iPhone con instrucciones.
7. Textos: quitar "Spam Suspect", "iMIP" y "Sieve" de la vista normal.
8. Reglas: opción "todas / cualquiera". Estados: añadir el error de red con Reintentar.

## Bloques de trabajo

### E1 Base
- Tokens del `DESIGN.md`: tema claro y oscuro, tipografía, espaciado, radios y animaciones.
- Tailwind compilado (sin CDN). Fuentes e iconos servidos desde nuestro servidor (sin Google Fonts).
- i18n ES/EN: todos los textos en catálogos `es` y `en`. El idioma inicial es el del navegador; la elección se guarda en el dispositivo. Guardarla en el servidor queda para la 2.8.
- Estructura responsive: cabecera con 4 secciones en escritorio y navegación inferior en móvil.
- La cabecera muestra el logo y el nombre por defecto desde una sola constante, para que la 2.8 los reemplace por la marca.
- Estados comunes: vacío, cargando, error de red con Reintentar y diálogos de confirmación.
- Separar `InboxView.tsx` (1.679 líneas) en componentes.

### E2 Correo (pantallas 01, 02, 05, 06, 15, 22, 23, 24, 26)
- Paginación con `limit` y `cursor`, y búsqueda en el servidor con `search` (ambos ya existen y no se usan).
- Filtros de búsqueda que el servidor ya permite (carpeta). Los que no permita se ocultan.
- Responder a todos, reenviar, archivar, mover, bandera, leído y no leído, y acciones sobre varios mensajes a la vez (selección múltiple en móvil).
- Mover a carpeta con la lista real de carpetas.
- Selector de buzón (propio y compartidos, con insignia "Solo lectura" que desactiva acciones) e identidad en "De:".
- Lectura en móvil.
- Visor de adjuntos: solo PDF e imágenes, en un marco aislado (`sandbox`). El resto, "Descargar".
- Imágenes remotas bloqueadas, con "Cargar" solo para ese mensaje.
- Sello SPF/DKIM/DMARC por comprobación **solo si la API ya devuelve el resultado**. Si no, se oculta y pasa a la 2.8.

### E3 Redacción (07, 08)
- Destinatarios como etiquetas (chips) con autocompletado de contactos.
- Modo texto plano y arrastrar adjuntos, con el límite del servidor.
- Firma automática según la identidad.
- Confirmar antes de descartar.

### E4 Calendario (09, 10, 17, 29)
- Vistas mes, semana (de lunes a domingo) y agenda.
- Crear y editar eventos, con invitados, disponibilidad y repetición.
- Detalle del evento con respuesta (Asistiré, Tal vez, No asistiré).
- Suscripciones existentes (`/calendar/subscriptions`).

### E5 Contactos (13, 14)
- Libretas Personal y Directorio, con detalle, crear, editar y borrar con confirmación.
- Exportar vCard si ya existe en la API. Si no, se oculta.

### E6 Ajustes (11, 12, 16, 18, 20, 21, 25, 31)
- General: idioma y tema.
- Carpetas: crear, renombrar, mover y borrar, con confirmación (la API ya existe).
- Seguridad: cambio de contraseña voluntario (`/auth/change-password`), y alta de MFA en dos pasos con códigos de recuperación.
- Dispositivos: token que se muestra una vez, perfil Apple, contraseñas de aplicación con "Revocar".
- Reglas: crear, editar (`updateSieveRule`), activar, desactivar y borrar. Las carpetas destino salen de la lista real.
- Firmas: lista, editor, predeterminada, firma por identidad y **vista previa sanitizada** (corrige el `dangerouslySetInnerHTML` actual). Fuera de oficina.

### E7 PWA (27, 28)
- `manifest` e iconos, y botón Instalar (Android y escritorio) más instrucciones para iPhone.
- Service worker solo para el código de la app (no guarda correo en el dispositivo).
- Avisos de "nueva versión, recargar", "sin conexión" y "sesión expirada".

### E8 Pruebas
- Revisar cada pantalla contra su captura de Stitch, en claro y oscuro, en ES y EN, a 390 px y a 1280 px.
- Tests, build y lint integrados pasan en `v27-integration`; build de producción ya no supera el aviso de chunk de 500 kB tras el code splitting E8.
- La galería E8 integra 47 filas matriz, 8 recapturas dirigidas post-fix, 8 variantes Login post-logo y evidencia manual de lectura móvil y recuperación lazy offline→online. Ver `ui/v2.7-build/integration/READMEQA.md` para límites exactos, incluyendo estados sin captura dedicada.
- El smoke de producción `/webmail/` valida manifesto/service worker y ahora logo `image/png` 200. La recuperación offline mantiene shell/nav/PWA y permite volver al cargar la app online.

## Estado de integración (2026-12-14)
- Worktree de integración: `C:/Users/miauadmin/orca/workspaces/miautrix-mail-server/v27-integration`, rama `v27-integration`.
- E2, E3, E4, E5, E6 y E7 están integrados; E8 lleva el harness de captura y lazy loading de Inbox, Composer, Contacts, Calendar y Rules. Shell, Login y Change Password siguen eager.
- Últimos gates de código integrados en `e422e47`: 96/96 webmail tests; build `/webmail` y lint exit 0. Entrada principal 357.39 kB; todos los chunks de vistas bajo 60 kB y sin aviso de chunk >500 kB. No aparecen sentinels de fixtures DEV ni rutas preview en los assets de producción comprobados. La revisión documental y los artefactos E8 se registraron en `73bbe5b`.
- No hay cambios de servidor, DB, migraciones ni endpoints de API. No se ha hecho merge a `main` ni deploy.

## Estado E8 (2026-12-15)
- Base: `v27-integration` en `e422e47` (sobre `9a56647`); Sol aceptó el alcance de UI como completo/casi-release, sujeto a revisión de QA contra backend real (sin formal sign-off de release).
- Se normalizó `BASE_URL` para logo (`/`, `./`, `/webmail`, `/webmail/`) y el bundle de producción con `WEBMAIL_BASE_PATH=/webmail` contiene `/webmail/images/LogoIcon.png`; el archivo está presente en `dist/images/`. E2 verifica la respuesta PNG servida bajo subruta y recaptura Login.
- Se localizó en ES/EN el botón de configuración iPhone/Mac. En Calendar week, chips usan colores de texto compatibles con superficies en ambos temas y padding mobile mejorado.
- Se añadió `ViewLoadBoundary` alrededor del área autenticada lazy dentro del shell: si un import falla, shell y avisos PWA permanecen, la guía indica reconexión y el botón de recarga se habilita online. Test unitario simula `React.lazy` rechazado.
- Gates tras cambios: 96/96 tests, build `/webmail` exit 0, lint exit 0, `git diff --check` exit 0; main entry 357.39 kB, feature chunks <60 kB, sin aviso >500 kB. Se añadió test parametrizado de normalización con cuatro valores base.
- E4 completó las 8 recapturas afectadas; contraste/localización pasan y semana mobile muestra solo 4–6 caracteres por celda de 7 columnas a 390 px, sin overflow horizontal de la página; Agenda conserva títulos completos. E2 completó el logo HTTP 200 PNG, 8 Login variantes y offline Contacts fallback→online reload→Contacts chunk HTTP 200.
- Scan producción ausente seis sentinels fixture y las claves DEV `pwaPreview`, `mock=e2`, `mockComposer`, `e4-preview=1`, `e5-preview=1`. Build main entry 357.39 kB; chunks de vistas <60 kB; no warning >500 kB ni imports dinámicos ineficaces.
- Pendiente: pruebas MFA contra cuenta/backend real, lifecycle de SW update-banner real, identity shared writable fixture, capturas dedicadas de E2 search/attachment/bulk y paneles individuales E6. Frame 30 se transfiere a 2.8. Sin cambios de servidor/API/DB, sin main ni deploy; no se afirma correo offline.

## Pasa a la 2.8 (cambios de código en el servidor)
- **Ediciones:** revisar las 4 (Community, Standard, Enterprise, MSP), los límites de cuentas y dominios, y los módulos bloqueados.
- **Marca:** sección "Personalización" en el admin, con logo, favicon y nombre (Enterprise: una marca; MSP: una por cliente).
- Idioma guardado en el perfil del usuario.
- Conversaciones (hilos).
- Varios calendarios propios con color, y compartir calendarios con permisos.
- Grupos de contactos.
- Notificaciones push y lectura sin conexión.
- Puntuación de spam y "confiar en remitente" guardado.
- Orden de las reglas.
- Lista de sesiones del webmail con cerrar sesión (confirmar si ya existe), e historial de contraseñas.
- "¿Olvidaste tu contraseña?". Mientras tanto se quita el enlace.
- Sesión en cookie `HttpOnly` en vez de `localStorage`.
- Carpetas virtuales (no leídos, con bandera) si la búsqueda del servidor no las cubre.
- Imágenes en las firmas.

## Ejecución
- El código lo escriben los workers Codex Luna medium en Orca. Yo reviso cada bloque.
- Orden: E1 → (E2, E3, E6 en paralelo) → (E4, E5) → E7 → E8.
- Seguimiento en ITFlow proyecto 2, en los tickets de la 2.7: solo notas, sin resolver.

## Estado de cierre documental — 2026-12-16

La UI integrada (`e422e47`) tiene 96 pruebas, build y lint reportados en verde. El preview temporal de QA está publicado en `/qa-v27/`; el dueño confirmó que ve el buzón en Chrome. Es un primer smoke visual manual, no una QA completa. Quedan pendientes feedback y validación de búsqueda, adjuntos, calendario, contactos, MFA, envío y ciclo de instalación/actualización PWA. El borrador ITFlow `itf-p2-v27-t20-n4` sigue **PENDIENTE NO ENVIADO**. La integración aún requiere revisión y un PR; no se ha abierto PR de v2.7 ni se ha autorizado un push a `main`.
