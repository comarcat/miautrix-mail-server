# Miautrix Mail Server

Miautrix Mail is a self-hosted, multi-tenant email and collaboration server with an administrator portal, responsive webmail and installable PWA. This repository documents release 2.7.2. See the [Windows installation](docs/WINDOWS-INSTALL.md) and [Linux installation](docs/LINUX-INSTALL.md) guides for the supported packages.

## Features

- SMTP inbound delivery, authenticated SMTP submission, implicit TLS submission, outbound delivery, queue processing and delivery retry.
- IMAP4rev1 mailbox access with TLS, folders, flags, search, MIME messages and attachments. Some IMAP4rev2 extensions are implemented, but rev2 is not advertised as a supported protocol version.
- Webmail for mail, contacts, calendar, settings and security; installable PWA with offline shell, update detection, theme/language preferences and responsive mobile layouts.
- Webmail interface available in English and Spanish.
- Admin portal for tenants, domains, users/mailboxes, shared mailboxes, aliases, mail flow rules, queue, quarantine, anti-spam, anti-malware, security, reports, logs, backups, licensing and identity settings.
- Tenant/domain administration, shared mailboxes, aliases, personal folders, MFA/TOTP, recovery and trusted-device credentials, password changes and audit events.
- Sieve filtering and administrator mail flow rules; spam scoring, DNSBL/SPF/DKIM/DMARC signals, quarantine actions, and ClamAV attachment scanning.
- DKIM signing and domain identity management, SPF/DMARC support, DANE/TLSA and MTA-STS policy support, SMTP/IMAP client autodiscovery, and CalDAV calendar synchronization.
- Backup creation and restore workflows, service health reporting, and worker/listener heartbeat checks.

See [webmail capabilities](docs/WEBMAIL-CAPABILITIES.md), [IMAP](docs/IMAP.md), [CalDAV](docs/CALDAV.md), [security](docs/security.md), and [licensing](docs/LICENSING.md) for details and limits.

## Editions

| Edition | Limits and licensing |
|---|---|
| Community | No licence required; limited to five active user mailboxes. Shared mailboxes and aliases do not count. |
| Paid licence | Signed licence sets the applicable MaxUsers limit; availability and terms are supplied by the owner. |

A missing licence runs Community, and Community is never suspended for lacking a licence. A revoked or expired paid subscription after its signed grace period suspends mail services; see licensing docs. Community service does not require a key or licence file.

## Requirements

- Windows: Windows Server 2022/2025 or Windows 11, PowerShell 7, x64, PostgreSQL 18, a ClamAV daemon at local TCP `127.0.0.1:3310`, DNS, TLS and permitted mail/web ports.
- Linux Community: Debian 13 or Ubuntu 24.04 LTS, systemd, apt, PostgreSQL 18, DNS, TLS and permitted mail/web ports; the installer configures nginx and installs ClamAV.

## Installation

Choose the supported [Windows package](docs/WINDOWS-INSTALL.md) or [Linux package](docs/LINUX-INSTALL.md). Verify the archive's published SHA256 before extraction and follow its install guide.

## Support and licensing

Support: **[owner: add support contact or URL]**. Licence enquiries: **[owner: add licensing contact or URL]**. Community users can operate without a licence; a paid key can be applied later in Admin → Licensing.

## Development

Target framework is .NET 10. Build with `dotnet build Miautrix.Mail.sln -warnaserror`; frontend packages use pnpm. See the project docs for test and deployment procedures.
