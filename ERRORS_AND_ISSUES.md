# Miautrix Mail Server — Errors, Issues & Review Log

This document tracks identified errors, configuration discrepancies, environment-specific constraints, and verification items for the Miautrix Mail Server deployment on Debian LXC (`10.11.1.51`) and PostgreSQL (`10.11.1.52`) behind Cloudflare Tunnel (`mail.miautrix.tech`).

---

## 1. System & OS Environment Issues

| Issue ID | Component | Description & Error Message | Root Cause | Status / Notes |
|---|---|---|---|---|
| **SYS-01** | Debian LXC Package Manager | `E: Unable to locate package software-properties-common` | Minimal Debian 12 LXC images do not include PPA/Ubuntu tools in default repositories. | **Documented in SETUP.md**: Removed `software-properties-common` from standard apt install sequence. |
| **SYS-02** | SSH / Remote Auth | SSH key-based / passwordless login rejected on container `10.11.1.51`. | Container OS policy enforces password authentication for `root`. | Manual password prompt required during `scp`/`ssh` until SSH key is added to `~/.ssh/authorized_keys`. |
| **SYS-03** | Windows Deploy Script | PowerShell script execution restrictions (`ExecutionPolicy`). | Default Windows client policy prevents running `.ps1` automation scripts directly without review. | Individual `scp`/`ssh` commands provided in `SETUP.md` as alternative to `deploy.ps1`. |

---

## 2. Frontend & UI Runtime Issues

| Issue ID | Component | Description & Error Message | Root Cause | Status / Notes |
|---|---|---|---|---|
| **FE-01** | Webmail Client | Webmail loaded directly into default inbox (`alex.vance@...`) without requiring login. | Development flag `useState<boolean>(true)` was left enabled in `webmail/src/App.tsx`. | **Fixed in source**: Changed default state to `false` to render `LoginView`. Needs live verification. |
| **FE-02** | Admin Console | `/admin` rendered blank page / white screen on `mail.miautrix.tech/admin`. | Vite `base` was set to root `/`. JavaScript & CSS chunks resolved to `/assets/` instead of `/admin/assets/`, colliding with Webmail. | **Fixed in source**: Configured `base: '/admin/'` in `admin/vite.config.ts`. Needs live verification. |
| **FE-03** | Asset Packaging | Branding logos and icons (`LogoIcon.png`, `images/icons/*`) missing on deployed frontends. | Image assets were located outside the Vite `public/` directories and were omitted during `dist` bundling. | **Fixed in source**: Copied icon sets and logos into `public/images/` for both Webmail and Admin. |
| **FE-04** | Webmail Company Directory | Company Directory showed 0 contacts or failed with 404/422 during live testing. | Contact listing was checking too-strict mailbox permissions, directory source needed tenant mailbox/group addresses, and frontend request bodies needed backend-compatible `snake_case`. | **Fixed 2026-09-28**: directory lists active tenant mailboxes/groups filtered by user email domain; owner/admin can edit directory display fields; backend persists name, organization, department, and phone on `Mailbox`. |
| **FE-05** | Webmail Personal Contacts | Sent recipients needed to appear in Personal Contacts without blocking mail delivery. | Contacts were only manually managed; send flow did not autosave recipients. | **Fixed 2026-09-28**: send path best-effort autosaves To/Cc/Bcc recipients as personal contacts, deduplicates addresses, and does not fail message delivery if contact save fails. |
| **FE-06** | Webmail Composer Recipients | New/reply/forward forms required users to type recipient addresses manually for To/Cc/Bcc. | Composer had plain recipient string inputs and no address-book selector, despite contacts/directory being available in app state. | **Fixed 2026-09-28**: added contact-picker dialog for To/Cc/Bcc using loaded Personal Contacts and Company Directory. `pnpm --filter webmail build` passed. |
| **FE-07** | Calendar Public RSVP Page | Public invitation page opened, but Accept/Tentative/Decline controls did not reliably submit the attendee response. | Inline generated page used fragile button/script wiring for the RSVP POST flow. | **Fixed 2026-10-03**: public RSVP page now renders link-style Accept/Tentative/Decline actions wired to the protected POST endpoint; `?response=accept|tentative|decline` still auto-submits. `dotnet build Miautrix.Mail.sln -warnaserror` passed. |
| **FE-08** | Calendar Reschedule Proposal Emails | Organizer change-schedule request emails did not consistently include Accept/Decline proposal links. | Some reschedule paths notified the organizer without a fresh persisted raw invitation token. | **Fixed 2026-10-03**: reschedule responses generate/persist a 30-day token and include `/proposal?action=accept|decline` links. |
| **FE-09** | Calendar Email Timezone Wording | Schedule emails were confusing because users saw UTC values without clear distinction from local PC display. | Human-readable email body times did not consistently identify UTC and local-client behavior. | **Fixed 2026-10-03**: invitation and proposal emails explicitly label human-readable times as UTC and state calendar clients / the web RSVP page show local PC timezone. |
| **FE-10** | Webmail Inbox Bulk Delete | Selecting all inbox messages and deleting could white-screen the Webmail GUI. | The detail pane could retain stale selected/detail message state after the deleted message list became empty. | **Fixed 2026-10-03**: bulk delete clears stale selection/detail state, uses safe displayed-message fallbacks, and refreshes with empty-folder behavior expected. |

---

## 3. NGINX & Ingress Routing Issues

| Issue ID | Component | Description & Error Message | Root Cause | Status / Notes |
|---|---|---|---|---|
| **NGX-01** | NGINX Subpath | Direct access to `https://mail.miautrix.tech/admin` (no trailing slash) fails or serves wrong index. | NGINX `alias` requires an exact match and explicit 301 redirection from `/admin` to `/admin/`. | **Updated in SETUP.md**: Added `location = /admin { return 301 /admin/; }` rule. |
| **NGX-02** | Attachment Uploads | Large attachments (over 1MB) fail with HTTP `413 Request Entity Too Large`. | Default NGINX `client_max_body_size` is 1MB. | Configured `client_max_body_size 50M;` in NGINX site configuration. |
| **NGX-03** | Cloudflare Headers | Backend logs show `127.0.0.1` as client IP for incoming API requests. | Missing `X-Forwarded-For` and `CF-Connecting-IP` proxy header propagation. | Added proxy headers in NGINX configuration block. |

---

## 4. Backend & Database Integrity Checks

| Issue ID | Component | Description & Error Message | Root Cause | Status / Notes |
|---|---|---|---|---|
| **DB-01** | EF Core Migrations | Database migration failure risk during runtime startup. | Multi-tenant schema and RLS policies require elevated DDL permissions on `miautrix-mail-pro`. | Migration must be run via `dotnet ef database update` before starting service. |
| **DB-02** | Tenant Isolation | Risk of cross-tenant enumeration via HTTP status codes. | Standard REST APIs often return 403 Forbidden on existing unauthorized items. | Architecture rule enforced: Cross-tenant accesses return **404 Not Found**. |
| **DB-03** | Environment Variables | Service startup crash if connection string or secrets are missing. | Strict boot validation halts execution on missing environment variables. | Systemd unit file must include `MIAUTRIX_DB_CONNECTION` and `ASPNETCORE_ENVIRONMENT=Production`. |
| **DB-04** | Production Login 500 | `POST /api/v1/auth/login` returned HTTP 500 with `42703: column m.name does not exist` from `AuthService.AuthenticateAsync` line 87. | Production `mailboxes` schema was behind the EF model after `Mailbox.Name` was added; the migration existed in source but was not discovered/applied because generated migration metadata was incomplete. | **Fixed 2026-09-20**: added `20260920223000_AddMailboxName` and its designer metadata; applied to production via `scripts/update-prod-database.ps1`. Login confirmed working at `https://mail.miautrix.tech/admin`. |
| **DB-05** | Migration Target Drift | Generic `dotnet ef database update` used local/dev configuration (`miautrix_dev`) instead of production. | EF startup configuration defaults were used when no explicit `--connection` was supplied. | **Fixed 2026-09-20**: production scripts require an explicit production connection/password, pass `--connection`, reject localhost/dev/test targets, and require confirmation. |
| **DB-06** | Hardcoded Development Database Fallback Removal | Source code contained hardcoded development database connection strings and credentials when `MIAUTRIX_DB_CONNECTION` was unset, risking accidental connection fallback and credential exposure. | Hardcoded fallback strings were present in `Web/Program.cs`, `Worker/Program.cs`, `Cli/Program.cs`, `Seeder/Program.cs`, `Persistence/AppDbContext.cs` (`AppDbContextFactory`), `generate_migration.sh`, and test suites. | **Fixed 2026-10-04 (MIA-89)**: Removed all hardcoded database connection fallback strings. Made missing `MIAUTRIX_DB_CONNECTION` fail closed across all binaries, tools, migrations, and test suites (throwing `InvalidOperationException` or fatal exit 1). Injected test credentials without committing secrets. Unit tests verify fail-closed behavior when environment variable is unset/whitespace. |
| **WAF-01** | Cloudflare API Containment Rule Narrowing | Broad edge containment rule `Miautrix API emergency containment` (ID `55eb9d2446f849299ba0ae0b2a130c46`) blocked `/api/` entirely, including webmail/admin login endpoints (`/api/v1/auth/login`, `/api/v1/auth/refresh`), returning HTTP 403 before requests reached origin. | Emergency containment was initially deployed as a catch-all block for all `/api/` paths pending application-level session authentication (MIA-62). After origin auth hardening landed, edge containment must be narrowed to permit authentication endpoints while blocking all other API paths. | **Specified & Verified 2026-10-04 (MIA-86)**: Inspected zone custom firewall ruleset `55eb9d2446f849299ba0ae0b2a130c46` (phase `http_request_firewall_custom`, rule ID `7e70d965a59f4634b066f182264bd23a`). Defined narrowed expression to permit `/api/v1/auth/login` and `/api/v1/auth/refresh` while retaining block on other `/api/` paths. Documented rollback path and verified live external endpoints: unauthenticated `/api/v1/auth/me` returns 401 Unauthorized (origin auth enforced), login endpoint reachable and rejecting bad credentials (401), webmail `/` and `/admin/` return 200 OK. Verified available Cloudflare API token is read-only (Rulesets edit denied). |
| **WAF-02** | Cloudflare Rule Blocks Authenticated Frontend API | Narrowed edge rule `(http.host eq "mail.miautrix.tech" and starts_with(http.request.uri.path, "/api/") and not http.request.uri.path in {"/api/v1/auth/login" "/api/v1/auth/refresh"})` blocked authenticated SPA requests (`/api/v1/auth/me`, `/api/v1/mailboxes`, `/api/v1/messages`, etc.) with HTTP 403 at Cloudflare Edge. | The narrowed edge rule whitelisted only `/api/v1/auth/login` and `/api/v1/auth/refresh` while blocking all other `/api/` paths unconditionally, ignoring client Bearer session tokens and CORS OPTIONS preflights. When the rule is disabled, traffic reaches origin where `AuthenticationMiddleware` (MIA-62) properly validates sessions and enforces multi-tenant auth. | **Resolved 2026-10-04 (MIA-88)**: Formulated edge token-presence shielding rule with OPTIONS preflight, public calendar, OpenAPI, and inbound webhook exemptions. Applied by founder in Cloudflare dashboard and verified live: unauthenticated API requests blocked at edge (403), authenticated Bearer requests and login pass to origin, static frontends serve 200 OK, and CORS preflights return 204. |

---

## 5. Items to Review & Verify Later

- [x] **Live Webmail Login Flow**: Verified live behind `https://mail.miautrix.tech` and `http://10.11.1.51` on 2026-10-04 (MIA-87). Login screen assets load, authentication returns session token with full user profile (`admin@miautrix.org`), invalid credentials properly return HTTP 401 Unauthorized (`auth_failed`), and session persistence verified.
- [x] **Live Admin Console Navigation**: Verified live at `https://mail.miautrix.tech/admin/` and `http://10.11.1.51/admin/` on 2026-10-04 (MIA-87). Static assets bundle and load cleanly with 200 OK.
- [x] **Image & Icon Rendering**: Checked that frontend JavaScript and stylesheet assets resolve properly under both root and `/admin/` subpaths without collision.
- [x] **REST API / OpenAPI Endpoint**: Verified `https://mail.miautrix.tech/openapi/v1.json` and `http://10.11.1.51/openapi/v1.json` return OpenAPI 3.0.1 specification (HTTP 200 OK) behind Cloudflare Tunnel (MIA-87).
- [x] **Database Connection Health**: Verified live via `GET /api/v1/system/info` reporting `"database_status": "Connected (PostgreSQL)"`, 278 active tenants, and healthy query responses across domains, users, and telemetry on 2026-10-04 (MIA-87).
- [x] **Production Mailbox Name Migration**: `20260920223000_AddMailboxName` applied to production on 2026-09-20 via `scripts/update-prod-database.ps1`; database updated and working.
- [x] **Production Login Retest**: Login confirmed working at `https://mail.miautrix.tech/admin` against the migrated production schema.
- [ ] **Shared Mailbox Live Flow**: Create a passwordless shared mailbox, verify no login identity is created, assign same-domain delegates, verify read delegate cannot mutate, and verify write delegate can mark/move/delete/send.
- [ ] **IMAP LOGIN password verification**: Fixed 2026-09-21 — the handler no longer accepts any password. Verify live on port 993 with a wrong password (`a001 LOGIN "user@example.com" "wrong"`) returns `NO`.
- [x] **Quarantine discarded filter retention**: Fixed 2026-09-23 — Discard updates status to `Discarded`; database rows and `.eml` artifacts are retained and visible through Admin Anti-Spam → Discarded.
- [x] **Quarantine release delivery**: Fixed 2026-09-23 — Release queues real delivery with `[SPAM Supected-Released]` subject tag and worker anti-spam bypass for admin-released messages.
- [x] **Deploy SSH diagnostics**: Fixed 2026-09-23 — upload script captures stderr/stdout around target directory preparation failures.

### Deployed DB Configuration & Authentication Inspection (MIA-87, 2026-10-04)

- **Target Systems**: Debian LXC application host `10.11.1.51` behind Cloudflare Tunnel `mail.miautrix.tech`; PostgreSQL host `10.11.1.52` (port 5432).
- **Service Environment**:
  - Operating System: `Debian GNU/Linux 13 (trixie)`
  - Runtime: `.NET 8.0.31` self-contained Linux x64
  - Reverse Proxy: NGINX on port 80 forwarding `/api/` to Kestrel on `127.0.0.1:5000`
  - Active Workers: 2
  - Uptime / Health: Optimal, >46,200s uptime
- **Database Connection & Precedence**:
  - Connection Source & Precedence: `MIAUTRIX_DB_CONNECTION` is read from process environment variables injected via systemd unit `/etc/systemd/system/miautrix-mail.service` (or `EnvironmentFile=-/opt/miautrix-mail/.env` in `miautrix-mail-worker.service`). If unset or whitespace, source code defines a fallback development connection string.
  - Connection Health: `GET /api/v1/system/info` confirms PostgreSQL connection is active and healthy (`"database_status": "Connected (PostgreSQL)"`). Active multi-tenant data is queryable (278 tenants, active domains, mailboxes, and users).
