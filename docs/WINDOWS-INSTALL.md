# Windows installation guide (2.7.1 Community)

This guide installs the unsigned, self-contained Windows x64 Community package. Community needs no key or licence file and supports up to five active user mailboxes (shared mailboxes and aliases do not count). A signed paid licence can be activated later in Admin → Licensing.

## Prerequisites

Use Windows Server 2022/2025 or Windows 11 x64, PowerShell 7, administrator access, a public DNS name and a valid certificate. Reserve TCP 25, 465, 587, 993 and 443. HTTP is loopback-only. Many ISPs block port 25; confirm inbound and outbound SMTP access. Configure host and upstream firewalls.

### PostgreSQL 18

Download and install PostgreSQL 18 for Windows from the official PostgreSQL download site. Keep its service enabled. In pgAdmin Query Tool or `psql` as the PostgreSQL superuser, create a dedicated role and database (replace the sample password):

```sql
CREATE ROLE miautrix_mail LOGIN PASSWORD 'replace-with-a-long-unique-password';
CREATE DATABASE miautrix_mail OWNER miautrix_mail ENCODING 'UTF8';
```

Allow app-host access in `pg_hba.conf`, keep the database private, and ensure PostgreSQL listens on and permits TCP 5432 from the app host. For a database on another machine, add a narrow `host` rule for this app host and reload PostgreSQL; do not use a public `0.0.0.0/0` rule. The installer accepts a password-free connection string and prompts securely for the password.

### ClamAV

