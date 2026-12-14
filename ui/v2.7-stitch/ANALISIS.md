# Análisis de la UI propuesta v2.7 (Stitch "Miautrix Webmail PWA")

Fecha: 2026-12-13. Fuente: proyecto Stitch `13943730707049118549`, con 12 pantallas y el sistema de diseño "Miautrix Mail — Design System".
Archivos de esta carpeta:
- `DESIGN.md`: tokens del sistema de diseño.
- `*.html`: código de cada pantalla.
- `png/`: capturas hechas con Edge sin interfaz, a 1280 px de ancho para web y 390 px para móvil.

> Los archivos 01, 03, 04 y 05 son una copia exacta de Stitch. Los HTML 02 y 06 a 12 los rehízo un agente a partir de la descarga, así que pueden diferir en detalles del original. Antes de implementar, conviene exportarlos de nuevo desde Stitch.

Comparado contra `docs/WEBMAIL-CAPABILITIES.md`, que describe el webmail de v2.6.

## Pantallas

| # | Pantalla | Web | Móvil | Oscuro |
|---|---|---|---|---|
| 1 | Bandeja y lectura | 01 | 02 | 05 / 06 |
| 2 | Login y MFA | 03 | 04 | — |
| 3 | Redacción | 07 | 08 | — |
| 4 | Calendario | 09 | 10 | — |
| 5 | Ajustes | 11 | 12 | — |

## Lo que resuelve, frente a la v2.6

**Interfaz general**
- Está toda en español y con la misma terminología en todas partes.
- Tiene tema claro y oscuro real.
- En móvil hay barra inferior (Correo, Contactos, Calendario, Ajustes), menú lateral y botón flotante.

**Bandeja y lectura**
- Búsqueda en el servidor.
- Carpetas virtuales "No leídos" y "Con bandera".
- Hilos y "Responder a todos".
- Icono de adjunto y de invitación en la lista.
- Insignia real "SPF: Pass · DKIM: Pass · DMARC: Pass", con "Ver cabeceras técnicas". Esto corrige la insignia falsa de hoy.
- Imágenes remotas bloqueadas, con "Confiar en remitente".
- La invitación (iMIP) se responde dentro del mensaje: Aceptar, Tentativo o Rechazar.
- Adjuntos con vista previa (ojo) y descarga.

**Redacción**
- Destinatarios como chips, con botón Contactos.
- Modo texto plano.
- Arrastrar archivos, con límite visible ("25 MB máx.").
- Indicador "autoguardado hace 12 s".

**Calendario**
- Fila de eventos "todo el día".
- Zona horaria visible (Europe/Madrid).
- Vista Agenda.
- Varios calendarios propios con color.
- "Otra hora" en móvil.

**Ajustes**
- Divididos en secciones: General e idioma, Seguridad y MFA, Dispositivos y PWA, Reglas, Firmas y fuera de oficina, Alertas.
- Reglas que se pueden editar y reordenar.

## Trabajo de backend que el diseño implica (hoy no existe)

| Elemento del diseño | Estado hoy | Tamaño |
|---|---|---|
| **Hilos** ("Hilos", "3 mensajes") | No hay agrupación por conversación en el backend | Grande |
| **Varios calendarios propios con color** | Un solo calendario por usuario | Grande |
| **Notificaciones push PWA** ("Notificaciones PWA: Activas") | No existe. Requiere Web Push (VAPID) y un service worker | Mediano |
| **Modo offline** ("sincronización PWA") | No existe | Grande, conviene acotarlo |
| **Aviso de spam con puntuación** ("Spam Suspect… 6.8") | No hay puntuación de spam por mensaje. El servidor no usa Rspamd | Decidir |
| **"Confiar en remitente"** (persistente) | No existe | Pequeño |
| **Vista previa de adjuntos** | No existe | Mediano |
| **Reordenar reglas** | Las reglas no tienen orden editable | Pequeño |
| **Todo el día y varios días** en la API del webmail | Solo funciona por CalDAV. Falta verificarlo en la API REST | Mediano |
| **"¿Olvidaste tu contraseña?"** | No hay flujo de recuperación | Decidir: implementar o quitar |

## Pantallas que faltan en el diseño
- Contactos, en web y en móvil. Están en la barra de navegación, pero no tienen pantalla.
- Lectura de un mensaje en móvil y menú de carpetas en móvil.
- Flujo completo de MFA:
  - alta con QR;
  - códigos de recuperación;
  - alta obligatoria desde el login.
- Diálogo para crear o editar un evento, con invitados, sala, repetición y comparación de disponibilidad.
- Diálogo con el token de un dispositivo nuevo, incluido el QR de CalDAV.
- Buzón compartido de solo lectura, con las acciones deshabilitadas.
- Estados vacíos, de carga y de error.
- Diálogos de confirmación: borrar, descartar, revocar.
- Editor de firmas: lista, editor de texto enriquecido, vista previa y firma por defecto según la identidad. Ajustes solo tiene el enlace "Firmas y fuera de oficina".
- Editor de reglas: diálogo de condición y acción, orden y activar o desactivar. Ajustes solo muestra una lista resumida con Editar y Eliminar.
- Fuera de oficina: fechas, asunto y mensaje.

