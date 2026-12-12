# Handoff — Miautrix Mail Server v2.5.1 (hotfix)

**Status:** DEPLOYED to production 2026-12-12 (`v2.5.1-f1681f2-202612122250`), `main` = `origin/main`.
Previous release kept for rollback: `v2.5.0-c3a5bb2-202611301550`. Pre-deploy DB dump: `/opt/miautrix-mail/backups/20261212T225159Z_v2.5.0-c3a5bb2-202611301550.dump`.

**Resume here.** Read this file, then `orca orchestration worker-list --environment local` and the
"Progress log" below. The architect (Claude) designs, reviews and merges; all code is written by
Orca workers (Codex `gpt-6-luna`, medium effort).

## Scope

| # | Item | Priority |
|---|---|---|
| 1 | **IMAP LIST returns no folders** for ITFlow / DirectoryTree IMAPEngine v1.27.1 (`LIST "" "*"`, `"%"`, `INBOX` return OK with zero lines; `EXAMINE INBOX` works). ITFlow fails with `Mailbox::inbox(): Return value must be of type FolderInterface, null returned`. | P1 |
| 2 | Remove the admin "A new version is available — Reload" banner. | owner request |
| 3 | Webmail reload banner never disappears (build id = short sha, API = full sha): compare by prefix. | backlog bug |
| 4 | Version **2.5.1** (top `## [2.5.1]` in `CHANGELOG.md`; the deploy reads it). | — |

Rules from the bug report: do not modify ITFlow or IMAPEngine, do not disable TLS validation, no
synthetic hardcoded folder list, protocol-level regression tests (RFC 3501 / 9051 / 6154).

## Root cause (architect analysis, to be confirmed by W1)

- `ImapEngine.HandleListAsync` (`src/Miautrix.Mail.Protocols.Imap/ImapEngine.cs` ~1122-1313) only
  reads existing rows from `Folders`.
- `HandleSelectAsync` (~1026-1041) calls `MailboxService.EnsureDefaultFoldersAsync` when INBOX has
  no row, so `EXAMINE INBOX` succeeds; LIST and LOGIN never do. A mailbox that never opened webmail
  (e.g. the ITFlow service mailbox) has no folder rows, so LIST is empty.
- Secondary suspect: `mailboxPaths` comes from `ListMailboxesAsync` (authorization-filtered); the
  session's own mailbox must always be included.
- Ruled out: `""` parsing (tokenizer returns an empty QuotedString), wildcard regex
  (`*` → `.*`, `%` → `[^/]*`, IgnoreCase).

## Workers (Orca run `run_d8dc063d1049`)

| Worker | Dispatch | Worktree / branch | Scope |
|---|---|---|---|
| W1 IMAP | `ctx_f87b2f018bb8` | `orca/workspaces/miautrix-mail-server/v251-imap` | `src/Miautrix.Mail.Protocols.Imap/**`, `MailboxService.cs` if needed, `tests/**` |
| W2 admin + version | `ctx_22dbc5bcb348` | `orca/workspaces/miautrix-mail-server/v251-admin` | `admin/**`, `webmail/src/App.tsx` + test, `CHANGELOG.md` |

Briefs: architect scratchpad `v251/w1-imap.md`, `v251/w2-admin-version.md` (content summarised above).
W2 leaves a `<PLACEHOLDER-IMAP>` line in `CHANGELOG.md`; the architect replaces it with W1's notes.

## Merge plan

1. Review each diff (no unrelated UI changes, no minified/generated code, no secrets).
2. Branch `v251-hotfix` from `main`; merge W1, then W2; fill the CHANGELOG IMAP line.
3. Full verification on a throwaway DB (never `-pro`): build `-warnaserror`, Unit, Integration,
   Protocol, Security, E2E, admin + webmail vitest/build.
4. Owner approves → fast-forward `main`, push.

## Deploy (owner runs it)

No migrations, no new `.env` settings.

```powershell
git checkout main; git pull
scripts/deploy-release.ps1 -DryRun
scripts/deploy-release.ps1
scripts/deploy-release.ps1 -Status
```

**Rollback:** `scripts/deploy-release.ps1 -Rollback` switches back to the previous release
(v2.5.0). No schema change, so rollback is safe. Folder rows created by the fix (default folders
for mailboxes that had none) are normal rows that v2.5.0 also creates on first webmail/SELECT use;
they stay and are harmless.

## Owner test checklist (after deploy)

