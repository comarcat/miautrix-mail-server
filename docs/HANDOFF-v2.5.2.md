# Handoff — Miautrix Mail Server v2.5.2 (security hotfix)

**Status:** IN PROGRESS. The worker was dispatched 2026-12-12. Nothing is merged, pushed or deployed.
Production runs v2.5.1.

**Resume here:**
1. Read this file and `docs/PLAN-v2.6.md` (v2.5.2 section, decisions E1–E7).
2. Run `orca orchestration worker-list --environment local`.

The architect (Claude) reviews and merges. Code is written by Orca workers (Codex `gpt-6-luna`, medium effort).

## Scope

| ID | Defect | Fix |
|---|---|---|
| S1 | `CalendarService.AssertOwnMailboxAccess` always passes `requireWrite: false`, so read-only principals can write calendar data. | Writes require `requireWrite: true`. Reads are unchanged. Public token RSVP keeps working. |
| S2 | `ContactService.AssertUserContactAccessAsync` only checks that the user exists. | Every contact read and write goes through `TenantAuthorizationHelper`. Unauthorized or cross-tenant → 404. |

No migrations, no `.env` changes. Version `2.5.2` (top of `CHANGELOG.md`).

## Worker

| Worker | Dispatch | Worktree | Brief |
|---|---|---|---|
| W1 authz | `ctx_ff693a05db92` | `orca/workspaces/miautrix-mail-server/v252-authz` | architect scratchpad `v252/w1-authz.md` |

## How to test and deploy (from this machine)

- **Test DB:** load `%USERPROFILE%\.miautrix-test.env` into the process only and never print it. Create a fresh `miautrix_v252_<ts>`, run the tests, then drop it (TROUBLESHOOTING §14).
- **SDK:** .NET 10 is at `%TEMP%\miautrix-dotnet-sdk`.
- **Deploy, from Git Bash:**
  1. Put `C:\Windows\System32` first on PATH (Git's `tar` breaks the artifact step) and the SDK second.
  2. Run `pwsh -NoProfile -File scripts/deploy-release.ps1 -DryRun -AllowDirty -SshKey C:/Users/miauadmin/.ssh/miautrix_lxc`.
  3. Then run the same command without `-DryRun`.
- **Rollback:** `scripts/deploy-release.ps1 -Rollback -SshKey ...` returns to v2.5.1. There are no schema changes.

## Progress log

- 2026-12-12 — Plan approved (owner GO). v2.7 is noted as a general webmail redesign plus the PWA. W1 dispatched.
- 2026-12-12 — W1 stopped early, with the changes uncommitted in its worktree: calendar writes use `requireWrite: true`, a new `AssertActiveTenantMembership` for contacts, and the CHANGELOG entry. Build OK; no tests, no commit.
- **Review 1 sent** (follow-up `ctx_fabb34de1e62`):
  - remove the default interface implementations;
  - use the correct audit code (not `AuthLoginFailed`);
  - honour suspended or removed memberships;
  - **verify that a plain-member mailbox owner can still write their own calendar with `requireWrite: true`** (regression risk);
  - then the tests on a fresh DB, and commit.