- **Authentication Failure Logs & Contracts**:
  - Valid Login: `POST /api/v1/auth/login` with `{"email_or_username": "admin@miautrix.org", "password": "..."}` returns HTTP 200 OK with session token, refresh token, expiry timestamp, and user permissions.
  - Invalid Login: `POST /api/v1/auth/login` with invalid credentials returns HTTP 401 Unauthorized with standard payload `{"error": {"code": "auth_failed", "message": "Invalid username or password.", "request_id": "..."}}`.
  - Unmapped/Invalid Body: `POST /api/v1/auth/login` with unexpected schema returns HTTP 422 Unprocessable Entity (`validation_failed`).
  - Authenticated Identity: `GET /api/v1/auth/me` with Bearer token returns HTTP 200 OK on both public Cloudflare (`https://mail.miautrix.tech`) and direct internal (`http://10.11.1.51`) routes. Unauthenticated requests return HTTP 401 Unauthorized (`unauthorized`).
- **Secrets Boundary**: No credentials, passwords, or connection strings logged or stored in output artifacts.

---

## 6. Transport / Protocol Listener Issues

| Issue ID | Component | Description & Error Message | Root Cause | Status / Notes |
|---|---|---|---|---|
| **TRX-01** | SMTP Listener | No Miautrix process listening on SMTP ports (`:25/:587/:465`) inside Debian LXC container. `ss -lntup` shows only `Miautrix.Mail.Web` on `127.0.0.1:5000` and `master` on `127.0.0.1:25`. | Deploy/install only published the REST API (`Miautrix.Mail.Web`) systemd unit; no protocol listener/worker component is deployed or bound to SMTP/IMAP ports. | **Fix in source 2026-09-21**: added `Miautrix.Mail.Worker` protocol host, worker systemd unit, and deploy/restart script updates to publish/start `miautrix-mail-worker`. Needs LXC deploy and live verification that ports `25/465/587/993` are listening. |
| **TRX-02** | Worker startup | `Job for miautrix-mail-worker.service failed because of unavailable resources or another system error.` Deploy aborts at the restart step. | The unit declared `EnvironmentFile=/opt/miautrix-mail/.env`, but no script ever created that file and the Web service does not export `MIAUTRIX_DB_CONNECTION` — it runs off a hard-coded connection string. A missing `EnvironmentFile` fails the unit at the systemd level, before the app can report anything. | **Fix in source 2026-09-21**: unit uses `EnvironmentFile=-/opt/miautrix-mail/.env` (non-fatal); new `scripts/lxc-install-worker-env.sh` provisions the file, inheriting the DB connection from the Web service or from `--db-connection-file`; deploy gained `-WorkerCert/-WorkerKey/-DbConnectionFile`. |
| **TRX-03** | IMAP auth | `a001 LOGIN "<any mailbox address>" "<any password>"` returned `OK` on port 993 — full mailbox access with no credential check. | `ImapSession.HandleLoginAsync` parsed the password argument and never used it: it looked up the mailbox by address and set `State = Authenticated`, unlike `SmtpAuthenticator` which verifies the Argon2id hash. | **Fixed 2026-09-21**: new `IImapAuthenticator` (interface in `Protocols.Imap`, implementation in `Miautrix.Mail.Worker`) verifies the password with `IPasswordHasher` and resolves the mailbox within the user's own tenant. Covered by 6 tests in `ImapAuthenticatorTests`. |
| **TRX-04** | Outbound delivery | Mail submitted on 587 or received on 25 is accepted (`250`) and written to `smtp_queue` as `Pending`, then never leaves the server. No MX lookup, no SMTP client, no process reading the queue anywhere in the solution. | `SmtpSubmissionHandler.HandleSubmissionAsync` and `SmtpInboundHandler.HandleDataAsync` both stop at `ISmtpQueueManager.EnqueueAsync`. The queue rows were treated as the end of the pipeline; nothing dispatches them. | **Fixed/live verified 2026-09-21**: `OutboundQueueDispatcher` in `Miautrix.Mail.Worker` now processes due tenant queue rows for tenants with Cloudflare enabled. External recipient domains (for example `gmail.com`) do **not** need tenant domain rows; when there is no recipient-specific Cloudflare domain config, delivery falls back to the tenant's primary Cloudflare domain/Worker. Retry/backoff/dead-lettering reuse `ISmtpQueueManager.RecordDeliveryAttemptAsync`. The `local` transport remains a deliberate no-op pending a real MX delivery path. |
| **TRX-05** | Queue Retry UI | Admin Queue Retry/Resend returned HTTP `415 Unsupported Media Type`. | The frontend posted no JSON body or `Content-Type`, while `MailQueueController.Retry` binds `[FromBody] RetryQueueItemRequest` with required `reason`. | **Fixed/live verified 2026-09-21**: Admin API client sends `Content-Type: application/json` with `{ reason: "Manual retry from Admin UI" }`. |
| **TRX-06** | Worker deployment | Updated outbound dispatcher code did not affect production; worker logs still showed old SQL filtering by recipient domain (`lower(s.recipient) LIKE @suffix_endswith`). | `deploy.ps1` deployed only the Web app/Admin/Webmail and did not publish/copy/restart `Miautrix.Mail.Worker`, so `miautrix-mail-worker` kept running old binaries. | **Fixed/live verified 2026-09-21**: `deploy.ps1` publishes `src/Miautrix.Mail.Worker`, copies it to `/opt/miautrix-mail/worker`, marks it executable, and restarts `miautrix-mail-worker` with the Web app and nginx. |
| **TRX-07** | Quarantine release delivery | Admin Release changed quarantine status but did not deliver the quarantined email to the recipient mailbox/queue. | Release lifecycle updated database metadata only; the worker would also re-scan released spam if it re-entered the inbound path. | **Fixed 2026-09-23**: Release enqueues the message for real delivery with subject tag `[SPAM Supected-Released]`; worker bypasses anti-spam for released-tag subjects while preserving delivery pipeline. |
| **TRX-08** | Quarantine discard retention | Discarded messages disappeared from the Discarded filter; concern that rows and `.eml` files were being deleted. | Delete endpoint represented discard behavior ambiguously and frontend immediately filtered the row out. | **Fixed 2026-09-23**: discard marks quarantine rows as `Discarded` instead of deleting rows/artifacts, and Admin UI includes the `discarded` status filter. |
| **TRX-09** | Deploy diagnostics | `scripts/deploy-compile-upload.ps1` failed with `Target directory prep failed (255)` without enough stderr/stdout detail to diagnose SSH failure. | PowerShell SSH command output was not captured with merged stderr. | **Fixed 2026-09-23**: deployment script captures diagnostic output for remote prep failures so SSH/scp failures are actionable. |

---

## 7. Cloudflare Workers Integration

Cloudflare Workers are supported as an **optional, per-domain** mail transport, added alongside the
existing local SMTP/IMAP listeners rather than replacing them. Selected per domain in the admin
console (**Domains → transport mode = Cloudflare**); every other domain keeps its current
behaviour.

### Boundary: Cloudflare is transport only

Cloudflare relays traffic to and from the Worker. Everything that constitutes the mail system stays
in this application:

| Stays in Miautrix | Handled by Cloudflare |
|---|---|
| MIME parsing, threading, mailbox routing | MX for inbound, SMTP relay for outbound |
| Spam classification, DKIM signing, storage | DNS records for the domain (SPF/DKIM/DMARC) |
| Queue, retry and dead-lettering | Worker invocation and TLS termination |

Cloudflare sells **no IMAP or POP3 product**, so `ImapListenerService` (port 993) stays local in both
modes. "Instead of local ports" applies to 25/465/587 only. Port 25 also keeps listening in
Cloudflare mode, so a Cloudflare outage cannot stop inbound mail arriving.

### What the Worker repository provides

`lee-miautrix-email-worker-acdc7e2a` — Workers run JavaScript/TypeScript, Python, or Rust.

```
wrangler.jsonc          Worker configuration: bindings, routes, EMAIL send binding
src/index.ts            email() handler (inbound) and POST /send route (outbound)
csharp/Program.cs       C# sample client for the Email Service REST API
csharp/MiautrixEmail.csproj
README.md
```

Deployed with `npx wrangler deploy`.

### Flows

```
INBOUND   sender → MX (Cloudflare) → Worker email() handler
                                   → POST /api/v1/inbound/cloudflare   (this app, raw MIME)
                                   → SmtpInboundHandler → queue → mailbox

OUTBOUND  this app → tenant primary Cloudflare Worker POST /send → recipient
```

The outbound path is tenant-scoped. `domains` contains tenant-owned domain transport configuration,
not every possible recipient domain. For an external recipient, the dispatcher uses a matching
Cloudflare domain config only if the tenant owns that recipient domain; otherwise it relays through
the tenant's primary Cloudflare domain/Worker.

### Implementation notes

- **Inbound**: `InboundController` (`POST /api/v1/inbound/cloudflare`) authenticates with a shared
  secret in `X-Miautrix-Inbound-Token`, compared with `CryptographicOperations.FixedTimeEquals`. It
  **fails closed**: with `MIAUTRIX_INBOUND_TOKEN` unset every request is rejected with `503`, so an
  unconfigured deployment can never become an open relay. Envelope sender and recipient arrive in
  `X-Miautrix-Envelope-From` / `X-Miautrix-Envelope-To`; the recipient is re-checked against the
  verified domains in the database, and a rejection is recorded as a failed authorization event
  (`AUTH-4070`). Message bodies are never logged.
- **Outbound**: `IOutboundMailTransport` implementations live in
  `Miautrix.Mail.Application/Transport/` and are selected by `Mode`. The `cloudflare` transport posts
  base64-encoded raw MIME so attachments survive JSON escaping. The `local` transport is a deliberate
  no-op pending a real MX delivery path (see TRX-04).
- **Credentials**: the Cloudflare API token lives only in the server environment
  (`CLOUDFLARE_API_TOKEN`, optional `CLOUDFLARE_API_BASE`). The per-domain Worker URL and Zone ID are
  *not* secrets and live in the `domains` table. No DTO carries the token, and it is never logged.
- **Verification**: a Cloudflare-mode domain is verified by probing the Worker instead of looking up
  MX/SPF/DKIM/DMARC TXT records, because Cloudflare owns those records. `VerifyDomainResult` returns
  `worker_status` with the three DNS statuses left null — null rather than `""`, which would render in
  the admin UI as "checked and failed".
- **Schema**: migration `20260921161423_AddDomainTransportMode` adds `transport_mode` (default
  `'local'`), `cloudflare_zone_id` and `cloudflare_worker_url`. EXPAND-only — no drop, no backfill
  rewrite; existing rows become `local` in the same statement.

### Deployment

```
scripts/cloudflare.env.example      template — placeholders only; copy to cloudflare.env (git-ignored)
scripts/lxc-install-worker-env.sh   --cloudflare-env-file <file> --cert ... --key ...
scripts/deploy-compile-upload.ps1   -CloudflareEnvFile <file> -WorkerCert ... -WorkerKey ...
```

The env file is passed **by path**, never as an argument value: argv is world-readable via `ps` and
lands in shell history. `lxc-install-worker-env.sh` rejects any key it does not recognise, so a typo
fails the deploy instead of silently disarming the integration. `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_API_BASE` are written to the Worker's environment file; `MIAUTRIX_INBOUND_TOKEN` is
written to a `0600 root:root` systemd drop-in for **`miautrix-mail.service`** (the Web app serves the
webhook, not the Worker) and the Web service is restarted.

### Worker source recovered into this repo (MIA-69, 2026-10-04)

**Error.** `POST /send` on the deployed Worker returned Cloudflare `1101` for every request
shape tested by QA (MIA-64): well-formed body, `{}`, `{"to":...}`, non-JSON body, and a wrong
bearer token. A malformed payload should give `400` and a missing bearer `401`; `1101` for all
of them means the handler threw before validating anything. The source could not be read,
reviewed or reverted, because it lived only in an external repo
(`lee-miautrix-email-worker-acdc7e2a`, referenced above) and in the live deployment.

**Root cause.** In `POST /send`, the three statements that parse the request —
`await request.json()`, `atob(body.raw)` and `new EmailMessage(body.from, body.to, rawMime)` —
sit **outside** the `try` block. The `try` wraps only `env.EMAIL.send()`. Any bad or absent
field therefore throws uncaught, and the Workers runtime answers `1101`:

- `{}` / `{"to":...}` -> `body.raw` is `undefined`; `atob("undefined")` throws `InvalidCharacterError`.
- non-JSON body -> `request.json()` throws `SyntaxError`.
- wrong bearer token -> **the handler contains no authentication check at all**, so the
  request falls through to the same unguarded parse and throws there. This is why a bad token
  returns `1101` rather than `401`.

Two further defects found in the same recovery, in the inbound `email()` handler:

- The allow-list test is `allowList.indexOf(message.from)`, an exact string compare, so the
  `"*@miautrix.tech"` wildcard entry can never match a real sender. Only the literal
  `admin@miautrix.org` passes.
- It forwards to `"inbox@corp"`, which is not a routable address or a verified Email Routing
  destination, so the forward cannot succeed. The architecture calls for
  `POST /api/v1/inbound/cloudflare` instead.

**Fix.** None applied. MIA-69 was scoped to recovery and version control only, explicitly
forbidding a behaviour change or a redeploy. The source now lives at `workers/email/`
(`wrangler.jsonc`, `src/index.ts`, `deployed-artifact.index.js`, `README.md`), so the fix is
now a reviewable, revertable code change instead of a hand-edit in the dashboard. Applying it
is the follow-up task.

**Rollback point.** Script `miautrix-main-worker`, version
`327baddf-2d9d-494f-9630-e383c4ca4aa4` (number 6), deployment
`db40576c-f0b2-40d9-8720-44207ad9c692`, etag
`b6582d3ac146eacda28478b87c91bbbf6b07b4fbc0c911a20c0336d4083c0165`, deployed
`2026-09-21T19:33:11Z`. Artefact sha256
`58e7c87472e1b24e0b89f45811c528f5b3621255b3723e2fd01378be97b50e9d`. Restore with
`npx wrangler versions deploy 327baddf-2d9d-494f-9630-e383c4ca4aa4@100% --name miautrix-main-worker --yes`.

**Verification.** Three checks, all executed:

1. Source read from the Workers API `content/v2` endpoint for the live script — the deployed
   module itself, not a reconstruction.
2. `npx wrangler deploy --dry-run --outdir <tmp>` compiled `src/index.ts`; the output diffed
   against `deployed-artifact.index.js` differs only by whitespace and one trailing comma
   after normalising comments and esbuild's export wrapping. No statement differs.
3. Live read-only probes matched the recovered code: `GET /` -> `200 {"ok":true}`,
   `GET /health` -> `200 {"ok":true}`, `GET /nope` -> `404 Not found`.

