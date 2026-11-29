# Plan — Miautrix Mail Server v2.5

**Status:** implemented and verified on `v25-integration` (2026-11-29). It awaits owner review; see `docs/HANDOFF-v2.5.md`.
**Theme:** fixes and admin control. Outbound rules move to **v2.6**; IMAP4rev2 stays in **v3**.

## Owner decisions (2026-11-28)

| # | Decision |
|---|---|
| D1 | **Spam / Hard Bounce / Rejected review** lives in the **admin console only**. Only **admin and owner** can open it, release or delete. Users cannot release their own mail; a release by an admin or owner counts as approved. |
| D2 | Review scope: **held spam and quarantine** (release or delete permanently), **hard bounces** (retry or delete), **rejected senders as a log only** (who, when, why). Rejected mail is not stored. |
| D3 | A user deleted and converted to a shared mailbox **keeps their personal folders as ordinary folders of the new shared mailbox**. This is an explicit exception to the "no personal folders on shared mailboxes" rule. New custom folders on shared mailboxes stay forbidden. |
| D4 | Admin screens that invent data get **real data everywhere**: Reports, Identity, System, Dashboard. |
| D5 | **Outbound rules → v2.6.** |
| D6 | **No browser pop-ups** (`prompt`/`confirm`/`alert`) in webmail or admin: in-app modal dialogs only. |
| D7 | The **software version** is shown at the bottom of the admin menu. |

## Work packages

### WP1 — Admin theme CSS: Rule Designer and Aliases (S)
- **Problem:** the Rule Designer (list, editor, flow view, test panel, warnings) and the Aliases screen plus the mailbox aliases section do not follow the admin's single blue theme (`admin.css` variables); they were built with their own colours.
- **Fix:** use only the existing theme variables and shared component classes, with no hard-coded colours. Check the narrow layout too.
- **Tests:**
  - a vitest guard fails on hex/rgb literals in those components;
  - screenshots go into the PR notes.

### WP2 — Version at the bottom of the admin menu (S)
- **API:** `GET /api/v1/system/version`, available to any signed-in admin user.
  - Returns `{ version, release_id, git_sha, built_at_utc }`.
  - The values come from the deployed `RELEASE.json`, which `deploy-release.ps1` already writes with `id`, `gitSha` and `builtAtUtc`. `version` is the CHANGELOG version.
  - In a dev build without the file it returns `"dev"`, never an invented number.
- **Admin:** a footer at the bottom of the side menu shows `v2.5.0 · d9e3ef2`, with the build date in a tooltip.
- **Shared code:** the System screen (WP6) uses the same endpoint.

### WP3 — Mail review menu: Spam, Hard Bounces, Rejected (M–L)
- **Entry:** admin → **Mail Review**.
  - When it is opened, a modal warning says: "These messages may be dangerous (malware, phishing). Opening, releasing or deleting them is recorded." Continue / Cancel.
  - The acknowledgement is per session and audited.
- **Who:** only the `owner` and `admin` roles, through `quarantine.view` and `quarantine.manage`, which both already hold. A new permission would need a migration backfill (see WP7).
- **Tab "Spam & quarantine":**
  - shows held items from quarantine (spam, malware, rules);
  - preview is headers and safe text only, with no remote content or attachments auto-opened;
  - **Release** delivers to the original recipient's inbox, approved and audited;
  - **Delete permanently** asks to confirm by typing DELETE when several are selected;
  - bulk select is supported.
- **Tab "Hard bounces":**
  - outbound messages that failed permanently (5xx, or retries exhausted, dead-lettered), showing the recipient, the remote response and when;
  - **Retry** re-queues the message once, audited;
  - **Delete** removes it permanently.
- **Tab "Rejected":** a log only.
  - Each SMTP or webhook rejection is recorded: time, remote IP, MAIL FROM, RCPT, stage (RCPT/DATA/webhook), reason (unknown user, rule name, antispam, antimalware, block rule) and the reply code.
  - New table `mail_rejection_events`. A retention job deletes entries older than 90 days.
  - Filter by date, reason and sender domain. CSV export.
  - **Block sender domain** creates a disabled-by-default rule draft that opens in the Rule Designer.
- **Server rule:** release, retry and delete all go through one service, with tenant checks and 404 across tenants. Every action is audited, including failed attempts.
- **Tests:**
  - integration: release delivers once; double release → 409; cross-tenant → 404; a member → 404; bounce retry re-queues once; rejection events are written at RCPT, DATA and webhook; retention;
  - vitest: the warning gate, the confirmations, the bulk delete.

