# Handoff — Miautrix Mail Server v2.6.0 (CalDAV + backlog + real MFA)

**Status:** DEPLOYED to production 2026-12-13 12:51 UTC (`v2.6.0-570323f-202612131248`); `main` = `origin/main`. Rollback target: v2.5.2 (`v2.5.2-27eee61-202612130104`). DB backup taken before migrations: `/opt/miautrix-mail/backups/20261213T125134Z_v2.5.2-27eee61-202612130104.dump` (sha256 verified).

**Resume here:**
1. Read this file, `docs/PLAN-v2.6.md` (decisions E1–E7, waves, C8) and `docs/v2.6-contracts.md` (binding contract).
2. `orca orchestration worker-list --environment local` (run `run_d8dc063d1049`).
3. Progress is also logged in ITFlow, project 2 "miau-mail-server", ticket MST-14 (id 18), via the `itflow-mail` MCP server.

Roles: architect = Claude (Opus, medium) reviews, decides and merges; all code by Orca workers (Codex `gpt-6-luna`, medium); ITFlow transcription by a Haiku subagent.

## Scope delivered

| ID | Content | Final commit(s) |
|---|---|---|
| T0 | CalDAV contracts + Ical.Net 5.2.4 verified on net10.0 | cf0092a, 01e314d |
| D1+E1 | "Block sender domain" from Rejected log (disabled draft rule); deploy reuses the dry-run artifact + migration bundle (manifest, checksums, `-ForceRebuild`) | 115477f |
| B1 | Outbound mail-flow rules (SMTP submission + webmail), Rule Designer direction switch | 509db55 … b2ad7da |
| A1 | `docs/ANDROID-ACCESS-v2.6.md` (DAVx⁵ calendar; mail via browser; VPN for native IMAP/SMTP; Spectrum TCP = Enterprise) | 4b1f4ba |
| C1 | Schema `V26_CalendarDavExpand` (uid, etag, ical_raw, tombstones, `calendar_changes`, `calendar_collection_settings`); change log centralized in `AppDbContext.SaveChanges`; no hard deletes; mirror UID = organizer UID | 6459d37 … 89a6438 |
| C2 | `ICredentialValidator` shared by IMAP/SMTP/DAV/web; persisted lockout `V26_AuthLockout`; DAV Basic over TLS only; MFA audit-only on protocols; central log redaction | 59ab4af, 6a6be9f, 620370a |
| C3 | DAV core: discovery, OPTIONS, PROPFIND, PROPPATCH (name/colour), XXE-safe XML | 940dc83 |
| C4 | Ical.Net mapper (parse/serialize/expand), ical_raw round trip, webmail read-only flag | a0f2985, 7e40578, 7e8d6c3 |
| C5 | GET/PUT/DELETE + ETags, calendar-query, multiget, sync-collection, shared read-only, 120/min rate limit | 075d0a5, 2d552ee, 89e5337 |
| C6 | Inbound iMIP REPLY/COUNTER (authenticated only), CalDAV in Apple profile, `docs/CALDAV.md` (DNS, nginx) | 9ca0aeb |
| C7 | Trusted devices (`V26_DeviceCredentialsExpand`), Settings → Devices, Apple profile with token, revocation | 3ea6142, 8fa87e5, 9be5032 |
| C8 | Real TOTP MFA on web login (`V26_UserMfa`), enrollment + recovery codes, domain enforcement, admin reset | 0634265, 5967b36, 351ff01 |
| Final | Report-test fixture stabilized, `reports/` removed, CHANGELOG 2.6.0, contract drift fixed | b27c890, 1063c64 |

## Key decisions taken during development (architect, 2026-12-12/13)
- **Security finding (C2):** before 2.6 the web login never verified TOTP, and the admin's "MFA enforced" and lockout settings were not applied. Owner approved adding **C8 real MFA** to v2.6.
- Active principal = `User.IsActive` + membership row (no membership status column).
- Lockout: domain overrides else 5 attempts / 15 min; counter restarts after the lock expires; per-IP limiter in memory (20 failures / 5 min / protocol).
- "MFA user" = domain `MfaEnforced` or enrolled TOTP; on IMAP/SMTP/DAV password logins are accepted and audited (Phase 1). Enforcement (Phase 2) is a later owner switch.
- Login is by exact email only (an unrequested username login added by a worker was reverted).
- Recurring events: one row per series; overrides/EXDATE live in `ical_raw`. Known limitation until v2.7: webmail shows a moved occurrence at its original time (event shown read-only).
- Sync tokens never expire in v2.6; no compaction of tombstones/changes.
- No ASP.NET `[Authorize]`/`UseAuthorization`: the session middleware is the only API gate (a worker added it; it would have broken MFA/Devices screens for real users — reverted with real-pipeline tests).

