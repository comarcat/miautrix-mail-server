# Versioned production deployment

Troubleshooting guide: [docs/TROUBLESHOOTING.md](TROUBLESHOOTING.md).

This document describes the owner-operated deployment workflow. The deployment agent must not connect to production unless the owner explicitly runs the scripts from their machine. The workflow is designed for `/opt/miautrix-mail`; it leaves systemd and nginx stable paths in place by switching those paths to symlinks into immutable releases.

## Layout

Each release is stored under `/opt/miautrix-mail/releases/<release-id>/` with `app/`, `worker/`, `cli/`, `admin/`, `webmail/`, and `RELEASE.json`. Stable paths `/opt/miautrix-mail/{app,worker,cli,admin,webmail}` point to the active release, so existing units and nginx paths can remain unchanged. `releases/.current` and `releases/.previous` record release IDs. Database dumps, config snapshots, and manifests live under `/opt/miautrix-mail/backups/`.

Mail blobs must live outside every release and deploy-managed directory. Both Web and Worker must resolve `MIAUTRIX_STORAGE_DIR` to the same existing absolute path. Production Web, Worker, and CLI now fail at boot if this setting is absent; only Development retains the `AppContext.BaseDirectory/mail_data` fallback.

## First v2.0 deployment checklist

1. Review and commit the release branch; the deploy script requires a clean tree unless `-AllowDirty` is deliberately used for a reviewed snapshot.
2. On the server, run `scripts/lxc-prepare-storage.sh --pin` if blobs are still under an application directory. Configure `MIAUTRIX_STORAGE_DIR` in `/opt/miautrix-mail/.env` and/or systemd overrides so Web and Worker both resolve to that same absolute directory. Do this before deploying. The preflight aborts if it cannot confirm the setting or discovers files in `app/mail_data` or `worker/mail_data`; it never relocates data.
3. Confirm `/opt/miautrix-mail/.env` has `MIAUTRIX_STORAGE_DIR` and `MIAUTRIX_DB_CONNECTION`, readable only by root/the service account as appropriate. Keep credentials out of command lines and logs.
4. If `pg_dump`/`pg_restore` is missing, install the PostgreSQL client matching the database server major version (the preflight reports `apt install postgresql-client-<major>`); do not let the script install packages automatically.
   The `pg_dump` client major must be greater than or equal to the PostgreSQL server major on `10.11.1.52`; PostgreSQL rejects older dump clients and the backup step fails loudly before switching. Check the server major from the server with credentials supplied through a protected `PGPASSFILE` (never use `PGPASSWORD` or put a password in argv): `PGPASSFILE=/root/.pgpass psql -h 10.11.1.52 -U <database-user> -d <database-name> -c 'SHOW server_version'`, then compare it with `pg_dump --version`.
5. Run `scripts/deploy-release.ps1 -DryRun` first. It runs local gates, publishes Web, Worker, CLI and frontends, builds the EF migration bundle, and writes `publish/<release-id>.manifest.json` beside the release archive. The manifest records HEAD, a SHA-256 of `git status --porcelain` plus the binary diff for tracked files (excluding `graphify-out`), SDK version, UTC timestamp, and artifact/bundle SHA-256 values. It then uploads the artifact and runs only remote preflight and status checks. Review its output and the computed release ID.
6. Run `scripts/deploy-release.ps1` for the approved deploy. It reuses the newest manifest whose HEAD, tracked-tree hash, SDK version and artifact/bundle checksums match, skipping the build and repeated tests; otherwise it rebuilds as today. `-ForceRebuild` always rebuilds. Reuse still takes and verifies a `pg_dump -Fc --no-owner` backup and a protected config snapshot before optional migrations, staging, or switching. Use `-RunMigrations` only when the release requires approved schema changes; Since v2.0.0 (`76c8e7c`), releases include migrations: deploy with `-RunMigrations` whenever `db-inspect.sh` shows the repository has migrations the database lacks. Before a rollback across migrations, read TROUBLESHOOTING §5 (migration-aware rollback).
7. After health checks pass, run `/opt/miautrix-mail/cli/Miautrix.Mail.Cli messages reparse --tenant all --dry-run` and review the counts before deciding whether to run the backfill without `--dry-run`.

`-SkipTests` and `-AllowDirty` are explicit owner choices. DB-backed tests run only when `MIAUTRIX_DB_CONNECTION` is set locally and the value does not identify production; the deploy script refuses the production host/database before invoking those tests.

## Switch and verification

The server-side `scripts/lxc-release.sh` performs preflight, backup, stage, switch, verify, rollback, cleanup, status, and nginx-cache (one-time SPA cache headers, `-ConfigureNginx`) operations. Preflight checks server-local config/secret/data files against the upload and rejects path-valued environment settings that point into deploy-managed directories. Switching stops Worker then Web, moves legacy directories into a versioned `legacy-<tfm>-<timestamp>` release on the first conversion, atomically replaces each stable path with a temporary symlink, records the active ID before starting services, and tests nginx configuration before reloading nginx. Verification checks both services, ports 25/465/587/993, the configured Kestrel health URL, the runtimeconfig TFM of the active release (including legacy rollback targets), and the IMAPS greeting.

