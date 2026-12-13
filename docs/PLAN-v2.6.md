# Plan — Miautrix Mail Server v2.5.2 and v2.6

**Status:** DRAFT, written 2026-12-12. Nothing has been dispatched. Waiting for the owner's GO.
Production runs v2.5.1 (`main` = `096768d`).

**Process (owner rules, Dec 2026):**
- The architect (Claude) writes contracts and briefs, reviews every diff and merges.
- All code is written by Orca workers (Codex `gpt-6-luna`, medium effort).
- Agents keep the UI: no unrelated UI changes and no minified code. The admin uses a single blue theme.
- Every release has a `docs/HANDOFF-<version>.md` updated at each milestone, so any agent can resume from it.
- The release version is the top `## [x.y.z]` entry of `CHANGELOG.md`.

## Owner decisions (2026-12-12)

| # | Decision |
|---|---|
| E1 | **CalDAV only.** CardDAV (contact sync) is out of v2.6. |
| E2 | CalDAV clients sign in with the **same password as webmail**. There are no separate application passwords. |
| E3 | The calendar and contacts authorization fixes ship first, as **v2.5.2**. |
| E4 | CalDAV goes into **v2.6**, together with the existing v2.6 backlog. |
| E5 | MFA users connect each device once (password + MFA in webmail); the device keeps a revocable credential, so it never asks again. |
| E6 | Outlook syncs through an add-in (CalDav Synchronizer), documented, not built by us. |
| E7 | **PWA moves to v2.7**: it needs a new mobile-first UI, because the current webmail is not designed for it. The v2.6 Android track is the recommendation document only. |

---

## v2.5.2 — security hotfix (one small wave)

| ID | Defect | Fix | Acceptance |
|---|---|---|---|
| S1 | `CalendarService.AssertOwnMailboxAccess` (`CalendarService.cs` ~1249-1258) always passes `requireWrite: false`, so a delegate with read-only access can create, update and delete events and RSVP. | Writes (create, update, delete, invitations, RSVP, proposal accept/decline, subscription writes) require `requireWrite: true`. Reads stay read-only. | Integration tests: a read-only delegate gets **404** on every write and keeps read access. The owner and full delegates still write. Cross-tenant → 404. Failed attempts are audited. |
| S2 | `ContactService.AssertUserContactAccessAsync` (`ContactService.cs` ~177-190) only checks that the user exists; it never goes through the authorization helper. | Route every contact read and write through `TenantAuthorizationHelper`, scoped to the caller's own membership. Directory edits keep their owner/admin grant. | Tests: another user's contact → 404, another tenant → 404, a suspended or removed membership → 404. Existing webmail contact flows stay green. |

- No migration. CHANGELOG `## [2.5.2]`, `docs/HANDOFF-v2.5.2.md`.
- Deploy: normal deploy, no `-RunMigrations`.
- **Effort:** 1 worker, about 1 day. Review, verify on a fresh test DB, deploy.

---

## v2.6 — CalDAV + backlog

### Scope

| Track | Content |
|---|---|
| **A. CalDAV** (main theme) | Sync the existing webmail calendar with iPhone/iPad/macOS, Thunderbird, Outlook (through a CalDAV add-in) and Android (DAVx⁵). |
| **B. Outbound rules** | Mail-flow rules for outgoing mail (D5 from v2.5). |
| **C. Android access** | CalDAV runs over **HTTPS**, so it works through Cloudflare. Recommend and document how Android reaches mail: IMAP/SMTP need raw TCP, which Cloudflare does not carry for phones; the alternatives are DAVx⁵ for the calendar plus webmail as an installable PWA, or a native app on the HTTPS API. Deliverable: a recommendation document, plus the PWA manifest if approved. |
| **D. Block sender domain** | From the Rejected log, create a disabled rule draft that opens in the Rule Designer. |
| **E. Deploy reuses the dry-run build** | `deploy-release.ps1` reuses `publish/<id>.tar.gz` when HEAD and the tree match the dry run, and builds the migration bundle during the dry run. |

### A. CalDAV design

**Standards:**
- RFC 4918 (WebDAV);
- RFC 4791 (CalDAV);
- RFC 6578 (sync-collection);
- RFC 6764 (well-known and SRV discovery);
- RFC 5545 (iCalendar);
- RFC 5397 (current-user-principal).

**Not in v2.6:**
- CalDAV scheduling (RFC 6638), i.e. the server inbox/outbox;
- VTODO (tasks);
- CardDAV.

