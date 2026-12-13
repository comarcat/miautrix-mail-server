# Webmail — inventario de capacidades (base para el rediseño v2.7)

**Estado:** webmail de v2.6.0 (producción, main `fb01e73`), revisado en el código el 2026-12-13.
**Para qué sirve:** es la base del diseño de la UI de la v2.7: qué existe hoy, qué está a medias y qué falta.
Las referencias `archivo:línea` son relativas a `webmail/src/`. Lo marcado "(sin confirmar)" no se probó en ejecución.

Stack: React 19 + Vite + TypeScript. Sin router y sin librería de componentes ni de estado. Dependencias de UI: `qrcode.react`, `dompurify`; `lucide-react` está instalado pero no se usa.

---

## Resumen para diseño

| Área | Hoy | Lo más importante para 2.7 |
|---|---|---|
| Shell | 5 pestañas en la cabecera, sin URL por pantalla | Router/deep-links, navegación móvil |
| Correo | 3 columnas fijas; lista con ~50 mensajes; búsqueda solo local | Paginación, búsqueda en servidor, Reply All, hilos, acciones masivas |
| Lectura | HTML sanitizado en iframe; imágenes remotas bloqueadas | Insignia SPF/DKIM **falsa** (siempre "válido"); sin vista previa de adjuntos; sin iMIP en el mensaje |
| Redacción | Pantalla completa; editor básico de 8 botones | Chips y autocompletado; arrastrar archivos; corregir el bug de adjuntos |
| Contactos | Personal + directorio; formulario arriba | Tres botones de la barra son maquetas |
| Calendario | Mes/semana/día, invitaciones, RSVP, disponibilidad | Todo el día, zona horaria, varios días, serie vs. instancia |
| Ajustes | Una página larga con 10 secciones | Dividir en secciones; confirmaciones; idioma y tema |
| Transversal | No es responsive; sin tema oscuro; sin i18n; sin PWA | Todo esto es el núcleo de la 2.7 |

**Problemas de seguridad que se corrigen en la 2.7, sea cual sea el diseño:**
1. La insignia "SPF & DKIM Valid" se muestra siempre: el cliente fija `securityChecks` en `true` (`components/WebmailApiClient.ts:377`, `:412`). Le da al usuario información falsa.
2. La vista previa de firmas usa `dangerouslySetInnerHTML` sin sanitizar (`components/SieveRulesView.tsx:354`).
3. Los tokens de sesión se guardan en `localStorage`.
4. Las fuentes se cargan de Google Fonts por CDN (`webmail.css:2`).

---

## 1. Login y sesión

### Pantalla de login (`components/LoginView.tsx`)
- Formulario con email y contraseña (`:73-117`).
- El enlace "Forgot password?" apunta a `#forgot` y no hace nada (`:93`).

### MFA
- **Paso TOTP:** si el servidor responde `mfa_required`, aparece el campo "Authenticator code" y se puede alternar a un código de recuperación (`:33`, `:88`).
- **Enrolamiento forzado:** cuando el dominio lo exige, se muestran:
  - el QR y el secreto;
  - el campo de código de verificación;
  - los códigos de recuperación, una sola vez, sin botón de copiar ni descargar (`:34`, `:118-120`).
- Tras enrolar, el aviso "MFA enrolled…" sale con estilo de error (`:48`).

### Cambio de contraseña
- Solo existe el forzado, a pantalla completa (`App.tsx:713-726`, `components/ChangePasswordView.tsx`).
- No tiene campo de confirmación ni indicador de fortaleza.
- No hay cambio voluntario.

### Sesión
- Si un token expira, se refresca una vez de forma automática (`components/WebmailApiClient.ts:100-132`).
- Si el refresco falla, se vuelve al login sin ningún aviso (`App.tsx:227-235`).
- Las escrituras llevan `Idempotency-Key` (`components/WebmailApiClient.ts:143-147`).

### Banners
Ambos usan la clase `.sanitization-banner`, reutilizada fuera de su propósito.
- **"A new version is available" + Reload** (`App.tsx:96-117`, `:730-733`): se comprueba cada 10 minutos y al recuperar el foco.
- **"Conecta tus dispositivos"** (`App.tsx:734`):
  - está en español, mezclado con botones en inglés;
  - lleva a Ajustes, pero no a la sección de Dispositivos.

## 2. Navegación / shell
- **Sin router.** La vista es un estado interno `activeTab` (`App.tsx:61`):
  - cinco pestañas: Inbox, New Message, Contacts, Calendar y Settings & Rules;
  - al recargar se vuelve a Inbox.