## Requisito añadido: idioma ES/EN
- El usuario elige español o inglés en Ajustes > General e idioma. El selector ya está en el diseño.
- Hoy el webmail no tiene i18n. Hay que sacar todos los textos a catálogos `es` y `en`, guardar la preferencia del usuario en el servidor y usar el idioma del navegador como valor inicial.
- Aplica también al login (antes de iniciar sesión, por el navegador) y a la consola admin.
- La sección "Personalización" del admin (logo, favicon y nombre) va en la consola admin, que no forma parte de este proyecto de Stitch.

## Observaciones y riesgos

### Marca
- El logo del login es una imagen con fondo propio. Para la personalización Enterprise/MSP, el espacio del logo tiene que aceptar logos de cualquier proporción con fondo transparente.
- La cabecera muestra "MIAUTRIX" como texto fijo. Ahí debe ir el nombre de la marca del tenant.

### Login
- Las pestañas "Credenciales / Verificación MFA" no deberían poder elegirse a mano. El paso MFA tiene que aparecer solo cuando el servidor lo pide.
- "Servidor operativo · v2.7" muestra la versión antes de iniciar sesión. Recomiendo quitarla o mostrarla solo con la sesión iniciada.

### Fuentes y CSS
- Work Sans, Manrope y Source Code Pro se cargan de Google Fonts. Hay que servirlas desde el propio servidor, por la CSP, la privacidad y el funcionamiento offline de la PWA.
- Las maquetas usan Tailwind por CDN. La implementación debe compilar los tokens de `DESIGN.md`, no cargar un CDN.

### Calendario
- La vista de semana de la web muestra solo de lunes a viernes, igual que el horario laboral. Hay que confirmar si los fines de semana se pueden mostrar.

### Seguridad
- La insignia SPF/DKIM/DMARC tiene que mostrar "Sin verificar" cuando no haya resultado. `DESIGN.md` ya lo exige.

### Alcance
- Hilos, varios calendarios, push y offline juntos son más trabajo que todo el rediseño visual. Propongo decidir cuáles entran en la 2.7 y cuáles pasan a una versión posterior.

## Revisión de las pantallas 13–31 (2026-12-14)

Se volvieron a bajar 02, 06, 07–12. Ojo: el agente transcribió el HTML a mano; no se verificó que sea copia exacta de Stitch.

### Ajustes para todo el diseño
- El menú de Ajustes cambia entre pantallas (20, 21, 25, 31). Debe ser uno solo: General e idioma, Carpetas, Seguridad y MFA, Dispositivos y PWA, Reglas, Firmas y fuera de oficina, Alertas.
- La cabecera sigue mostrando "MIAUTRIX" fijo; debe ser el nombre de la marca.
- Quedan textos en inglés o técnicos: "Spam Suspect" (15), "iMIP" (17), "Sieve" visible para el usuario (21).
- 22 muestra el sello "SPF y DKIM válidos". Debe ser el sello por comprobación de 15 (SPF · DKIM · DMARC).
- La semana del calendario sigue siendo de lunes a viernes (29).

### Por pantalla
- 13/14 Contactos: bien. Los grupos no existen en el servidor (nuevo). Móvil sin vista de detalle.
- 15 Lectura móvil: bien. La puntuación de spam sigue sin servidor.
- 16 MFA: los códigos de recuperación aparecen antes de verificar el código. Debe ser en dos pasos: primero verificar, después mostrar los códigos. El servidor ya lo soporta.
- 17 Crear evento: bien; la disponibilidad ya existe en el servidor.
- 18 Token de dispositivo: bien. El perfil Apple ya existe. El QR no debe incluir el token.
- 19 Estados: falta "no se pudo cargar" con Reintentar (error de red genérico).
- 20 Firmas y fuera de oficina: bien. El botón de imagen en la firma necesita decidir si se permiten imágenes.
- 21 Reglas: bien, con orden. Falta "todas / cualquiera" en las condiciones. "Scripts Sieve" debería ir como opción avanzada.
- 22 Búsqueda: bien (salvo el sello).
- 23 Visor: bien. Vista previa solo para PDF e imágenes, en un marco aislado.
- 24 Selección múltiple: bien.
- 25 Carpetas: faltan Borradores y Spam en las del sistema.
- 26 Buzón e identidad: bien.
- 27 Instalar: iPhone no tiene botón de instalar. Hace falta la variante con instrucciones (Compartir → Añadir a inicio), y en iPhone las notificaciones solo funcionan con la app instalada.
- 28 Avisos: bien.
- 29 Detalle de evento: si no eres organizador, "Eliminar" debe ser "Quitar de mi calendario".
- 30 Compartir calendarios: compartir con permisos es trabajo nuevo en el servidor (grande). Las suscripciones ya existen; si el servidor descarga URL externas, hay que protegerlo contra SSRF.
- 31 Contraseña y sesiones: "No usada antes" requiere historial de contraseñas (nuevo). Las contraseñas de aplicación no son sesiones: van en Dispositivos con "Revocar". Hay que confirmar que exista la lista de sesiones del webmail.
