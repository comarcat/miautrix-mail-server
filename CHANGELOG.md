# Changelog

All notable changes to this project are documented here.

## [2.7.2] - 2026-12-30

- Removed the seeder's hard-coded domain, administrator user, and mailbox; bootstrap now creates the administrator from an interactive prompt.
- Added Linux Community packages and installers for Debian 13 and Ubuntu 24.04.
- Renamed the webmail login logo to a neutral asset name.

## [2.7.1] - 2026-12-21

- Fixed the licensing check-in busy loop and handled invalid stored license files safely.
- Added truthful `/health` reporting for database, license, and worker listener health.

## [2.7.0] - 2026-12-20

**Released:** deployed to production on 2026-12-20 04:10 UTC as `v2.7.0-a1d5adc-202612200407` (no migrations; DB backup `20261220T041024Z_v2.6.0-570323f-202612131248.dump` taken first).

New webmail UI and installable PWA. Frontend only: no migrations, no new or changed `.env` settings, no server changes. Deploy without `-RunMigrations`. Rollback to v2.6.0 is safe. Handoff: `docs/HANDOFF-v2.7.md` (rebuild detail in `docs/HANDOFF-v2.7-rebuild.md`).

- Rebuild every webmail screen from the 31 Stitch references (shell, mail, compose, calendar, contacts, settings, security/MFA, login, PWA, notices); remove `legacy.css` and `pwa.css`; add a visual-diff gate (`pnpm --filter webmail visual`) with reference fixtures.
- Detect new webmail versions from the deployed bundle's `version.json` instead of the API git sha (fixes the permanent reload banner); per-build dismissal; the service worker never caches `version.json`.
- One compact-layout rule shared by JS and Tailwind (`compact`/`desk` variants); phone landscape uses the mobile layout; resizable inbox list that cannot overlap the reader; fluid reading pane; full-width contacts detail.
- Background refresh of the message list and folder counts on the auto-refresh interval (default 5 minutes) and after send, delete, move, archive, spam and bulk actions; paused while hidden or offline; stale and other-folder responses are discarded.
- Settings: mobile section list and scrolling, "Install app" row (prompt, iOS instructions, installed state), notification permission prompt that persists "Later" and requests permission on Enable.
- Dark theme: HTML email rendered on a light canvas, readable subject, fixed Settings panels; automated contrast audit at 0 offenders.

- Add responsive webmail shell with desktop and mobile navigation, persistent theme and language preferences, and local brand configuration.
- Add typed Spanish and English catalogs, bundled design fonts, Tailwind CSS v4 build tooling, light and dark design tokens, and shared accessible UI primitives.
- Remove the password recovery link pending the v2.8 server work.
- Add E6 settings navigation, folder management, voluntary password change, verified MFA recovery flow, device credential controls, editable mail rules, sanitized signatures, out-of-office settings, and localized login/settings UI.
- Keep app-password controls hidden because the current webmail API does not expose app-password management; signature assignment by sending identity and out-of-office date ranges are also hidden pending server support.
- Rework the composer with recipient chips, directory suggestions, accessible discard confirmation, identity selection, sanitized signature insertion, and drag-and-drop draft attachments.
- Attachment maximum size cannot be enforced in v2.7: the draft upload endpoint and web configuration expose no limit. The composer displays file sizes and upload errors; a shared server limit is → v2.8.
- Forwarded messages still omit the original attachments because the current compose flow has no server operation to copy them into a new draft; this remains → v2.8.
- Add paginated and searchable inbox results, shared mailbox access indicators, message actions, attachment previews, and bulk mail operations.
- Add the base-aware installable PWA shell, manifest and icons; cache only versioned static app assets, with offline, session-expired, install and update prompts.
- Split Inbox, Composer, Contacts, Calendar and Rules into lazy-loaded view chunks with an accessible loading status; keep the shell and authentication views eager.
- Add a declarative Orca/Edge capture harness that sets a real desktop or mobile viewport, validates language/theme/content and writes checked PNG output.
- Keep the app shell available when an authenticated lazy view fails to load, with localized offline guidance and an online-only reload action.
- Resolve the login and shell brand image against Vite's normalized `BASE_URL`, and localize the iPhone/Mac device setup action in Spanish and English.
- Improve Calendar week event-chip readability with theme-matched text colors and mobile spacing.