- **Cabecera** (`App.tsx:736-791`):
  - las pestañas son `div role=button` que no responden al teclado;
  - a la derecha, el email del usuario y "Sign Out";
  - sin logo, buscador global ni menú de usuario.
- **Buzones compartidos:**
  - aparecen como grupos en la barra lateral, no hay selector de cuenta (`components/InboxView.tsx:957-1025`);
  - con permiso de solo lectura se deshabilitan las acciones de escritura (`App.tsx:289-292`).
- **Identidades "enviar como":** buzón y alias, solo en el campo "From" del composer (`App.tsx:133-148`).
- **Auto-refresco:** Off, 1, 5 (por defecto), 15 o 30 minutos, guardado en `localStorage` (`App.tsx:530-562`). No hay push.

## 3. Carpetas (`components/InboxView.tsx:831-1041`)

### Sistema
- Inbox, Sent, Drafts, Archive, Junk y Trash, con contador de no leídos.
- Aceptan mensajes soltados con arrastre (`:840-890`).
- También aceptan una carpeta personal soltada encima, que queda anidada en la de sistema (`:862-878`). Parece un efecto no deseado.

### Personales
- Crear con nombre y carpeta padre (`:899-953`).
- Árbol anidado. Se arrastra para anidar y se sueltan mensajes para moverlos (`:621-694`).
- Clic derecho abre un diálogo para Mover, Renombrar o Borrar.
- El borrado siempre pide confirmación con un texto genérico.
- Solo se gestionan en el buzón propio.
- Para subirla a nivel raíz hay que usar el diálogo.

### Compartidas
- Plegables, carpetas planas, sin arrastre (`:957-1025`).

### Cuota
- Barra en el pie (`:1027-1040`). Siempre muestra la cuota del buzón propio (`App.tsx:821-822`), aunque se esté viendo un compartido.

### No existe
- Carpetas virtuales (destacados, no leídos).
- Marcar una carpeta como leída o vaciarla.

## 4. Lista de mensajes (`components/InboxView.tsx`)

### Barra de acciones (`:705-826`)
- New Message, Refresh, Delete, Archive, Junk, Flag, Print y "Filter Rules".
- Archive y Junk ignoran la selección múltiple (`:769`, `:779`).

### Filas (`:1128-1207`)
- Casilla, punto de no leído, color de bandera, **email** del remitente (no el nombre), fecha larga, asunto y extracto de 100 caracteres.
- No muestran: icono de adjunto (el API envía `has_attachments`), tamaño ni hilo.

### Agrupación y orden
- Se agrupa por día (Today, Yesterday, fecha) o por color de bandera (`:299-358`).
- No hay ordenación configurable ni hilos.

### Búsqueda
- Es **solo local** sobre los mensajes cargados: asunto, remitente y extracto (`:283-293`).
- El parámetro `search` del servidor existe pero no se usa.

### Paginación
- **No hay.** Nunca se pasan `limit` ni `cursor`, y el servidor devuelve 50 por defecto. Solo se ven los primeros ~50 mensajes de cada carpeta (sin confirmar).

### Selección
- Casillas, Shift para rangos y "select all" (`:363-441`).
- La barra de acciones masivas está desactivada con `{false && …}` (`:1079`).
- Clic derecho actúa sobre toda la selección.

### Banderas
- 5 colores más "Clear Flag" (`:104-113`).
- Las alertas de bandera se configuran en Ajustes, pero no se encontró código que las muestre.

### Mover
- Menú contextual "Move to Folder" o arrastre (`:1483-1566`, `:1148-1152`).
- Entre buzones, solo arrastrando de un compartido a una carpeta personal propia (`:684`).
- No existe copiar.

### Borrar
- "Move to Trash", y "Delete Permanently" con confirmación (`:1570-1594`).

### Menú contextual (`:1438-1672`)
- Open, Read/Unread, Move, Trash, Delete Permanently, Flag y Print.
- "Open" solo marca como leído.

### Otros
- Un borrador se abre en el composer.
- La columna se redimensiona, accesible por teclado (`:1216-1232`).
- **No hay atajos de teclado.**

## 5. Lectura (`components/InboxView.tsx:1235-1398`, `components/SanitizedMessageBody.tsx`)

### Panel
- Fijo a la derecha, sin vista a pantalla completa ni ventana aparte.

### Cabecera
- Asunto, Reply, Forward, avatar con iniciales, To/Cc/Bcc y la fecha sin formatear.
- **No hay Reply All.**
- "To" muestra un solo destinatario, porque el DTO lo trae como un string.

