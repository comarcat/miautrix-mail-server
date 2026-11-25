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

### WP4 — Licensing (needs owner context first; see questions)
- Real `License*` tables (migration), plus a licence file or key format: a signed offline licence, verified with an embedded public key and working air-gapped (blueprint §14, `MIAUTRIX_LICENSE_SERVER` optional).
- Wire `LicenseQuotaEnforcer` into **mailbox creation only**, with the allowance from the licence. The non-negotiable rules:
  - licence unreachable or invalid → mail keeps flowing;
  - over allowance → block **new** mailboxes only;
  - MFA, backups and local admin are free in every edition.
- Usage counting (active mailboxes), events, warnings before limits, and an expiry grace period.
- Admin Licensing screen showing real data, licence upload/activation, and usage history.
- Tests for every non-negotiable rule (the existing `LicensingQuotaTests` covers the "mail keeps flowing" case).

### WP5 — Admin screen honesty sweep (S)
- Audit every admin screen for hardcoded, mock or fallback data (Reports, Dashboard, Security, System, Logs) and list them.
- Each one either gets wired to the API or shows an explicit "Not available yet" state. No screen may show invented numbers.

## Suggested order

1. **WP1** as **v2.3.1** (days, low risk; fixes Mail Flow and Shared Mailboxes).
2. **WP5** sweep, so we know the full list of admin gaps before committing scope.
3. **WP2 + WP3 Rule Designer** (phases A–D) as the core of v2.4.
4. **WP4** licensing, once the questions below are answered; it can run in parallel with WP2 and WP3.

Carried over from v2.3: the **IMAP4rev2** Partial MUST rows (`docs/IMAP4rev2-v2.3-Audit.md`, ERRORS §13.21) can run as a separate parallel package.

## Owner questions

**Licensing** (from `licensing/`: the Miautrix Licensing API, `MiautrixLicensingClient.dll`, and the signed XML licence file):
1. **Mailbox allowance.** The signed licence file carries status, expiry, hardware and policy, but **no edition and no mailbox limit**. Where should Miautrix Mail read the allowance from?
   - (a) new fields in the licence XML, which is a LicensingApi change;
   - (b) the `VersionId` / product version mapped to an edition table inside Miautrix Mail;
   - (c) something else.

   What are the limits per edition (Community / Professional / Enterprise / MSP)?
2. **Linux hardware fingerprint.** The DLL's `HardwareFingerprint` is Windows-only (WMI), but production is a Linux LXC with no TPM and usually no readable motherboard serial.
   - May Miautrix Mail build its own stable Linux fingerprint, for example `/etc/machine-id`, CPU info, the primary MAC, and fixed placeholders for TPM and board?
   - What should happen when the container moves to another host (`PendingReview`)?
3. **No licence, or `Locked` / expired.** Blueprint §14 says mail keeps flowing and only new mailbox creation is blocked. Is "unlicensed" equal to Community with N mailboxes (the current placeholder is 5)? And for `Locked` (revoked, grace ended), do we fall back to Community limits rather than disabling anything else?
4. **Scope.** Is it one licence per installation covering all tenants, or per tenant? For MSP, does one key carry per-tenant sub-allocations?
5. **Offline.** How long may a cached, verified licence file be trusted without a successful check-in (the policy gives 30 subscription-grace days)? Must air-gapped installs work with only a manually imported licence file?
6. **Where the key is entered:** the admin UI (owner only), the CLI, or both? Is `Email` on activation the owner's address, or omitted?
7. **Distribution:** may I commit `MiautrixLicensingClient.dll` under `lib/`, or do you prefer a project reference or a NuGet package? `licensing/` is untracked today, so I haven't committed the zip.
8. **`VersionId`** for the Miautrix Mail product, from the LicensingAdmin panel.

**Rules:**
9. Outbound rules (disclaimers, BCC to an archive) in v2.4 too, or inbound only (recommended)?
10. Form-based editor plus a read-only flow view (recommended), or keep the drag-and-drop canvas as the editor?
