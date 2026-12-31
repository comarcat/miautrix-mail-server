# HANDOFF v2.7.1 + v2.7.2: hotfix de licencia, `/health` real y paquetes Community

**Estado:** v2.7.2 DESPLEGADA en producción el 2026-12-31 12:21 UTC como `v2.7.2-8c36832-202612311217` (sin migraciones). `main` = `origin/main` = `8c36832`. Backup previo: `/opt/miautrix-mail/backups/20261231T122144Z_v2.7.1-3171581-202612220259.dump`. Rollback: v2.7.1 (`v2.7.1-3171581-202612220259`, `scripts/deploy-release.ps1 -Rollback`).

Publicada en GitHub como release estable **v2.7.2** (tag → `8c36832`) con los paquetes Windows y Linux. La release v2.7.1 se borró (el tag `v2.7.1` se conserva). Copia local de artefactos y docs en `D:\Projects\Releases\Public\Miautrix-Mail\2.7.2\`.

Contexto anterior: [`HANDOFF-v2.7.md`](HANDOFF-v2.7.md).

## v2.7.1 (hotfix, desplegada 2026-12-22)
- **Incidente 2026-12-21:** tras un reinicio del contenedor falló la verificación de hardware de la licencia → `Suspended/InvalidLicenseFile`. El webmail devolvía 503 "Service suspended", los puertos de correo estuvieron caídos ~19 h, `/health` seguía en 200 y el check-in entró en bucle sin espera (>3M avisos en el journal, ~60 % CPU). Se resolvió reactivando la licencia desde el admin.
- **Bucle de check-in:** `LicenseCheckinHostedService` usa backoff exponencial 1 min → 1 h que se reinicia al tener éxito; los avisos ya no incluyen el mensaje de la excepción.
- **Fichero de licencia inválido:** `LicenseService.CheckinAsync` lo marca `Suspended`, programa el siguiente check-in a +1 h y registra el evento una sola vez.
- **`/health` real:** `SystemHealthService` comprueba base de datos, licencia, latido del worker (`$MIAUTRIX_STORAGE_DIR/.health/worker.json`, cada 30 s) y listeners SMTP/IMAP. 503 si la licencia está suspendida o la base caída; 200 `degraded` si falta el worker o un listener; 200 `ok` en otro caso. Detalle en `DEPLOYMENT.md` ("Monitoring health endpoint"). Justo después de reiniciar sale `degraded` ~30–45 s hasta el primer latido: es normal.

## v2.7.2
- **Seeder:** eliminado el dominio, usuario administrador y buzón fijos (`miautrix.org`). Dominio opcional con `MIAUTRIX_SEED_DOMAIN`, solo si el tenant no tiene ninguno; sin la variable termina con 0.
- **`bootstrap-admin --if-missing`:** no hace nada si ya existe una credencial owner/admin; si no, pide la contraseña de forma interactiva (nunca se registra ni se muestra).
- **Instaladores re-ejecutables:** ambos ejecutan siempre seeder + `bootstrap-admin --if-missing`, así que una primera instalación interrumpida se completa al volver a lanzarla.
- **Paquete Linux nuevo** (`miautrix-mail-community-2.7.2-linux-x64.tar.gz` + `install.sh`/`uninstall.sh`): Debian 13 y Ubuntu 24.04, servicios systemd, nginx configurado (con rollback), ClamAV opcional y guía de certbot. Guía: [`LINUX-INSTALL.md`](LINUX-INSTALL.md).
- **Paquete Windows** (`miautrix-mail-community-2.7.2-win-x64.zip` + `install.ps1`/`uninstall.ps1`). Guía: [`WINDOWS-INSTALL.md`](WINDOWS-INSTALL.md).
- Ambos requieren un PostgreSQL existente, no están firmados y se publican con `.sha256` (LF). Los scripts de build (`scripts/build-linux-package.ps1`, `scripts/build-windows-package.ps1`) escanean los paquetes buscando secretos (UTF-8 y UTF-16) y embeben el commit.

| Paquete | SHA256 |
|---|---|
| `miautrix-mail-community-2.7.2-linux-x64.tar.gz` | `485d8848c7cb934c047cf5e7f796c2d7ab48472afea8136db0c448f422574edd` |
| `miautrix-mail-community-2.7.2-win-x64.zip` | `6ebbbe0928bf0918dcd615bed6b552448743272e642c217be50ff7405623cc96` |

## Verificación
- `dotnet build -warnaserror` limpio; 362/362 tests unitarios. Tests de integración compilados, no ejecutados (sin Docker en la máquina de build).
- Linux: `bash -n` y dry-run en Debian 13 (WSL). Windows: `-WhatIf`. **No se ha hecho ninguna instalación completa en una VM limpia** (pendiente).
- 3 rondas de revisión con Sonnet; la última, READY sin bloqueos.
- Producción tras el despliegue: servicios activos, puertos 25/465/587/993 escuchando, `/health` = `ok` en todos los checks, sin avisos en el journal.

## Pendiente
- Menores abiertos: el hook de certbot instalado queda con permisos `0750` (funciona, certbot corre como root); el log de progreso de la espera de ClamAV puede duplicar una línea.
- Probar instalación completa en VMs limpias (Windows, Debian 13, Ubuntu 24.04).
- Rotar `MIAUTRIX_INBOUND_TOKEN` (se mostró en una sesión de diagnóstico el 2026-12-21). Ver `ERRORS_AND_ISSUES.md` (Option B) y `scripts/lxc-install-worker-env.sh`.
- v2.8: la huella de hardware Linux incluye una línea por vCPU de `/proc/cpuinfo`; cambiar el número de vCPU invalida la licencia. Hay que hacerla estable.
- `scripts/lxc-release.sh` sigue verificando con `/api/v1/system/info`; podría pasar a usar `/health`.

## Registros
- Orca run `run_eafc6b936656`; specs en el scratch del chat de Orca `v271/`. Rama `release/linux-community-2.7.1` (fusionada en `main` por fast-forward).
- Commits de la 2.7.x con el correo noreply de GitHub; desde 2026-12-31 se vuelve a usar el correo del dueño.
- Roles: código Orca Codex gpt-6-luna medium; decisiones Claude Opus; revisiones Claude Sonnet; lecturas Claude Haiku.
