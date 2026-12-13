# CalDAV setup

CalDAV synchronizes a Miautrix user's existing calendar over HTTPS. Use the account's email address
as the username and its webmail password (or a trusted-device credential where enabled). The server
URL is `https://<mail-host>/dav/`; clients may also discover it using the DNS records below.

## Clients

- **iPhone/iPad and macOS:** download the signed-in user's `.mobileconfig` profile from Webmail
  Settings → Devices, then install it in Settings (iOS/iPadOS) or System Settings (macOS). The
  profile configures CalDAV at `/dav/`, port 443, with the account email; it contains no password.
- **Thunderbird:** use Settings → Calendar → New Calendar → On the Network, select CalDAV, and enter
  `https://<mail-host>/dav/calendars/<user-id>/default/` when prompted for the calendar URL. Enter
  the full account email as username. Thunderbird's mail autoconfiguration XML describes mail
  servers and does not define a CalDAV account element, so calendar setup remains manual; the server
  does publish its CalDAV URL separately through DNS discovery.
- **Android with DAVx⁵:** add a CalDAV account by URL, enter `https://<mail-host>/dav/`, then sign in
  with the email and password/device credential. DAVx⁵ discovers the principal and calendar home.
- **Microsoft Outlook:** install the free, open-source [Outlook CalDav Synchronizer](https://caldavsynchronizer.org/).
  Create a CalDAV profile with the calendar URL above and the account email/password. Follow the
  project's current installation and profile instructions at its official site.

## DNS discovery

Publish these records for each hosted domain, replacing `mail.example.com` with the HTTPS mail host:

```dns
_caldavs._tcp.example.com. 3600 IN SRV 0 1 443 mail.example.com.
_caldavs._tcp.example.com. 3600 IN TXT "path=/dav/"
```

The SRV target must resolve publicly and present a valid TLS certificate for the target hostname.

## nginx and Cloudflare Tunnel

Production traffic follows Cloudflare Tunnel → nginx → Kestrel. DAV requires Kestrel to see the
original HTTPS scheme: forwarding nginx's local `$scheme` alone can report HTTP after the tunnel
terminates TLS. Define the map in nginx's `http` context and use it in both locations:

```nginx
map $http_x_forwarded_proto $miautrix_forwarded_proto {
    default $http_x_forwarded_proto;
    ''      $scheme;
}
# Real client IP behind the tunnel (otherwise every client shares the connector's IP and the
# per-IP authentication limiter would throttle everyone together).
map $http_cf_connecting_ip $miautrix_client_ip {
    default $http_cf_connecting_ip;
    ''      $remote_addr;
}

location = /.well-known/caldav {
    proxy_pass http://127.0.0.1:5000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $miautrix_client_ip;
    proxy_set_header X-Forwarded-Proto $miautrix_forwarded_proto;
    proxy_set_header Authorization $http_authorization;
    proxy_buffering off;
    proxy_cache off;
}

location /dav/ {
    client_max_body_size 10m;
    proxy_pass http://127.0.0.1:5000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $miautrix_client_ip;
    proxy_set_header X-Forwarded-Proto $miautrix_forwarded_proto;
    proxy_set_header Authorization $http_authorization;
    proxy_buffering off;
    proxy_cache off;
}
```

Keep the WebDAV method intact; nginx's normal proxying forwards PROPFIND, REPORT, PUT, DELETE, and
other methods. Do not configure a cache for `/.well-known/caldav` or any `/dav/` request. The
`Authorization` header is required for DAV Basic authentication. Production (2026-12-13): the maps live in `/etc/nginx/conf.d/miautrix-dav.conf` and the two
locations sit in `sites-enabled/miautrix-mail.conf` before `/api/`; Kestrel listens on 127.0.0.1:5000.

## Current limits

- CalDAV does not provide scheduling in this release. A CalDAV `PUT` updates the calendar resource
  but does not send invitations; use the web calendar's invitation flow or send iMIP separately.
- VTODO tasks are not supported.
- CardDAV contacts are not supported.