## Verification (final integration, fresh databases)
Build 0 warnings/0 errors · Unit 348 · Security 9 · Integration 228 (3 consecutive fresh-DB runs) · Protocol 66 · E2E 1 · webmail 37 + build · admin 54 + build · Pester 21 · `deploy-release.ps1 -LocalTest` OK · no pending EF model changes · migration bundle built and applied to a fresh DB · upgrade V25 → V26 verified (UID backfill, idempotent replay).
Not verified: a full upgrade fixture with domain MFA/lockout overrides and rules (low risk: the other V26 migrations only add nullable/defaulted columns and new tables); real clients (iPhone, macOS, Thunderbird, DAVx⁵, Outlook + CalDav Synchronizer) — owner checklist after deploy.

## Deploy (done 2026-12-13; kept as the recipe)
1. Merge `v26-integration` into `main`, push.
2. **Before deploying, on the server:** check nginx forwards `X-Forwarded-Proto` from the tunnel (see `docs/CALDAV.md`) and add the `/.well-known/caldav` + `/dav/` proxy block; otherwise CalDAV answers 403. Confirm `/opt/miautrix-mail/mail_data/data-protection-keyring` persists (TOTP secrets and enrollment tokens depend on it).
3. From Git Bash: System32 first on PATH, then the SDK; `pwsh -NoProfile -File scripts/deploy-release.ps1 -DryRun -RunMigrations -AllowDirty -SshKey C:/Users/miauadmin/.ssh/miautrix_lxc`, then the same without `-DryRun` (it now reuses the dry-run artifact).
4. Four migrations run (`V26_AuthLockout`, `V26_CalendarDavExpand`, `V26_UserMfa`, `V26_DeviceCredentialsExpand`); the deploy takes a verified DB backup first.
5. Rollback: `-Rollback` returns to v2.5.2 binaries; the V26 migrations are EXPAND-only (uid trigger + etag default keep v2.5.2 inserts working, f9511c4). After a rollback, events deleted via CalDAV reappear in webmail and devices need a full resync after rolling forward.
6. After deploy: users in MFA-enforced domains are asked to enroll TOTP at next login — warn them.

## Owner test checklist after deploy
- Webmail: login with and without MFA; enroll TOTP; recovery code; Settings → Devices create/revoke.
- Admin: Rule Designer outbound rule (reject test to an external address), Rejected log → Block sender domain.
- CalDAV: iPhone/macOS, Thunderbird, DAVx⁵ (`https://<host>/.well-known/caldav`), Outlook + CalDav Synchronizer: create, edit, delete in each and see it in webmail; and the reverse.

## Progress log
- 2026-12-12 21:21 EST — GO; `v26-integration` created. T0 and D1+E1 dispatched.
- 2026-12-12 21:49 — C2 found the MFA/lockout gap; owner approved C8 (~22:05).
- 2026-12-13 02:15 — all workers merged; 02:31 final integration verified; 02:36 rollback-safe defaults (f9511c4); this handoff written.
- 2026-12-13 07:48 EST — owner GO. `main` fast-forwarded to 570323f and pushed. Dry run OK (unit 348, security 9, preflight). Deploy 07:51 reused the dry-run artifact; 4 migrations applied; release verified (units, ports, health, net10.0, IMAPS); cleanup removed v2.5.1.
- 2026-12-13 07:52 EST — nginx: added `conf.d/miautrix-dav.conf` (scheme + CF-Connecting-IP maps) and the `/.well-known/caldav` + `/dav/` locations (backup `sites-available/miautrix-mail.conf.bak-v26-20261213T125208Z`), `nginx -t` OK, reloaded. Checked from outside through Cloudflare: `/.well-known/caldav` 401, `PROPFIND /dav/` 401 with `WWW-Authenticate: Basic realm="Miautrix CalDAV"` (HTTPS correctly detected), webmail 200. Data Protection key ring: `/opt/miautrix-mail/data/mail/data-protection-keyring` (persistent).
- Next: owner real-client checklist below; then v2.7 plan (webmail redesign + PWA).