### Seguridad
- La insignia "SPF & DKIM Valid" es falsa (ver Resumen).
- Hay datos reales para mostrar: `rawHeaders` y los campos de `types.ts:74-79`.

### Adjuntos
- Lista con Download (`:1326-1375`).
- Sin vista previa.

### Cuerpo HTML
- Sanitizado con DOMPurify y aislado en un iframe con CSP. Los enlaces abren en pestaña nueva.
- Las imágenes remotas se bloquean. "Load Remote Images" las habilita solo para ese mensaje, sin lista de remitentes de confianza.
- Las imágenes en línea `cid:` probablemente no se ven (sin confirmar).

### Imprimir
- `window.print` con una hoja de estilos `@media print` (`webmail.css:1138-1187`).

### Invitaciones de calendario
- **Sin manejo de iMIP dentro del mensaje.** Las invitaciones se responden solo desde el Calendario.

## 6. Redacción (`components/ComposerView.tsx`)

### Pantalla y barra
- Ocupa toda la pantalla. Modos: new, reply, forward y draft (`:8-19`).
- Barra con Send, Discard y Save Draft (`:472-476`):
  - Save Draft guarda y cierra;
  - Discard no pide confirmación.

### Cabecera
- From: buzón o alias. Selector de firma (`:481-504`).

### Destinatarios
- To, Cc y Bcc son texto separado por comas, sin chips ni autocompletado (`:507-536`).
- "Contacts" abre un selector múltiple con buscador (`components/ContactPickerDialog.tsx`).

### Editor (`contentEditable` + `execCommand`)
- 8 botones: B, I, U, viñetas, numeración, link, adjuntar e imagen (`:14347-14382`).
- La imagen se inserta como `data:` y se puede redimensionar.
- Existen iconos sin conectar para fuente, color, alineación, tachado, cita y tabla.
- **No hay modo texto plano.**

### Firmas
- Se insertan antes de la cita. Se aplica la predeterminada.

### Adjuntos
- Se muestran como etiquetas y se suben al borrador.
- **Bug:** el selector de archivos reemplaza los pendientes en vez de añadir (`:14390`).
- Sin límite de tamaño ni arrastrar archivos.

### Guardado y envío
- Autoguardado cada 30 segundos.
- Al enviar, se guarda el borrador, se envía y se abre la carpeta Enviados.

### Citas (`App.tsx:299-348`)
- Textos en inglés.
- El reenvío no incluye los adjuntos originales (sin confirmar).

### Limpieza
- El archivo tiene ~13.800 líneas en blanco (14.574 en total). Hay que limpiarlo.

## 7. Contactos (`components/ContactsView.tsx`)
- **Libros:** "Personal Contacts" y "Company Directory", con contador.
- **Tabla:** nombre, email y organización.
  - Por fila: Email, Edit (personal, o directorio si el rol es owner o admin) y Delete (solo personal).
- **Formulario:** un único formulario fijo arriba con nombre, email, organización, departamento y teléfono. Solo el email es obligatorio.
- **Búsqueda:** local.
- **Maquetas sin función:** los botones Edit Contact, Delete y Export vCard de la barra (`:101-103`).
- **No existe:**
  - vista de detalle;
  - grupos;
  - importar o exportar;
  - foto, dirección y cumpleaños.

## 8. Calendario (`components/CalendarView.tsx` y diálogos)

### Vistas
- Mes (por defecto), Semana y Día, con Today, anterior y siguiente.
- Rejilla de 30 minutos. Las horas fuera del horario laboral se atenúan y los eventos solapados se reparten en carriles.
- La semana empieza en domingo y los días están en inglés fijo (`:26`).

### Crear un evento
- Con el botón, un clic en un día o arrastrando en la rejilla.
- Diálogo (`components/SchedulingActivitiesDialog.tsx`):
  - título, agenda, inicio y fin (`datetime-local`);
  - ubicación: Remote o una sala;
  - privado o público;
  - mostrar como: busy, tentative, free u out of office;
  - invitados: del directorio o emails externos;
  - repetición: diaria, semanal o mensual, con intervalo y fecha final;
  - comparación de disponibilidad por participante;
  - casilla para enviar las invitaciones.

### Detalle (`components/CalendarEventDialog.tsx`)
- Organizador y asistentes con su estado RSVP.
- Aviso "Editado en un cliente externo" (en español).
- Botones: Resend, Delete y Edit.
- El borrado no pide confirmación.

### Recurrentes
- No se pregunta "este evento o la serie".

### Menú contextual
- Open, "Edit & send update", Resend y Delete.