### Monitoring health endpoint

`GET /health` is anonymous, uncached, and returns a JSON `status`, per-check `checks` (`database`, `license`, `worker`, `smtp`, `imap`), and UTC `checked_at`. `status: "ok"` with HTTP 200 means the database and license are healthy and the worker heartbeat is current with SMTP and IMAP listeners bound. `status: "degraded"` with HTTP 200 means the database and license are healthy, but the worker heartbeat is missing or older than two minutes, or a listener is not running. `status: "unhealthy"` with HTTP 503 means the database is unreachable or the license is suspended or could not be checked. The response contains no exception details or deployment secrets.

Worker writes its heartbeat every 30 seconds to `$MIAUTRIX_STORAGE_DIR/.health/worker.json`; Web reads the same file. A missing or newly stale heartbeat after a worker restart is reported as degraded/200, so the health endpoint itself does not fail a release check while the worker is starting. The release verifier currently probes `/api/v1/system/info` for HTTP liveness and separately verifies that the worker listener ports and IMAPS greeting are available; those separate listener checks still apply.

On a switch or verification failure the client attempts automatic rollback and exits non-zero; a staging failure only removes its partial release and never rolls back a healthy current release. The pre-switch custom-format dump remains in `/opt/miautrix-mail/backups/`; the server script prints its path and checksum. Do not delete the dump while investigating.

## Rollback

- Rollback to v2.5.2 is supported after v2.6 migrations: v2.5.2 ignores CalDAV tombstones (deleted events can reappear in webmail) and writes no `calendar_changes`, so devices need a full resync after rolling forward.
- `scripts/deploy-release.ps1 -Rollback` switches to `.previous`, restarts the services, and verifies the result. This does not restore the database.
- Restore the database only when the owner explicitly approves it: run `scripts/deploy-release.ps1 -Rollback -RestoreDatabase`. The remote operation requires typing `RESTORE DATABASE` before executing `pg_restore --clean --if-exists --no-owner` against the dump. Database restore is destructive and is never automatic.
- A manual restore can use the exact `pg_restore` command printed by `lxc-release.sh rollback`; the server `.env` supplies credentials via a temporary mode-0600 `PGPASSFILE`, not command arguments. Confirm the correct dump and target database with the owner first.

## Retention and cleanup

Cleanup runs only after a successful verification marker. `cleanup --keep 2` retains exactly the current and previous release and the two newest manifest-associated database/config backup sets. It checks resolved release paths before deletion and never removes paths outside `releases/` and `backups/`. `cleanup --keep 2 --dry-run` reports candidates without deleting them. Use `-SkipCleanup` to retain older releases for investigation.

## v2.1 upgrade notes

- **No migrations** since v2.0.0: deploy without `-RunMigrations`.
- **No required `.env` changes.** New optional settings, validated at boot (an invalid value stops the service with `FATAL`):

| Variable | Default | Purpose |
|---|---|---|
| `MIAUTRIX_SMTP_MAX_RECIPIENTS` | 100 | RCPT limit per message (`452 4.5.3`) |
| `MIAUTRIX_SMTP_MAX_MESSAGE_SIZE` | 26214400 | SIZE limit (`552 5.3.4`) |
| `MIAUTRIX_SMTP_IDLE_TIMEOUT_SECONDS` / `MIAUTRIX_SMTP_DATA_TIMEOUT_SECONDS` | 300 | Listener timeouts |
| `OUTBOUND_EHLO_NAME` | `MIAUTRIX_HOSTNAME` | EHLO name for `direct` delivery and DSNs |
| `OUTBOUND_SMTP_CONNECT_TIMEOUT_SECONDS` / `OUTBOUND_SMTP_COMMAND_TIMEOUT_SECONDS` | 20 / 30 | Direct MX timeouts |
| `OUTBOUND_RETRY_LIFETIME_DAYS` | 5 (1–30) | Give up and bounce after this |

- **After deploy:** run `messages reparse --tenant all` (dry run first) with `.env` loaded in a subshell; see `docs/HANDOFF-v2.1.md` and TROUBLESHOOTING §18.
- **Before switching a domain to `direct`:** outbound port 25 reachable, PTR matches the EHLO name, SPF includes the server IP, DKIM TXT published (TROUBLESHOOTING §17).

## v2.5 upgrade notes

- **Migrations:** four forward-only migrations (`V25_Contract_LegacyLicenses`, `V25_Permissions_Domain`, `V25_MailRejectionEvents`, `V25_Folders_Origin`), so deploy with `-RunMigrations`. There are no new `.env` settings.
- **Release metadata:** `RELEASE.json` now carries `version`, which the admin footer shows through `GET /api/v1/system/version`.
- **nginx (one-time):** run `scripts/deploy-release.ps1 -ConfigureNginx` (preview with `-DryRun`) so `index.html` is never cached; see `docs/nginx-static-cache-snippet.md`. Otherwise browsers can keep the previous admin or webmail after a deploy.
- **Smoke test:** pass `-ExpectedReleaseId <id>` to check that the deployed version matches.

