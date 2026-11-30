# Nginx cache headers for the single page apps

Browsers must never cache `index.html`; otherwise they keep loading the previous admin or webmail
after a deploy. Vite's hashed assets (`assets/index-BXa4AHSj.js`) can be cached forever.

## Automatic (recommended)

From the deploy machine:

```powershell
scripts/deploy-release.ps1 -ConfigureNginx -DryRun   # show the change, nothing is written
scripts/deploy-release.ps1 -ConfigureNginx           # apply it
```

On the server, `lxc-release.sh nginx-cache`:

1. Finds the site (`/etc/nginx/sites-enabled/miautrix-mail.conf`, or the only site serving
   `/opt/miautrix-mail/webmail`; pass `--site FILE` to choose).
2. Backs it up to `/opt/miautrix-mail/backups/nginx-site-<timestamp>.conf`.
3. Writes `/etc/nginx/conf.d/miautrix-cache-control.conf`, a map shown below.
4. Adds `add_header Cache-Control $miautrix_cache_control always;` to each `server` block and to
   each `location` that has its own `add_header`. Locations with their own `add_header` do not
   inherit server-level ones.
5. Runs `nginx -t`. If that fails, it restores both files and does not reload. Otherwise it reloads
   nginx and checks `/` and `/admin/` on 127.0.0.1.

It is idempotent: a second run reports "already configured" and changes nothing.

## The map

```nginx
map $uri $miautrix_cache_control {
    default "";
    "~*^/(admin/)?assets/.+-[A-Za-z0-9_-]{8}\.(js|css|woff2?|png|svg|webp|jpg|ico)$" "public, max-age=31536000, immutable";
    "~*\.html$" "no-cache, no-store, must-revalidate";
    "~^/(admin/?)?$" "no-cache, no-store, must-revalidate";
}
```

`$uri` is read after `try_files`, so the SPA fallback counts as `index.html`. An empty value sends
no header, so `/api/` responses keep the backend's own headers.

## Check

```bash
curl -I https://<host>/          # Cache-Control: no-cache, no-store, must-revalidate
curl -I https://<host>/admin/    # Cache-Control: no-cache, no-store, must-revalidate
```

A hashed file under `/assets/` or `/admin/assets/` returns
`Cache-Control: public, max-age=31536000, immutable`.

**Undo:** copy the backup over the site file, delete `/etc/nginx/conf.d/miautrix-cache-control.conf`,
then run `nginx -t` and `systemctl reload nginx`.
