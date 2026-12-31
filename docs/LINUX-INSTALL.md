# Linux Community installation

This package supports Debian 13 (trixie) and Ubuntu 24.04 LTS on x86-64 with systemd and apt. It installs the Web app, protocol Worker, nginx, ClamAV, and the matching ICU runtime library. PostgreSQL 18 is installed separately. The Community edition needs no licence and is not suspended for missing a licence; it supports up to five active user mailboxes.

## Prepare PostgreSQL 18

Install PostgreSQL 18 from the official PGDG apt repository. Run these commands as root or with `sudo`.

### Debian 13

```sh
apt-get update
apt-get install -y postgresql-common ca-certificates curl
/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh
apt-get update
apt-get install -y postgresql-18
systemctl enable --now postgresql
```

### Ubuntu 24.04 LTS

```sh
apt-get update
apt-get install -y postgresql-common ca-certificates curl
/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh
apt-get update
apt-get install -y postgresql-18
systemctl enable --now postgresql
```

Create a dedicated login and database. Choose a strong password and keep it ready for the installer prompt:

```sh
sudo -u postgres psql
```

At the `psql` prompt, replace the example password and run:

```sql
CREATE ROLE miautrix_mail LOGIN PASSWORD 'replace-with-a-long-random-password';
CREATE DATABASE miautrix_mail OWNER miautrix_mail ENCODING 'UTF8';
\q
```

The installer defaults to local PostgreSQL at `127.0.0.1:5432`, database and role `miautrix_mail`. For a remote database, ensure PostgreSQL TLS and host-based access controls are configured before continuing.

## DNS, TLS and network

Point the mail hostname's A/AAAA records at this server. Set MX records for each hosted mail domain to that hostname. Publish SPF, DKIM and DMARC records when setting up each domain. The host needs reachable TCP ports 25, 465, 587, 993, 80 and 443. Many residential and cloud providers block outbound or inbound port 25; confirm provider policy before installation.

Use a valid certificate that covers the HTTPS/mail hostname. For first issuance before the site is installed, install Certbot and run `certbot certonly --standalone -d mail.example.com` while ports 80/443 are available. Pass the resulting certificate paths to the installer. The default paths are `/etc/letsencrypt/live/<hostname>/fullchain.pem` and `privkey.pem`. The installer validates and copies the pair to `/etc/miautrix-mail/tls/` with private-key access limited to the service group. The nginx HTTP site serves `/.well-known/acme-challenge/` from `/var/www/certbot`. After nginx is installed, switch the existing certificate to webroot so renewal uses the nginx challenge location: `certbot reconfigure --cert-name mail.example.com --webroot -w /var/www/certbot` (or issue the certificate directly with `certbot certonly --webroot -w /var/www/certbot -d mail.example.com`). Add `--certbot-hook` to the installer to install a deploy hook that copies renewed files to the private service paths and restarts nginx and both Miautrix services.

## Verify and install

Download the release archive and its `.sha256` file from the same trusted release location. Verify before extraction:

```sh
sha256sum -c miautrix-mail-community-2.7.2-linux-x64.tar.gz.sha256
tar -xzf miautrix-mail-community-2.7.2-linux-x64.tar.gz
cd miautrix-mail-community-2.7.2-linux-x64
```

Preview actions without changing the machine:

```sh
sudo ./install.sh --hostname mail.example.com --admin-email admin@example.com --dry-run
```

Install (the database password is prompted silently, never passed as an argument):

```sh
sudo ./install.sh --hostname mail.example.com --admin-email admin@example.com \
  --db-host 127.0.0.1 --db-name miautrix_mail --db-user miautrix_mail \
  --tls-cert /etc/letsencrypt/live/mail.example.com/fullchain.pem \
  --tls-key /etc/letsencrypt/live/mail.example.com/privkey.pem
```

Add `--certbot-hook` to install the optional deploy hook after Certbot renewals.

Optional flags: `--db-port`, `--install-dir` (default `/opt/miautrix-mail`), `--data-dir` (default `/var/lib/miautrix-mail`), and `--force-unsupported`. The override skips the distro check and is not a support guarantee. Keep install and data directories separate.

The installer configures nginx for HTTPS termination, `/dav/` and `/.well-known/caldav`, webmail and admin static files, immutable hashed assets, uncached HTML and PWA `version.json`, then proxies API requests to Kestrel at `127.0.0.1:5000`. ClamAV listens only on local TCP `127.0.0.1:3310`. The Worker gets `CAP_NET_BIND_SERVICE` through systemd `AmbientCapabilities` to bind SMTP/IMAPS ports as an unprivileged user.