## [2.6.0] - 2026-12-13

**Released:** deployed to production on 2026-12-13 as `v2.6.0-570323f-202612131248` (4 migrations applied, verified DB backup taken first).

Four expansion migrations: deploy with `-RunMigrations` — `V26_AuthLockout`, `V26_CalendarDavExpand`, `V26_UserMfa`, and `V26_DeviceCredentialsExpand`. No new or changed `.env` settings. Handoff: `docs/HANDOFF-v2.6.md`.

**Owner steps:** Configure nginx to forward the Cloudflare Tunnel's `X-Forwarded-Proto` and proxy `/.well-known/caldav` and `/dav/` to the app; see [CALDAV.md](docs/CALDAV.md) and [DEPLOYMENT.md](docs/DEPLOYMENT.md). Optional CalDAV DNS SRV/TXT records are documented in `docs/CALDAV.md`. Keep the Data Protection key ring persistent across releases: with production `MIAUTRIX_STORAGE_DIR=/opt/miautrix-mail/data/mail`, the app writes `/opt/miautrix-mail/data/mail/data-protection-keyring`, outside the release directory. Users in MFA-enforced domains will be prompted to enroll TOTP at their next login.

Rollback to v2.5.2 is supported after these migrations; v2.5.2 ignores CalDAV tombstones (deleted events may reappear in webmail) and writes no `calendar_changes`, so devices need a full resync after rolling forward. See [DEPLOYMENT.md](docs/DEPLOYMENT.md#rollback).

### Added
- Added Ical.Net based CalDAV event mapping, original iCalendar retention, and a read-only webmail indicator for externally edited recurrence.
- Real TOTP MFA for webmail login, including replay protection, one-time recovery codes, enforced-domain enrollment, per-user encrypted secrets, and audited admin reset.
- Trusted device credentials for CalDAV, IMAP, and SMTP with one-time random tokens, hashed storage, revocation, password-change invalidation, and Apple profiles.
- CalDAV discovery, principal/home/collection PROPFIND, OPTIONS, collection property updates, and XXE-safe bounded DAV XML handling.
- CalDAV client discovery and deployment guidance, Apple profile payload, and inbound authenticated iMIP REPLY/COUNTER processing.
- Shared IMAP, SMTP and CalDAV credential validation with persisted lockout, MFA audit-only events, DAV Basic auth over TLS, and central secret redaction.
- Added an owner recommendation for Android access in v2.6, including DAVx⁵ CalDAV setup and mail connectivity options.
- **Outbound mail-flow rules:** rules with direction "outbound" run on mail sent by local users (SMTP submission and webmail), after the sender policy and before queueing: reject (550 5.7.1 / error in webmail), add header, subject tag, BCC to a local mailbox. Fail-open on engine errors; fired rules traced. Rule Designer has an Inbound/Outbound switch (outbound dry-run not available yet).
- CalDAV schema expansion adds stable calendar UIDs, ETags, tombstones, change history, and collection settings.
- CalDAV event GET/PUT/DELETE, ETag conditions, calendar-query, multiget and sync-collection now use the shared calendar persistence/change-log path; DAV writes do not send iMIP.
- DAV requests are limited to 120 per authenticated user per rolling minute per Web process, with `Retry-After: 60` on excess requests.
- Rejected-log entries can create or open a disabled, pending-review sender-domain rejection rule in the Rule Designer.
- Release dry runs save a checksummed artifact manifest and migration bundle for reuse when the commit and tracked tree are unchanged.

### Changed
- Calendar recurrence is stored as one series row; webmail displays externally edited recurrence read-only. See `docs/v2.6-contracts.md`.
- DAV request limits are per Web process; outbound mail-flow rules do not have a dry-run mode yet.

### Security
- **MFA and lockout were not enforced before 2.6:** the web login accepted a password without checking the TOTP code, and the admin's per-domain "MFA enforced" and lockout settings were stored but never applied. Both are now enforced (lockout also on IMAP, SMTP and DAV).
- Webmail MFA enrollment and login use TOTP, recovery codes, replay protection, encrypted secrets, and audited administrator reset. MFA enforcement remains audit-only on IMAP, SMTP, and DAV.
- Shared IMAP, SMTP, and CalDAV credential validation adds persisted lockout; IP and DAV rate limits are per process.

### Fixed
- Centralized calendar event and attendee change tracking now writes change-log entries with the entity save.

### Known limitations
- Webmail's list and availability views use the series' simple fields, so moved recurrence exceptions appear at their original time.
- Outbound mail-flow rules have no dry-run mode.
- MFA is audit-only on IMAP, SMTP, and DAV.
- Authentication and DAV rate limits are per process.

## [2.5.2] - 2026-12-12

No migrations, no new `.env` settings. Handoff: `docs/HANDOFF-v2.5.2.md`.

### Security
- Calendar mutations now require write access to the mailbox; read-only delegates cannot change calendar data.
- Contact operations require active tenant membership and personal contact ownership.

## [2.5.1] - 2026-12-12
No migrations, no new `.env` settings. Handoff: `docs/HANDOFF-v2.5.1.md`.
### Fixed
- **IMAP LIST returned no folders** for mailboxes that had never opened webmail, so clients such as ITFlow (DirectoryTree IMAPEngine) could not find INBOX (`Mailbox::inbox(): ... null returned`). `LIST`, `LSUB` and `STATUS` now create the default folders once per session (as `SELECT` already did), the session's own mailbox is always listed, and the top-level inbox is always reported as `INBOX` (RFC 3501/9051). Shared mailboxes stay filtered by permission. New raw-socket regression tests cover a mailbox with no folders.
- Webmail reload banner now disappears after reloading (short vs full commit id).
### Removed
- Admin "A new version is available" banner.

## [2.5.0] - 2026-11-29

Four idempotent migrations: deploy with `-RunMigrations`. There are no new `.env` settings.

`V25_Contract_LegacyLicenses` drops the legacy tenant-scoped licence tables, which v2.4 no longer used. Handoff, with the owner steps (including a one-time nginx cache change): `docs/HANDOFF-v2.5.md`.

### Added
- **Admin → Spam & Bounces** (admin and owner only, behind a danger warning):
  - **Spam & quarantine:** release (counts as approved) or delete permanently;
  - **Hard bounces:** retry once or delete;
  - **Rejected:** a log of SMTP/webhook rejections (who, when, why, reply code), with CSV export, kept 90 days (`V25_MailRejectionEvents`).

  Every action needs confirmation and is audited.
- **Admin → Shared Mailboxes → Folders:** move a custom folder, with its messages, to a user's mailbox (dry-run first), or delete it after typing its name. It uses the same service as the `folders shared-custom` CLI.
- **Version:**
  - the software version is shown at the bottom of the admin menu (`GET /api/v1/system/version`, from the deployed `RELEASE.json`);
  - admin and webmail show a "New version available — Reload" banner after an update.
- **Real data on Reports, Identity, System and Dashboard:**
  - Reports have real counts for 24h/7d/30d/90d, a daily series and a real CSV/JSON export;
  - Identity shows the real local accounts, MFA policy and app passwords, with SSO/SCIM "not available in this version";
  - System shows the real version, uptime, OS, runtime and CPU cores, or "Unknown".

### Changed
- **No browser pop-ups:** webmail and admin use in-app dialogs for every confirmation and prompt, and tests forbid `prompt`/`confirm`/`alert`.
- **Converted users:** when a deleted user's address becomes a shared mailbox, their personal folders are kept as folders of that shared mailbox (`folders.origin = converted_user`, migration `V25_Folders_Origin`). Creating new custom folders on shared mailboxes is still refused.
- **Webmail shared mailboxes:** custom folders on a shared mailbox are shown read-only ("Ask an admin to move or delete this folder").
- **Dashboard:**
  - the delivery success rate shows "—" when there were no attempts;
  - "Delivered 24h" counts only real deliveries.
- **Permissions:**
  - `V25_Permissions_Domain` makes sure existing tenants hold every permission the seeder grants owner and admin;
  - new tests fail if a checked permission is missing from the catalogue or from the migrations.

### Fixed
- **Rule Designer and Aliases screens** now follow the admin's blue theme: several style classes were undefined.
- **Webmail personal folders:**
  - create, rename, move, delete and dropping messages work on your own mailbox, even while a shared mailbox is open;
  - folders survive a reload and appear in IMAP.
- **Domain MFA settings** checked a permission no role had (`system.manage`); now `domain.manage`.
- **CLI `domain list --user`** checked `domain.read`; now `domain.view`.
- **Admin System screen** no longer shows invented values (`1.0.0-rtm`, `Debian 12`, CPU count as "workers").
- **Reports, Identity and Dashboard** no longer show invented numbers.
- **`deploy-release.ps1 -LocalTest`** no longer fails on a hard-coded v2.0.0 release id. `RELEASE.json` now includes `version`.
- **Smoke test** checks `/api/v1/system/version`, with an optional `-ExpectedReleaseId`.

### Moved out
- **v2.6:**
  - outbound rules;
  - Android access over the Cloudflare-only transport (recommendation first);
  - a "Block sender domain" shortcut from the Rejected log.
- **v3:** IMAP4rev2.

## [2.4.0] - 2026-11-28

Five idempotent migrations: deploy with `-RunMigrations`. Two new optional `.env` settings, validated at boot:
- `MIAUTRIX_LICENSING_URL` (default `https://licensing-api.miautrix.tech`);
- `MIAUTRIX_LICENSE_COMMUNITY_MAX_USERS` (default `5`).

Handoff, with the owner steps before and after deploy: `docs/HANDOFF-v2.4.md`.

### Security
- **Mailbox access isolation** (ERRORS §13.22). The tenant-wide `mailbox.read`/`mailbox.update` permissions no longer grant mail content.
  - Messages, folders, sending, drafts, calendar and IMAP are available only to the mailbox owner or an explicit shared-mailbox delegate (read or write). This applies to admins and owners too.
  - The member and operator roles lost those grants (`V24_Access_RoleGrants`).
  - Before this, any member could list, and likely read, every mailbox in the tenant.

### Added
- **Mail Flow rules engine and Rule Designer.**
  - **Schema v1 and API:** rule schema v1, validated on save, with an admin API at `/api/v1/admin/mail/rules` (CRUD, order, enable/disable, simulate, dry-run, fired).
  - **Where rules run:**
    - reject at SMTP DATA (real 550/554) and on the Cloudflare webhook;
    - delivery actions after antispam and before user Sieve: quarantine, folder, junk, spam score, headers, subject tag, redirect, BCC.
  - **Safety:**
    - fail-open on engine errors;
    - invalid rules are skipped;
    - fired rules are traced per message;
    - all changes are audited.
  - **Admin Rule Designer:**
    - rules list (reorder, enable, duplicate, delete);
    - form editor and read-only flow view;
    - test panel using the real engine trace;
    - broad-reject warning;
    - dry-run count before enabling.

  Migration `V24_MailFlow_RulesV1`.
- **Mail aliases.**
  - Admin/owner-managed (admin → Aliases): one target mailbox per alias, many per mailbox, hosted domains only, no catch-all, hidden from the directory.
  - Delivered with `X-Original-To`.
  - The webmail From picker lists aliases, and replies default to the address the mail was sent to.

  Migration `V24_Aliases_Mailbox`; duplicate legacy addresses are resolved by keeping the oldest enabled.
- **Licensing.**
  - Owner-only admin → Licensing (key entry, activation, check-in, edition, cap, events), using MiautrixLicensingClient 2.1.0 (vendored under `lib/`) with a Linux machine identity.
  - Validated at every start, then on the licence interval, at least monthly.
  - No licence means Community: 5 active user mailboxes. Shared mailboxes and aliases are free, and over the cap only new user mailboxes are refused.
  - If the licensing service is unreachable, mail keeps flowing.
  - Revoked, or expired past grace: mail services stop and data is untouched.

  Migration `V24_Licensing_Tables`.
- **CLI:** `folders shared-custom list | move | delete` for personal folders found on shared mailboxes.

### Changed
- Unknown recipients on hosted domains are rejected at SMTP `RCPT TO` with `550 5.1.1 User unknown`. They were accepted and then silently dead-lettered.
- Quarantine "Block sender domain" rules are now enforced (550 5.7.1). Blocks created before v2.4 are migrated **disabled, marked "Review before enabling"**.
- Personal folders are allowed only in the user's own mailbox, never on shared mailboxes (API and IMAP).

### Fixed
- **Admin → Mail Flow** returned 404: the admin client called the webmail Sieve API path.
- **Admin → Shared Mailboxes:** the domain filter didn't filter (arguments swapped).
- **Webmail Personal Folders:**
  - folders were created, moved or deleted in whichever mailbox was open (for example a shared mailbox);
  - the browser prompts are replaced by a dialog;
  - errors are now shown;
  - the "Fersonal" typo and the sidebar order are fixed.
- Mail sent to an alias was dead-lettered as "Recipient mailbox not found".

### Moved out of v2.4
- **Admin honesty fixes** (Reports, Identity, System, Dashboard show invented data): v2.5, after owner review (PLAN-v2.4 WP5).
- **Outbound rules:** next phase.
- **IMAP4rev2:** v3.

## [2.3.0] - 2026-11-25

No migrations and no `.env` changes; deploy without `-RunMigrations`. Handoff: `docs/HANDOFF-v2.3.md`.

### Added
- `scripts/smoke-test.ps1` checks a deployed server directly by LAN IP:
  - ports, TLS and certificate expiry;
  - the SMTP AUTH-before-TLS policy and IMAP capabilities;
  - that the API rejects anonymous calls (401);
  - webmail/admin/HSTS, autoconfig and MTA-STS;
  - optional logged-in checks and a test send.

  It is read-only by default and masks secrets. Exit codes: 0 pass, 1 fail, 2 bad parameters. Covered by Pester tests against local fake servers.
- **IMAP:** the `ID` command (RFC 2971), additive `ENABLE`, and `OLDNAME` for normalized CREATE.
- **RFC 9051 paragraph-level audit:** `docs/IMAP4rev2-v2.3-Audit.md`.

### Fixed
- **IMAP:**
  - BINARY is limited to eligible MIME leaves;
  - mailbox updates are emitted at command boundaries, and a session's own STORE is not echoed as an unsolicited FETCH;
  - stricter argument handling.
- **Integration suite:** the 12 long-standing failures are fixed, with no product bugs found.
  - Tests now use real PostgreSQL instead of EF in-memory.
  - CLI tests use an isolated storage directory, and the CLI disposes its service providers.
  - Folded MIME headers are unfolded before asserting.
  - Parallel tests no longer change process-wide environment variables.
  - The search-latency test warms up before timing.
  - Result: 149/149 on fresh databases.

### Known gaps (recommended for v2.4)
- IMAP4rev2 is still not advertised. The RFC 9051 audit (`docs/IMAP4rev2-v2.3-Audit.md`) has 0 Missing rows and 89 applicable MUST rows marked Partial, mostly edge cases without dedicated tests. Closing them is recommended for v2.4.

## [2.2.1] - 2026-11-25

### Changed
- Production no longer logs every SQL command at `info`. `Microsoft.EntityFrameworkCore.Database.Command` is now `Warning` in the Web and Worker services; failed commands still log. No migrations and no `.env` changes; deploy without `-RunMigrations`.

## [2.2.0] - 2026-11-25 (deployed)

**Deploy:**
- three idempotent migrations, so use `-RunMigrations`;
- no required `.env` changes;
- every user is logged out once.

Handoff: `docs/HANDOFF-v2.2.md`.

### Security
- **The web API authenticates every request (ERRORS §13.19, Critical).**
  - Sessions are stored server-side and tokens are stored hashed. Every controller endpoint needs a valid Bearer session, except an explicit, test-enforced allowlist.
  - Identity comes only from the session. Mismatched `X-Tenant-Id`/`X-User-Id` headers → 404 plus an audit entry. The default-admin fallback is removed.
  - Refresh tokens rotate, reuse revokes the session, and logout or a password change revokes sessions.
  - Webmail and admin use authenticated downloads and refresh on 401.

### Added
- **Inbound SPF/DKIM/DMARC** (RFC 7208/6376/8301/8463/7489/8601) on port 25 and the Cloudflare webhook. Each message gets an `Authentication-Results` header.
  - `MIAUTRIX_INBOUND_AUTH_MODE` = `monitor` (default) | `enforce` | `off`.
  - Optional `MIAUTRIX_INBOUND_TRUSTED_AUTHSERV_IDS` for the results the Cloudflare Worker forwards.
  - Embedded Public Suffix List.
- **Sieve on delivery** (RFC 5228, 5230, 5232, 5429, 3894, 5490, envelope).
  - Webmail gets Settings → Filters and an Out of office form.
  - Vacation and reject notices go only to authenticated senders.
  - Messages are routed per transport mode.
- **Client autodiscovery:** Thunderbird autoconfig, Outlook POX autodiscover, and an Apple `.mobileconfig`.
- **MTA-STS (RFC 8461) and TLS-RPT (RFC 8460) policy hosting** per domain, `none` by default, with DNS guidance in admin.
- **Outbound DANE** (RFC 7672) for `direct` domains: `OUTBOUND_DANE_MODE` (default `off`) and `OUTBOUND_DNSSEC_RESOLVER`.
- **IMAP:** more IMAP4rev2 session-mode work (BINARY, Net-Unicode names, response codes) and tests. IMAP4rev2 is still not advertised.
- **Audit:** `docs/Audit-Remaining-v2.2-Report.md` triages all 73 findings.

### Fixed
- RFC 2047/2231 encoded headers and attachment filenames in generated MIME stay within line limits.
- 4 previously failing integration fixtures now pass (12 known failures remain, ERRORS §13.18).

## [2.1.0] - Unreleased (branch `release/v2.1`)

**Deploy:** no new migrations, so deploy without `-RunMigrations`. No `.env` changes are required. After the deploy, run `messages reparse --tenant all` (dry run first) for drafts that IMAP clients saved before v2.1. Handoff: `docs/HANDOFF-v2.1.md`.

### Added
- **IMAP:** NAMESPACE, MOVE / UID MOVE, IDLE; an IMAP4rev2 session mode after `ENABLE IMAP4rev2` (ESEARCH, SEARCHRES, LIST-EXTENDED, LIST-STATUS, STATUS=SIZE, LITERAL-, BINARY, no `\Recent`). `IMAP4rev2` is advertised only once every RFC 9051 MUST passes (`docs/IMAP-Phase2-Report.md`).
- **Outbound:** a per-domain `direct` transport mode (MX lookup with A/AAAA fallback, null MX, opportunistic STARTTLS with TLS 1.2+, MTA-STS); DKIM signing for `direct` domains (Cloudflare domains stay unsigned by us, as Cloudflare signs); exponential retry for up to 5 days (`OUTBOUND_RETRY_LIFETIME_DAYS`); RFC 3464 bounces to local senders (`docs/Outbound-v2.1-Report.md`).
- **SMTP listener:**
  - STARTTLS on port 25 and TLS 1.2+ on all SMTP ports;
  - a strict RFC 5321 state machine;
  - VRFY/EXPN `252`, HELP `214`, enhanced status codes and exact EHLO lists;
  - strict SASL PLAIN/LOGIN, and `Date`/`Message-ID` added on submission;
  - optional limits `MIAUTRIX_SMTP_MAX_RECIPIENTS`, `MIAUTRIX_SMTP_MAX_MESSAGE_SIZE`, `MIAUTRIX_SMTP_IDLE_TIMEOUT_SECONDS` and `MIAUTRIX_SMTP_DATA_TIMEOUT_SECONDS`.

  See `docs/SMTP-v2.1-Report.md`.
- **Audit:** `docs/v2.1-Protocol-Compliance-Audit.md` covers every non-IMAP protocol.

### Fixed
- **SMTP: only the last recipient received a message** with several recipients. This affected Thunderbird sends and inbound mail to several local users. Each recipient now gets its own queue item, routed to its own tenant.
- **SMTP: unbounded command and DATA input** let any client exhaust Worker memory. Line, message-size, recipient and time limits are now enforced, and a connection dropped mid-DATA queues nothing.
- **WEBMAIL-001: drafts saved by IMAP clients opened empty in webmail.** APPEND now parses through the shared MimeKit parser. Webmail saves write full RFC 5322 messages, and an unchanged autosave does nothing.
- **Deploy safety:** the new `OUTBOUND_EHLO_NAME` falls back to `MIAUTRIX_HOSTNAME`, so the existing production `.env` still boots.


**Released:** deployed to production on 2026-11-24 from commit `76c8e7c` and validated by the owner (imaplib, Himalaya, Thunderbird and SMTP Send As). Handoff: `docs/HANDOFF-v2.0.0-release.md`.

### Added
- **IMAP shared mailboxes (IMAP-009):** delegated mailboxes appear under `Shared/<address>/<folder>`; authorization re-checked on every command; revocation applies to open sessions. See `docs/IMAP.md`.
- **Full RFC 3501 command set:** every IMAP4rev1 MUST row is implemented and tested (`docs/IMAP-Phase1-Report.md`). Persistent subscriptions (default subscribed, UNSUBSCRIBE opts out), `\Recent` tracking, a UIDVALIDITY sequence, APPENDUID/COPYUID, TRYCREATE, and `UTF8=ACCEPT` after ENABLE.
- **Send As / Send on Behalf:** new delegate permissions (`can_send_as`, `can_send_on_behalf`) in the admin API and UI. One sender policy for SMTP submission and webmail. See `docs/SMTP-SendAs-Report.md`.
- Shared MimeKit parser contract and Infrastructure implementation; message reparse service and `messages reparse` CLI command.
- Sandboxed iframe rendering for webmail message bodies and an environment-configured IMAP external validation script.
- Buffered IMAP byte reader, token collector/tokenizer, segmented response writer, hierarchy-aware LIST/LSUB, AUTHENTICATE PLAIN, and folder rename through the Application service.
- UID/range FETCH, SEARCH parsing/evaluation, MIME envelope/body structure formatting, STORE, COPY, EXPUNGE, STATUS, and folder lifecycle command paths.
- .NET 10 SDK/framework guard and framework regression unit test.
- Versioned release tooling with verified database/config backups, rollback, cleanup retention, and deployment documentation.
- Troubleshooting manual (`docs/TROUBLESHOOTING.md`) with generated script appendix and zip; read-only `scripts/db-inspect.sh`; test-tenant cleanup script.
- Windows server package (Kestrel static hosting, Windows services, installer) for external testing.
- UID tests can use an external throwaway PostgreSQL (`MIAUTRIX_TEST_SERVER_CONNECTION`) instead of Docker.

### Changed
- Retargeted projects to .NET 10 / C# 14 with Microsoft 10.0.x and Npgsql EF Core 10.0.x packages (EF Core 10.0.15; `dotnet-ef` tool 10.0.15; production PostgreSQL 18.6).
- Kept Web and Worker self-contained `linux-x64` publishing.

### Fixed

- **Security: SMTP submission and webmail accepted any From address.** An authenticated user could send as another user, a shared mailbox or another tenant. Now only the user's own addresses, aliases and granted Send As / Send on Behalf mailboxes are allowed; everything else gets `550 5.7.1` and is audited.
- IMAP EXPUNGE deletes permanently (RFC 3501) instead of moving to Trash.
- Allocated stable non-zero IMAP UIDs atomically per folder and added the UID backfill and uniqueness migration.
- `AddQueueDirection` migration is idempotent so it applies over databases that ran the superseded `AddSmtpQueueDirection` migration (production drift that aborted the first `-RunMigrations` deploy).
- EF bundle build no longer needs a real database connection; the seeder no longer creates an admin with a default password (`users bootstrap-admin` instead).
- Deploy verification no longer fails on the authenticated health endpoint (any local Kestrel status below 500 counts as alive) and prints per-check diagnostics on failure.
- Corrected single-part MIME transfer decoding, charset handling and encoded subject decoding through MimeKit.
- Corrected FETCH literal marker placement and byte framing, including the post-literal separator and partial-section source matching; rejected invalid sectionless BODY.PEEK requests. Expanded LIST, SELECT/EXAMINE, SEARCH and FETCH behavior, added mailbox-level tenant authorization checks, and map authorization denials to NO. Oversized synchronising literals receive tagged TOOBIG without continuation; oversized LITERAL+ closes with BYE. FETCH now loads raw content lazily and sequence operations project only required columns.
- Removed raw IMAP command logging and aligned greeting/CAPABILITY tokens.

### Security
- Isolated email HTML in an iframe without scripts, applied a restrictive CSP, and removed remote CSS fetches while images are blocked.
- Reparse audit records contain counts and actor mode only; message bodies are not logged or audited.
- Removed the tracked production DB password and replaced runtime storage fallbacks with fail-closed configuration outside Development; the owner confirmed production credentials were changed long ago and differ from repository history (RSK-11 mitigated).
- Corrected versioned deployment rollback TFM detection, staged-release failure handling, active-state recording, legacy-file/path preflight guards, and PostgreSQL client/server major-version guidance.

> Release state (2026-11-24): v2.0 is live on production as `v2.0.0-0394daf-202611241633` (backfill applied). IMAP-006 is not yet deployed: the first `-RunMigrations` attempt aborted safely on migration drift (ERRORS §13.10, now fixed). Outstanding: DB-backed tests on a throwaway PostgreSQL, the IMAP-006 deploy, external IMAP validation, some RFC 3501 edge semantics.

## [1.0.0] - 2026-10-03

### Added
- Initial modular .NET mail platform with tenant authorization, SMTP, basic IMAP, Sieve, search, mail-flow rules, web admin, webmail, desktop shell, CLI, backups, licensing and operations support.
- Calendar invitation, RSVP, rescheduling, and mail composition workflows.

### Changed
- Stabilized the Version 1.0 release with production deployment and operational documentation.

### Fixed
- Calendar RSVP and reschedule links, explicit UTC invitation wording, and webmail empty-inbox bulk-delete rendering.

