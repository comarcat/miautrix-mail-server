# Plan — Miautrix Mail Server v2.4 (admin console)

**Status:** planning only; nothing is implemented yet. Base: v2.3 (`main` = `017a549`, deployed 2026-11-25).
**Theme:** make every admin screen real. Today several screens look finished but call wrong endpoints, filter incorrectly, or show hardcoded data.

## Findings (root causes from the code)

| # | Admin screen | Symptom | Root cause | Size |
|---|---|---|---|---|
| 1 | Mail Flow | `API error (404)` | **Route collision.** `admin/src/api/client.ts:455` calls `GET /api/v1/mail/rules`. In 2026-09 (`a0e0e79`) that path became the webmail **per-mailbox Sieve rules** API (`SieveRuleController`, which needs `?mailboxId=`). The admin rules API moved to `/api/v1/admin/mail/rules` (`RuleController`), but the admin client was never updated. `simulate` (`client.ts:462`) has the same bug. | S |
| 2 | Shared Mailboxes | The domain combo doesn't filter correctly | **Arguments swapped.** `SharedMailboxesScreen.tsx:94` calls `matchesDomain(m.email, domainFilter)`, but the signature is `matchesDomain(domainFilter, ...addresses)` (`utils/domainFilter.ts`). The address is treated as the filter, so a selected domain never matches. | XS |
| 4 | Rule Designer | Looks wired but does nothing | **Three layers are fake:** (a) the designer canvas only adds nodes and never saves a rule; (b) "Simulate" falls back to a **hardcoded client-side calculation** (`RuleDesignerScreen.tsx:117–160`), and the server's `SimulateRuleAsync` is also hardcoded (spam score > 5 → quarantine); (c) **`MailFlowEngine` exists (`src/Miautrix.Mail.MailFlow`) but nothing calls it**, so stored `mail_flow_rules` are never applied to mail. That includes the rules created by Quarantine → "Block sender domain", which therefore block nothing today. | L |
| 5 | Licensing | Not implemented | **Placeholder.** `GetLicensingAsync` returns hardcoded values: "Enterprise Edition", max 1000 mailboxes, valid "now + 1 year". `License*` entities are empty shells. `LicenseQuotaEnforcer` (hardcoded allowance 5) is **referenced nowhere**, so mailbox creation is never limited. The blueprint §14 rules exist; the product design does not. | L–XL, needs owner input |
| 6 | Webmail personal folders | A new personal folder ("System Notifications") was created inside the **sales@ shared mailbox** instead of the user's own mailbox | **Confirmed.** `App.tsx:480 handleCreateFolder` (and move at `:499`, delete at `:523`) sends the request to `selectedMailboxAccount`, which is **whatever mailbox is open at that moment**, not the user's own mailbox. With sales@ open, the "Personal Folders +" button created the folder in sales@. The server (`MailboxService.CreateFolderAsync`) accepts custom folders on any mailbox the user can write to, including shared ones, so nothing stops it. Also: no error handling (failures are silent), two `window.prompt()` dialogs (don't work in the desktop shell), and the heading reads "**Fersonal** Folders" (`InboxView.tsx:914`). | S–M |
| 7 | Webmail shared mailboxes (**security**) | Every user sees every shared mailbox, whatever their delegation | **Confirmed from code; not yet reproduced against data.** `TenantAuthorizationHelper.AssertMailboxAccess` (`src/Miautrix.Mail.Security/TenantAuthorizationHelper.cs:116`) returns early when the user holds the **tenant-wide** `mailbox.read` / `mailbox.update` permission, before it checks ownership or delegation. The seeder grants both to **every role, including `member`** (`Seeder/Program.cs:101`), because calendar endpoints and sending depend on them. So `ListMailboxesAsync` returns every mailbox in the tenant, and the webmail shows all with `kind == shared`. **Impact is wider than display:** the same check guards messages, folders, send and IMAP, so any member can likely read and write **any** mailbox in the tenant (including other users' personal mailboxes) by ID through the API, and probably through IMAP. | M, **priority** |

Backups (originally #3) was a missing permission and is resolved by the owner; there is no code change.

## Work packages

### WP1 — Admin quick fixes (XS–S, can ship as v2.3.1 first)
- Point the admin client at `/api/v1/admin/mail/rules` (list, get, create, update, delete, simulate). Check the webmail Sieve rules API is unaffected.
- Fix the `matchesDomain` argument order in `SharedMailboxesScreen`. Grep every `matchesDomain(` call for the same mistake.
- **Regression guard:**
  - an admin API contract test asserting that every path in `admin/src/api/client.ts` matches a server route with the expected HTTP method (the same idea as the anonymous-allowlist reflection test);
  - a vitest for the domain filter on Users, Shared Mailboxes and Queue.
- **Acceptance:** Mail Flow lists rules; the domain combo filters Shared Mailboxes; the contract test fails if a client path has no server route.

### WP2 + WP3 — Rule Designer, end to end (L; core of v2.4)

**What exists today** (reuse it; don't start over):
- the `mail_flow_rules` table (name, priority, enabled, `conditions_json`, `actions_json`);
- the admin CRUD API at `/api/v1/admin/mail/rules`;
- `MailFlowEngine` (`src/Miautrix.Mail.MailFlow`), with conditions Subject/Sender/Recipient/Header/HasAttachment/SpamScore, operators Contains/Equals/StartsWith/EndsWith/GreaterThan, and actions AddHeader/PrependSubject/Redirect/Reject/Quarantine/StopProcessing;
- an `@xyflow/react` canvas in `RuleDesignerScreen`.

**What's missing:**
- nothing executes the rules;
- the canvas doesn't save anything;
- simulate is fake on both the client and the server;
- the engine has two dangerous defaults:
  - an unparseable rule becomes "no conditions";
  - "no conditions" matches **everything**, so one bad JSON with Reject would reject all mail.

#### Phase A — Rule model and safe engine (backend)
1. **Versioned rule schema (v1),** validated on save by the server; nothing invalid is stored.
   - **Scope:** tenant-wide, or one domain (new nullable `domain_id`); a direction (`inbound` now, `outbound` reserved); `match: all|any`; priority; enabled; `stop_after_match`.
   - **Conditions:**
     - sender address/domain, recipient address/domain, whether the recipient is internal;
     - subject, header name and value, body contains (text part, size-capped);
     - size greater/less than, has attachment, attachment name/extension/type;
     - spam score;
     - SPF/DKIM/DMARC result, from our v2.2 `Authentication-Results`;
     - source IP or CIDR.
   - **Operators:** equals, contains, starts with, ends with, matches regex (with a timeout), is in list, greater than, less than, plus `not`.
   - **Actions:**
     - reject with a 5xx code and text;
     - quarantine; deliver to folder; mark as spam / set spam score;
     - add or remove a header; prepend a subject tag;
     - redirect, or BCC copy to an address;
     - stop processing.
2. **Migration (EXPAND):**
   - add `domain_id`, `direction`, `match_mode`, `schema_version`, `stop_after_match`, `updated_by`;
   - convert existing rows in place: the current flat JSON → schema v1, `direction=inbound`, tenant scope;
   - make it idempotent, and keep the old columns readable.
3. **Engine fixes:**
   - unparseable or invalid rule → **skipped and logged**, never "match all";
   - zero conditions is refused at save time;
   - regex timeouts;
   - deterministic order (priority, then created time);
   - first `reject`/`quarantine` wins; stop processing is honoured.
4. **One engine for runtime and simulation.** `Simulate(rule or ruleset, sample message)` returns:
   - each rule evaluated;
   - each condition, true or false, with its actual value;
   - the actions that would fire, in order;
   - the final disposition.

   Delete the fake simulation in `AdminService.SimulateRuleAsync` and in `RuleDesignerScreen.tsx`.

#### Phase B — Enforce on real mail
5. **Where it runs** (inbound):
   - **Port 25, at DATA time:** in the SMTP inbound handler, after inbound SPF/DKIM/DMARC and before queueing. Only here can `reject` be a real SMTP `550` with no backscatter.
   - **Cloudflare webhook:** same point, returning a reject the Email Worker maps to `setReject`.
   - **At delivery:** in `InboundQueueDispatcher`, for every other action (quarantine, folder, headers, subject, redirect/BCC, spam score). This runs **after** antispam and antimalware and **before** user Sieve, so admin policy beats personal filters.
6. **Fail open:** an engine error delivers normally, logs, and raises a counter. Mail never stops because of a rule bug.
7. **Audit and trace:**
   - every fired action is recorded on the message trace (queue item) with the rule ID;
   - the Mail Flow screen shows "rules that fired" per message;
   - every rule create, edit, delete and enable/disable change is audited.
8. **Quarantine "Block sender domain"** now really rejects, because it goes through the same engine.
   - **Rollout caution:** blocks created since v2.0 start enforcing on the v2.4 deploy. The release ships them **disabled, pending review**, and the owner enables them after checking the list.

#### Phase C — Rule Designer UI (admin)
9. **Rules list (Mail Flow screen):**
   - priority drag-to-reorder; enable toggle; duplicate; delete with confirmation;
   - scope badge (tenant or domain), following the top domain combo;
   - last-fired time and fire count.
10. **Editor.** A **form-based builder** is the primary UI: "When **all/any** of these conditions… do these actions…", with typed inputs per field (domain pickers, number inputs, regex validation). The current `@xyflow` canvas becomes an optional read-only **flow view** of the same rule.
    - Reason: free-form node graphs make invalid rules easy and are hard to validate; forms map one-to-one to the schema.
    - Decision point: tell me if you prefer the canvas as the editor.
11. **Test panel:**
    - a sample-message form (sender, recipient, subject, headers, size, attachment, spam score, auth results);
    - **or "test against a recent message",** picked from the queue or trace;
    - shows the real engine trace: which conditions passed, which actions would fire, and the final disposition;
    - runs on unsaved edits too.
12. **Safety in the UI:**
    - warns when a rule has a broad Reject (for example every sender, or all external mail);
    - requires confirmation;
    - shows a "would have matched N of the last 500 messages" dry-run count before you enable a rule.

#### Phase D — Tests and acceptance
13. **Unit tests:** every condition × operator; every action; ordering and stop processing; invalid JSON skipped; regex timeout.
14. **Integration tests** (real PostgreSQL):
    - port 25 reject → `550` and nothing stored;
    - quarantine, folder, header and subject tag, redirect/BCC;
    - an engine exception still delivers;
    - cross-tenant rule IDs → 404;
    - domain-scoped rules don't affect other domains.
15. **UI tests (vitest):** build → save → reload round-trip, reorder, simulate rendering, and the broad-reject warning.
16. **Smoke test:** add a read-only "rules API reachable" check to `scripts/smoke-test.ps1`.

**Acceptance:** an admin builds "subject contains X → quarantine" in the UI, tests it against a sample and a real message, enables it, and the next real message matching X lands in quarantine, with the rule shown in its trace. A "block sender domain" rule produces an SMTP `550` on port 25.

**Parallel workers:**
- Phase A+B (backend);
- Phase C (UI, against the agreed schema, mocking only the HTTP layer);
- WP1 quick fixes.

The schema (step 1) is written first and frozen, so the backend and UI can proceed in parallel.

### WP4 — Licensing (LAST in v2.4; waiting on the owner's LicensingApi change)

**Review on 2026-11-28:** the owner added an updated `licensing/MiautrixLicensingClient.zip` (2026-11-26) with the suggested improvements (edition/version in the licence, and related changes). Review it: the new licence XML fields, edition and mailbox limit, the Linux fingerprint support, check-in policy, and the API surface. Then close the WP4 "Still open" items that it answers. The two reference `.md` files are no longer in `licensing/`; the zip is the source.

**Owner decisions (2026-11-25):**
- **Editions = product versions** in the Miautrix Licensing service (Community, Professional, Enterprise, MSP).
- The owner adds the version (and an optional mailbox limit) to the signed licence file in `licensing-system`, then hands back. Miautrix Mail activates without `VersionId` and reads the edition from the verified file.
- **No licence → Community limits.**
- **Revoked (`Locked` with `LICENSE_REVOKED`) → the mail services stop, and no data is touched, deleted or encrypted.**
  - This is a deliberate owner decision. It is different from "licence service unreachable", which keeps mail flowing (blueprint §14, architecture §37).
  - Exact scope to confirm when implementing: SMTP/IMAP listeners and delivery stop. Admin login and the Licensing screen stay available, so the owner can enter a new key.
- **Key entry:** an admin Licensing screen (owner only) where the key is typed and validated.
- **Validation:** at every service start, plus a scheduled check-in. The licensing policy says every 6 h; the owner said monthly, so confirm the interval when implementing.
  - The server must never be unreachable-locked: if the licensing service can't be reached, the last verified licence file stays valid through the policy grace period.

**What the docs define for editions:** `Miautrix_Mail_Server_Final_Architecture_Design.md` §§36–38 defines editions **by features, not by mailbox numbers**. It says "Exact pricing should be determined after MVP". No numeric mailbox limits are documented anywhere in the repo.

| Edition | Features (architecture §36) |
|---|---|
| Community | Core mail server, local accounts, basic security, basic administration |
| Professional | **Advanced mail flow**, advanced security, external identity providers, advanced reporting, third-party providers |
| Enterprise | HA, advanced API, multi-tenancy, enterprise support, advanced operations |
| MSP | Multi-tenant, delegated administration, tenant-specific policies, MSP automation, central management |

Licensed metric: **active mailboxes**. Domains, aliases, groups, mail-flow rules, identity integrations and server instances are never licensed separately.

**Still open for the owner:**
1. The mailbox allowance per edition (none documented), or whether each licence carries its own limit.
2. **Feature gating.** Architecture §36 puts "advanced mail flow" in Professional. Is the v2.4 Rule Designer gated to Professional and above, with Community keeping only the basic block/quarantine rules? Or are all editions ungated until licensing ships?
3. The check-in interval: the 6 h policy, or monthly.
4. Linux machine identity for the activation fingerprint, and DLL distribution (questions 2 and 7 below).

**Implementation (after the LicensingApi change):**
- `License*` tables (migration).
- A Linux fingerprint provider.
- Activation and check-in with the client DLL, with signature verification.
- An edition → entitlements map, and `LicenseQuotaEnforcer` wired into mailbox creation, with the allowance from the licence or the edition.
- The revoked → stop-services gate.
- The admin Licensing screen: key entry, status, edition, usage, last check-in, next check-in.
- Usage metering and licence events.
- Tests for every rule:
  - unreachable → mail flows;
  - over limit → only new mailboxes are blocked;
  - revoked → services stop and data is intact;
  - no licence → Community;
  - MFA, backups and local admin stay free.

### WP5 — Admin screen honesty sweep (S)
- Audit every admin screen for hardcoded, mock or fallback data (Reports, Dashboard, Security, System, Logs) and list them.
- Each one either gets wired to the API or shows an explicit "Not available yet" state. No screen may show invented numbers.

### WP6 — Personal folders (S–M)
**Owner rule:** personal folders belong only to a user's own (real) mailbox, never to shared mailboxes. The sidebar order is: system folders (Inbox, Sent, Drafts, Archive, Junk, Trash), then **Personal Folders**, then **Shared Mailboxes**.

- **Webmail:**
  - the Personal Folders section, its `+` button, rename, move and delete always target the **user's primary mailbox**, whatever mailbox is open; never `selectedMailboxAccount`;
  - shared mailboxes show only their system folders, with no "Folders" subsection and no create option;
  - replace the two `prompt()` dialogs with an in-app dialog (name + parent picker limited to the user's personal folders), which also works in the desktop shell;
  - show server errors (duplicate name, permission) instead of failing silently;
  - fix the "Fersonal Folders" typo.
- **Server (enforce the rule, not just the UI):**
  - `CreateFolderAsync` and re-parent refuse custom folders on a shared mailbox (400 with a clear message);
  - the same check on IMAP `CREATE`/`RENAME` under `Shared/`, returning `NO`;
  - one helper decides "is this a personal mailbox of this user", used by API and IMAP.
- **Existing data:** list custom folders that already exist on shared mailboxes (for example "System Notifications" in sales@). The owner decides per folder: move it to a user's personal mailbox (with its messages), or delete it if empty. A one-off CLI command does this; no automatic migration moves mail.
- **Tests:**
  - integration: create on own mailbox → persists after reload and appears in IMAP `LIST`; create on a shared mailbox → refused (API and IMAP); nested folder; duplicate name;
  - vitest: with a shared mailbox open, `+` still creates in the primary mailbox; sidebar order; error display.
- **Acceptance:** with sales@ open, creating "Test" under Personal Folders puts it in the user's own mailbox, it survives a reload, and it shows in an IMAP client; the API refuses a custom folder on a shared mailbox.

**Deferred (owner to define, not v2.4 code unless decided):** what happens to a user's personal folders when the user is deleted and their address is converted to a shared mailbox. Options: (a) convert them into ordinary folders of the new shared mailbox (an explicit exception to the rule), (b) merge their messages into the shared Archive under a folder-name tag, (c) export them to a backup and drop them. This needs a decision before the delete-user → shared-mailbox flow is built or changed.

### WP7 — Mail aliases (to be planned with the owner on 2026-11-28)
**Owner request:** add mail aliases to the platform, and let users send from their aliases in the webmail.

**What exists today:**
- an `Alias` entity / `aliases` table (`Address`, `TargetAddress`, tenant-scoped; `Entities.cs:306`);
- `SenderAuthorizationService` already lets a mailbox send as its own aliases (covered by `SenderAuthorizationTests`), and `SieveDeliveryService` uses aliases to skip vacation replies to own addresses;
- **missing:** no admin screen or API to manage aliases, no inbound delivery to an alias address found yet (to verify), and no "From" picker in the webmail compose.

**Scope to define on Saturday:** admin CRUD (per domain, domain combo), inbound routing of alias → mailbox (SMTP RCPT, Cloudflare webhook, IMAP/autodiscovery unaffected), webmail compose From selector (own address, aliases, shared mailboxes with Send As), replies defaulting to the alias the message was sent to, Sent-folder placement, licensing (aliases are never licensed, architecture §36), and tests.

### WP8 — Mailbox access isolation (SECURITY; in v2.4, no hotfix)
**Owner decision (2026-11-27):** fix in v2.4, not as a v2.3.1 hotfix; the server is internal use only for now. **It must be fixed before the server is used by anyone outside the owner's team or exposed beyond internal use.**

**Bug:** shared mailboxes appear for every user in the webmail regardless of delegation. Root cause: tenant-wide `mailbox.read`/`mailbox.update` short-circuits `AssertMailboxAccess`, and all roles hold them.

- **Confirm first** (dev / throwaway DB only): as a `member` with no delegation, call `GET /mailboxes`, `GET /mailboxes/{other user's mailbox}/messages`, send as another mailbox, and IMAP `LIST`/`SELECT` another user's mailbox. Record exactly what leaks.
- **Fix:** split the meanings:
  - mailbox access = **owner of the mailbox, or an explicit delegate row** (read/write) for shared mailboxes. Nothing else grants it in the webmail, API mail endpoints, or IMAP;
  - tenant-wide administration of mailboxes (list, create, quota, delegates) uses admin permissions (`mailbox.manage` or the existing admin set) on **admin endpoints only**, and never opens message content;
  - calendar and "can send" checks stop depending on tenant-wide `mailbox.read`/`mailbox.update`: they check the caller's own mailbox (or delegation) instead;
  - decide whether owners/admins get any mail-content access by role (recommended: no; they grant themselves delegation explicitly, which is audited).
- **Data:** a forward-only migration/seeder update adjusts role grants; no mailbox data changes.
- **Tests (security suite):** member without delegation gets 404 for another user's mailbox, messages, folders, send-as and IMAP; read delegate can read but not write; write delegate can write; list returns only own + delegated; admin role cannot read mail content without delegation; calendar still works for a member on their own mailbox.
- **Acceptance:** each user sees only their own mailbox plus shared mailboxes they are delegated to, in the webmail and in IMAP, and direct API calls by ID to anything else return 404 and are audited.
- **Docs:** ERRORS_AND_ISSUES entry and a CHANGELOG security note; consider a review of audit logs for past cross-mailbox access after the fix.

## Suggested order

0. **WP8** mailbox access isolation, early in v2.4 (owner: no hotfix, server is internal only); a release blocker for any wider use.
1. **WP1** as **v2.3.1** (days, low risk; fixes Mail Flow and Shared Mailboxes).
2. **WP6** personal folders (with WP1 if the fix is small), then **WP5** sweep, so we know the full list of admin gaps before committing scope.
3. **WP2 + WP3 Rule Designer** (phases A–D) as the core of v2.4.
4. **WP4** licensing **last**, after the owner finishes the LicensingApi version change.

5. **WP7** mail aliases: position decided in the 2026-11-28 planning session.

Carried over from v2.3: the **IMAP4rev2** Partial MUST rows (`docs/IMAP4rev2-v2.3-Audit.md`, ERRORS §13.21) can run as a separate parallel package.

## Owner questions

**Licensing:** questions 1, 3, 4 and 6 are answered (see WP4). Still open:
- the mailbox allowance per edition, and Rule Designer feature gating (WP4 "Still open");
- **Linux fingerprint:** may Miautrix Mail build its own stable Linux fingerprint (`/etc/machine-id`, CPU info, primary MAC, fixed TPM and board placeholders), given the DLL's WMI fingerprint is Windows-only? Does moving the LXC to another host simply go through `PendingReview`?
- **DLL distribution:** commit the binary under `lib/`, or use a project reference or a NuGet package?
- the check-in interval (6 h policy, or monthly).

**Rules:**
9. Outbound rules (disclaimers, BCC to an archive) in v2.4 too, or inbound only (recommended)?
10. Form-based editor plus a read-only flow view (recommended), or keep the drag-and-drop canvas as the editor?