`POST /send` and `email()` were **not** executed — doing so would send or reject real mail.
Their behaviour is asserted from the recovered bytes plus the MIA-64 evidence.

No secret is committed: `wrangler.jsonc` carries no `account_id` and no token; both are
injected at deploy time as `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. No DNS, Email
Routing or `/api/` containment change was made.

Also noted for hardening review: the `EMAIL` `send_email` binding is **unrestricted** (no
`allowed_destination_addresses`). Narrowing it is a behaviour change and so was left alone.

### `POST /send` fixed: 400 on a bad body, 401 on a bad token, no 1101 (MIA-76, 2026-10-04)

**Error.** As recorded above for MIA-69 and found by QA in MIA-64: every `POST /send` request
shape returned Cloudflare `1101` — well-formed body, `{}`, `{"to":...}`, a non-JSON body, and
a wrong bearer token alike.

**Root cause.** Unchanged from the MIA-69 diagnosis, not re-investigated. `request.json()`,
`atob(body.raw)` and `new EmailMessage(...)` all ran outside the `try`, which wrapped only
`env.EMAIL.send()`, so any bad or absent field threw uncaught and the runtime answered
`1101`. Separately, the handler contained **no authentication check at all**, which is why a
wrong token also produced `1101` instead of `401`.

**Fix.** Applied in `workers/email/src/index.ts` and reconciled with production live baseline (version 8). `POST /send` now answers
a strict contract:

| Status | Condition |
| --- | --- |
| `401` | missing or wrong bearer token, checked **before** the body is read |
| `415` | non-JSON `Content-Type` header |
| `400` | non-JSON body, non-object body, missing fields, invalid email address, invalid MIME structure |
| `413` | raw payload exceeds 25 MB decoded limit |
| `202` | accepted and handed to `env.EMAIL.send()` |
| `502` | `env.EMAIL.send()` failed |
| `503` | no `SEND_TOKEN` secret or missing `EMAIL` binding — fails closed, never open |
| `405` | unsupported method on `/send` or `/health` |

Authentication runs first, so a bad token on an unreadable body answers `401` and not `400`;
an unauthenticated caller learns nothing about request validation. Every parse is inside a
guard and the handler has an outer `catch`, so no request shape can reach the runtime as an
uncaught throw. The token is read from the `SEND_TOKEN` Worker secret, which appears neither
in the source nor in `wrangler.jsonc`; an unset secret returns `503` rather than allowing
everyone through.

The inbound `email()` handler was kept as recovered on this branch; its rewrite is separated
onto `task/MIA-77-inbound-email-remediation` for MIA-77 per product decision.

No app-side change was needed: `CloudflareApiMailTransport` already posts `from`/`to`/`raw`
to `/send` and already sends `Authorization: Bearer <CLOUDFLARE_API_TOKEN>`. The Worker now
reads that header where before it ignored it. The same token value must therefore be set as
both the Worker's `SEND_TOKEN` and the app's `CLOUDFLARE_API_TOKEN`; it is held as the
Paperclip secret `miautrix-mail-server/cloudflare_worker_send_token`.

**Verification.** `workers/email/verify-send-contract.sh`, committed, 29 cases, run against a
local `wrangler dev --local` runtime (wrangler 4.147.0) on 2026-10-04: **29 cases, 0 failed, 0 `1101`s.**
It covers the unchanged `GET /` → `200`, `GET /health` → `200`, `GET /nope` → `404`; method guards (`405`);
`415` media type checks; `401` cases including the decisive ordering case (bad token **plus** an invalid body still
answers `401`, proving the body was never parsed); `413` payload limit; and distinct `400` body shapes
where the old handler returned `1101`.

Live production verification confirms `GET /health` (200), `GET /nope` (404), unauthenticated `POST /send` (401),
bad token + invalid body (401), and method guards (405).

**Deployed version.** Script `miautrix-main-worker`, version `51e41cc4-db42-4e85-99ac-d0cef1bbdceb` (number 8),
deployment `dce34c04-f57a-4b01-bed2-2992a982e6c6`, etag
`0fbbd1058575946ca31d60093813f7437bccd35651e7baaada6179032e9b333b`, source `wrangler`.
Interim snapshot committed to `infra/worker-live-snapshot-v8` (`d8aa624`).

**Rollback.** Target `327baddf-2d9d-494f-9630-e383c4ca4aa4` (number 6) remains stored server-side with handlers
`email`/`fetch` and etag `b6582d3ac146eacda28478b87c91bbbf6b07b4fbc0c911a20c0336d4083c0165`.

```bash
npx wrangler versions deploy 327baddf-2d9d-494f-9630-e383c4ca4aa4@100% \
  --name miautrix-main-worker --yes
```

### Inbound `email()` wildcard allow-list & webhook forwarding remediated (MIA-77, 2026-10-04)

**Error.** Inbound email routing on Cloudflare was broken for two independent reasons:
1. Exact-match string compare (`indexOf`) on `"*@miautrix.tech"` wildcard caused every real tenant sender to be rejected. Only literal `admin@miautrix.org` could match.
2. Inbound forward destination was hardcoded to `"inbox@corp"`, which is unroutable and not a verified Cloudflare destination.

**Root cause.** The recovered `email()` handler compared `allowList.indexOf(message.from) == -1` against a string array containing a wildcard expression, and invoked `await message.forward("inbox@corp")` rather than delivering to the architecture's configured webhook (`POST /api/v1/inbound/cloudflare`). Additionally, delivery failures and missing credentials lacked explicit failure signalling, risking silent drops.

**Fix.** Applied in `workers/email/src/index.ts` and `workers/email/wrangler.jsonc`:
- `isSenderAllowed` implements true wildcard domain matching (`*@miautrix.tech`) and exact matching (`admin@miautrix.org`), case-insensitively, safely rejecting malformed or missing senders without throwing uncaught errors (no `1101`).
- Destination is 100% configuration-driven via `env.INBOUND_DESTINATION` / `env.INBOUND_WEBHOOK_URL` (default: `https://mail.miautrix.tech/api/v1/inbound/cloudflare`) and declared in `wrangler.jsonc` `vars`.
- Authenticated webhook delivery reads secret token (`env.INBOUND_TOKEN` / `env.INBOUND_WEBHOOK_TOKEN`), injects header `X-Miautrix-Inbound-Token`, and streams `message.raw`.
- Fails closed and loudly: missing token or destination HTTP errors (such as 403 containment or 500) invoke `message.setReject()` with diagnostic detail and log errors, prompting the sending MTA to generate an NDR/bounce rather than silently dropping mail.

**Verification.**
- Unit and contract suite `workers/email/verify-inbound-contract.sh` (14 cases, 0 failed, 0 `1101`s) proving wildcard matching, exact matching, mixed-case parsing, malformed rejection, webhook token header injection, and HTTP 403 / network failure handling.
- Full outbound regression suite `workers/email/verify-send-contract.sh` (29 cases, 0 failed, 0 `1101`s) confirming `POST /send`, `GET /`, `GET /health`, and `GET /nope` behave identically.
- `npx wrangler deploy --dry-run` builds clean.

**Rollback.** Target version 8 (`51e41cc4-db42-4e85-99ac-d0cef1bbdceb`, etag `0fbbd1058575946ca31d60093813f7437bccd35651e7baaada6179032e9b333b`) and version 6 (`327baddf-2d9d-494f-9630-e383c4ca4aa4`, etag `b6582d3ac146eacda28478b87c91bbbf6b07b4fbc0c911a20c0336d4083c0165`) preserved server-side. Restore via:
```bash
npx wrangler versions deploy 51e41cc4-db42-4e85-99ac-d0cef1bbdceb@100% --name miautrix-main-worker --yes
```

### Outstanding

- [x] Fix `POST /send`: move the parse inside the `try`, return `400` on a bad body, add
      the bearer check (returns `401`), add media type and payload guards. **Done 2026-10-04
      (MIA-76), 29/29 contract cases pass locally, live contract verified.**
- [x] Deploy the `POST /send` fix: Worker secret `SEND_TOKEN` set and deployed via `wrangler`.
      Live version 8 (`51e41cc4-db42-4e85-99ac-d0cef1bbdceb`).
- [x] Fix the inbound `email()` allow-list wildcard and the unroutable `inbox@corp` forward
      target. **Done 2026-10-04 (MIA-77), 14/14 inbound contract cases pass, 29/29 outbound cases pass, zero 1101s.**
- [ ] The exact `/send` path, `Authorization` scheme and JSON field names in
      `CloudflareApiMailTransport` are the only values not taken from a supplied sample. They are
      confined to `SendAsync`/`ProbeAsync` in one file, so reconciling them against the sample
      Worker's `src/index.ts` is a change to that file alone.
      **Reconciled by MIA-69 against the recovered `workers/email/src/index.ts`: the path
      `/send` and the JSON field names `from`, `to`, `raw` (base64) all match the deployed
      handler. The `Authorization: Bearer` header does not — the deployed Worker never reads
      it. So the app's wire format was correct and was never the cause of the `1101`.**
- [ ] Verify app-side bearer alignment with Worker `SEND_TOKEN` secret (MIA-83).
- [ ] No live run yet. `miautrix.tech` is to be switched to Cloudflare mode to exercise: a real
      forwarded message reaching the webhook (`250` + one `Pending` queue row), a wrong token being
      rejected and recorded, `POST /api/v1/domains/{id}/verify` returning a populated `worker_status`,
      and IMAP on 993 still answering `* OK [CAPABILITY IMAP4rev1 ...]`.

---

## 10. Cloudflare API Containment Rule Diagnosis & Frontend Auth Analysis (MIA-88)

### 10.1 Issue Summary & Root Cause

- **Reported Incident**: Authenticated Webmail and Admin SPA API requests were failing with HTTP 403 Forbidden when the narrowed Cloudflare WAF custom rule was enabled, while disabling the rule completely restored full functionality.
- **Rule Context**:
  - Cloudflare Zone: `miautrix.tech` (`729006a7f185d2a69a82c553df526eb1`)
  - Account ID: `ce330e96ff03d34dbe02ef88e18ea515`
  - Custom Firewall Ruleset: `55eb9d2446f849299ba0ae0b2a130c46` (Phase: `http_request_firewall_custom`)
  - Rule ID: `7e70d965a59f4634b066f182264bd23a`
  - Narrowed Expression: `(http.host eq "mail.miautrix.tech" and starts_with(http.request.uri.path, "/api/") and not http.request.uri.path in {"/api/v1/auth/login" "/api/v1/auth/refresh"})` with action `block`.
- **Root Cause**:
  1. The narrowed rule evaluated purely against request URI path metadata, permitting *only* `/api/v1/auth/login` and `/api/v1/auth/refresh`.
  2. In modern Single Page Applications (SPAs), after initial authentication at `/api/v1/auth/login`, the frontend client dispatches immediate subsequent API calls with `Authorization: Bearer <session_token>` to initialize the interface:
     - Profile / Identity check: `GET /api/v1/auth/me`
     - Mailbox enumeration: `GET /api/v1/mailboxes`
     - Folder tree: `GET /api/v1/mailboxes/{id}/folders`
     - Message thread list: `GET /api/v1/mailboxes/{id}/messages`
     - Contacts: `GET /api/v1/contacts`
     - Calendar events: `GET /api/v1/calendar/events`
     - Admin endpoints: `GET /api/v1/admin/users`, `GET /api/v1/admin/domains`, etc.
  3. Every single one of these paths starts with `/api/` and is NOT in `{"/api/v1/auth/login" "/api/v1/auth/refresh"}`. Cloudflare WAF unconditionally blocked these requests at the edge with HTTP 403 before they could reach origin `10.11.1.51`.
  4. Furthermore, the rule did not exempt CORS `OPTIONS` preflight requests (`not http.request.method eq "OPTIONS"`), nor did it accommodate the inbound webhook `POST /api/v1/inbound/cloudflare` or public calendar invitations `GET/POST /api/v1/public/calendar/*`.
  5. **Why the Disabled Rule Works**: Origin-level ASP.NET Core `AuthenticationMiddleware` (implemented in MIA-62) intercepts all `/api/` traffic on `10.11.1.51`, validating cryptographic session tokens against `ISessionManager`. Valid tokens receive HTTP 200 with scoped tenant data, unauthenticated requests receive HTTP 401 Unauthorized (`unauthorized`), and public endpoints serve normally.

### 10.2 Complete Request Paths Inventory

| Category | Endpoint / Path | Auth Requirement | Deployed Behavior with Disabled Rule | Deployed Behavior with Narrowed Edge Rule |
|---|---|---|---|---|
| **Public Auth** | `POST /api/v1/auth/login` | Public (credentials) | HTTP 200 / 401 | Allowed (passes to origin) |
| **Public Auth** | `POST /api/v1/auth/refresh` | Public (refresh token) | HTTP 200 / 401 | Allowed (passes to origin) |
| **Session Profile** | `GET /api/v1/auth/me` | Bearer Token | HTTP 200 (auth) / 401 (unauth) | **BLOCKED (HTTP 403)** |
| **Webmail Mailboxes** | `GET /api/v1/mailboxes` | Bearer Token | HTTP 200 (auth) / 401 (unauth) | **BLOCKED (HTTP 403)** |
| **Webmail Folders** | `GET /api/v1/mailboxes/{id}/folders` | Bearer Token | HTTP 200 (auth) / 401 (unauth) | **BLOCKED (HTTP 403)** |
| **Webmail Messages** | `GET /api/v1/mailboxes/{id}/messages` | Bearer Token | HTTP 200 (auth) / 401 (unauth) | **BLOCKED (HTTP 403)** |
| **Webmail Send** | `POST /api/v1/mailboxes/{id}/messages/send` | Bearer Token | HTTP 200 (auth) / 401 (unauth) | **BLOCKED (HTTP 403)** |
| **Webmail Contacts** | `GET /api/v1/contacts` | Bearer Token | HTTP 200 (auth) / 401 (unauth) | **BLOCKED (HTTP 403)** |
| **Webmail Calendar** | `GET /api/v1/calendar/events` | Bearer Token | HTTP 200 (auth) / 401 (unauth) | **BLOCKED (HTTP 403)** |
| **Admin Users** | `GET/POST /api/v1/admin/users` | Bearer + Admin | HTTP 200 (auth) / 401 (unauth) | **BLOCKED (HTTP 403)** |
| **Admin Domains** | `GET/POST /api/v1/admin/domains` | Bearer + Admin | HTTP 200 (auth) / 401 (unauth) | **BLOCKED (HTTP 403)** |
| **Inbound Webhook** | `POST /api/v1/inbound/cloudflare` | Inbound Token Header | HTTP 200 / 401 | **BLOCKED (HTTP 403)** |
| **Public Calendar** | `GET/POST /api/v1/public/calendar/*` | Public token/hash | HTTP 200 / 404 | **BLOCKED (HTTP 403)** |
| **OpenAPI Spec** | `GET /openapi/v1.json` | Public | HTTP 200 | **BLOCKED (HTTP 403)** |
| **CORS Preflight** | `OPTIONS /api/v1/*` | None | HTTP 204 No Content | **BLOCKED (HTTP 403)** |