### RSVP (`components/CalendarRsvpDialog.tsx`)
- Accept, Tentative, Decline y "Request Reschedule" (proponer otra hora).
- El organizador acepta o rechaza las propuestas.
- Los eventos con respuesta pendiente se pintan con rayas y "!".

### Calendarios de otros
- El usuario normal se suscribe a calendarios de colegas.
- Owner y admin ven todos los calendarios del tenant.
- De los colegas solo se ve "Busy", salvo que el evento sea público.

### Horario laboral
- Se configura en Ajustes y se guarda en `localStorage`.

### No existe
- Eventos de todo el día.
- Eventos de varios días.
- Zona horaria.
- Vista agenda.
- Recordatorios.
- Importar o exportar `.ics`.
- Mover eventos arrastrando.
- Colores por calendario.
- Varios calendarios propios.

### Backend sin pantalla
- Existe `PublicCalendarController` para responder invitaciones sin sesión.

## 9. Ajustes (`components/SieveRulesView.tsx` y componentes)
Es una sola página larga. En orden:
1. **"Set up on iPhone/Mac":** descarga el perfil de Apple.
2. **Scripts Sieve en bruto:** lista, edición y activación (`components/SieveScriptSettings.tsx`).
   - Muestra los errores del servidor con línea y columna.
   - El borrado no pide confirmación.
   - Incluye **Fuera de oficina**: asunto, mensaje y días entre respuestas.
3. **MFA** (`components/MfaSecuritySettings.tsx`):
   - dar de alta con QR;
   - desactivar;
   - regenerar los códigos de recuperación, con contador de los que quedan.
4. **Dispositivos** (`components/DeviceSettings.tsx`):
   - lista con Revoke, sin confirmación;
   - "Connect a device" genera un token que se muestra una sola vez, con Copy, QR CalDAV y perfil de Apple.
5. **General:**
   - intervalo de auto-refresco;
   - horario laboral;
   - días laborables.
6. **Firmas:**
   - el HTML se escribe en un `textarea` y la vista previa no se sanitiza;
   - acciones Edit, Default y Delete, sin confirmación.
7. **Crear regla Sieve:**
   - campo: Subject, From, To/Cc o Header;
   - el comparador es siempre `contains`;
   - acción: mover a carpeta, marcar, rechazar o descartar;
   - las carpetas destino son una **lista fija** (Archive, Spam, Trash) que ignora las personales.
8. **Alertas de bandera:** título y mensaje por cada color.
9. **Reglas activas:**
   - activar o desactivar, y borrar sin confirmación;
   - **no se pueden editar** (`updateSieveRule` existe pero no se usa) ni reordenar.

**No existe:**
- idioma, tema, zona horaria y formato de fecha;
- densidad de la lista;
- notificaciones;
- cambio de contraseña voluntario;
- reenvío y alias.

## 10. Transversal

### Responsive
- **No hay.** `webmail.css` no tiene media queries, solo la de impresión.
- Las 3 columnas son fijas.
- `App.css` no se importa en ningún sitio.

### Tema
- No hay tema oscuro real. `index.css` contiene restos de la plantilla de Vite con `prefers-color-scheme`, que chocan con los colores claros fijos.

### Idioma
- No hay i18n.
- Todo está en inglés, salvo 2 textos en español (`App.tsx:734`, `components/CalendarEventDialog.tsx:49`).
- `<html lang="en">`.
- La misma cosa recibe nombres distintos: Activity/Event; Settings/Rules/Filter Rules/Sieve.

### Accesibilidad
- Bien: `ConfirmDialog` tiene focus trap y el divisor de la lista se usa con teclado.
- Mal:
  - las pestañas y las filas de mensajes no se pueden usar con el teclado;
  - los menús contextuales no se pueden recorrer con el teclado;
  - la mayoría de los modales no tienen focus trap.

### Notificaciones
- No hay notificaciones, sonidos, toasts ni contador en la pestaña del navegador.
- Una prueba prohíbe usar `alert` y `confirm` del navegador.

### PWA / offline
- No hay service worker ni manifest.

### CSS
- `webmail.css` (1.187 líneas) define los tokens del "Iris Pay Design System" (`:4-60`): colores, banderas, neutros, fuentes Manrope y JetBrains Mono, sombras y radios.
- Hay muchos estilos en línea con colores escritos a mano, fuera de los tokens.
- Se usan variables que quizá no están definidas (`--danger-red`, `--neutral-faint`).