1. ITFlow → mail settings → IMAP connection test succeeds; the mailbox's INBOX is found.
2. Thunderbird/Outlook still list folders; sending/receiving works (SMTP + IMAP regression).
3. Admin: no "new version" banner; footer shows `v2.5.1 · <sha>`.
4. Webmail: after an update the banner appears once, and disappears after Reload.

## Progress log

- 2026-12-12 — main synced with GitHub (`c3a5bb2`). Code located, root cause analysed. W1 and W2 dispatched.
- 2026-12-12 — **W2 done and reviewed: APPROVED.** Commit `7f79491` on `comarcat/v251-admin` (6 files, +22/−74): banner + test deleted, `App.tsx` import/render removed, footer untouched; webmail compares sha by prefix both ways, case-insensitive, with a new test; CHANGELOG `[2.5.1]` with the IMAP placeholder. Admin vitest 52/52, webmail 32/32, both builds OK.
- 2026-12-12 — **W1 delivered `8cfb3c2`** (root cause confirmed: LIST read only persisted folders; provisioning before LIST/LSUB/STATUS, own mailbox always in `mailboxPaths`, top-level inbox emitted as `INBOX`, fresh-mailbox raw-socket test). Build OK, Unit 327/327; DB suites NOT run (env not loaded).
- **Review 1 sent** (follow-up dispatch `ctx_58638d78faff`): revert the `Inbox`→`INBOX` rename in `MailboxService` (would change webmail UI); swallow only authorization failures from provisioning (it asserts write access) and run it once per session; run Protocol/Integration/Security with the throwaway DB from `%USERPROFILE%\.miautrix-test.env` (TROUBLESHOOTING §14; never print it).
- 2026-12-12 — **W1 `8ffb05b`: code APPROVED** (rename reverted; `EnsureOwnDefaultFoldersOnceAsync` once per session, swallows only `ResourceNotFoundException`; `CanonicalizeInboxPath` for LIST/LSUB/STATUS; "Inbox"-named regression). Build OK, Unit 327/327, Security 9/9, Protocol 43/44 (new IMAP tests pass; 1 SMTP alias-uniqueness failure), Integration 148/190 — the shared test DB is stale (missing `smtp_queue.transport_sender_override`).
- **Review 2 sent** (dispatch `ctx_89576030d9d3`): rerun Protocol + Integration on a freshly created DB, baseline any failure against `main`, drop the DBs.
- 2026-12-12 — Fresh DB `miautrix_v251_202612121631`: **Protocol 44/44, Integration 190/190** on `8ffb05b` (main baseline also 44/44 and 190/190). The earlier failures came from the stale shared test DB. DBs dropped.
- 2026-12-12 — **Merged** into local branch `v251-hotfix`: W1 (`cb4e657`), W2 (`ac60ff3`), CHANGELOG IMAP line + this handoff (`372f2cc`). Final verification of the merged tree sent to W1 (dispatch `ctx_16d11981a33e`). Note: the architect's shell has no .NET 10 SDK on PATH (only 8 and 11); workers build fine.
- 2026-12-12 — **Merged tree `372f2cc` verified GREEN** (fresh DB `miautrix_v251_202612121640`, dropped): build `-warnaserror` 0/0, Unit 327/327, Security 9/9, Protocol 44/44, Integration 190/190, admin 52/52 + build, webmail 32/32 + build; no `VersionReloadBanner` in admin; CHANGELOG top `[2.5.1]`. SDK 10.0.403 lives at `%TEMP%\miautrix-dotnet-sdk\dotnet.exe` (not on PATH).
- **Next:** owner approval → ask owner to approve → fast-forward `main` to `v251-hotfix`, push; owner deploys (no `-RunMigrations` needed).
- 2026-12-12 — Pushed `main` = `f1681f2`. **Deployed by the architect** (owner authorised; SSH key `~/.ssh/miautrix_lxc`): dry run OK, then deploy: DB dump verified, staged, switched, verify OK (units, ports, health, net10.0, IMAPS greeting), cleanup removed v2.4.0. `RELEASE.json` version 2.5.1; services active.
- Deploy notes from this machine: run with `-AllowDirty` only when the dirt is `.gitignore`/`graphify-out`; put `C:\Windows\System32` first on PATH (Git Bash `tar` breaks the artifact step) and the .NET 10 SDK from `%TEMP%\miautrix-dotnet-sdk`.
- **Pending owner checks:** ITFlow IMAP connection test; admin footer `v2.5.1` and no banner (Ctrl+F5 once).
- 2026-12-12 — **Owner confirmed: ITFlow connects and finds INBOX.** v2.5.1 closed.