ClamAV is mandatory: the installer aborts unless clamd answers at `127.0.0.1:3310`. Download and run the official ClamAV Windows installer from [clamav.net](https://www.clamav.net/downloads), then configure the installed `clamd.conf` with `TCPSocket 3310` and `TCPAddr 127.0.0.1`. Configure the install's `freshclam.conf` and run `freshclam` to download current definitions; start/enable the clamd Windows service and verify it is ready before running the installer. Keep port 3310 inaccessible externally. Add the mail data directory (default `C:\ProgramData\Miautrix\mail`) to Microsoft Defender exclusions if real-time scanning interferes with mail storage/ClamAV; only exclude that dedicated data directory, not the whole drive or application binaries.

## Certificate and DNS

Obtain a publicly trusted certificate from a CA using its supported ACME client or a certificate/hosting provider. Export a PEM full-chain certificate and matching PEM private key covering `mail.example.com`. Restrict the key to Administrators and SYSTEM. The pair is used for HTTPS, SMTP TLS and IMAP TLS. A self-signed certificate is for testing only and causes client trust failures.

Publish an A/AAAA record for the mail host and an MX record for the domain pointing to it. Add one SPF TXT record authorizing this server or your outbound relay. Configure the domain in Admin → Identity, then publish the generated DKIM TXT record. Add a DMARC TXT record at `_dmarc`, initially with a monitoring policy. CalDAV discovery uses `_caldavs._tcp` SRV to the mail host on 443 and TXT `path=/dav/`. Autodiscovery endpoints are served by the app when the mail hostname resolves.

MTA-STS also needs a public HTTPS policy at `mta-sts.<domain>/.well-known/mta-sts.txt` and DNS policy records. Kestrel serves Miautrix paths but does not host this separate hostname/file; provide it through a DNS/hosting provider or separate web server. DANE needs DNSSEC and TLSA records published with your DNS provider.

## Verify and unblock the unsigned package

Download the ZIP and `.sha256` from the owner's release page and compare:

```powershell
$expected = (Get-Content .\miautrix-mail-community-2.7.2-win-x64.zip.sha256 -Raw).Trim().Split(' ')[0]
$actual = (Get-FileHash .\miautrix-mail-community-2.7.2-win-x64.zip -Algorithm SHA256).Hash.ToLowerInvariant()
"Expected: $expected`nActual:   $actual"
if ($expected -ne $actual) { throw 'SHA256 mismatch' }
```

The `.sha256` file format is `<lowercase-hex-SHA256><two spaces><zip filename>`. Proceed only when hashes match. The package is unsigned, so SmartScreen may display “Unknown publisher”. After verifying the source and hash, unblock and extract:

```powershell
Unblock-File .\miautrix-mail-community-2.7.2-win-x64.zip
Expand-Archive .\miautrix-mail-community-2.7.2-win-x64.zip C:\MiautrixPackage
```

## Install

Open PowerShell 7 as Administrator. Both PEM files must exist even for `-WhatIf`; this option validates inputs and prints a plan without connecting to PostgreSQL or changing the machine:

```powershell
Set-Location C:\MiautrixPackage
.\install.ps1 -WhatIf -DbConnection 'Host=127.0.0.1;Port=5432;Database=miautrix_mail;Username=miautrix_mail' -TlsCertPath 'C:\certs\fullchain.pem' -TlsKeyPath 'C:\certs\private-key.pem' -AdminEmail 'admin@example.com' -MailHostname 'mail.example.com'
```

Repeat without `-WhatIf` to install. The PostgreSQL password is prompted securely, never passed as an argument. On a fresh install the installer seeds roles and the domain from the admin email, without creating a user or mailbox. The CLI prompts twice for an initial admin password only when the tenant has no owner/admin credential; upgrades retain existing domains, credentials and data. The seeded domain starts unverified: before inbound mail can be accepted for it, open Admin → Domains, complete DNS setup and verify the domain. The installer migrates PostgreSQL, configures Web and Worker services to run as LocalSystem, and opens inbound mail and HTTPS ports only; HTTP remains bound to `127.0.0.1:5000`.

Default URLs: webmail `https://mail.example.com/`; admin `https://mail.example.com/admin/`. Use the configured HTTPS port if it is not 443. Sign in with the administrator email and password.

## First setup and clients

Open the seeded domain in the admin portal, configure identity/DKIM and security, publish DNS records, and verify it before expecting inbound mail. Then create mailboxes, aliases, shared mailboxes and rules. Community allows five active user mailboxes.

Configure clients with IMAP over TLS on 993 and authenticated SMTP submission on 587 (STARTTLS) or 465 (implicit TLS). Use the full mailbox email as username. CalDAV is `https://mail.example.com/dav/`; use the account email and password/device credential. Apple clients can use the profile from Webmail Settings → Devices.

## Health, backups and logs

`GET https://mail.example.com/health` returns JSON with overall status and database, licence, worker, SMTP and IMAP status. HTTP 200 means healthy or degraded; 503 indicates an unhealthy database/licence condition. Inspect response fields for listener/worker degradation. Worker heartbeat is `<storage>/.health/worker.json`; LocalSystem can write below the default ProgramData storage directory. Logs are in Event Viewer → Windows Logs → Application and Service Control Manager events.

Use Admin → Backup and PostgreSQL-supported dump/restore tools. Preserve `C:\ProgramData\Miautrix\mail\storage\data-protection-keyring` with database backups because it protects licence/device data. Test restores. When renewing the TLS certificate, replace both PEM files at their configured paths and restart both Miautrix Mail services.

## Upgrade and uninstall

Back up PostgreSQL and data first. Extract the complete new release and run its installer with the same database, certificate, admin email and hostname parameters. The installer stages binaries and retains the previous install at `<install-dir>.previous`; on failure it restores binaries and service settings. After the new release passes health checks, remove that old directory manually to reclaim disk space. Migrations are forward-only, so a failure after migration may leave the database advanced. Keep backups until health checks pass.

From elevated PowerShell 7, use `.\uninstall.ps1 -WhatIf` to preview, then run without `-WhatIf` to remove services, Miautrix firewall rules and binaries. Data and database remain. `-RemoveData` removes local storage/backups after typed confirmation; database deletion is a separate PostgreSQL action.

## Troubleshooting

- Service startup: verify PostgreSQL, certificate/key paths and permissions, and that ports are unused.
- SMTP/IMAP: verify local ClamAV readiness and Worker logs; allow 25/465/587/993 through host and upstream firewalls.
- HTTPS: verify certificate SAN/chain, DNS, port 443 and private-key access.
- Static content: the archive includes admin and webmail, served directly by Kestrel at `/admin/` and `/`. Hashed assets are cacheable; HTML and PWA version metadata are revalidated.
- CalDAV: Kestrel serves `/.well-known/caldav` and `/dav/` directly over HTTPS; nginx is not required.

Never include passwords, private keys, connection strings, message bodies or session cookies in support requests. Support/licensing contact: **[owner: add contact or URL]**.
