# Handoff — Miautrix Mail Server v2.4

**Status:** integrated on branch `v24-integration`, verified, **not pushed and not deployed** (awaiting owner review). Production runs v2.3. Previous handoff: `docs/HANDOFF-v2.3.md`.

- Plan and owner decisions: `docs/PLAN-v2.4.md`.
- Frozen contracts: `docs/v2.4-contracts.md`.

## What is in v2.4

| Area | Change | Docs |
|---|---|---|
| **Mailbox access isolation (security)** | Tenant-wide role permissions no longer open mail content. A mailbox's messages, folders, sending, drafts, calendar and IMAP are available only to its **owner** or an explicit **delegate** of a shared mailbox (read or write). **Admins and owners included:** they grant themselves delegation, which is audited. The member/operator roles lost the tenant-wide `mailbox.read`/`mailbox.update` grants (migration `V24_Access_RoleGrants`). Before v2.4 any member could list, and likely read, every mailbox in the tenant. | ERRORS_AND_ISSUES (v2.4 entry), contracts C3 |
| **Mail Flow rules engine** | Rule schema v1, validated on save, with an admin rules API (`/api/v1/admin/mail/rules`: CRUD, order, enable/disable, simulate, dry-run, fired). The engine now **runs on real mail**: `reject` at SMTP DATA (real 550/554, no backscatter) and on the Cloudflare webhook; quarantine, folder, junk/spam score, headers, subject tag, redirect and BCC at delivery (after antispam/antimalware, before user Sieve). Fail-open on engine errors. Fired rules are traced per message and all changes are audited. Invalid rules are skipped, never "match everything". Migration `V24_MailFlow_RulesV1`. | contracts C1/C2 |
| **Quarantine "Block sender domain"** | Now really rejects (550 5.7.1). **Blocks created before v2.4 are migrated disabled, marked "Review before enabling".** | — |
| **Admin console** | Mail Flow 404 fixed (wrong API path); Shared Mailboxes domain filter fixed. The **Rule Designer** has a rules list (drag reorder, enable, duplicate, delete), a form editor, a read-only flow view, a test panel (sample or recent message, real engine trace), a broad-reject warning, and a "would have matched N of the last 500" count before enabling. A test checks every admin client path against a server route. | — |
| **Personal folders** | The webmail Personal Folders section always targets the user's own mailbox (it used to create folders in whatever mailbox was open, e.g. sales@). It has an in-app dialog instead of browser prompts, shows errors, fixes the "Fersonal" typo and the sidebar order. Server and IMAP refuse personal folders on shared mailboxes. New CLI `folders shared-custom list / move / delete` for folders already on shared mailboxes. | contracts C4 |
| **Mail aliases** | Admin and owner manage aliases (admin → Aliases, and on mailbox details). One target mailbox per alias, many aliases per mailbox, hosted domains only, no catch-all, hidden from the directory. Mail to an alias is delivered (it used to be dead-lettered) with `X-Original-To`. Webmail From picker lists aliases; replies default to the address the mail was sent to. Migration `V24_Aliases_Mailbox`. | `docs/ALIASES.md`, contracts C5 |
| **Unknown recipients** | Rejected at SMTP `RCPT TO` with `550 5.1.1 User unknown` on hosted domains. Before, they were accepted and silently dead-lettered. | — |
| **Licensing** | Owner-only admin → Licensing: key entry, activation, check-in, edition, cap, events. Uses MiautrixLicensingClient 2.1.0 (vendored in `lib/`) with a Linux machine identity. Check at every start, then on the licence interval, at least monthly. **No licence = Community = 5 active user mailboxes** (shared mailboxes and aliases are free); over the cap only **new** user mailboxes are refused. Licensing service unreachable → mail keeps flowing. **Revoked, or expired past grace → mail services stop, data untouched**; admin login, the Licensing screen and `/health` stay up. Migration `V24_Licensing_Tables` (installation-level tables). | `docs/LICENSING.md`, contracts C6 |

Moved out of v2.4 by owner decision: admin "honesty" fixes for Reports, Identity, System and Dashboard (**v2.5**, list in PLAN WP5); outbound rules (next phase); IMAP4rev2 (**v3**).

## Deploy