At first install the CLI asks twice for the initial administrator password. No default password is created. The installer seeds the domain from the domain portion of `--admin-email`; it does not seed a user or mailbox. The seeded domain starts unverified. Before inbound mail can be accepted for it, open Admin → Domains, complete DNS setup and verify the domain. The installer enables services and retries `/health`, listener ports and the TLS IMAPS greeting for up to 120 seconds. Open the site over HTTPS and sign in with the administrator email and password you just set.

## Domains, users and mail clients

In Admin, open the seeded domain, complete its DNS identity records (MX, SPF, DKIM and DMARC), then verify it. Add users/mailboxes; the Community edition allows five active user mailboxes. Shared mailboxes and aliases do not count toward that limit. Add any additional domains before creating their mailboxes.

Use the full mailbox address and password in mail clients. IMAP uses TLS on port 993. Authenticated SMTP submission uses STARTTLS on 587 or implicit TLS on 465. CalDAV is available at `https://<mail-host>/dav/`; iPhone and macOS users can install the profile from Webmail → Settings → Devices. Thunderbird can add a network calendar at `https://<mail-host>/dav/calendars/<user-id>/default/`; Android DAVx⁵ can use `https://<mail-host>/dav/`. Publish `_caldavs._tcp.<domain>` SRV data pointing to the HTTPS hostname and port 443, plus TXT `path=/dav/`.

## Health and monitoring

`GET https://<mail-host>/health` is anonymous and uncached. HTTP 200 with `status: ok` means database/license checks pass and the Worker heartbeat and SMTP/IMAP listeners are healthy. HTTP 200 with `status: degraded` means the database/license checks pass but a Worker heartbeat or listener is missing/stale. HTTP 503 with `status: unhealthy` means the database is unavailable or licence state cannot be checked/is suspended. The response includes `checks` and `checked_at` but no exception details or secrets.

## Upgrade and rollback

Back up the database and `/var/lib/miautrix-mail` first. Extract the new release and run its `install.sh` with the same hostname, database and TLS options. The installer stops both services before switching files or applying migrations, saves the former release under `/opt/miautrix-mail/previous`, and keeps only current and previous releases. A successful-install marker distinguishes a completed install from a failed first run. On failure it restores the previous binaries, environment files, systemd units and nginx site, then reloads services. Migrations are forward-only; a failed upgrade does not roll the database back. If migrations already ran, restore a coordinated database backup only after stopping services and confirming the restore target.

## Backup and restore

Back up PostgreSQL with a custom-format dump, plus the persistent data directory (mail blobs, data protection keys, and licensing state):

```sh
sudo -u postgres pg_dump -Fc miautrix_mail > miautrix_mail.dump
tar -czf miautrix-mail-data.tar.gz -C /var/lib miautrix-mail
```

Protect both backups as sensitive mail data. Restore data with services stopped, then restore the database to the intended database using `pg_restore --clean --if-exists --no-owner --role=miautrix_mail -d miautrix_mail miautrix_mail.dump`; verify ownership and permissions before starting services.

## Uninstall and logs

```sh
sudo ./uninstall.sh
```

This removes the services, nginx site, package binaries and `/etc/miautrix-mail` configuration. It keeps `/var/lib/miautrix-mail` and never drops the database. To remove application data too, pass `--remove-data` and type `REMOVE DATA` at the confirmation prompt. Remove the PostgreSQL database manually only if that is your deliberate database administration decision.

```sh
journalctl -u miautrix-mail -f
journalctl -u miautrix-mail-worker -f
journalctl -u nginx -f
journalctl -u clamav-daemon -f
```

## Troubleshooting

- `database connection failed`: check PostgreSQL 18 is active, role/database names and password, and host access rules.
- Service fails immediately: inspect `journalctl -u miautrix-mail -n 100` or Worker logs; check `/etc/miautrix-mail/*.env` is mode `0640` and owned by `root:miautrix-mail`.
- Worker cannot bind a mail port: check `systemctl cat miautrix-mail-worker` includes `AmbientCapabilities=CAP_NET_BIND_SERVICE`, then inspect port conflicts with `ss -lntp`.
- ClamAV unavailable: check `systemctl status clamav-daemon clamav-freshclam` and `ss -lntp | grep 3310`. The Worker is configured to fail safe when scanning is required.
- HTTPS/CalDAV issue: check `nginx -t`, certificate validity and `journalctl -u nginx`; ensure DAV requests are not cached by a separate proxy.
- Port 25 unavailable externally: check the host firewall and provider restrictions; configure PTR/reverse DNS with the provider.
- Frontend appears stale after upgrade: confirm `/version.json` is not cached and the nginx site routes `/admin/` and webmail to the current release.

## Applying a paid licence

Community runs without a licence and is not suspended for lacking one. A paid signed licence can be applied later in Admin → Licensing; the signed licence's mailbox quota and subscription state then apply.