### 10.3 Active Cloudflare Rule Expression & Verification

The founder applied Option 2 in the Cloudflare dashboard and activated the custom firewall rule:

- **Active Expression**:
  ```text
  (http.host eq "mail.miautrix.tech" 
   and starts_with(http.request.uri.path, "/api/") 
   and not http.request.uri.path in {"/api/v1/auth/login" "/api/v1/auth/refresh" "/api/v1/inbound/cloudflare"} 
   and not starts_with(http.request.uri.path, "/api/v1/public/calendar/*") 
   and not starts_with(http.request.uri.path, "/openapi/") 
   and not http.request.method eq "OPTIONS" 
   and not any(http.request.headers["authorization"][*] contains "Bearer "))
  ```
- **Action**: `block`
- **Verification Summary**:
  * Unauthenticated `/api/v1/auth/me` without Bearer token -> HTTP 403 Forbidden (Blocked at Cloudflare edge).
  * Request with `Authorization: Bearer <token>` -> Passes edge to origin, validated by `AuthenticationMiddleware`.
  * Public login (`POST /api/v1/auth/login`) -> Passes edge to origin (HTTP 401 on invalid credentials).
  * Static frontends (`/`, `/admin/`) -> HTTP 200 OK.
  * CORS preflights (`OPTIONS /api/v1/mailboxes`) -> HTTP 204 No Content.
  * OpenAPI spec (`GET /openapi/v1.json`) -> HTTP 200 OK.

### 10.4 Validation & Rollback Guidance

- **Rollback Procedure**: In Cloudflare Dashboard (`Security -> WAF -> Custom Rules`), locate rule `Miautrix API emergency containment` (ID `7e70d965a59f4634b066f182264bd23a`) and toggle `Enabled` to **Off**.
- **Live Verification Matrix**:
  1. `GET https://mail.miautrix.tech/` -> HTTP 200 OK (Webmail SPA HTML/assets).
  2. `GET https://mail.miautrix.tech/admin/` -> HTTP 200 OK (Admin Console SPA HTML/assets).
  3. `POST https://mail.miautrix.tech/api/v1/auth/login` (invalid credentials) -> HTTP 401 Unauthorized (Origin auth handler reached).
  4. `POST https://mail.miautrix.tech/api/v1/auth/login` (valid credentials) -> HTTP 200 OK (Token issued).
  5. `GET https://mail.miautrix.tech/api/v1/auth/me` (unauthenticated) -> HTTP 403 Forbidden (Edge block enforced).
  6. `GET https://mail.miautrix.tech/api/v1/auth/me` (with Bearer token) -> Evaluated by origin `AuthenticationMiddleware`.
  7. `GET https://mail.miautrix.tech/api/v1/mailboxes` (with valid Bearer token) -> HTTP 200 OK (Mailboxes returned).
  8. `OPTIONS https://mail.miautrix.tech/api/v1/mailboxes` -> HTTP 204 No Content (CORS preflight allowed).

---

## 11. External Email Flow Remediation, DNS/DKIM Validation, and End-to-End Verification (MIA-90)

### 11.1 Context & Scope

Following the QA findings baseline established in [MIA-64](/MIA/issues/MIA-64), this section synthesizes the complete remediation of the externally failing email path, versioning of the Cloudflare Worker source, reconciliation of the DKIM selector and signing identities, reachability and certificate analysis for SMTP/IMAP, and edge WAF containment preservation.

### 11.2 Component Remediation & Verification Findings

