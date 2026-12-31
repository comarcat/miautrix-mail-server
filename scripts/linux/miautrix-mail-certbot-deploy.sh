#!/usr/bin/env bash
set -euo pipefail

[[ -n "${RENEWED_LINEAGE:-}" ]] || { echo 'Certbot did not supply RENEWED_LINEAGE.' >&2; exit 1; }
case " ${RENEWED_DOMAINS:-} " in
  *" __MAIL_HOSTNAME__ "*) ;;
  *) exit 0 ;;
esac
[[ -r "$RENEWED_LINEAGE/fullchain.pem" && -r "$RENEWED_LINEAGE/privkey.pem" ]] || { echo 'Renewed certificate files are missing.' >&2; exit 1; }
install -o root -g root -m 0644 "$RENEWED_LINEAGE/fullchain.pem" /etc/miautrix-mail/tls/fullchain.pem
install -o root -g miautrix-mail -m 0640 "$RENEWED_LINEAGE/privkey.pem" /etc/miautrix-mail/tls/privkey.pem
systemctl restart miautrix-mail miautrix-mail-worker nginx
