# Handoff — Miautrix Mail Server v2.5

**Status:** integrated on branch `v25-integration`, verified, **not pushed and not deployed** (awaiting owner review). Production runs v2.4.

- Plan and owner decisions: `docs/PLAN-v2.5.md`.
- Contracts: `docs/v2.5-contracts.md`.
- Previous handoff: `docs/HANDOFF-v2.4.md`.

## What is in v2.5

| Area | Change |
|---|---|
| **Spam & Bounces** (admin) | A new menu entry for admin and owner only, opened behind a danger warning. **Spam & quarantine:** release (approved, delivered) or delete permanently. **Hard bounces:** retry once or delete. **Rejected:** a log only (time, IP, sender, recipient, stage, reason, code), with CSV export and 90-day retention. Every action is confirmed and audited. |
| **Shared mailbox folders** (admin) | Shared Mailboxes → a mailbox → **Folders**: move a custom folder, with its messages, to a user's mailbox (dry-run first) or delete it (type its name). |
| **Converted users** | A deleted user turned into a shared mailbox keeps their folders as shared folders (`origin = converted_user`). |
| **Webmail** | No browser pop-ups anymore, only in-app dialogs. Personal folders (create, rename, move, delete, drag messages) work on your own mailbox, even with a shared mailbox open. Custom folders on shared mailboxes are read-only. A "New version — Reload" banner appears after an update. |
| **Admin** | The version is at the bottom of the menu, plus a reload banner. The Rule Designer and Aliases follow the blue theme. Reports, Identity, System and Dashboard show real data only. |
| **Permissions** | The domain MFA settings and the CLI domain list are fixed. A migration aligns existing tenants with the seeder grants for owner and admin. Guard tests stop a future "Licensing 404". |
| **Release tooling** | `RELEASE.json` has `version`. `-LocalTest` works. The smoke test checks the version endpoint. |
| **CONTRACT** | The legacy tenant-scoped `licenses`/`license_*` tables are dropped. The v2.4 `installation_licenses` tables are untouched. |

**Moved out:**
- **v2.6:** outbound rules, Android access (Cloudflare-only transport), "Block sender domain" from the Rejected log;
- **v3:** IMAP4rev2.

## Deploy

**Migrations:** four forward-only, idempotent migrations, so deploy **with `-RunMigrations`**:
- `V25_Contract_LegacyLicenses`;
- `V25_Permissions_Domain`;
- `V25_MailRejectionEvents`;
- `V25_Folders_Origin`.

There are no new `.env` settings.

```powershell
git checkout main; git pull          # after the owner approves the merge
scripts/deploy-release.ps1 -DryRun -RunMigrations
scripts/deploy-release.ps1 -RunMigrations
scripts/deploy-release.ps1 -Status
```

**Rollback to v2.4:** this works. v2.4 code does not use the dropped legacy licence tables or the new tables and column. The permission grants added by `V25_Permissions_Domain` stay, and they are harmless.

## Owner steps

1. **nginx cache (one-time, on the server).** This is why you saw the old v2.3 folder prompt after the v2.4 deploy.
   - Run `scripts/deploy-release.ps1 -ConfigureNginx -DryRun` to preview, then `scripts/deploy-release.ps1 -ConfigureNginx`: `index.html` becomes `no-cache` and hashed assets become immutable.
   - The script backs up the site, runs `nginx -t` (restoring on failure) and reloads nginx. Details: `docs/nginx-static-cache-snippet.md`.
   - Check `curl -I https://<host>/` and `curl -I https://<host>/admin/`.
2. **After the deploy,** press **Ctrl+F5** once in admin and webmail. From then on, the reload banner handles updates.
3. **"System Notifications" in sales@:** admin → Shared Mailboxes → sales@ → **Folders** → Move to your mailbox (preview first), or Delete.
4. **Smoke test:**

   ```powershell
   ./scripts/smoke-test.ps1 -ServerIp <server-ip> -MailHost <mail-hostname> -Domain <mail-domain> -Credential (Get-Credential) -ExpectedReleaseId <release id>
   ```

## Owner test checklist

1. **The admin menu footer** shows `v2.5.0 · <sha>`.
2. **Spam & Bounces:**
   - the warning appears;
   - release a quarantined test message: it arrives in the inbox;
   - delete one;
   - the Rejected tab lists a mail sent to `nobody@<domain>`;
   - the CSV downloads.
3. **Shared Mailboxes → sales@ → Folders:** move "System Notifications".
4. **Webmail:**
   - no browser pop-ups anywhere (folder delete, permanent delete, link in the composer);
   - create, rename and delete personal folders with sales@ open;
   - they persist after a reload and show in Thunderbird/Outlook.
5. **Reports:** real numbers for 24h and 7d, and the CSV export works.
6. **Identity, System and Dashboard:** no invented values.
7. **Rule Designer and Aliases** look like the rest of the admin.

## Verification (fresh throwaway PostgreSQL, all migrations from empty)

Final run on `v25-integration`, 2026-11-29:

| Check | Result |
|---|---|
| `dotnet build Miautrix.Mail.sln -warnaserror` | 0 warnings, 0 errors |
| Migrations from empty | applied; `has-pending-model-changes`: none |
| Unit | 327/327 |
| Integration | 190/190 |
| Protocol | 44/44 |
| Security | 9/9 |
| End-to-end | 1/1 |
| Admin (vitest) / build | 54/54 / OK |
| Webmail (vitest) / build | 31/31 / OK |

## Known issues and follow-ups

- **Production nginx is not managed by the repo**, so step 1 is manual.
- **MFA enrollment per user is not stored**, so Identity shows "Not tracked".
- **No antispam or antimalware rejection happens during the SMTP transfer** (spam is held in quarantine instead), so those reasons do not appear in the Rejected log.
- **Not tested with real clients:** Thunderbird and Outlook were not exercised. Use the checklist above.