### Iconos
- ~50 PNG en `/images/icons/webmail/` y algunos SVG en línea.
- `lucide-react` está instalado pero no se usa.
- Referencias visuales en `public/images/` (`Webmail-Sample.jpg`, `Webmail-Icons.jpg`, `Miautrix-Login-Page-Reference.jpg`).

### Pruebas que el rediseño puede romper
- `src/tests/`: App, ConfirmDialog, DraftComposer, LoginViewMfa, NoBrowserDialogs, SanitizedMessageBody, SieveScriptSettings y WebmailApiClient.
- Además, `components/*.test.tsx`.

## 11. API que usa el webmail (`components/WebmailApiClient.ts`, base `/api/v1`)

| Área | Endpoints |
|---|---|
| Auth | POST `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/change-password`; GET `/auth/me` |
| MFA | POST `/auth/mfa/enrollment/start`, `/enrollment/confirm`, `/disable`, `/recovery-codes/regenerate`; GET `/auth/mfa/status` |
| Dispositivos | GET/POST `/webmail/devices`, DELETE `/webmail/devices/{id}`, GET `/webmail/devices/notice`, GET `/webmail/mobileconfig`, POST `/webmail/mobileconfig/device` |
| Sistema | GET `/system/version` |
| Buzones/carpetas | GET `/mailboxes`, `/mailboxes/{id}/send-identities`, `/mailboxes/{id}/folders`; POST folders; PATCH `…/folders/{fid}/parent`, `…/name`; DELETE folder |
| Mensajes | GET `/mailboxes/{id}/messages?folder_id&search&limit&cursor`, GET `…/messages/{mid}`; POST `…/read`, `…/move`, `…/move-to-mailbox`, `…/messages/send`; PUT `…/flag`; DELETE `…?permanent=` |
| Adjuntos | GET `/messages/{id}/attachments/{aid}` |
| Borradores | POST/PUT `…/drafts[/{did}]`, POST `…/drafts/{did}/send`, DELETE draft, POST/DELETE `…/drafts/{did}/attachments` |
| Banderas | GET `…/settings/flags/alerts`, PUT `…/settings/flags/{color}/alert` |
| Firmas | GET/POST `/mail/signatures`, PUT/DELETE `/mail/signatures/{id}`, PUT `…/default` |
| Contactos | GET/POST `/contacts`, PUT/DELETE `/contacts/{id}`, PUT `/contacts/directory/{id}` |
| Calendario | GET/POST `/calendar/events`, PUT/DELETE `/calendar/events/{id}`, POST `…/invitations`, `…/rsvp`, `…/attendees/{aid}/accept-proposal` y `…/decline-proposal`; GET `/calendar/directory`; GET/POST/DELETE `/calendar/subscriptions`; POST `/calendar/availability/compare` |
| Reglas | GET/POST `/mail/rules?mailboxId=`, PUT `/mail/rules/{id}/active`, DELETE `/mail/rules/{id}` |
| Sieve | GET/POST/PUT `/mail/sieve/scripts`, POST `…/{id}/activate` y `…/deactivate`, DELETE `…/{id}` |

**En el cliente, pero sin uso en la UI:**
- `getCalendarAvailability`;
- `updateSieveRule`;
- los parámetros `search`, `limit` y `cursor` de mensajes;
- los parámetros `from` y `to` de eventos (hoy se cargan todos los eventos).

**En el backend, pero sin uso en el webmail:**
- `GET /mailboxes/primary` y `GET /mailboxes/{id}`;
- los filtros `folder_role` e `is_read` de la lista;
- los campos `has_attachments` y `size_bytes`;
- `GET /calendar/events/{id}/attendees`;
- las invitaciones públicas `/api/v1/public/calendar/invitations/{token}`.

## 12. Deuda técnica para planificar la 2.7
- **Componentes demasiado grandes:**
  - `components/InboxView.tsx` (1.679 líneas) junta carpetas, lista, lectura y menús;
  - `App.tsx` (878) mezcla datos, citas y navegación;
  - `components/SieveRulesView.tsx` (570) contiene siete ajustes distintos;
  - `components/ComposerView.tsx` es un solo componente monolítico.
- **Lógica duplicada:**
  - colores de bandera, en 2 lugares;
  - menús contextuales, hechos 3 veces;
  - mover uno o varios mensajes (`App.tsx:376-476`);
  - patrones de modal, repetidos con 3 juegos de clases;
  - mapeo `snake_case` a `camelCase` campo por campo.
- **Sobrantes:**
  - de la plantilla Vite: `src/assets/hero.png`, `react.svg`, `vite.svg`, `public/icons.svg`, `App.css`;
  - una carpeta `webmail/webmail/` vacía.