### WP4 — Webmail: modal dialogs and personal folders end to end (M)
- **Modals:** one shared `ConfirmDialog` / `PromptDialog` component, keyboard and screen-reader friendly, that also works in the desktop shell. It replaces every `window.prompt`/`confirm`/`alert`, including:
  - delete folder (`InboxView.tsx`);
  - permanently delete message (`InboxView.tsx`);
  - the composer "Link URL" box.

  A vitest guard fails if any `window.prompt|confirm|alert` remains in `webmail/src` or `admin/src`.
- **Personal folders:** the owner reports they still do not work. Retest and fix the full path for:
  - create, nested create, rename, move, delete with messages, and drag messages into the folder;
  - each case on the user's own mailbox while a shared mailbox is open;
  - each case after a reload, and in Thunderbird/Outlook (IMAP).

  The first step is to reproduce against a v2.4 database with the owner's case: a folder on sales@ plus the user's own folders.
- **Shared mailboxes in webmail:**
  - a legacy custom folder on a shared mailbox shows read-only, with the hint "Ask an admin to move or delete this folder";
  - no move or delete prompt.

### WP5 — Shared-mailbox folders: admin tool and converted users (M)
- **Admin UI:** admin → Shared Mailboxes → *mailbox* → **Folders**.
  - Lists custom folders on that shared mailbox.
  - **Move to a user's mailbox**, with a user picker and the messages included.
  - **Delete:** an empty folder only, or with its messages after typing the folder name.
  - It uses the same service as the `folders shared-custom` CLI, and every action is audited.
- **D3, a deleted user converted to a shared mailbox:**
  - the flow keeps the user's personal folders as folders of the new shared mailbox and marks them `origin = converted_user`;
  - they are visible to delegates and work in IMAP;
  - creating new custom folders on shared mailboxes is still refused;
  - contract C4 is amended.
- **Migration:** `folders.origin`, a nullable text column. It is additive.
- **Tests:**
  - integration: converting a user with nested folders and messages → same tree under the shared mailbox, delegates can read it, IMAP LIST works;
  - creating a folder on a shared mailbox is still refused;
  - admin move and delete, with cross-tenant → 404.

### WP6 — Admin screens with real data (M–L)
- **Reports:**
  - `GET /api/v1/admin/reports/summary?range=24h|7d|30d|90d` returns inbound, outbound, delivered, deferred, bounced, rejected (from WP3 events), spam and quarantined counts, and a per-day series;
  - `GET .../reports/export?range=&format=csv|json` gives a real file;
  - all counts come from real tables, tenant-scoped, and the screen shows "No data yet" when empty.
- **Identity:**
  - shows the real state: local accounts, MFA policy (enforced or not, users with MFA), and application passwords;
  - "External identity providers (SSO/SCIM): not available in this version";
  - the fake SSO/SCIM forms and the "Save providers" button are removed.
- **System:**
  - version from WP2;
  - real uptime, OS and runtime from the server, and "Unknown" when a value is not available;
  - "Active workers" is removed, or renamed to "CPU cores";
  - the fallbacks `1.0.0-rtm` and `Debian 12` are removed.
- **Dashboard:**
  - the success rate shows "—" when there were no attempts;
  - "Delivered 24h" counts only inbound deliveries and outbound successes, with no sent copies.
- **Tests:** an integration test for each endpoint with real seeded data, and vitest for empty and filled states with no invented numbers.

### WP7 — Permission hygiene (S)
- **Domain MFA settings:**
  - they check `system.manage`, which no role has;
  - change the check to `domain.manage`, which only the owner holds today, and grant `domain.manage` to admin too if the owner wants that (default: owner only);
  - add a migration backfill if any grant changes.
- **CLI `domain list --user`:** it checks `domain.read`, which doesn't exist. Change it to `domain.view`.
- **Guard tests:**
  - **unit:** every permission string passed to `AssertPermission` in `src/` is in the seeder catalogue;
  - **integration parity:**
    - create a tenant with roles at the oldest migration that has roles;
    - migrate to head without running the seeder;
    - check that every grant the seeder gives owner and admin also exists.

    This is the check that would have caught the v2.4 Licensing 404.