**URLs**, served by the Web host under nginx/Cloudflare:

| Path | Purpose |
|---|---|
| `/.well-known/caldav` | 301 → `/dav/` |
| `/dav/` | Root. PROPFIND returns `current-user-principal`. |
| `/dav/principals/<user-id>/` | Principal: `calendar-home-set`, `calendar-user-address-set` (`mailto:` the user's address). |
| `/dav/calendars/<user-id>/` | Calendar home. |
| `/dav/calendars/<user-id>/default/` | The user's own calendar, i.e. the existing events. |
| `/dav/calendars/<user-id>/shared-<target-user-id>/` | Calendars the user can see through `calendar_subscriptions` or delegation. They are read-only unless the delegation grants write access, which the v2.5.2 rules enforce. |
| `/dav/calendars/<user-id>/<collection>/<uid>.ics` | One event resource. |

**Methods:**
- `OPTIONS` (DAV: 1, 3, calendar-access);
- `PROPFIND` Depth 0/1, with `resourcetype`, `displayname`, `getctag`, `getetag`, `sync-token`, `supported-calendar-component-set` (VEVENT), `calendar-color`, `current-user-privilege-set`;
- `REPORT`: `calendar-query` (time-range, with recurrence expansion), `calendar-multiget`, `sync-collection`;
- `GET`, `PUT` (`If-Match` / `If-None-Match: *`), `DELETE` (`If-Match`).

`MKCALENDAR`, `PROPPATCH` (other than displayname and colour) and `MOVE`/`COPY` return 403 in v2.6.

**Authentication (decision E2):**
- HTTP Basic over TLS only (plain HTTP → 403), using the **same password as webmail**.
- The check runs through a new shared `ICredentialValidator` in Application, which takes the Argon2id logic out of the Worker's `ImapAuthenticator`/`SmtpAuthenticator`. IMAP, SMTP and DAV all use it.
- Inactive users and suspended memberships are refused. Failed attempts are audited and rate-limited per IP and per account, using the same lockout policy as the web login.
- Passwords and `Authorization` headers are never logged; add them to the logger's redaction list.

**MFA users: trusted devices (owner decision E5).** CalDAV, IMAP and SMTP clients cannot ask for a TOTP code. A user with MFA confirms password and MFA **once per device**, and the device then stays connected without asking again:
- In webmail (password + MFA), **Settings → Devices → Connect a device** creates a device credential: a random token, stored hashed and shown once. Each device has a name, the time it was created and the time it was last used.
- **Apple (iPhone/iPad/macOS):** the button downloads a configuration profile (`.mobileconfig`) that sets up CalDAV (and IMAP/SMTP) with the token. The user never types it, and it lives in the device keychain.
- **Android (DAVx⁵), Thunderbird and Outlook add-in:** the token is shown once, with a copy button and a QR code, and is pasted as the password.
- **Revocation:** the user, or an admin, revokes a device in webmail, and that device stops working at its next request. Changing the password revokes all devices.
- **Users without MFA** keep using their webmail password directly (E2). Users with MFA enforced cannot use the plain password on CalDAV, IMAP or SMTP, only a device credential. This closes today's MFA bypass on IMAP/SMTP.
- **Rollout of the MFA rule (for existing IMAP/SMTP users with MFA):**
  - Phase 1 (v2.6): audit only. Log password-only logins by MFA users, and show the user a "connect your devices" notice.
  - Phase 2 (later, owner switch per domain): enforce.
- **Schema:** new table `device_credentials (id, tenant_id, user_id, name, token_hash, created_at, last_used_at, revoked_at)`, EXPAND only.

**Schema (EXPAND only, forward-only, idempotent):**

| Change | Purpose |
|---|---|
| `calendar_events.uid text` + unique index `(tenant_id, user_id, uid)` | Stable iCalendar UID. Backfill uses the value `CalendarIcalBuilder.BuildUid(id)` produces today, so existing invitations keep matching. |
| `calendar_events.etag text` | Changes on every write. |
| `calendar_events.ical_raw text NULL` | The client's original VEVENT (alarms, time zones, X- properties), so a round trip loses nothing. Webmail edits regenerate it. |
| `calendar_events.recurrence_id timestamptz NULL` + `parent_event_id` | Exceptions to a recurring series (RECURRENCE-ID). |
| New table `calendar_changes (id bigserial, tenant_id, owner_user_id, collection, uid, change_type, changed_at)` | sync-token and ctag. The token is the last change id. |
| `calendar_events.deleted_at` (tombstone) or rows in `calendar_changes` | sync-collection reports deletions. |

**iCalendar parsing:**
- Use the **Ical.Net** library (MIT). Its version and .NET 10 compatibility must be verified by the stack-researcher before T0. Never downgrade .NET 10.
- If it is not compatible, fall back to a scoped hand-written parser. That adds about 3 days.
- Recurrence: RRULE with excluded dates (EXDATE) and RECURRENCE-ID exceptions are expanded for `calendar-query` time ranges.
- Webmail's simple recurrence fields stay in sync with the RRULE whenever they can express it. When they cannot, webmail shows the event read-only, with "edited in an external client".

**Mapping to the existing model:**
- A PUT from a client creates or updates the same `calendar_events` row the webmail uses. The webmail and the JSON API keep working unchanged.
- Attendees in an iCalendar PUT map to `calendar_event_attendees`.
- Sending invitations from CalDAV PUTs is **not** done in v2.6, because clients without scheduling support send their own iMIP. Document this.

**Inbound iMIP:**
- After Sieve and inbound rules accept storage for a local mailbox, inspect `text/calendar` parts with `METHOD:REPLY` or `METHOD:COUNTER`.
- Apply only when the recipient mailbox belongs to the local organizer, the UID resolves to that organizer's event, the attendee is already on the event, and the message sender exactly matches the attendee address.
- Trust only this server's v2.2 `Authentication-Results`: DMARC pass, or an SPF/DKIM pass aligned with the attendee's domain. Failed or missing authentication, unknown UIDs, and spoofed/non-attendee senders leave the calendar unchanged; mail still stores normally.
- REPLY updates the existing PARTSTAT response; COUNTER writes the existing reschedule proposal fields. Share `CalendarService` response/proposal field handling and audit each applied update. Treat parsing/application exceptions as fail-open for delivery.
- Use the C4 mapper when available. Until then, keep the Ical.Net REPLY/COUNTER parser behind a replaceable interface.

**Discovery and deployment:**
- Add a CalDAV payload to the authenticated Apple `.mobileconfig`: public host, TLS port 443, `/dav/`, and email username, with no stored password.
- Thunderbird's mail autoconfig format has no CalDAV account element; keep calendar account setup manual and document it. Apple profile and DAVx⁵ use CalDAV discovery.
- Document `_caldavs._tcp.<domain> SRV 0 1 443 <mail-host>` and TXT `path=/dav/`, plus iPhone/iPad/macOS, Thunderbird, DAVx⁵, and Outlook setup using the free open-source CalDav Synchronizer.
- Document nginx proxying for `/.well-known/caldav` and `/dav/`, disabled caching, `client_max_body_size 10m`, and forwarded `Authorization`. Preserve Cloudflare Tunnel's HTTPS proto through nginx with `$http_x_forwarded_proto` and a `$scheme` fallback map; DAV rejects requests Kestrel sees as non-HTTPS.
- Cloudflare Tunnel already carries HTTPS, so no new ports are needed; WebDAV verbs must pass through and `/dav/` must not be cached.

**Limits:** one event at most 1 MiB; at most 2,000 resources per REPORT response; DAV requests per user are rate-limited.

### Waves (Codex Luna medium, separate worktrees, integration branch `v26-integration`)

| Wave | Worker | Content | Depends on | Effort (worker-days) |
|---|---|---|---|---|
| T0 | Architect | `docs/v2.6-contracts.md` (URLs, XML properties, schema, interfaces, error mapping), Ical.Net verification | — | 0.5 |
| 1 | C1 schema | Migrations (uid, etag, ical_raw, recurrence_id, calendar_changes), backfill, change-log writes in `CalendarService` | T0 | 2 |
| 1 | C2 auth | `ICredentialValidator` in Application; IMAP/SMTP moved onto it; DAV Basic auth handler, lockout, audit, redaction | T0 | 2 |
| 1 | B1 outbound rules | Outbound rule engine and Rule Designer direction switch | T0 | 3 |
| 1 | D1 + E1 | Block sender domain; deploy reuses the dry-run build | T0 | 1.5 |
| 2 | C3 DAV core | Routing, OPTIONS, PROPFIND, principals, homes, collections, well-known, XML writer/parser, tests | C1, C2 | 4 |
| 2 | C4 iCalendar | Ical.Net mapping both ways, recurrence expansion, ical_raw round trip, webmail read-only fallback | C1 | 3 |
| 3 | C5 resources | GET/PUT/DELETE with ETag preconditions, calendar-query, multiget, sync-collection, shared/delegated collections with write enforcement | C3, C4 | 4 |
| 3 | C6 iMIP + discovery | Inbound REPLY/COUNTER, autoconfig, nginx/DNS docs, Outlook add-in guide (CalDav Synchronizer) | C1, C2 | 3 |
| 2 | C8 real MFA (owner decision 2026-12-12) | Web login really verifies TOTP; per-user TOTP enrollment (QR, recovery codes) in webmail Settings; domain `MfaEnforced` actually enforced (user must enroll at next login); admin reset of a user's MFA. Found by C2: today `AuthService` never checks the TOTP code and `MfaEnforced`/lockout settings are stored but not applied. C7 depends on it. | C2 | 3 |
| 2 | C7 trusted devices | `device_credentials`, webmail Settings → Devices (create, QR, revoke; existing UI style), `.mobileconfig` download, validator accepts device tokens, MFA audit-only phase | C2 | 3 |
| 3 | A1 Android | Recommendation document only (PWA → v2.7, E7) | — | 1 |
| 4 | Architect + owner | Integration, full verification on a fresh DB, real-client tests | all | 2–3 |

**Total:**
- **CalDAV:** about 21–23 worker-days, including trusted devices (C7).
- **C8 real MFA:** about 3 worker-days (added 2026-12-12).
- **Backlog (B, D, E, A):** about 5–6 worker-days.
- **Calendar time:** 4 waves, about **1.5–2 weeks** including review and owner testing.

### Tests and acceptance (v2.6)

**Protocol tests** (new `tests/Miautrix.Mail.ProtocolTests/Dav/`, raw HTTPS against the Web host and a real PostgreSQL):
- **Discovery:** `/.well-known/caldav` → principal → home → collections.
- **Round trip:** a PUT event appears in the webmail API, and a webmail event appears in the REPORT. ETag `If-Match` mismatch → 412; `If-None-Match: *` on an existing UID → 412.
- **Sync:** `sync-collection` returns only the changes since the token, including deletions; an invalid token → 403 `valid-sync-token`.
- **Recurrence:** a weekly series with one exception and one EXDATE expands correctly in a time range.
- **Authorization:**
  - wrong password → 401, then lockout after N attempts;
  - another user's collection → 404;
  - read-only delegate PUT → 403 on its collection (it can see the collection, so 403 rather than 404);
  - another tenant → 404;
  - plain HTTP → refused.
- **No secrets in logs:** Authorization headers and passwords are redacted.

**Real clients (owner checklist):** iPhone (Settings → Calendar → CalDAV account), macOS Calendar, Thunderbird, DAVx⁵ on Android, and Outlook with a CalDAV add-in if wanted. Create, edit, move and delete in each, and see the change in webmail; then the reverse.

**Regression:** all existing suites green (Unit, Integration incl. Calendar, Protocol, Security, E2E, admin and webmail vitest/build).

### Risks

| Risk | Mitigation |
|---|---|
| Clients differ (Apple is strict about PROPFIND; Outlook has no native CalDAV) | Test fixtures captured from real clients; owner client checklist |
| Ical.Net not compatible with .NET 10 | Verify in T0; fallback parser (+3 days) |
| Password-only access bypasses MFA (E2) | Domain toggle (recommended), lockout, audit |
| Webmail's simple recurrence model is less expressive than RRULE | `ical_raw` is kept; webmail shows those events read-only |
| Cloudflare buffering or limits on DAV verbs | Test PROPFIND/REPORT through the tunnel in wave 2; document the nginx config |

## Open questions for the owner

Answered 2026-12-12:
- **E5:** MFA users connect each device once (password + MFA in webmail); the device keeps a revocable device credential. See "MFA users: trusted devices".
- **E6:** Outlook uses an add-in. We do not build one; we document the free open-source CalDav Synchronizer.


- **E7:** the PWA moves to v2.7 with a new mobile-first UI.

No open questions. Waiting for the owner's GO, starting with v2.5.2.

## Next: v2.7 (noted 2026-12-12)

v2.7 is a **general webmail redesign**: a new mobile-first UI for the whole webmail, and on top of it the installable PWA (E7). It needs its own plan and owner design review before any work starts.
