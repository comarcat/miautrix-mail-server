#!/usr/bin/env bash
set -euo pipefail
REMOVE_DATA=0
INSTALL_DIR=/opt/miautrix-mail
DATA_DIR=/var/lib/miautrix-mail
while (($#)); do case "$1" in
  --remove-data) REMOVE_DATA=1; shift;;
  --install-dir) INSTALL_DIR=${2:?}; shift 2;;
  --data-dir) DATA_DIR=${2:?}; shift 2;;
  -h|--help) echo 'Usage: sudo ./uninstall.sh [--install-dir PATH] [--data-dir PATH] [--remove-data]'; exit 0;;
  *) echo "unknown option: $1" >&2; exit 2;;
esac; done
[[ $EUID -eq 0 ]] || { echo 'run as root.' >&2; exit 1; }
[[ "$INSTALL_DIR" == /* && "$DATA_DIR" == /* && "$INSTALL_DIR" != / && "$DATA_DIR" != / ]] || { echo 'install/data dirs must be absolute non-root paths.' >&2; exit 1; }
[[ "$INSTALL_DIR/" != "$DATA_DIR/"* && "$DATA_DIR/" != "$INSTALL_DIR/"* ]] || { echo 'install and data dirs must not overlap.' >&2; exit 1; }
if ((REMOVE_DATA)); then
  printf 'This permanently removes %s only. Type REMOVE DATA to confirm: ' "$DATA_DIR"
  IFS= read -r confirmation
  [[ "$confirmation" == 'REMOVE DATA' ]] || { echo 'confirmation did not match; stopped.'; exit 1; }
fi
systemctl disable --now miautrix-mail-worker miautrix-mail 2>/dev/null || true
rm -f /etc/systemd/system/miautrix-mail-worker.service /etc/systemd/system/miautrix-mail.service
systemctl daemon-reload
rm -f /etc/nginx/sites-enabled/miautrix-mail /etc/nginx/sites-available/miautrix-mail
rm -f /etc/letsencrypt/renewal-hooks/deploy/miautrix-mail
if command -v nginx >/dev/null 2>&1; then nginx -t && systemctl reload nginx; fi
rm -rf -- "$INSTALL_DIR"
rm -rf /etc/miautrix-mail
if ((REMOVE_DATA)); then rm -rf -- "$DATA_DIR"; else echo "Kept $DATA_DIR and the PostgreSQL database."; fi
echo 'Miautrix Mail services and binaries removed; PostgreSQL database was not changed.'