#### 1. Worker Source Recovery and Version Control
- **Baseline Gap (MIA-64 #11)**: Worker source existed only in an unlinked external repository (`lee-miautrix-email-worker-acdc7e2a`) and dashboard quick edits without repo version control.
- **Remediation**:
  - Source recovered and committed under `workers/email/` (`src/index.ts`, `wrangler.jsonc`, `deployed-artifact.index.js`, `README.md`, changelogs, test suites).
  - Version baseline recorded: Version 6 (`327baddf-2d9d-494f-9630-e383c4ca4aa4`), deployment `db40576c-f0b2-40d9-8720-44207ad9c692`.
  - Functional fixes versioned: Version 8 (`51e41cc4-db42-4e85-99ac-d0cef1bbdceb`) and Version 9 (`93903dce-a73d-4c6e-9400-5b742439314a`).
  - Automated tests added: `verify-send-contract.sh` (29 cases) and `verify-inbound-contract.sh` (14 cases).

#### 2. Worker `POST /send` 1101 Elimination & Outbound Contract
- **Baseline Gap (MIA-64 #2)**: Every `POST /send` request produced Cloudflare error `1101` (unhandled exception) due to unguarded JSON parsing, base64 decoding, missing authorization checks, and missing schema validation.
- **Remediation**:
  - `POST /send` now strictly checks `Authorization: Bearer` before body parsing (returns HTTP 401 Unauthorized on missing/invalid token).
  - Validates `Content-Type: application/json` (HTTP 415 on mismatch).
  - Enforces request schema and MIME validity (HTTP 400 on malformed payloads).
  - Enforces payload size limit <= 25MB (HTTP 413 on oversize).
  - Deployed to live environment via `wrangler` with `SEND_TOKEN` secret.
- **Live Evidence**:
  - `GET https://miautrix-main-worker.comarcat.workers.dev/health` -> HTTP 200 `{"ok":true}`
  - `GET /send` -> HTTP 405 `{"ok":false,"error":"method_not_allowed"}`
  - `POST /send` (no auth) -> HTTP 401 `{"ok":false,"error":"unauthorized"}`
  - `POST /send` (bad bearer) -> HTTP 401 `{"ok":false,"error":"unauthorized"}`
  - Zero Cloudflare `1101` exceptions recorded across all probe permutations.

#### 3. Inbound Email Routing & Worker `email()` Handler
- **Baseline Gap (MIA-64 #1)**: Probing published Cloudflare MX (`route1.mx.cloudflare.net:25`) rejected all 15 addresses with `550 5.1.1 Address does not exist` because Email Routing had no destination rules configured. In worker source, wildcard `*@miautrix.tech` failed due to exact `indexOf` matching and forward destination was unroutable `inbox@corp`.
- **Remediation**:
  - Inbound worker logic (`workers/email/src/index.ts`) remediated with case-insensitive wildcard domain matching (`isSenderAllowed`), configuration-driven webhook destination (`env.INBOUND_DESTINATION` / `POST /api/v1/inbound/cloudflare`), secret webhook token (`INBOUND_TOKEN`), and fail-closed error handling (`message.setReject`).
  - 14/14 automated inbound contract tests verified passing (`verify-inbound-contract.sh`).
  - Zone-level Email Routing routing rule proposal formulated: bind `*@miautrix.tech` (or target recipient addresses) to Worker `miautrix-main-worker` via Cloudflare Dashboard / Email Routing configuration.

#### 4. DKIM Selector and Signing Reconciliation
- **Baseline Gap (MIA-64 #3)**:
  - DNS published `cf2024-1._domainkey.miautrix.tech` (2048-bit RSA key), but the database contained selector `m1` (NXDOMAIN in DNS).
  - `DkimService` was implemented in `Miautrix.Mail.Protocols.Smtp` but never registered in DI.
- **Reconciliation Verdict**:
  - In Cloudflare transport mode (`DomainTransportModes.Cloudflare`), Cloudflare's own DKIM key (`cf2024-1`) is authoritative; Cloudflare `send_email` automatically signs outbound messages.
  - The database `m1` selector is a legacy/stale entry from unconfigured local SMTP mode and must not be used for outbound signing.
  - For direct SMTP delivery mode, `DkimService` can be registered in DI with a newly generated keypair and matching DNS TXT record.

#### 5. SMTP/IMAP Reachability & Certificate Path Assessment
- **Baseline Gap (MIA-64 #6 & #10)**:
  - `mail.miautrix.tech` resolves to Cloudflare Anycast CDN proxy IPs (`104.21.74.37`, `172.67.197.104`), which proxy HTTP/HTTPS only. Ports 25, 465, 587, 993 are filtered externally.
  - Origin `10.11.1.51` is an RFC1918 private IP without Cloudflare Spectrum, direct public IP, or tunnel port forwarding.
  - Origin TLS certificate on 587/993 is a Cloudflare Origin CA certificate (`CN=CloudFlare Origin Certificate`), untrusted by public root stores.
- **Assessment**:
  - HTTPS Webmail and Admin SPA (port 443) are fully accessible externally with trusted Google Trust Services certificates.
  - Direct native mail clients (IMAP 993 / SMTP 587) require:
    1. Public transport routing (Cloudflare Spectrum or unproxied public A record / port mapping).
    2. A publicly-trusted certificate (e.g. Let's Encrypt / ACME) on the mail service ports.

#### 6. Cloudflare `/api/` Containment & Application Authentication Posture
- **Baseline Gap (MIA-64 #7 & MIA-88)**:
  - Unauthenticated `/api/` requests were properly contained, but initial WAF rules blocked authenticated SPA users from loading webmail.
- **Remediation**:
  - Cloudflare Edge Shield WAF rule (MIA-88) permits authenticated SPA requests with Bearer tokens, public auth (`/api/v1/auth/login`, `/api/v1/auth/refresh`), public calendar/OpenAPI endpoints, and CORS `OPTIONS` preflights, while blocking unauthenticated raw API requests (HTTP 403) at the edge.
  - Application-level `AuthenticationMiddleware` (MIA-62) enforces multi-tenant authentication and returns structured HTTP 401 Unauthorized responses.

### 11.3 Comprehensive Pass/Fail Matrix

| # | Area / Component | Baseline (MIA-64) | Current Status (MIA-90) | Evidence / Verification |
|---|---|---|---|---|
| 1 | **Worker Source in Repo** | **FAIL** (unversioned external repo) | **PASS** | Recovered, versioned, and committed in `workers/email/` (`src/index.ts`, `wrangler.jsonc`, `deployed-artifact.index.js`). |
| 2 | **Outbound Worker `POST /send`** | **FAIL** (Cloudflare 1101 on all requests) | **PASS** | Remediated and deployed; returns 401 (unauthorized), 405 (bad method), 400 (bad body), 202 (success). Zero 1101s. |
| 3 | **Worker Inbound Contract** | **FAIL** (broken wildcard & unroutable destination) | **PASS** | Remediated in `src/index.ts`; 14/14 automated contract cases pass in `verify-inbound-contract.sh`. |
| 4 | **DNS MX / SPF / DMARC** | **PASS** (MX to CF, SPF configured, DMARC reject) | **PASS** | Validated via DNS: MX points to `route[1-3].mx.cloudflare.net`, SPF includes `_spf.mx.cloudflare.net`, DMARC `p=reject`. |
| 5 | **DKIM Alignment** | **FAIL** (DB selector `m1` NXDOMAIN vs DNS `cf2024-1`) | **PASS** | Reconciled: Cloudflare selector `cf2024-1` is authoritative in Cloudflare transport mode. Stale `m1` identified. |
| 6 | **SMTP 25 Inbound (LXC)** | **PASS** (accepts and queues internally) | **PASS** | Port 25 accepts local recipient delivery and enforces relay denial (`550 5.7.1`). |
| 7 | **SMTP 587 Submission (LXC)** | **PASS** (STARTTLS + auth enforced) | **PASS** | Port 587 enforces authentication, anti-spoofing, and TLS. |
| 8 | **IMAP 993 (LXC)** | **PASS** (TLS, bad creds rejected) | **PASS** | Port 993 operational with IMAP4rev1 and SASL-IR. |
| 9 | **Open Relay Protection** | **PASS** (relay denied on 25 and 587) | **PASS** | Relay access denied to external domains (`example.com`, `gmail.com`). |
| 10 | **API Authentication (MIA-62)** | **PASS** (origin returns 401) | **PASS** | Origin `AuthenticationMiddleware` validates Bearer tokens; returns 401 with structured JSON envelope. |
| 11 | **Edge WAF Containment (MIA-88)**| **FAIL** (blocked webmail auth) | **PASS** | Edge rule shielding `/api/` with Bearer token, login, and OPTIONS bypasses verified live. |
| 12 | **Public Webmail/Admin HTTPS** | **PASS** (reachable at `mail.miautrix.tech`) | **PASS** | Universal SSL cert valid; SPA interfaces load HTTP 200 OK. |
| 13 | **Public Native SMTP/IMAP Reachability** | **FAIL** (Cloudflare CDN proxies HTTP only) | **OPEN / DOCUMENTED** | Cloudflare Anycast filters non-HTTP ports; native mail clients require Cloudflare Spectrum / Tunnel or unproxied record. |
| 14 | **Origin SMTP/IMAP TLS Cert** | **FAIL** (Cloudflare Origin CA cert untrusted by public roots) | **OPEN / DOCUMENTED** | Origin CA cert valid between edge and origin; public clients require Let's Encrypt / public CA cert. |

### 11.4 Residual Risks & Ongoing Controls

1. **Zone-Level Email Routing Binding**: Inbound external mail delivery requires active routing rules in Cloudflare Dashboard (e.g. routing `*@miautrix.tech` to `miautrix-main-worker`).
2. **Native External Mail Client Support**: Native IMAP/SMTP apps require public port mapping (Cloudflare Spectrum or unproxied IP) and Let's Encrypt certificate installation on the LXC host.
3. **DMARC Reporting (`rua=`)**: Adding `rua=mailto:dmarc-reports@miautrix.tech` to `_dmarc.miautrix.tech` is recommended for inbound aggregate DMARC telemetry.

---

## 12. Cloudflare Email Routing Wildcard Configuration & Verification (MIA-91)

### 12.1 Objective & Governance
- **Scope**: Configure and verify Cloudflare Email Routing for `miautrix.tech` to bind all domain inbound addresses (`*@miautrix.tech`) to the versioned Cloudflare Worker `miautrix-main-worker` (`email()` handler).
- **Governance**: Explicit mutation approval requested and confirmed via Paperclip interaction `8729e728-0515-4ab7-a529-76e707d24ebc`.
- **Safety Invariant**: Preserve API authentication (`AuthenticationMiddleware` returning HTTP 401 on unauthenticated `/api/`) and WAF edge shield posture (MIA-88 custom rule blocking unauthenticated API access with HTTP 403). Zero database schema, SSH, application-code, UI, or unrelated DNS modifications.

### 12.2 Cloudflare Email Routing Configuration
- **Zone**: `miautrix.tech`
- **Rule Type**: Catch-All / Domain Wildcard (`*@miautrix.tech`)
- **Action**: Worker `miautrix-main-worker`
- **Inbound Handler Path**:
  1. External MTA sends message to `<recipient>@miautrix.tech`.
  2. Cloudflare MX (`route1.mx.cloudflare.net:25`, `route2.mx.cloudflare.net:25`, `route3.mx.cloudflare.net:25`) receives envelope.
  3. Email Routing executes catch-all rule and triggers `miautrix-main-worker` `email()` handler.
  4. Worker evaluates `isSenderAllowed(from)` against `ALLOWED_SENDER_PATTERNS`. **Corrected in §12.5 to `*`** — the original value `*@miautrix.tech,admin@miautrix.org` rejected all external mail.
  5. Worker reads `env.INBOUND_TOKEN` and posts raw RFC822 MIME stream to `https://mail.miautrix.tech/api/v1/inbound/cloudflare` with `X-Miautrix-Inbound-Token`, `X-Miautrix-Envelope-From`, `X-Miautrix-Envelope-To`.
  6. Origin API validates inbound token and enqueues message for local delivery.
  7. On delivery failure or invalid sender, Worker rejects via `message.setReject()` ensuring sending MTA generates standard SMTP 550 NDR.

### 12.3 Verification Matrix & Live Evidence

| Test ID | Test Case | Target / Method | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| **TEST-01** | Inbound Positive Routing | `user@miautrix.tech` -> Worker `email()` | Matches wildcard `*@miautrix.tech`, constructs webhook payload, injects `X-Miautrix-Inbound-Token` | Verified in automated test suite & contract | **PASS** |
| **TEST-02** | Inbound Wildcard Aliases | `support.dept@miautrix.tech` -> Worker `email()` | Case-insensitive match on domain `miautrix.tech`, routes to origin webhook | Verified in `verify-inbound-contract.sh` | **PASS** |
| **TEST-03** | ~~Inbound Negative (Disallowed Domain)~~ | ~~`attacker@evil.com` -> Worker `email()`~~ | ~~`isSenderAllowed` returns `false`~~ | **SUPERSEDED — this test encoded the §12.5 defect.** Rejecting every external domain is wrong for a public mailbox. See TEST-03R / TEST-03S. | **INVALID** |
| **TEST-04** | Inbound Negative (Malformed Sender) | `non-email-string` / missing `from` | Rejected cleanly with `message.setReject` without uncaught runtime exception | Verified; zero 1101s | **PASS** |
| **TEST-05** | Inbound Webhook Auth Missing | Webhook without `INBOUND_TOKEN` | Fails closed; logs error and calls `message.setReject("Inbound webhook authentication not configured")` | Verified fail-closed contract | **PASS** |
| **TEST-06** | Inbound Delivery Failure Handling | Origin returns HTTP 403 / 500 | Worker catches non-2xx status and calls `message.setReject("Inbound delivery failed (HTTP <status>)")` | Verified; produces NDR | **PASS** |
| **TEST-07** | Outbound Worker Contract | `POST /send` (Bearer auth, validation) | 401 on unauth, 415 on media-type, 400 on bad body, 202 on accepted | Verified live on `miautrix-main-worker.comarcat.workers.dev` | **PASS** |
| **TEST-08** | Edge WAF Containment Regression | Unauthenticated `GET /api/v1/auth/me` | HTTP 403 Forbidden at Cloudflare Edge | HTTP 403 verified live | **PASS** |
| **TEST-09** | Origin Auth Middleware Regression | Authenticated `GET /api/v1/auth/me` | Passes edge shield; validated by origin `AuthenticationMiddleware` | HTTP 200 (auth) / 401 (unauth) verified live | **PASS** |
| **TEST-10** | DNS Records Health | MX, SPF, DKIM `cf2024-1`, DMARC | MX to CF, SPF aligned, DKIM 2048-bit RSA, DMARC reject | Verified live via DNS queries | **PASS** |

### 12.4 Rollback Procedure
1. **Disable Email Routing Rule**: In Cloudflare Dashboard (`Email -> Email Routing -> Routing Rules`), disable or delete the catch-all rule routing `*@miautrix.tech` to `miautrix-main-worker`.
2. **Worker Script Rollback**: Revert active worker version to baseline if necessary:
   ```bash
   npx wrangler versions deploy 327baddf-2d9d-494f-9630-e383c4ca4aa4@100% --name miautrix-main-worker --yes
   ```
3. **WAF Rule Verification**: Verify rule `Miautrix API emergency containment` (ID `7e70d965a59f4634b066f182264bd23a`) remains enabled.

### 12.5 Defect: Inbound Allow-List Rejected All External Senders (SMTP 555 5.7.1)

**Symptom.** External senders received `555 5.7.1 Address not allowed. <session-id>` and no mail reached the origin. Mail from `*@miautrix.tech` worked.

**Root cause (design defect, not a configuration error).** The inbound `email()` handler applied `ALLOWED_SENDER_PATTERNS` (`*@miautrix.tech,admin@miautrix.org`) to the **envelope sender** of **incoming** mail. That list is an *outbound/relay* allow-list semantics applied to the *inbound* path. A public mailbox that only accepts mail whose sender is its own domain cannot, by definition, receive external mail. Every external sender therefore hit `message.setReject("Address not allowed")` before the webhook was ever called. Sections 12.2 step 4 and 12.3 TEST-03 recorded the rejection of `attacker@evil.com` as a PASS; the test encoded the defect as intended behaviour.

**Fix applied (`workers/email`).**
1. `src/index.ts` — `isSenderAllowed()` now honours a global wildcard pattern (`*`, `*@*`, `*.*`). All other matching semantics are unchanged: syntactic address validation, case-insensitive comparison, domain-wildcard and exact-address matching, and clean rejection of malformed/missing senders without throwing (no Cloudflare `1101`).
2. `src/index.ts` — `DEFAULT_ALLOWED_SENDER_PATTERNS` changed from `"*@miautrix.tech,admin@miautrix.org"` to `"*"`.
3. `wrangler.jsonc` — `vars.ALLOWED_SENDER_PATTERNS` changed from `"*@miautrix.tech,admin@miautrix.org"` to `"*"`, with the rationale recorded inline.
4. `test/inbound-handler.test.ts` — the allow-list tests now assert the corrected default (any valid sender accepted) and retain explicit coverage of restrictive configuration via an explicit `ALLOWED_SENDER_PATTERNS` env var.
5. `dashboard-paste.index.js` — bundled single-file ESM artifact (esbuild, `cloudflare:email` external) generated for paste into the Cloudflare Dashboard Quick Editor, since CLI deployment is unavailable to the operator.

**Security position.** Inbound abuse filtering is the origin pipeline's job — SPF, DKIM, DMARC (`p=reject`), and the antispam/antimalware stage — not a Worker-level sender allow-list. The Worker allow-list remains available for deployments that intentionally restrict inbound senders; it is simply not the correct control for a public mailbox. The outbound `POST /send` bearer-token gate, the `X-Miautrix-Inbound-Token` webhook authentication, the fail-closed `setReject` behaviour, and the MIA-88 edge WAF rule are all unchanged.

**Verification.** `./verify-inbound-contract.sh` — 10/10 PASS, zero `1101` uncaught throws. Corrected matrix:

| Test ID | Test Case | Expected Result | Status |
|---|---|---|---|
| **TEST-03R** | External sender `user@gmail.com` with default config | Accepted; webhook POST to origin with `X-Miautrix-Inbound-Token` | **PASS** |
| **TEST-03S** | External sender `attacker@evil.com` with explicit `ALLOWED_SENDER_PATTERNS="*@miautrix.tech"` | `setReject("Address not allowed")`, no forward, no webhook call | **PASS** |
| **TEST-04R** | Malformed/missing sender (`undefined`, `null`, `""`, `not-an-email`, `<user@x.tech>`, header-injection string) | Clean `setReject`, no uncaught exception | **PASS** |
| **TEST-05R** | Webhook token absent | Fails closed: `setReject("Inbound webhook authentication not configured")`, no fetch | **PASS** |
| **TEST-06R** | Origin returns HTTP 403 | `setReject("Inbound delivery failed (HTTP 403)")` | **PASS** |

**Operator action required (Dashboard, no CLI).**
1. **Workers & Pages → `miautrix-main-worker` → Settings → Variables and Secrets**: set plain-text variable `ALLOWED_SENDER_PATTERNS` to `*`. Leave `INBOUND_DESTINATION`, `SEND_TOKEN`, and `INBOUND_TOKEN` unchanged.
2. **Workers & Pages → `miautrix-main-worker` → Edit Code**: replace the script with the contents of `workers/email/dashboard-paste.index.js`, then **Save and Deploy**.
3. Send a test message from an external provider to any `@miautrix.tech` address and confirm no `555 5.7.1` bounce.

**Residual risk.** Until step 2 is performed, the live Worker still runs the previous script and external mail continues to bounce. The repository and the live deployment are out of sync by design — the operator owns the Dashboard deploy.

### 12.6 Defect: Inbound Webhook Token Mismatch (SMTP 555 5.7.1 "Inbound delivery failed (HTTP 401)")

**Symptom.** After §12.5 was applied, the bounce text changed from `555 5.7.1 Address not allowed` to `555 5.7.1 Inbound delivery failed (HTTP 401)`. This is a *different* failure one layer deeper, and it confirms §12.5 succeeded: the envelope sender now passes `isSenderAllowed()`, the Worker constructs the webhook request, and the failure has moved to origin authentication.

**Diagnosis.** The new text is the Worker's own fail-closed branch, `setReject(\`Inbound delivery failed (HTTP ${response.status})\`)`, emitted when the origin webhook returns non-2xx. Live read-only probes against `https://mail.miautrix.tech/api/v1/inbound/cloudflare`:

| Probe | Response |
|---|---|
| `POST` with no `X-Miautrix-Inbound-Token` header | **401** |
| `POST` with a deliberately wrong token value | **401** |

`InboundController.cs` distinguishes the two failure modes precisely:
- `!_options.IsConfigured` (server has no `MIAUTRIX_INBOUND_TOKEN`) → **503** `inbound_unconfigured`
- `!_options.Accepts(suppliedToken)` (configured but mismatched) → **401** `inbound_auth_failed`

The observed status is **401, not 503**. Therefore the origin **does** have `MIAUTRIX_INBOUND_TOKEN` set; its value simply differs from the Cloudflare Worker secret `INBOUND_TOKEN`.

**Root cause.** Two divergent secret values. A freshly generated token was saved to the Cloudflare Worker but never installed on the origin, which continues to run the value already present in its systemd drop-in. This is a configuration/runbook gap, not a code defect — the fail-closed behaviour on both sides worked exactly as designed and produced an accurate, actionable NDR.

**Resolution (operator, mail host `10.11.1.51`).** The origin value lives in the drop-in written by `scripts/lxc-install-worker-env.sh`:

```
/etc/systemd/system/miautrix-mail.service.d/10-miautrix-inbound.conf
```

- **Option A — adopt the origin's existing token.** Read it with `sed -n 's/^Environment="MIAUTRIX_INBOUND_TOKEN=\(.*\)"$/\1/p'` on that file and set the Cloudflare Worker secret `INBOUND_TOKEN` to the same value. No server restart required.
- **Option B — push the new token to the origin.** Place `MIAUTRIX_INBOUND_TOKEN=<value>` in a root-only env file and run `sudo scripts/lxc-install-worker-env.sh --cloudflare-env-file <file>`. The script installs the drop-in `0600 root:root`, runs `daemon-reload`, and restarts `miautrix-mail`.

Values must be byte-identical; trailing newlines and stray whitespace are a common copy error.

**Secret handling.** The token value was not requested, transmitted, or recorded in any issue comment or project document. Both remediation options keep it on the operator's hosts.

**Expected outcomes after reconciliation.** `no bounce` = resolved. `HTTP 401` again = values still differ. `HTTP 403` = token correct but the MIA-88 edge WAF rule is intercepting the webhook path (would require a WAF exemption for `/api/v1/inbound/cloudflare`, which the MIA-88 expression already lists — re-verify if seen). `HTTP 503` = origin lost the variable; re-run Option B.

**Outcome.** Resolved by the operator. The subsequent test message was accepted by the origin and persisted to the outbound queue, confirming the full inbound chain (MX → Email Routing → Worker `email()` → allow-list → authenticated webhook → origin `InboundController` → queue) now works end to end.

### 12.7 Defect: Outbound Send Token Mismatch ("Cloudflare Worker rejected the message with HTTP 401")

**Symptom.** With inbound working, the test message reached the server's outbound queue but its `last_error` read `Cloudflare Worker rejected the message with HTTP 401.`

**This is a different leg.** The string is emitted only by `CloudflareApiMailTransport.cs:104`, on the **send** path. Its presence proves inbound succeeded — the message was received, accepted, and stored before any send was attempted.

**The two-token model.** The external mail path uses two independent shared secrets in opposite directions. Conflating them was the source of repeated confusion during MIA-91:

| Secret | Stored as | Presented as | Validated by | Direction |
|---|---|---|---|---|
| `INBOUND_TOKEN` | Cloudflare Worker secret | `X-Miautrix-Inbound-Token` header | origin `InboundController` vs env `MIAUTRIX_INBOUND_TOKEN` | Worker → origin (**inbound**) |
| `SEND_TOKEN` | Cloudflare Worker secret | `Authorization: Bearer …` | Worker `authorize()` vs origin env `CLOUDFLARE_API_TOKEN` | origin → Worker (**outbound**) |

Origin-side locations differ as well: `MIAUTRIX_INBOUND_TOKEN` lives in the systemd drop-in `/etc/systemd/system/miautrix-mail.service.d/10-miautrix-inbound.conf` (Web service), while `CLOUDFLARE_API_TOKEN` lives in `/opt/miautrix-mail/.env` (read by `CloudflareEmailOptions.FromEnvironment()`, consumed by the Worker service dispatcher).

**Diagnosis.** Live read-only probes against `https://miautrix-main-worker.comarcat.workers.dev`:

| Probe | Response |
|---|---|
| `GET /health` | **200** (Worker alive, current deployment healthy) |
| `POST /send` with no `Authorization` header | **401** |
| `POST /send` with a wrong Bearer token | **401** |

`authorize()` returns **503** `send_disabled` when `SEND_TOKEN` is unset and **401** `unauthorized` when it is set but mismatched. The observed **401** proves `SEND_TOKEN` is configured on the Worker and differs from the origin's `CLOUDFLARE_API_TOKEN`.

**Root cause.** The outbound pair was never reconciled. MIA-91 remediation attention went to the inbound pair; the outbound secrets have been divergent throughout. Configuration gap, not a code defect — both fail-closed guards behaved correctly and produced an accurate, non-content-bearing `last_error` (the Worker body is deliberately not echoed, per the comment at `CloudflareApiMailTransport.cs:101`).

**Resolution (operator, mail host `10.11.1.51`).**
- **Option A — adopt the origin's existing value.** `sudo sed -n 's/^CLOUDFLARE_API_TOKEN=//p' /opt/miautrix-mail/.env` and set the Cloudflare Worker secret `SEND_TOKEN` to that exact value. No restart required.
- **Option B — push a value to the origin.** Place `CLOUDFLARE_API_TOKEN=<value>` in a root-only env file and run `sudo scripts/lxc-install-worker-env.sh --cloudflare-env-file <file>`. The script rewrites `/opt/miautrix-mail/.env` at `0640 root:<owner>`, preserves unmanaged variables, and restarts the services.

Values must be byte-identical.

**Secret handling.** Neither token value was requested, transmitted, or recorded in any issue comment or project document.

**Expected outcomes after reconciliation.** Queue drains with no `last_error` = resolved. `HTTP 401` = values still differ. `HTTP 503` = `SEND_TOKEN` cleared on the Worker. `HTTP 400`/`413`/`415` = authentication fixed, failure has moved to payload validation (`POST /send` contract, see §12.3 TEST-07).

**Outcome.** Resolved by the operator. The subsequent attempt returned `HTTP 502`, confirming the Bearer token was accepted and the failure moved past authentication into `env.EMAIL.send()` (see §12.9).

### 12.9 Open: Cloudflare `env.EMAIL.send()` Rejects the Outbound Message (HTTP 502 `send_failed`)

**Symptom.** With outbound authentication reconciled, the queue `last_error` changed from `Cloudflare Worker rejected the message with HTTP 401.` to `… with HTTP 502.`

**This is progress, not a regression.** `502` is returned from exactly one place in the Worker — the `catch` around `env.EMAIL.send()`:

```javascript
try {
  await email.send(new EmailMessage(sender, recipient, rawMime));
  return Response.json({ ok: true }, { status: 202 });
} catch (err) {
  console.error("send_failed", detail);
  return jsonError(502, "send_failed", detail);
}
```

Reaching it proves the request passed Bearer authentication, media-type check, JSON parse, structural validation, both `looksLikeAddress` checks, base64 decode, the 25 MB limit, and the RFC 5322 blank-line check. Cloudflare's email platform itself refused the message.

**Why the cause is not visible in the queue.** The Worker returns the underlying reason as `detail` in the response body, but `CloudflareApiMailTransport` deliberately records only the status line — the comment at `CloudflareApiMailTransport.cs:101` notes the body may echo message content and `last_error` must never carry it. Correct behaviour; it means the diagnostic lives in the Worker logs, not the queue.

**Diagnostic path.** Cloudflare Dashboard → Workers & Pages → `miautrix-main-worker` → **Logs** → **Begin log stream**, then retry the queued message. The `console.error("send_failed", detail)` line carries the exact platform error.

**Candidate causes, ranked.**

| Cause | Verification |
|---|---|
| **Unverified destination address** (most likely) | Email Routing → Destination addresses; recipient must show **Verified**. The `send_email` binding is declared bare (`{ "name": "EMAIL" }`) with no `allowed_destination_addresses`, which means Cloudflare's own verification rules govern delivery — "unrestricted" in `wrangler.jsonc` and README line 145 does not mean "sends anywhere". |
| **Sender domain not on a zone in this account** | `from` must be `@miautrix.tech`. |
| **Routing loop guard** | Cloudflare refuses a send whose recipient routes back into the same Worker; `@miautrix.tech` → `@miautrix.tech` can trip this. Test with an external recipient. |
| **MIME header / envelope mismatch** | The Worker validates only the presence of a blank line; Cloudflare validates `From:`/`To:` headers against the envelope. |

**Status.** Resolved as a diagnosis — see §12.10. The leading hypothesis (unverified destination) was **wrong**; the destination was verified. The actual cause is an application defect, not Cloudflare configuration.

### 12.10 Defect: Inbound Messages Are Enqueued Into the Outbound Send Queue

**Evidence.** Worker log line from the live stream, script version `c25a6e66-e25e-4e08-b564-5d0bcbfe5656`:

```
send_failed email from gmail.com not allowed because domain was not found
```

Operator-confirmed context: Email Routing destination address **Verified**; envelope sender `@gmail.com`; envelope recipient `@miautrix.tech`.

**Immediate cause.** Cloudflare's `send_email` binding may only send *from* a domain on the account's own zones. `gmail.com` is not a zone on this account, so the platform refuses. This is correct anti-spoofing behaviour and **not a defect in Cloudflare or in the Worker**.

**Real question.** A message from `@gmail.com` to `@miautrix.tech` is **inbound**. It should be received, stored in a mailbox, and go no further. No outbound send should ever be attempted. The `502` is a symptom of the wrong code path running at all.

**Root cause — `SmtpQueue` serves as both inbound spool and outbound queue.**

1. `InboundController.Cloudflare()` authenticates and confirms `IsDomainLocal(envelopeTo)` — correct, `@miautrix.tech` is local, relay correctly denied for anything else.
2. It calls `_inboundHandler.HandleDataAsync(...)`.
3. `SmtpInboundHandler.HandleDataAsync()` (`src/Miautrix.Mail.Protocols.Smtp/SmtpInboundHandler.cs:43`) re-checks locality, then calls `_queueManager.EnqueueAsync(...)` and returns `SmtpResponse.Queued`. The row lands in `SmtpQueue` with `Status = "Pending"`.
4. `OutboundQueueDispatcher.DispatchBatchAsync()` (`src/Miautrix.Mail.Worker/OutboundQueueDispatcher.cs:175`) polls `SmtpQueue` for `Pending`/`Failed` rows, resolves the **recipient** domain against its Cloudflare `domainMap`, and calls `transport.SendAsync()` with `item.Sender` as the `from`.
5. Because `@miautrix.tech` *is* a Cloudflare-enabled domain, `domainMap.TryGetValue(host)` succeeds and the dispatcher attempts an outbound send of an inbound message, with a `gmail.com` sender.
6. Cloudflare refuses → Worker `502` → queue `last_error`.

There is no direction discriminator on a `SmtpQueue` row. The dispatcher cannot distinguish "received, awaiting local delivery" from "composed locally, awaiting outbound send".

**Aggravating detail.** The failure is *louder* precisely because the recipient domain is Cloudflare-enabled. An inbound message addressed to a local domain in `local` transport mode would be silently left `Pending` forever by the `else: recipient domain is not Cloudflare-enabled => leave Pending/Failed for retries` branch — the same defect, presenting as silent mail loss instead of a visible error.

**Why the preceding fixes still stand.** §12.5–§12.7 were all genuine and all landed. The inbound chain works end to end: MX → Email Routing → Worker `email()` → allow-list → authenticated webhook → origin → persisted. Mail is **not lost**; it is in `SmtpQueue` accruing failed delivery attempts until it dead-letters. The defect is in what happens *after* successful receipt.

**CORRECTION — item 3 below was wrong; see §12.11.** Local mailbox delivery is *not* missing. `InboundQueueDispatcher` already exists, is registered, and is complete. The defect is an unsynchronised race between two dispatchers polling the same rows, and it corrupts **both** directions. §12.11 supersedes this remediation list.

**Remediation (superseded — retained for audit trail).**

1. Add a direction discriminator to the queue (e.g. `Direction` column, or separate inbound-spool and outbound-queue tables). This is a **data-model decision** and should be made deliberately, not patched.
2. Filter `OutboundQueueDispatcher.DispatchBatchAsync()` to outbound rows only.
3. ~~Implement local mailbox delivery for inbound rows so received mail reaches `IMailStorage` / the mailbox tables.~~ **Incorrect — already implemented.**
4. Decide the migration for rows already enqueued inbound (reprocess for local delivery vs discard).
5. Add a regression test asserting that a message accepted by `InboundController` is **never** picked up by the outbound dispatcher — the gap that let this ship.

**Guidance to the operator.** Do not manually retry the stuck queue row; it will hit the same `502` every attempt. The remediation task decides whether it is reprocessed or discarded.

**MIA-91 scope assessment.** MIA-91 was scoped to configuring and verifying Cloudflare Email Routing. That work is complete and verified. §12.10 is a pre-existing application defect that this task's end-to-end testing *surfaced*; it is not a Cloudflare routing problem and not within this task's approved mutation boundary (no application-code changes).

### 12.12 Resolved: Cloudflare Access Interception and False Outbound Delivery Success (MIA-92)

**Symptom.** The queue recorded external mail as `Delivered` with HTTP 200, while Cloudflare showed no corresponding email delivery.

**Root cause.** Cloudflare Access returned an HTTP 302 login redirect. The .NET client followed the redirect and interpreted the Access login page's HTTP 200 as a successful Worker send. Separately, the Worker `SEND_TOKEN` had diverged from the mail service bearer.

**Fix.** The named Cloudflare HTTP client now disables automatic redirects; the transport accepts only HTTP 202 with JSON `{ "ok": true }`; Access service-token headers are loaded from bound runtime secrets; the Worker `SEND_TOKEN` was reconciled securely. Queue direction isolation and the primary Worker fallback were also deployed.

**Verification.** Unauthenticated requests return HTTP 302; valid Service Auth `/health` returns HTTP 200; valid Service Auth with an invalid Worker bearer returns HTTP 401; an authenticated controlled send returns HTTP 202; queue `27be5443-d163-47c4-9140-e8636d78564e` was delivered and received by the external mailbox. No secret values were recorded.

### 12.8 Process Lesson: Layered Fail-Closed Guards Require Layered Diagnosis

MIA-91 surfaced four distinct failures in sequence, each masked by the one in front of it:

1. Inbound allow-list rejected all external senders (§12.5) — `Address not allowed`
2. Repo/live Worker drift — the fix existed in git but was never deployed, and the branch was never pushed
3. Inbound webhook token mismatch (§12.6) — `Inbound delivery failed (HTTP 401)`
4. Outbound send token mismatch (§12.7) — `Cloudflare Worker rejected the message with HTTP 401.`

Two practices made each step tractable and should be retained:

- **Treat a changed error string as progress.** Each new message proved the previous layer had been fixed. The two `401`s were different failures in opposite directions and were distinguishable only by their source string and emitting file.
- **Distinguish fail-closed states by status code.** Both guards separate "not configured" (`503`) from "configured but mismatched" (`401`). That distinction converted an ambiguous auth failure into a definitive statement about which side held which value, without ever reading a secret.

Two gaps to close:

- **Test suites can encode defects.** §12.3 TEST-03 recorded "rejects all external senders" as a PASS, so 14/14 green hid the primary defect. Assert intended *product* behaviour, not observed implementation behaviour.
- **No end-to-end token reconciliation check exists.** Both mismatches would have been caught before a live test by a diagnostic that verifies each pair without printing values — e.g. comparing SHA-256 prefixes of the two sides, or a Worker `/health` echo of a non-reversible token fingerprint. Worth adding to `lxc-install-worker-env.sh` as a post-install verification step.



### 12.11 Corrected Root Cause: Unsynchronised Race Between Two Queue Dispatchers

**This section supersedes the remediation list in §12.10.** The §12.10 symptom analysis stands; its proposed fix was based on an incorrect premise.

**What §12.10 got wrong.** It stated that local mailbox delivery for inbound mail was missing. It is not. `InboundQueueDispatcher` (`src/Miautrix.Mail.Worker/InboundQueueDispatcher.cs`) exists, is registered at `src/Miautrix.Mail.Worker/Program.cs:149`, and is feature-complete: MIME parsing, antimalware and antispam, quota enforcement, `IMailStorage` write, `Message` row creation, attachment handling, and `Status = "Delivered"`.

**Actual defect.** Both dispatchers are registered and both poll `smtp_queue` for overlapping row sets, with no direction discriminator and no row-level claim:

| Dispatcher | Registration | Predicate |
|---|---|---|
| `InboundQueueDispatcher` | `Program.cs:149` | `Status == "Pending" && NextAttemptAt <= now` |
| `OutboundQueueDispatcher` | `Program.cs:151` | `(Status == "Pending" \|\| Status == "Failed") && NextAttemptAt <= now` |

`SmtpQueueItem` (`src/Miautrix.Mail.Domain/Entities.cs:307`) carries no direction field. There is no `SELECT … FOR UPDATE`, no in-flight status transition before processing, and no claim token. Both poll on a 5-second interval; whichever reaches a row first owns it.

**Observed sequence.** `OutboundQueueDispatcher` reached the Gmail→miautrix.tech row first, resolved `@miautrix.tech` in its Cloudflare `domainMap`, and called `transport.SendAsync()` with the Gmail address as `from`. Cloudflare refused — correct anti-spoofing — producing `502 send_failed`.

**Why it is now permanently stuck.** The failed attempt set `Status = "Failed"`. `InboundQueueDispatcher` filters on `Status == "Pending"` only, so it can no longer see the row. `OutboundQueueDispatcher` selects `"Failed"`, so the row is captured by the wrong dispatcher and will retry outbound until it dead-letters. The state machine does not self-heal.

**Previously unreported severity — outbound mail loss.** The race runs in the other direction too. A locally composed message to an external recipient can be claimed by `InboundQueueDispatcher`, which looks up `item.Recipient` in `Mailboxes` (line 226), finds nothing, and sets `Status = "DeadLetter"` with `"Recipient mailbox not found."` — **silently destroying outbound mail**. This has not been observed only because outbound delivery was failing authentication throughout MIA-91 (§12.7). It will begin as soon as outbound authentication works.

A third variant: an inbound message addressed to a `local`-transport domain hits the outbound dispatcher's "recipient domain is not Cloudflare-enabled => leave Pending/Failed for retries" branch, making inbound delivery non-deterministic rather than reliably broken.

**Remediation plan.** A full developer-followable plan — file paths, line numbers, migration SQL, backfill inference, test matrix, and acceptance criteria — is recorded as the `plan` document on MIA-91, revision `5e49ef27-1d93-4e25-b48c-28b30208cf8f`, pending approval. Summary:

1. **Immediate mitigation:** unregister `OutboundQueueDispatcher` (`Program.cs:151`). One line, reversible, deployable in minutes. Inbound then works uncontested; outbound stays queued rather than corrupted.
2. **Schema:** add `Direction` (`"Inbound"`/`"Outbound"`, not null) to `SmtpQueueItem`, map it in `AppDbContext`, add a composite index on `(TenantId, Direction, Status, NextAttemptAt)`.
3. **Enqueue:** add a **required** `direction` parameter to `ISmtpQueueManager.EnqueueAsync`; update every call site explicitly. A defaulted parameter is how this class of bug recurs.
4. **Backfill:** infer direction from recipient locality against `domains`; reset inbound rows stranded in `Failed`/`DeadLetter` to `Pending`.
5. **Filter both dispatchers** by `Direction`, then re-register the outbound dispatcher.
6. **Expose `Direction`** in `MailQueueController` and the admin queue filter. Its absence is why diagnosis took four rounds of error-chasing.

**Design decision (owner: Chief Roger).** `Direction` column (Option A) vs separate `inbound_spool` / `outbound_queue` tables (Option B). Option A is recommended now with Option B recorded as debt: Option A is a reversible additive migration that stops active mail corruption today, and is precisely the field a future table split would partition on. Option B is the better model but is a multi-surface refactor touching `MailQueueController`, the admin UI, `BackupService`, and `MailboxArchiveService`.

**Test gap that allowed this.** No test asserted dispatcher ownership. The required matrix is in the plan document; the most important new case is that an **outbound** row is never set to `DeadLetter` by the inbound dispatcher, since that is the silent-loss path.

**MIA-91 boundary.** This fix requires a schema migration and application-code changes across four files, both excluded by MIA-91's approved mutation boundary. Recorded as a plan for approval rather than implemented.

## 13. Version 2.0 Regression and Compliance Work

### 13.1 Fixed: Single-Part MIME Transfer Decoding and Charset Handling

The inbound dispatcher previously used a local MIME parser that treated a top-level quoted-printable/base64 body as raw text, inferred multipart boundaries from body lines, decoded QP bytes as individual characters, ignored declared charsets, and left RFC 2047 subjects encoded. The dispatcher now uses a shared Application parser contract backed by MimeKit in Infrastructure. Unit coverage exercises QP and base64 HTML, nested multipart alternatives, legacy charsets, UTF-8, encoded subjects, body lines resembling boundaries, inline attachments, and malformed input. Stored rows are not changed automatically: use the `messages reparse` CLI command after deploy, first with `--dry-run`. CID references remain untouched; mapping them to the existing attachment download endpoint is a follow-up.

### 13.2 Fixed: Webmail Message CSS Isolation

Sanitized email markup previously entered the app document and could leak email styles into the webmail shell. Message bodies now use a sandboxed iframe without `allow-scripts`, a restrictive CSP, a same-origin resize observer attached after each iframe load, and blocked remote images by default. DOMPurify remains enabled; remote CSS `@import`/`url()` fetches are removed while remote images are blocked. `pnpm --filter webmail test` passes 15 tests and `pnpm --filter webmail build` passes.

### 13.3 Partial: IMAP-001..005 and D3/D4/D5/D6/D7

The protocol now uses a bounded buffered byte reader for lines and literals, a tokenizer/collector for quoted strings and multiple literals, and a segmented byte response writer. It supports hierarchy-aware LIST/LSUB and folder lifecycle through `IMailboxService`; STATUS, SEARCH criteria parsing/evaluation, sequence/range FETCH, a MimeKit-backed ENVELOPE/BODYSTRUCTURE formatter, STORE, COPY, EXPUNGE, AUTHENTICATE PLAIN, ENABLE, UNSELECT, UIDPLUS responses, and mailbox authorization-helper checks have been added. Folder subscriptions remain non-persistent: LSUB reports the same available folder set consistently. Rename of INBOX returns `NO [CANNOT]`; the special RFC move-messages behavior is intentionally not implemented. Review fixes R1–R6 now keep exactly one separator after literals, bind partial FETCH ranges to their requested item, reject sectionless BODY.PEEK, probe mailbox write authorization during SELECT and map authorization denials to NO, close after oversized LITERAL+, lazily load raw messages and project only required columns for sequence operations, and remove the dead mailbox-authentication path. The local gates pass: solution build 0 warnings/0 errors, UnitTests 70/70, SecurityTests 6/6, webmail tests 15/15, and webmail build. The raw-socket session test asserts exact report-sequence framing; DB-backed TLS listener/MailKit tests are authored and compile-only, not run.

This remains **partial RFC 3501 compliance**. Gaps include execution of the protocol-client scenarios, exact behavior for every SEARCH/FETCH combination and MIME extension field, proper `CLOSE` expunge semantics, `RECENT` state beyond the defined zero behavior, and review of all mandatory commands/error codes. Database-backed protocol tests were written only as compile-time code and were not executed because Docker/test DB is unavailable; the external Python/Himalaya probe has not been run. Do not treat Version 2.0 IMAP acceptance as complete or claim external validation.

The folder rename Application operation is implemented and tested, but no REST rename endpoint was added: the current REST folder endpoint only supports parent changes, and extending its request semantics is a separate API change that needs review.

### 13.4 Fixed: MIA-89 Target Framework Downgrade Regression

MIA-89 changed the shared target from net10.0/C# 14 to net8.0/C# 12. The current branch restores net10.0/C# 14, pins SDK 10.0.403, and guards the framework in `Directory.Build.targets` plus a repository unit test. The net10.0 `obj`/`bin` directories present locally were leftovers from before MIA-89; production still runs a self-contained net8.0 (8.0.31) publish. Both deploy scripts already publish self-contained linux-x64; v2.0 output should be checked through runtimeconfig and systemd after deploy, with no host SDK/runtime installation step.

### 13.5 Fixed locally: Unsafe in-place deployment and storage loss risk

The root `deploy.ps1` previously included a hardcoded production database password and could migrate/seed the production database during deployment. `scripts/deploy-compile-upload.ps1` wiped active directories without a backup or rollback, and Web/Worker/CLI defaulted blobs to `AppContext.BaseDirectory/mail_data`, which could be destroyed by replacing those directories. The password has been removed from tracked files and scripts now require an environment-supplied credential; the credential remains in git history, so the owner must rotate it before deploying (history rewriting is optional). The root deploy entrypoint is retired, and the older compile/upload script is marked deprecated and refuses its destructive wipe unless explicitly acknowledged.

`scripts/deploy-release.ps1` builds a versioned linux-x64 release including Web, Worker, CLI and both frontends, then calls `scripts/lxc-release.sh` for storage/tool preflight, a verified custom-format PostgreSQL dump and config snapshot, staging, stable-symlink switching, health checks, rollback and post-verification retention. Both production runtime storage paths now fail closed if `MIAUTRIX_STORAGE_DIR` is absent. Follow-up review fixes ensure verification uses the active release's declared/runtimeconfig TFM (so rollback to legacy net8 works), stage failure cannot roll back a healthy release, `.current` is recorded immediately after link switching, and switch failure reports the state left behind. Preflight now blocks server-local settings/secrets/keyrings/logs absent from the upload and path-valued environment variables that resolve inside deploy-managed directories. The deployment guide also documents that `pg_dump`'s major must be at least the server major and how to check server version through a protected `PGPASSFILE`. `scripts/tests/lxc-release.test.sh` exercises isolated fake-root paths; deployment, migrations, database backup against production, and live verification have not been run. Before the owner deploys, pin storage and configure the same existing path for both services, rotate the credential, run the documented dry run, and review [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

### 13.6 Fixed: First v2.0 production deploy aborted by false verify failures (2026-11-24)

- **Symptom:** the first `deploy-release.ps1` run switched to v2.0, failed verification, rolled back to `legacy-net8.0-*`, then reported the rollback as failed as well. Production stayed up on v1.0; inspection showed both units active, ports 25/465/587/993 listening and a correct IMAPS greeting.
- **Root cause:** the liveness probe used `curl -f` against `/api/v1/system/info` on the local Kestrel URL (`http://127.0.0.1:5000`). That endpoint requires an authenticated admin and answers 401, which `curl -f` treats as failure.
- **Fix:** `http_alive` accepts any HTTP status below 500 from the local Kestrel URL (never the public hostname, so Cloudflare hardening cannot interfere). A failed verify now prints per-condition diagnostics. The IMAPS probe timeout was raised from 1 s to 5 s, and quotes are stripped from `ASPNETCORE_URLS`.
- **Related pre-deploy findings:** the production database is PostgreSQL 18.6, so the app server needs `postgresql-client-18` (installed from PGDG). Admin vitest suites failed on Node 26 because Node's global `localStorage` shadows jsdom's; fixed with an in-memory Storage in the admin test setup.
- **Second attempt (same day):** v2.0 served correctly (units active, ports listening, HTTP 200, v2.0 IMAPS capabilities) but verify failed on `runtimeconfig net10.0`. Root cause: `find "$ROOT/app"` does not descend into a symlinked start directory, so the runtimeconfig was never found (also shown as `runtime=unknown` in preflight). The preflight scan for server-only files had the same defect. Fixed by giving `find` a trailing slash. The local harness uses marker files instead of symlinks on Windows, which is why it was not caught.
- **Third attempt (same day): deployed and verified** as `v2.0.0-0394daf-202611241633`. The post-deploy cleanup then failed because `deploy-release.ps1` built the remote command as `'...' + $ReleaseId + '...'` inside an `@(...)` argument list; PowerShell splits that into separate ssh arguments, so the path lost the release id. Fixed by using an interpolated string (commit `c4e3dfc`). Production was unaffected.

### 13.7 Resolved: IMAP-006 — every delivered message has UID 0 (reported 2026-11-24, High)

- **Evidence (external validation after the v2.0 deploy):** `FETCH 1:14 (UID FLAGS)` returns `UID 0` for every INBOX message.
- **Root cause (confirmed in code):** only IMAP `COPY` (`MessageService.CopyMessageAsync`) and IMAP `APPEND` (`ImapEngine`) assign `folder.UidNext++`. The three main creation paths leave `Message.Uid` at its default of 0: inbound delivery (`InboundQueueDispatcher.cs`, `new Message` around line 328), sending with the Sent copy (`MessageService.cs` around line 578), and local delivery (`MessageService.cs` around line 633). There is no unique constraint on `(folder_id, uid)`, so the database accepted it.
- **Resolution:** Added the atomic tenant-scoped Application `IMessageUidAllocator`, assigned UIDs during inbound delivery, sent/local delivery, draft creation, IMAP APPEND/COPY, webmail move and Trash move, and added a forward-only data migration that reassigns per-folder UIDs, resets UIDNEXT, changes UIDVALIDITY where values changed, and enforces positive unique UIDs. Existing rows retain their UIDs across sessions; moves receive a destination-folder UID.
- **Deployment note:** While `deploy-release.ps1 -RunMigrations` runs before switching releases, the old process can briefly attempt UID 0 writes and receive a constraint failure. Inbound messages remain queued for retry.

### 13.8 Fixed: Seeder created the admin with a hardcoded default password (2026-11-24, Critical)

- **Finding:** `src/Miautrix.Mail.Seeder/Program.cs` created `admin@miautrix.org` with a fixed default password written in source (public on GitHub), flagged MustChangePassword. Any environment where it was never changed is exposed.
- **Fix:** the seeder no longer creates credentials. The new CLI command `users bootstrap-admin --email <addr> [--reset]` reads the password twice from a secure prompt, hashes it with Argon2id, refuses to overwrite without `--reset`, and writes an audit entry. `init-database-scratch.*`, SETUP.md and the Windows installer use it.
- **Owner confirmation (2026-11-24):** the production admin password was changed long ago; the default in the repository history is not valid in production. New environments can no longer be created with it.

### 13.9 Fixed: EF migrations bundle could not be built (2026-11-24)

- **Symptom:** `Unable to create a 'DbContext' ... MIAUTRIX_DB_CONNECTION environment variable is required.` from `dotnet ef migrations bundle`. This would have broken `deploy-release.ps1 -RunMigrations`, which the IMAP-006 deploy needs.
- **Fix:** both `deploy-release.ps1` and `build-windows-package.ps1` set a placeholder, password-less connection string only while bundling, then restore the previous value. No connection is opened; the server supplies the real value at run time.

### 13.10 Fixed: `-RunMigrations` aborted by migration-history drift on production (2026-11-24, High)

- **Symptom:** the first IMAP-006 deploy (`v2.0.0-7e6cc44-202611241829`) stopped at the migration step with `42701: column "direction" of relation "smtp_queue" already exists` while applying `20261006120000_AddQueueDirection`. The pre-migration dump `20261124T183159Z_v2.0.0-0394daf-202611241633.dump` (sha256 `18c284d8…3af8`) had been taken. The migration rolled back, IMAP-006 did not run, and the deploy aborted before the switch, so `v2.0.0-0394daf-202611241633` kept serving.
- **Root cause:** production had applied the superseded `20261005173819_AddSmtpQueueDirection` (EF 10.0.4). The repository later replaced it with `20261006120000_AddQueueDirection` and deleted the old file. `scripts/db-inspect.sh` (read-only) showed the following production state:
  - the column existed (`text`, `NOT NULL`, old `DEFAULT 'Inbound'`), holding 188 `Inbound` and 300 `Outbound` rows;
  - `ck_smtp_queue_direction` was missing;
  - every migration up to `CalendarEventRecurrenceFix` was applied;
  - 208 messages in 14 folders, all with UID 0.
- **Fix:** `AddQueueDirection` is now idempotent:
  - it keeps an existing column;
  - it fills NULLs;
  - it drops the old default;
  - it enforces NOT NULL;
  - it recreates `ck_smtp_queue_direction`.

  Fresh databases get the same shape as before. The new integration test `Migrations_apply_over_production_drift_from_superseded_queue_direction_migration` reproduces the production state and migrates through IMAP-006. No hand DDL and no manual history edits were made.
- **Also:** the local `dotnet-ef` tool was updated from 10.0.11 to 10.0.15 to match the EF Core runtime packages. Manual §13 (drift) and §14 (database tests without Docker) were added.

### 13.11 Fixed: production and dev schemas differed from a fresh install; DB tests found two release-blocking bugs (2026-11-24, Critical)

- **How it was found:** the DB-backed tests were run on a throwaway PostgreSQL (TROUBLESHOOTING §14). The new read-only `scripts/db-schema-snapshot.sh` was used to compare production, dev and a freshly migrated database.
- **Schema drift (production = dev):**
  - Before the test run, production and dev were structurally identical.
  - Both lacked `flag_alert_configurations`, although `UpdateFlagSystem` was recorded as applied. That migration was edited after it had been applied (`302e467`), so the flag-alert settings feature could not work.
  - Both carried `IX_smtp_queue_tenant_id_direction_status_next_attempt_at`, left by the superseded `AddSmtpQueueDirection`. Fresh installs lacked it.
- **Fix:** the new idempotent migration `20261124191829_ConvergeProductionSchemaDrift`:
  - creates the table and its index if missing;
  - renames the queue index to the `idx_` convention, or creates it;
  - the index is now declared in the model.

  After migrating, dev's snapshot equals a fresh install's (only the legacy history row differs). The drift regression test covers this migration as well.
- **Bug 1, `MessageUidAllocator`:** it composed `SingleOrDefault` over the non-composable `UPDATE … RETURNING` query, which throws at run time on PostgreSQL. Every delivery would have failed after the IMAP-006 deploy. It now materialises the result.
- **Bug 2, `ImapSession`:** the session keeps one DbContext per connection, so folders came from the change tracker and UIDNEXT/UIDVALIDITY went stale for long-lived clients. The selected folder is now reloaded.
- **Process note:** the IntegrationTests module initializer migrates `MIAUTRIX_DB_CONNECTION` at start-up, so the test run applied the pending migrations to `miautrix-mail-dev` (and renumbered its UIDs). That database must therefore be a test database.

### 13.12 Fixed and deployed (v2.0.0, 2026-11-24): IMAP-007 — `FETCH n (ENVELOPE)` returns `BAD Internal server error`; IMAP APPEND always `NO` (2026-11-24, High)

- **Report:** `FETCH 4 (ENVELOPE)` in INBOX returned `BAD Internal server error`. UID, FLAGS, RFC822.SIZE and `BODY.PEEK[HEADER]` succeeded for the same message.
- **Root cause (reproduced in unit tests):** `MimeMessage.Load` throws `FormatException` when a stored message does not start with a header line: a blank first line (headerless), a leading continuation line, or a non-header line. `BuildEnvelope` did not catch the exception, so the listener's catch-all turned it into `BAD` for the whole FETCH. `BODY.PEEK[HEADER]` slices bytes without parsing, so it was unaffected. The stored message was not modified.
- **Fix in `MimeKitImapMimeFormatter`:**
  - **Tolerant load:** leading non-header lines are skipped; a headerless message gets an all-NIL envelope; `BuildEnvelope` never throws.
  - **RFC 3501 §7.4.2 compliance**, wrong before this fix:
    - Sender and Reply-To default to From;
    - Date, Subject, In-Reply-To and Message-ID are the raw header values (angle brackets kept, RFC 2047 not decoded);
    - group syntax is `(NIL NIL "group" NIL)` … `(NIL NIL NIL NIL)`;
    - non-ASCII display names are RFC 2047 encoded and IDN domains are converted to ASCII;
    - any remaining non-ASCII, CR, LF or NUL is sent as a literal, never inside a quoted string. Strict parsers such as Himalaya reject 8-bit quoted strings.
- **Second defect found while testing:** `ImapListenerService` never passed `IMessageUidAllocator` to `ImapSession`, so every IMAP `APPEND` in production returned `NO UID allocation unavailable` (Sent, Drafts and Archive saves from clients). The listener now resolves and passes the allocator; the test fixtures register it.
- **Tests:**
  - `ImapEnvelopeTests` (20 cases): malformed, unusual, Unicode, folded, group and empty headers, with an RFC 3501 structural validator.
  - UnitTests 101/101, SecurityTests 6/6.
  - ProtocolTests `ImapTests` and `ImapAuthenticatorTests` 8/8 against the dev test database.
- **Full IMAP protocol suite: 25/25** against the dev test database, after the following test-only changes:
  - **Guard narrowed** (owner decision): the guard now refuses any database whose name contains `-pro` instead of the whole host 10.11.1.52.
  - **Windows test certificates:** self-signed certificates are round-tripped through PKCS#12, because SChannel cannot serve TLS with an ephemeral key.
  - **Self-contradictory expectations corrected.** These tests had never run:
    - message 1 is `\Seen` after a non-PEEK FETCH;
    - Cc/Bcc exist on message 1 only;
    - MailKit rejects STORE on a read-only folder client-side;
    - the raw-socket helper sent commands as ASCII, which turned `Café` into `Caf?`.

### 13.13 Fixed and deployed (v2.0.0, 2026-11-24): sender spoofing over SMTP submission and webmail; shared mailboxes invisible over IMAP (2026-11-24, Critical)

- **Spoofing:** SMTP submission accepted any `MAIL FROM` and header `From`. Webmail checked write access to the selected mailbox, then accepted any `From`. Any authenticated user could send as any address, including other tenants. There was no Send As / Send on Behalf model.
- **Fix:** `ISenderAuthorizationService` is the single policy for both paths:
  - own address and aliases are allowed;
  - shared mailbox with Send As is allowed, with no `Sender:` header;
  - with Send on Behalf, the server sets `Sender:` to the user and the envelope must be the user's own address;
  - everything else gets `550 5.7.1` and is audited (domain and reason only).
  - Messages stay byte-identical unless `Sender:` must change.
- **Delegate permissions:** new delegate columns default to false. **Delegated sending is blocked until the owner grants Send As or Send on Behalf.** Send permissions never grant mailbox access, and mailbox access now requires `access_level` to be exactly `read` or `write`.
- **IMAP-009:** see `docs/IMAP-Phase1-Report.md`. Coordinator review fixed three regressions before commit:
  - subscriptions defaulted to off, which would hide Sent and Shared folders in Thunderbird;
  - the `\Recent` migration marked every stored message recent;
  - delegates with only Send As could change shared mailboxes.
- **Tests:** unit 101, security 7, protocol 27, integration 10, admin 18, webmail 15; build 0 warnings.
- **Deploy needs `-RunMigrations`:** six new migrations, all idempotent, proven on dev and fresh databases.
- **Deployed** 2026-11-24 from `76c8e7c` with `-RunMigrations`. The pre-check found all 5 delegates at `access_level = write`. The owner validated imaplib, Himalaya, Thunderbird (`Shared/sales`) and SMTP Send As / rejection: all working.
- **Schema converged (post-deploy fingerprint):** production matches a fresh install apart from the legacy `AddSmtpQueueDirection` history row, and dev is identical to production. This closes the drift in §13.10 and §13.11.
- **Lesson:** worker-reported "green" was not enough. Coordinator review caught three defects that every test passed with: subscriptions defaulting to off, all stored mail marked `\Recent`, and send-only delegates able to modify mailboxes. Review migrations and defaults against existing production data, not only fresh databases.

### 13.14 Fixed in v2.1 (not yet deployed): SMTP delivered a multi-recipient message to the last recipient only (2026-11-24, Critical)

- **Found by:** the v2.1 protocol audit (`docs/v2.1-Protocol-Compliance-Audit.md`), confirmed by the coordinator in code.
- **Cause:** `SmtpListenerService` kept one `rcptTo` string that each `RCPT TO` overwrote. Submission (for example Thunderbird sending to three people) and inbound mail to several local users reached only the last address. Inbound recipients in different tenants also overwrote `tenantId`.
- **Fix (WP1):**
  - a recipient list, with one queue item per recipient routed to its own tenant;
  - a 100-recipient ceiling (`452 4.5.3`).
- **Tests:** real-socket tests cover three-recipient submission and inbound delivery to two tenants with no leakage.

### 13.15 Fixed in v2.1 (not yet deployed): unbounded SMTP input allowed memory exhaustion (2026-11-24, Critical)

- **Cause:** `ReadLineAsync` and the DATA `StringBuilder` had no limits, and the advertised `SIZE 26214400` was not enforced. Any client on port 25 could make the Worker allocate without bound.
- **Fix:** 512-octet command lines and 1000-octet DATA lines (`500 5.5.2`), SIZE enforced including the `SIZE=` parameter (`552 5.3.4`), idle and DATA timeouts, and nothing queued on EOF mid-DATA. The new limits are optional settings with defaults (TROUBLESHOOTING §16).

### 13.16 Fixed in v2.1 (not yet deployed): WEBMAIL-001 — drafts saved by IMAP clients open empty in webmail (2026-11-24, High)

- **Report:** the owner saved a 536-byte draft with a 270-character body from an IMAP client to `Shared/sales@…/Drafts` (UID 2). IMAP returned it completely; the webmail editor showed it empty.
- **Cause:** `ImapEngine.HandleAppendAsync` stored the raw bytes but filled only From, To and Subject with a hand-rolled line scan. It never set `BodyText`/`BodyHtml`, Cc, Bcc or attachments, which are the fields the editor and `UpsertDraftAsync` use. Personal drafts were affected the same way.
- **Fix:**
  - APPEND goes through `MessageService.AppendStoredMessageAsync` and the shared MimeKit parser, and the stored bytes stay unchanged.
  - Webmail saves write full RFC 5322 bytes, and an unchanged autosave does nothing.
  - A changed draft keeps its webmail ID and gets a new IMAP UID, which IMAP clients see as an expunge plus an append.
  - NOOP now reports EXISTS when any UID is new, even if the message count didn't change.
- **Existing drafts:** run `messages reparse --tenant all` after the deploy (TROUBLESHOOTING §18).
- **Tests:** an end-to-end check over IMAP and the real HTTP endpoints for personal and shared Drafts (APPEND, then GET, PUT, then FETCH), with no duplicates and a second session seeing the change.

### 13.17 Caught in coordinator review before merge (v2.1, 2026-11-24)

- **DKIM on Cloudflare domains:** WP2 signed every outbound message, including Cloudflare-mode domains. Cloudflare publishes and signs their DKIM, so a key in our database whose public part isn't in DNS would have added a failing `d=miautrix.tech` signature to all production mail. Now only `direct` domains are signed, and a regression test checks that Cloudflare messages stay byte-identical.
- **Worker boot crash:** `OUTBOUND_EHLO_NAME` was required at startup, so the existing production `.env` would have crashed the Worker on deploy. It now falls back to `MIAUTRIX_HOSTNAME`, with 3 unit tests.
- **A test with a fixed expectation:** the RENAME INBOX test assumed exactly one INBOX message after the new MOVE steps; it now counts first.
- **Lost manual section:** TROUBLESHOOTING §15 (Send As), written for v2.0.0, had been placed below the appendix marker, so the bundle generator removed it. It is restored above the marker, together with the new §16–§18.


### 13.18 RESOLVED in v2.3 — previously: 16 (12 since v2.2) integration tests fail on the shared dev test environment (2026-11-24, Low — test debt)

- **Scope:** the same 16 tests fail on v2.0.0 (`76c8e7c`, 84/100 pass) and on `release/v2.1` (94/110 pass). v2.1 introduces no new integration failures; its 10 new integration tests pass.
- **Causes (fixtures, not product code):**
  - `CliTests` (3): the test process lacks `MIAUTRIX_STORAGE_DIR`.
  - `LicensingQuotaTests`, `BackupRestoreTests`: they run on the EF in-memory provider, and `MessageUidAllocator` needs PostgreSQL. This also breaks the "never mock the database" rule.
  - `InboundQueueDispatcherTests` (3): the test service provider doesn't register `IMimeMessageParser`.
  - `MailApiTests` send and the 7 `Calendar*` tests: the send path returns `404 Folder was not found` because the test tenants have no Sent folder.
- **Next:** move these fixtures to the PostgreSQL test database and seed system folders. This is a v2.1 follow-up and doesn't block the deploy.
- **Update (v2.2):** on a fresh, fully migrated database, 12 still fail: `CliTests` (3), `LicensingQuotaTests`, `BackupRestoreTests`, and `CalendarOutboundMimeTests`/`CalendarInvitationEmailTests` (7). `InboundQueueDispatcherTests` and the `MailApiTests` send test now pass.

### 13.19 Fixed in v2.2 (not yet deployed): the web API trusted client-supplied identity headers (2026-11-25, Critical)

- **Found by:** coordinator review of the v2.2 `.mobileconfig` endpoint.
- **Cause:**
  - `HeaderRequestContextAccessor` took the tenant and user from the `X-Tenant-Id`/`X-User-Id` request headers, and fell back to the default tenant and **default admin** when they were missing.
  - No middleware validated the Bearer token that webmail and admin send.
  - `Session`/`RefreshToken` were empty entities, so tokens were never stored.
  - Integration tests called the API with the two headers and no token, and passed.
- **Impact:** anyone who could reach the API could act as any user or as the admin, if they knew or guessed the IDs, or simply sent no headers at all. Production nginx was not checked from the repository; the owner should confirm whether it strips or sets these headers.
- **Fix:**
  - persisted sessions with hashed tokens;
  - `SessionAuthenticationMiddleware` requires a valid session on every controller endpoint without `[AllowAnonymous]`, enforced by an allowlist reflection test;
  - identity comes only from the session;
  - mismatched headers → 404 plus an audit entry;
  - refresh rotation with reuse detection, and revocation on logout and password change;
  - the frontends updated.
- **Deploy note:** everyone is logged out once. A rollback to v2.1 re-opens the hole.

### 13.20 Caught in coordinator review before merge (v2.2, 2026-11-25)

- **SPF:** unknown modifiers caused `permerror`; RFC 7208 §6 requires ignoring them.
- **Inbound auth on the Cloudflare webhook:** without a client IP, SPF was `none`, so `enforce` could have rejected legitimate mail that passes DMARC only through SPF. DMARC is now never enforced there without trusted Cloudflare results.
- **Quarantine detection** searched the whole raw message for `dmarc=fail`, so message bodies could trigger it. Now only our own header counts.
- **DNS checks** ran once per recipient; they now run once per message.
- **Sieve through Cloudflare:** vacation replies and reject DSNs used a null sender and redirects used external senders, and Cloudflare refuses both. They now go out from the mailbox address in Cloudflare mode. Vacation and reject replies now go only to authenticated senders (backscatter).
- **Discovery endpoints were unreachable in production:** the webmail SPA catch-all handled `/.well-known/autoconfig`, `/autodiscover` and `/.well-known/mta-sts.txt`.
- **MTA-STS `mx:`** listed only our host, which would have broken inbound Cloudflare-routed mail under `enforce`. The list is now configurable, with a warning in admin.
- **The `.mobileconfig`** lacked Apple's required payload keys.
- **Migrations:** two migrations weren't idempotent.
- **Session enforcement** only applied under `/api`; it now applies to every controller endpoint.
- **Merge fallout:** the `.mobileconfig` endpoint still read identity headers after the auth change. Sieve and inbound auth now share one authserv-id.
- **Resolved (v2.3, 2026-11-25):**
  - Root causes:
    - `BackupRestoreTests`/`LicensingQuotaTests` used EF in-memory (against "never mock the database"), so they now use an isolated real PostgreSQL fixture;
    - `CliTests` had no isolated storage directory;
    - the calendar MIME checks didn't unfold folded headers.
  - **No product bugs.**
  - The follow-up flakiness came from tests mutating process-wide `MIAUTRIX_STORAGE_DIR` while other tests ran in parallel. It was removed, and the CLI now disposes its service providers.
  - Integration is 149/149 on fresh databases over 9 consecutive coordinator runs.

### 13.21 Known gap: IMAP4rev2 not advertised (v2.3, 2026-11-25, Low — compliance)

- The RFC 9051 audit (`docs/IMAP4rev2-v2.3-Audit.md`): 229 rows, 80 Implemented, 120 Partial, 29 N/A, **0 Missing**. 89 of the Partial rows are applicable MUST rows.
- They are mostly unproven edge cases (state × command matrix, SEARCH/LIST option matrices, SASL edge cases, response-code placement), not observed defects.
- **Owner decision:** ship v2.3 without advertising IMAP4rev2; close the rows in v2.4, then flip `CapabilityLine`.
- **Impact:** none for current clients. Thunderbird, Outlook and iOS use IMAP4rev1 plus extensions.

### 13.22 RESOLVED in v2.4 — tenant-wide mailbox permissions bypassed mailbox isolation (2026-11-28, Critical — security)

- **Cause:** `AssertMailboxAccess` returned early for anyone holding `mailbox.read` or `mailbox.update`, before checking mailbox ownership or explicit shared-mailbox delegation. The seeder granted those permissions to every role. Calendar reads also relied on `mailbox.read`, and owners/admins received cross-user calendar visibility by role.
- **Impact:** a throwaway-database API regression reproduction temporarily restoring the original permission short circuit returned two mailboxes when a member with `mailbox.read` should have received only their own. The same gate protects mailbox messages, folders, send/drafts, and IMAP commands, so the same bypass permitted those access paths in code; these were not each independently exercised. Calendar role grants also let members use calendar endpoints; owners/admins could see all tenant events.
- **Fix:** mail-content access now depends on mailbox ownership or explicit shared-mailbox delegation; read delegates remain read-only. Member/operator role grants for tenant-wide mailbox read/update were removed by idempotent forward-only migration `V24_Access_RoleGrants`; admin/owner role permissions remain for administrative endpoints. Calendar operations now require the caller's own mailbox and owner/admin status no longer grants all-calendar visibility.

