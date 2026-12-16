Draft manifest — real-backend v2.7 QA

All files listed here are offline ITFlow internal-note drafts. None has been uploaded.
Project 2, itflow-mail. Use internal notes only; never resolve the ticket or post a public reply.

- qa-real-20261215.txt
  Ticket 20 (MST-16, Development); proposed operation_id: itf-p2-v27-t20-n4.
  Status: PENDIENTE NO ENVIADO. This is a new draft; do not reuse operation_id n3.

Before manual upload, verify the ticket and project, search for the operation ID and note text
to avoid duplicates, and keep the status unchanged. This manifest does not represent an ITFlow
operation or imply that any backend QA passed.

Último checkpoint: `itf-p2-v27-t20-n4` sigue **PENDIENTE NO ENVIADO**. QA real no pasó: autenticación no realizada y el API en proxy local devolvió 403 Cloudflare. El plan offline del preview same-origin, incluido hash y reversión, está documentado en `v27-live-qa/docs/qa-preview-plan-20261215.md`. La aprobación explícita de publicación temporal se registró el 2026-12-15 21:53 UTC; en ese checkpoint la publicación física aún no estaba confirmada.

Estado actualizado — 2026-12-15 21:53 UTC: el propietario aprobó explícitamente publicar una excepción temporal inmutable solo en `https://mail.miautrix.tech/qa-v27/`. Fase **PUBLICACIÓN AUTORIZADA EN PROCESO**; la publicación física aún no está confirmada. QA real autenticado sigue **NO EJECUTADO**. El borrador `itf-p2-v27-t20-n4` permanece **PENDIENTE NO ENVIADO**. Véase el último checkpoint de aprobación en `qa-real-20261215.txt` y el plan/hash en `v27-live-qa/docs/qa-preview-plan-20261215.md`.

Estado vigente — 2026-12-16 01:04 UTC: **PUBLICADO VERIFICADO** en `https://mail.miautrix.tech/qa-v27/` por el publicador (185/185 hashes coinciden; marcador y raíz sin cambios, ver último checkpoint en `qa-real-20261215.txt`). **Smoke manual: PASS**: el usuario informó “Veo el buzón correctamente” desde su navegador habitual. Esto valida la visualización del buzón, no todos los flujos. Búsqueda, contactos/calendario, adjuntos, service worker, MFA y envío siguen pendientes. `itf-p2-v27-t20-n4` permanece **PENDIENTE NO ENVIADO**.

Estado vigente — 2026-12-16 01:14 UTC: **PUBLICADO VERIFICADO** (185/185 hashes; raíz unchanged; ZIP temporal retirado). GET del preview devolvió 200 para HTML/JS/CSS/logo/favicon/manifest/service worker; el JSON del manifest es válido y queda bajo `/qa-v27/`, instalación PWA no probada. **Smoke manual autenticado de lectura del buzón: PASS**, frase exacta del usuario “Veo el buzón correctamente” a las 01:04:37 UTC. El 403 local y la fase sin autenticación son históricos del intento inicial. Búsqueda, contactos/calendario, adjuntos, MFA, envío, otros flujos API e instalación PWA están pendientes. Conteos de API no disponibles: lectura abortada antes de logs por `host-server-count-not-one`; no inferir cero. Sin lectura de endpoints, credenciales, origen privado o cuerpos de mensajes. `itf-p2-v27-t20-n4` sigue **PENDIENTE NO ENVIADO**.