- **Five forward-only, idempotent migrations** (the fifth, `V24_Permissions_LicenseAlias`, grants the new `license.manage` and `alias.*` permissions to existing owner and admin roles): deploy **with `-RunMigrations`**.
- **New optional `.env` settings,** both validated at boot:
  - `MIAUTRIX_LICENSING_URL`, default `https://licensing-api.miautrix.tech`;
  - `MIAUTRIX_LICENSE_COMMUNITY_MAX_USERS`, default `5`.
- **Outbound HTTPS** from the server to the licensing API is needed for activation and check-in. Without it, the server runs as Community, or on the last verified licence.

```powershell
git checkout release/v2.4; git pull
scripts/deploy-release.ps1 -DryRun -RunMigrations
scripts/deploy-release.ps1 -RunMigrations
scripts/deploy-release.ps1 -Status
```

**Rollback:** `scripts/deploy-release.ps1 -Rollback` returns to v2.3 code. The schema changes are additive and v2.3 ignores them. However, `V24_Access_RoleGrants` removed `mailbox.read`/`mailbox.update` from the member and operator roles, so under v2.3 code those users would get 404 on the calendar until the grants are restored. Rollback is therefore a last resort.

## Before and right after deploy (owner)

1. **Count active user mailboxes.** If there are more than 5 and no licence is activated yet, existing mailboxes keep working but no new user mailbox can be created until you activate a licence (admin → Licensing).
2. **Shared mailbox access.** After v2.4, a user sees a shared mailbox only if they are its delegate. Admins and owners no longer see them by role. Check delegates in admin → Shared Mailboxes for every shared mailbox (e.g. sales@, alerts@, flows@) and add yourself where you need access.
3. **Activate the licence** in admin → Licensing (owner account). Check edition, cap and next check-in.
4. **Review the migrated block rules** in admin → Mail Flow ("Review before enabling") and enable the ones you still want.
5. **Folders on shared mailboxes:** run `folders shared-custom list --tenant all` (CLI, with `.env` loaded in a subshell). Then `move --folder <id> --to-mailbox <user mailbox id> --dry-run` (then without `--dry-run`) for "System Notifications" in sales@, or `delete` if it is empty.
6. **Smoke test:** `./scripts/smoke-test.ps1 -ServerIp <server-ip> -MailHost <mail-hostname> -Domain <mail-domain> -Credential (Get-Credential)`. Expect exit code 0.

## Owner test checklist

1. **Webmail:**
   - you see your own mailbox plus only the shared mailboxes you are delegated to;
   - with a shared mailbox open, `+` under Personal Folders creates the folder in your own mailbox; it survives a reload and appears in Thunderbird/Outlook.
2. **Aliases:**
   - create one in admin → Aliases;
   - send to it from an external account; it arrives with `X-Original-To`;
   - reply from webmail; From defaults to the alias;
   - the alias does not appear in address-book autocomplete.
3. **Unknown recipient:** sending from outside to `nobody@<your-domain>` bounces at the sender with `550 5.1.1`.
4. **Rules:**
   - build "subject contains TEST-Q → quarantine";
   - test it in the panel; enable it;
   - send a matching message: it lands in quarantine and admin → Mail Flow shows the rule fired;
   - a "block sender domain" rule makes port-25 senders get `550`.
5. **Licensing:** activate, check-in now, check that events are listed and the key is shown masked only.

## Verification (fresh throwaway PostgreSQL, all migrations from empty)

Final run on `v24-integration` (13ca3f1), 2026-11-28:

| Check | Result |
|---|---|
| `dotnet build Miautrix.Mail.sln -warnaserror` | 0 warnings, 0 errors |
| Migrations from empty | all applied; `has-pending-model-changes`: none |
| Unit | 323/323 |
| Integration | 177/177 |
| Protocol | 44/44 |
| Security | 9/9 |
| End-to-end | 1/1 |
| Admin (vitest) / build | 35/35 / OK |
| Webmail (vitest) / build | 26/26 / OK |

Every worker also ran the full suites on its own branch.

## Known issues / follow-ups

- `scripts/deploy-release.ps1 -LocalTest` stops at a hard-coded v2.0.0 release-id check. This is pre-existing and does not affect real deploys. Fix it in v2.5.
- The legacy tenant-scoped `licenses`/`license_*` tables are unused and marked obsolete. Remove them in a later CONTRACT release.
- **v2.5 candidates:**
  - admin honesty fixes (PLAN WP5 list);
  - outbound rules;
  - personal folders of deleted users converted to shared mailboxes (owner decision pending).
