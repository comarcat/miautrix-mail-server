# Nginx cache headers for the single page apps

The repository does not contain or install the production nginx virtual host. Replace the
existing `/` and `/admin/` SPA fallback locations inside the HTTPS `server` block with the
following blocks, preserving any existing `root` directive. Keep the hashed asset location
ahead of other regex locations.

```nginx
location / {
    try_files $uri $uri/ /index.html;
    add_header Cache-Control "no-cache, no-store, must-revalidate" always;
}

location /admin/ {
    try_files $uri $uri/ /admin/index.html;
    add_header Cache-Control "no-cache, no-store, must-revalidate" always;
}

location = /admin/index.html {
    add_header Cache-Control "no-cache, no-store, must-revalidate" always;
}

location ~* ^/(?:admin/)?assets/.+\.[0-9a-f]{8,}\.(?:js|css|woff2?|png|svg|webp)$ {
    add_header Cache-Control "public, max-age=31536000, immutable" always;
}
```

After editing the virtual host, run `sudo nginx -t` and then `sudo systemctl reload nginx`.
Confirm `curl -I https://<host>/` and `curl -I https://<host>/admin/` return `Cache-Control:
no-cache, no-store, must-revalidate`. Confirm a hashed URL under `/assets/` and `/admin/assets/`
returns `Cache-Control: public, max-age=31536000, immutable`.