### WP8 — Deploy and release (S)
- **Stale webmail after deploy:**
  - the owner saw the v2.3 folder prompt after v2.4 was deployed;
  - Kestrel already sends `no-cache` for `index.html`, so check the production nginx config for caching of `index.html` and the SPA fallback, and fix it in the repo's nginx template or install script;
  - add a "New version available — reload" banner in admin and webmail: the bundle's build id is compared with `GET /api/v1/system/version` on focus and every 10 minutes.
- **`deploy-release.ps1 -LocalTest`:** remove the hard-coded v2.0.0 release-id check.
- **Smoke test:** add the version endpoint check, which should match the deployed `release_id`.

### WP9 — CONTRACT: drop the legacy licence tables (S)
- `licenses`, `license_*` (tenant-scoped, unused since v2.4, marked `[Obsolete]`):
  - remove the entities and the DbSets;
  - a migration with `DROP TABLE IF EXISTS`.
- This is safe because v2.4 (EXPAND) is already deployed.
- **Rollback note:** v2.4 code does not use these tables, so a rollback to v2.4 still works.

## Contracts (T0, coordinator, before the agents start)
`docs/v2.5-contracts.md`:
- **C7:** Mail Review API (routes, DTOs, statuses, audit codes, `mail_rejection_events` schema, retention);
- **C8:** version API and the `RELEASE.json` fields;
- **C9:** Reports API (ranges, fields, CSV columns);
- **C10:** folder `origin` and the converted-user rule (amends C4);
- **C11:** the shared modal dialog component API, for admin and webmail;
- **Migration timestamps reserved per agent,** to avoid snapshot conflicts:
  - B3 `20261129100000_V25_MailRejectionEvents`;
  - B5 `20261129110000_V25_Folders_Origin`;
  - B6 `20261129120000_V25_Contract_LegacyLicenses`, plus `..._V25_Permissions_*` if needed.

  Merge order B6 → B3 → B5, regenerating the snapshot at each merge.

## Task graph

```
T0 contracts (coordinator)
 ├─ B1 Admin polish: WP1 themes + WP2 version footer UI + WP8 reload banner (admin)
 ├─ B2 Real data: WP2 version API + WP6 Reports/Identity/System/Dashboard (API + admin)
 ├─ B3 Mail Review: WP3 (rejection events + migration, review service, admin screen)
 ├─ B4 Webmail: WP4 modals + personal folders e2e + WP8 reload banner (webmail)
 ├─ B5 Shared folders: WP5 admin folder tool + converted-user rule + migration
 └─ B6 Platform: WP7 permissions + parity test, WP8 deploy/nginx/LocalTest/smoke, WP9 CONTRACT
        ↓
 Integration (coordinator): merge B6 → B2 → B3 → B5 → B1 → B4, full fresh-DB verify, docs
```

**Dependencies:**
- B1's version footer uses B2's endpoint through contract C8, so the two can be built in parallel against the contract.
- B2's Reports uses B3's `rejected` count through C7; until B3 merges, B2 reads it behind the contract.
- B3, B5 and B6 each own one migration, with timestamps reserved.
- B1 and B4 both use the C11 modal API, in separate apps.

## Agents
- **6 agents, all in parallel (one wave)**, plus the coordinator for T0, integration, verification and docs.
- Same setup as v2.4: Codex `gpt-6-luna`, medium effort, `--base-branch v25-integration`.

| Agent | Size | Area | Migration |
|---|---|---|---|
| B1 | S | admin UI | — |
| B2 | M–L | API + admin | — |
| B3 | M–L | queue, SMTP, API, admin | `V25_MailRejectionEvents` |
| B4 | M | webmail (+ small API) | — |
| B5 | M | API, IMAP, admin | `V25_Folders_Origin` |
| B6 | S–M | security, scripts, persistence | `V25_Contract_LegacyLicenses` |

**Each agent's definition of done:**
- build with 0 warnings;
- migrations from empty, with no pending model changes;
- all test projects pass on a throwaway DB (never `-pro`);
- admin and webmail vitest pass and both build;
- new tests are written for the agent's work package;
- no lines over 160 characters, and no minified code.

## Release
- Version **2.5.0**: CHANGELOG, `docs/HANDOFF-v2.5.md`, and DEPLOYMENT notes.
- Deploy with `-RunMigrations`.
- **Owner checks after deploy:**
  - the version appears in the admin menu;
  - in Mail Review, release a test spam, retry a bounce, and see rejected entries;
  - the folders tool on sales@ moves "System Notifications";
  - webmail shows no browser pop-ups;
  - Reports show real numbers.