## v2.4 upgrade notes

- **Four idempotent migrations:** deploy with `-RunMigrations`.
- **Optional `.env`:** `MIAUTRIX_LICENSING_URL` (default `https://licensing-api.miautrix.tech`), `MIAUTRIX_LICENSE_COMMUNITY_MAX_USERS` (default `5`). Outbound HTTPS to the licensing API is needed for activation and check-in.
- **Mailbox access changes:** admins and owners no longer see shared mailboxes by role. Add delegates in admin → Shared Mailboxes right after the deploy.
- **Licence:** with no licence the server runs as Community (5 active user mailboxes). Activate in admin → Licensing (owner).
- **Mail Flow:** review the migrated "Block sender domain" rules (disabled, "Review before enabling").
- **Shared-mailbox folders:** `folders shared-custom list --tenant all`, then `move`/`delete` (dry run first).
- **Rollback** to v2.3 code is possible, but the member/operator calendar returns 404 until the removed role grants are restored. See `docs/HANDOFF-v2.4.md`.
- Run the smoke test after deploy.

## v2.3 upgrade notes

- **No migrations and no `.env` changes;** deploy without `-RunMigrations`.
- **After every deploy,** run the smoke test from a workstation on the server's network:
  `./scripts/smoke-test.ps1 -ServerIp <server-ip> -MailHost <mail-hostname> [-Domain <mail-domain>] [-Credential (Get-Credential)]`.
  Exit code `0` means every check passed (`docs/SmokeTest-v2.3-Report.md`).

## v2.2 upgrade notes

- **Migrations:** `V22_Autodiscovery_MtaSts`, `V22_Sieve_Scripts` and `V22_ApiAuth_Sessions`. Deploy **with `-RunMigrations`**. They are forward-only and idempotent, and add only tables and columns.
- **Sessions:** the API now requires a session, so every user is logged out once. The deploy health check accepts `401` (any status below 500).
- **New optional settings:**

| Variable | Default | Purpose |
|---|---|---|
| `MIAUTRIX_INBOUND_AUTH_MODE` | `monitor` | `off` \| `monitor` \| `enforce` for SPF/DKIM/DMARC |
| `MIAUTRIX_INBOUND_TRUSTED_AUTHSERV_IDS` | empty | authserv-ids whose results the Cloudflare Worker may forward |
| `MIAUTRIX_PUBLIC_IMAP_HOST` / `MIAUTRIX_PUBLIC_SMTP_HOST` | `MIAUTRIX_HOSTNAME` | Hostnames given to clients by autodiscovery |
| `MIAUTRIX_PUBLIC_DAV_HOST` | `MIAUTRIX_HOSTNAME` | HTTPS host given to CalDAV clients |
| `OUTBOUND_DANE_MODE` | `off` | `opportunistic` enables DANE for `direct` domains |
| `OUTBOUND_DNSSEC_RESOLVER` | none | IP of a local validating resolver (required for DANE) |

- **nginx proxy headers (needed for MTA-STS and discovery rate limits):** every `location` that proxies to Kestrel needs these lines. Without `Host`, `mta-sts.<domain>` returns 404. Without `X-Forwarded-For`, all clients share one discovery rate-limit bucket.

```nginx
proxy_set_header Host $host;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
```

For CalDAV (v2.6), nginx needs the scheme and client-IP maps plus the `/.well-known/caldav` and
`/dav/` locations exactly as in `docs/CALDAV.md` ("nginx and Cloudflare Tunnel"). Production has
them since 2026-12-13 (`conf.d/miautrix-dav.conf` + `sites-enabled/miautrix-mail.conf`; backup
`sites-available/miautrix-mail.conf.bak-v26-20261213T125208Z`).

See [CALDAV.md](CALDAV.md) for DNS records, client setup, and Cloudflare requirements.

- **Optional infrastructure:** DNS plus nginx `server_name` entries and certificates for `autoconfig.<domain>`, `autodiscover.<domain>` and `mta-sts.<domain>` (`docs/Autodiscovery-MtaSts-v2.2-Report.md`). Separately, the Cloudflare Email Worker update (`workers/email`).

## Security notes

The old root `deploy.ps1` is retired. `scripts/deploy-compile-upload.ps1` is deprecated and refuses its destructive wipe unless `-IUnderstandNoBackup` is supplied; use it only for a separately reviewed recovery case. A production database credential was present in tracked files and remains in repository history; the owner must rotate it. History rewriting is optional and requires owner review. No deploy or database command has been run by the authoring session.

## IMAP UID migration (IMAP-006)

When deploying the release that introduces stable per-folder IMAP UIDs, run `scripts/deploy-release.ps1 -RunMigrations` only after reviewing the UID backfill migration and backup. The migration renumbers existing messages by folder and changes UIDVALIDITY for folders whose UIDs changed. During the brief interval between migration completion and the release switch, the old process may still attempt to insert UID 0; the new database check constraint rejects that write. Inbound mail remains in `smtp_queue` and is retried by the worker after the new release starts.
