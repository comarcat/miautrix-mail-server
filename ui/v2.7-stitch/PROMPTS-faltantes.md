# Prompts para Stitch: pantallas faltantes (v2.7)

Pega cada prompt en el proyecto "Miautrix Webmail PWA". Todos asumen el sistema de diseño del proyecto. La interfaz va en español.

## 1. Resultados de búsqueda (escritorio)
Screen: RESULTADOS DE BÚSQUEDA, same inbox layout. Search field contains "factura marzo". Filter row: Remitente, Fecha (Último mes), toggle "Con adjuntos", Carpeta (Todas las carpetas), "Limpiar filtros". Header "23 resultados en todas las carpetas". Result rows: sender, subject and snippet with matched words highlighted, folder badge (Bandeja de entrada, Archivo, Enviados), attachment icon, date. Right pane: selected message preview. Footer hint: "¿No encuentras lo que buscas? Prueba con menos palabras o quita filtros."

## 2. Visor de adjuntos (escritorio)
Screen: VISOR DE ADJUNTOS. Full-screen dark overlay over the open message. Top bar: "Contrato_servicios_2027.pdf", "1,2 MB", "Página 2 de 8", zoom − / % / +, "Descargar", "Abrir en pestaña nueva", close X. Center: PDF page. Left/right arrows for previous/next attachment; bottom strip with thumbnails of 3 attachments (PDF, JPG, XLSX card "Sin vista previa — Descargar"). Hint: "Esc para cerrar · ← → para cambiar de adjunto".

## 3. Selección múltiple y mover a carpeta (móvil)
Screen: SELECCIÓN MÚLTIPLE Y MOVER A CARPETA. Inbox in multi-select mode (long-press): contextual bar "3 seleccionados" with X, "Seleccionar todo", actions Archivar, Mover, Marcar como leído, Bandera, Eliminar. Three rows checked. Bottom sheet "Mover a carpeta": search "Buscar carpeta", nested folder list (Bandeja de entrada, Archivo, Clientes > Acme, Clientes > Globex, Proyectos, Spam, Papelera), current folder disabled with "Actual", link "+ Nueva carpeta".

## 4. Gestión de carpetas (escritorio, Ajustes)
Screen: GESTIÓN DE CARPETAS in Ajustes, menu item "Carpetas" active. Header "Carpetas", description "Crea, renombra, mueve o elimina tus carpetas. Las carpetas del sistema no se pueden modificar.", button "Nueva carpeta". Tree: system folders with lock icon and counts; user folders (Clientes > Acme, Globex; Proyectos; Facturas) with counts and actions Renombrar, Mover, Eliminar, drag handle. One row in inline rename (Guardar/Cancelar). Confirmation dialog: "¿Eliminar la carpeta Facturas?" / "Los 128 mensajes se moverán a la Papelera." / "Cancelar" + destructive "Eliminar carpeta".

## 5. Cambio de buzón e identidad (escritorio)
Screen: CAMBIO DE BUZÓN E IDENTIDAD. Sidebar account switcher open: "ana@empresa.com" (checked, 12), section "Buzones compartidos": "ventas@empresa.com" (badge "Lectura y escritura", 4), "soporte@empresa.com" (badge "Solo lectura", 31), link "Gestionar alias". Compose window "De:" dropdown open: "Ana Pérez <ana@empresa.com>" (Predeterminada), "Ana Pérez <a.perez@empresa.com>", "Ventas <ventas@empresa.com>", each with secondary text "Firma: Corporativa".

## 6. Instalar app y notificaciones (móvil)
Screen: INSTALAR APP Y NOTIFICACIONES. Bottom sheet over inbox "Instala Miautrix en tu teléfono": app icon placeholder, benefits (Acceso directo desde la pantalla de inicio, Funciona sin conexión para leer lo reciente, Avisos de correo nuevo), "Instalar" and "Ahora no". Second state: card "Activar notificaciones" — "Te avisaremos cuando llegue correo nuevo o una invitación. Puedes cambiarlo en Ajustes." — "Activar" / "Más tarde", note "Tu navegador te pedirá permiso".

## 7. Avisos del sistema (escritorio)
Screen: AVISOS DEL SISTEMA. Inbox with stacked banners: (1) "Sin conexión. Mostrando correo guardado; lo que envíes saldrá al reconectar." + "Reintentando…"; (2) "Hay una nueva versión de Miautrix disponible." + "Recargar"; (3) modal over dimmed inbox "Tu sesión ha expirado" / "Por seguridad, vuelve a iniciar sesión. Tu borrador se guardó." / "Iniciar sesión". Toast: "Mensaje en cola: se enviará al recuperar la conexión" + "Deshacer".

## 8. Detalle de evento (escritorio)
Screen: DETALLE DE EVENTO, popover over calendar week view: calendar "Trabajo" color dot, "Revisión trimestral con Acme", "Jueves 18 de marzo · 10:00–11:30 (America/Santiago)", "Se repite cada mes", "Sala Andes", "Organizador: Carlos Ruiz", attendees with RSVP icons, "5 invitados · 3 aceptaron", description, buttons "Asistiré" / "Tal vez" / "No asistiré". Header actions Editar, Eliminar, Más opciones, Cerrar; Editar disabled with tooltip "Solo el organizador puede editar".

## 9. Compartir y suscribir calendarios (escritorio)
Screen: COMPARTIR Y SUSCRIBIR CALENDARIOS. Left panel "Mis calendarios" (Personal, Trabajo, Vacaciones equipo) and "Otros calendarios" (Festivos de Chile — suscrito). Dialog "Compartir calendario: Trabajo": "Añadir personas de tu organización" chips, permission dropdown (Ver solo disponibilidad, Ver todos los detalles, Editar eventos), remove; "Enlace CalDAV" monospace URL + "Copiar". Tab "Suscribirse": "URL del calendario (ICS o CalDAV)", color picker, "Suscribirse". Footer "Cancelar" / "Guardar".

## 10. Contraseña y sesiones (escritorio, Ajustes)
Screen: CUENTA — CONTRASEÑA Y SESIONES, Ajustes item "Seguridad y MFA" active. Card "Cambiar contraseña": Contraseña actual, Nueva contraseña, Confirmar, strength meter "Fuerte", checklist (mínimo 12 caracteres, no usada antes), note "Se cerrarán las demás sesiones", "Actualizar contraseña". Card "Sesiones activas": "Chrome en Windows", "Safari en iPhone", "Thunderbird — contraseña de aplicación", masked IP, last activity, badge "Esta sesión", per-row "Cerrar sesión", header "Cerrar todas las demás". Confirmation dialog "¿Cerrar la sesión en Safari en iPhone?".

## Fuera de Stitch (consola admin)
- Personalización: logo, favicon, nombre y vista previa.
- Límites por edición: cuentas usadas y disponibles, y módulos bloqueados.
