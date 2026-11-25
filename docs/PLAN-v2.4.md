# Plan — Miautrix Mail Server v2.4 (admin console)

**Status:** planning only; nothing is implemented yet. Base: v2.3 (`main` = `017a549`, deployed 2026-11-25).
**Theme:** make every admin screen real. Today several screens look finished but call wrong endpoints, filter incorrectly, or show hardcoded data.

## Findings (root causes from the code)

| # | Admin screen | Symptom | Root cause | Size |
|---|---|---|---|---|
| 1 | Mail Flow | `API error (404)` | **Route collision.** `admin/src/api/client.ts:455` calls `GET /api/v1/mail/rules`. In 2026-09 (`a0e0e79`) that path became the webmail **per-mailbox Sieve rules** API (`SieveRuleController`, which needs `?mailboxId=`). The admin rules API moved to `/api/v1/admin/mail/rules` (`RuleController`), but the admin client was never updated. `simulate` (`client.ts:462`) has the same bug. | S |
| 2 | Shared Mailboxes | The domain combo doesn't filter correctly | **Arguments swapped.** `SharedMailboxesScreen.tsx:94` calls `matchesDomain(m.email, domainFilter)`, but the signature is `matchesDomain(domainFilter, ...addresses)` (`utils/domainFilter.ts`). The address is treated as the filter, so a selected domain never matches. | XS |
| 3 | Backups | "Create backup" → `API error (404)` | **Most likely a missing permission.** `CreateBackupAsync` asserts `backup.create` (`AdminService.cs:1935`). Denied permissions return 404 by design. In the seeder only `owner` has `backup.create`; `admin` and `operator` don't (`Seeder/Program.cs`). A tenant seeded before the permission existed also lacks it. Confirm with the query below. If permissions are fine, the next suspect is the backup archive path or storage. | S |
| 4 | Rule Designer | Looks wired but does nothing | **Three layers are fake:** (a) the designer canvas only adds nodes and never saves a rule; (b) "Simulate" falls back to a **hardcoded client-side calculation** (`RuleDesignerScreen.tsx:117–160`), and the server's `SimulateRuleAsync` is also hardcoded (spam score > 5 → quarantine); (c) **`MailFlowEngine` exists (`src/Miautrix.Mail.MailFlow`) but nothing calls it**, so stored `mail_flow_rules` are never applied to mail. That includes the rules created by Quarantine → "Block sender domain", which therefore block nothing today. | L |
| 5 | Licensing | Not implemented | **Placeholder.** `GetLicensingAsync` returns hardcoded values: "Enterprise Edition", max 1000 mailboxes, valid "now + 1 year". `License*` entities are empty shells. `LicenseQuotaEnforcer` (hardcoded allowance 5) is **referenced nowhere**, so mailbox creation is never limited. The blueprint §14 rules exist; the product design does not. | L–XL, needs owner input |

**Diagnosing #3:** run this on the DB host, read-only, against the production database:

```sql
SELECT created_at, actor_id, target_type, details_json
FROM audit_logs WHERE action = 'authorization.failed'
ORDER BY created_at DESC LIMIT 10;
```

A row created when you clicked "Create backup" confirms a permission denial. Its details name the permission.

## Work packages

### WP1 — Admin quick fixes (XS–S, can ship as v2.3.1 first)
- Point the admin client at `/api/v1/admin/mail/rules` (list, get, create, update, delete, simulate). Check the webmail Sieve rules API is unaffected.
- Fix the `matchesDomain` argument order in `SharedMailboxesScreen`. Grep every `matchesDomain(` call for the same mistake.
- **Backups.**
  - Confirm the cause with the query above.
  - Decide whether `admin` gets `backup.create`. Blueprint §14 says backups are "free in every edition", but this is about who may run them, not about the licence.
  - Add a **forward-only data migration** that grants missing catalogue permissions to `owner` on existing tenants. Today a permission added after a tenant was seeded never reaches it.
- **Regression guard:**
  - an admin API contract test asserting that every path in `admin/src/api/client.ts` matches a server route with the expected HTTP method (the same idea as the anonymous-allowlist reflection test);
  - a vitest for the domain filter on Users, Shared Mailboxes and Queue.
- **Acceptance:** Mail Flow lists rules; the domain combo filters Shared Mailboxes; an owner can create a backup and the job appears in the list; the contract test fails if a client path has no server route.

### WP2 — Mail-flow rules engine, wired for real (L)
- **Rule model** (version the JSON schema and validate it on save):
  - **Conditions:** sender or recipient address/domain; header contains or matches; subject; size; has attachment / attachment type; spam score; `Authentication-Results` (SPF/DKIM/DMARC result, from v2.2); direction (inbound/outbound); recipient is internal or external.
  - **Actions:** reject (5xx with text); quarantine; deliver to folder; add or remove header; prepend subject; redirect / BCC; set spam score; stop processing.
  - Priority order, enabled flag, `any`/`all` matching.
- **Engine:**
  - Wire `MailFlowEngine` into the inbound pipeline once per message, after inbound auth and antispam and before Sieve (admin policy outranks user filters), and into outbound submission for outbound rules.
  - Fail open: a rule-engine error delivers normally and logs.
  - Every action that changes delivery writes an audit and trace entry.
- **Quarantine "Block sender domain"** must create a rule the engine actually enforces, with a test.
- **Simulate:**
  - the server runs the **same engine** against a sample message and returns the matched rules, the actions and an evaluation trace;
  - delete both fake simulations.
- **Tests:** unit tests per condition and action; integration tests (real PostgreSQL) for inbound reject, quarantine, folder and header; one test that a rule-engine exception still delivers.

### WP3 — Rule Designer UI (M, after WP2's model is fixed)
- A visual builder (keep react-flow, or switch to a simpler condition/action form list; decide in design) that produces exactly the WP2 JSON.
- Rule list with priority drag-to-reorder, enable/disable, edit, delete and duplicate.
- A Test panel using the real simulate endpoint, plus "test against a real recent message" by picking one from the trace or queue.
- Scope by domain using the top domain combo.
- vitest coverage for build → save → reload round-trip and simulate rendering.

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

1. **WP1** as **v2.3.1** (days, low risk; fixes three of your five reports).
2. **WP5** sweep, so we know the full list of admin gaps before committing scope.
3. **WP2 → WP3** (rules engine, then designer) as the core of v2.4.
4. **WP4** licensing, once the questions below are answered; it can run in parallel with WP2 and WP3.

Carried over from v2.3: the **IMAP4rev2** Partial MUST rows (`docs/IMAP4rev2-v2.3-Audit.md`, ERRORS §13.21) can run as a separate parallel package.

## Owner questions (to unblock WP4 and WP2)

**Licensing:**
1. Editions and limits. Blueprint §14 lists Community / Professional / Enterprise / MSP on an **active-mailbox** metric. What are the mailbox allowances and feature differences per edition, and is the metric per tenant or per installation?
2. Licence delivery: a signed offline licence file or key, an online activation server, or both? Is there a licence server today?
3. Expiry behaviour: grace period length, and what changes after expiry (still only "no new mailboxes")?
4. MSP: one licence covering many tenants, with per-tenant sub-allocations?
5. Who issues licences: a separate internal tool or portal that we also need to build?

**Rules:**
6. Should outbound rules (e.g. disclaimers, BCC to archive) be in v2.4 or inbound only?
7. Should domain admins edit rules for their own domain only, or are rules tenant-wide?
