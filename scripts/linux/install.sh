#!/usr/bin/env bash
set -euo pipefail

ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
INSTALL_DIR=/opt/miautrix-mail
DATA_DIR=/var/lib/miautrix-mail
HOSTNAME_VALUE=
ADMIN_EMAIL=
TLS_CERT=
TLS_KEY=
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=miautrix_mail
DB_USER=miautrix_mail
FORCE_UNSUPPORTED=0
DRY_RUN=0

usage() {
  cat <<'EOF'
Usage: sudo ./install.sh --hostname mail.example.com --admin-email admin@example.com
       [--db-host HOST] [--db-port PORT] [--db-name NAME] [--db-user USER]
       [--tls-cert PATH --tls-key PATH] [--install-dir PATH] [--data-dir PATH]
       [--force-unsupported] [--dry-run]

The PostgreSQL password is read silently from the terminal and is never accepted in argv.
EOF
}
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
log() { printf '==> %s\n' "$*"; }
run() { if ((DRY_RUN)); then printf 'DRY-RUN:'; printf ' %q' "$@"; printf '\n'; else "$@"; fi; }
while (($#)); do
  case "$1" in
    --hostname) HOSTNAME_VALUE=${2:?}; shift 2;;
    --admin-email) ADMIN_EMAIL=${2:?}; shift 2;;
    --db-host) DB_HOST=${2:?}; shift 2;;
    --db-port) DB_PORT=${2:?}; shift 2;;
    --db-name) DB_NAME=${2:?}; shift 2;;
    --db-user) DB_USER=${2:?}; shift 2;;
    --tls-cert) TLS_CERT=${2:?}; shift 2;;
    --tls-key) TLS_KEY=${2:?}; shift 2;;
    --install-dir) INSTALL_DIR=${2:?}; shift 2;;
    --data-dir) DATA_DIR=${2:?}; shift 2;;
    --force-unsupported) FORCE_UNSUPPORTED=1; shift;;
    --dry-run) DRY_RUN=1; shift;;
    -h|--help) usage; exit 0;;
    *) die "unknown option: $1";;
  esac
done
[[ $EUID -eq 0 || $DRY_RUN -eq 1 ]] || die 'run as root (sudo).'
[[ $HOSTNAME_VALUE =~ ^[A-Za-z0-9.-]+$ ]] || die '--hostname must be a DNS hostname.'
[[ $ADMIN_EMAIL =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] || die '--admin-email must be a valid email address.'
[[ $DB_PORT =~ ^[0-9]+$ ]] || die '--db-port must be numeric.'
[[ $INSTALL_DIR == /* && $DATA_DIR == /* && $INSTALL_DIR != / && $DATA_DIR != / ]] || die 'install/data dirs must be absolute non-root paths.'
[[ "$INSTALL_DIR/" != "$DATA_DIR/"* && "$DATA_DIR/" != "$INSTALL_DIR/"* ]] || die 'install and data dirs must not overlap.'
if (( ! DRY_RUN )); then
  [[ -f "$ROOT/RELEASE.json" && -x "$ROOT/efbundle" ]] || die 'run from an extracted package directory.'
fi
if [[ -n "$TLS_CERT" || -n "$TLS_KEY" ]]; then
  [[ -n "$TLS_CERT" && -n "$TLS_KEY" ]] || die 'provide both --tls-cert and --tls-key.'
else
  TLS_CERT=/etc/letsencrypt/live/$HOSTNAME_VALUE/fullchain.pem
  TLS_KEY=/etc/letsencrypt/live/$HOSTNAME_VALUE/privkey.pem
fi

if [[ -r /etc/os-release ]]; then
  . /etc/os-release
  supported=0
  [[ "${ID:-}" == debian && "${VERSION_ID:-}" == 13 ]] && supported=1
  [[ "${ID:-}" == ubuntu && "${VERSION_ID:-}" == 24.04 ]] && supported=1
  (( supported || FORCE_UNSUPPORTED )) || die "supported systems are Debian 13 and Ubuntu 24.04 (found ${PRETTY_NAME:-unknown}); use --force-unsupported to override."
else
  (( FORCE_UNSUPPORTED || DRY_RUN )) || die '/etc/os-release is missing; cannot verify the operating system.'
fi

cat <<EOF
Planned installation:
  hostname: $HOSTNAME_VALUE
  admin: $ADMIN_EMAIL
  install: $INSTALL_DIR
  data: $DATA_DIR
  database: $DB_USER@$DB_HOST:$DB_PORT/$DB_NAME
  TLS cert: $TLS_CERT
  TLS key: $TLS_KEY
  packages: nginx, clamav-daemon, clamav-freshclam
  services: miautrix-mail, miautrix-mail-worker
  ports: 25, 465, 587, 993, 80, 443
EOF
if ((DRY_RUN)); then log 'dry-run complete; no changes made and no password requested.'; exit 0; fi

[[ -r "$TLS_CERT" && -r "$TLS_KEY" ]] || die 'TLS certificate/key do not exist or cannot be read; obtain them with certbot or provide paths.'
openssl x509 -in "$TLS_CERT" -noout -checkend 0 >/dev/null 2>&1 || die 'TLS certificate is invalid or expired.'
cert_pub=$(openssl x509 -in "$TLS_CERT" -pubkey -noout | openssl sha256)
key_pub=$(openssl pkey -in "$TLS_KEY" -pubout 2>/dev/null | openssl sha256)
[[ -n "$cert_pub" && "$cert_pub" == "$key_pub" ]] || die 'TLS certificate and private key do not match.'
command -v systemctl >/dev/null || die 'systemd is required.'
command -v nginx >/dev/null 2>&1 || true
read -rsp "PostgreSQL password for $DB_USER: " DB_PASSWORD; printf '\n'
[[ -n "$DB_PASSWORD" ]] || die 'database password cannot be empty.'

OLD_CURRENT=$(readlink -f "$INSTALL_DIR/current" 2>/dev/null || true)
OLD_RELEASE=$(basename "$OLD_CURRENT" 2>/dev/null || true)
RELEASE_VERSION=$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$ROOT/RELEASE.json" | head -n1)
[[ -n "$RELEASE_VERSION" ]] || RELEASE_VERSION=$(basename "$ROOT" | sed 's/^miautrix-mail-community-//;s/-linux-x64$//')
RELEASE_ID="${RELEASE_VERSION}-$(date -u +%Y%m%dT%H%M%SZ)"
RELEASES="$INSTALL_DIR/releases"
NEW_RELEASE="$RELEASES/$RELEASE_ID"
MUTATED=0
MIGRATED=0
rollback() {
  status=$?
  if (( status != 0 && MUTATED )); then
    log 'installation failed; restoring prior release and restarting services.' >&2
    systemctl stop miautrix-mail-worker miautrix-mail 2>/dev/null || true
    if [[ -n "$OLD_CURRENT" && -d "$OLD_CURRENT" ]]; then ln -sfn "$OLD_CURRENT" "$INSTALL_DIR/current"; fi
    systemctl daemon-reload 2>/dev/null || true
    systemctl start miautrix-mail miautrix-mail-worker 2>/dev/null || true
    echo 'Database migrations are forward-only; the database was not rolled back.' >&2
  fi
  exit "$status"
}
trap rollback EXIT

MUTATED=1
log 'installing apt packages'
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y nginx clamav-daemon clamav-freshclam curl openssl

log 'configuring ClamAV local TCP endpoint 127.0.0.1:3310'
CLAMD_CONF=/etc/clamav/clamd.conf
set_clamd() {
  local key=$1 value=$2
  if grep -qE "^#?[[:space:]]*$key([[:space:]]|$)" "$CLAMD_CONF"; then
    sed -i -E "s|^#?[[:space:]]*$key([[:space:]].*)?$|$key $value|" "$CLAMD_CONF"
  else printf '%s %s\n' "$key" "$value" >> "$CLAMD_CONF"; fi
}
set_clamd TCPAddr 127.0.0.1
set_clamd TCPSocket 3310
set_clamd LocalSocket /run/clamav/clamd.ctl
systemctl enable --now clamav-freshclam
systemctl enable clamav-daemon
systemctl restart clamav-daemon
for _ in {1..30}; do if timeout 1 bash -c '</dev/tcp/127.0.0.1/3310' 2>/dev/null; then break; fi; sleep 1; done
timeout 2 bash -c '</dev/tcp/127.0.0.1/3310' 2>/dev/null || die 'clamd did not listen on 127.0.0.1:3310.'

getent group miautrix-mail >/dev/null || groupadd --system miautrix-mail
id miautrix-mail >/dev/null 2>&1 || useradd --system --gid miautrix-mail --home-dir "$DATA_DIR" --shell /usr/sbin/nologin miautrix-mail
install -d -o root -g root -m 0755 "$RELEASES" "$INSTALL_DIR/backups" /etc/miautrix-mail /etc/nginx/sites-available /etc/nginx/sites-enabled
install -d -o root -g miautrix-mail -m 0750 /etc/miautrix-mail/tls
install -m 0644 -o root -g root "$TLS_CERT" /etc/miautrix-mail/tls/fullchain.pem
install -m 0640 -o root -g miautrix-mail "$TLS_KEY" /etc/miautrix-mail/tls/privkey.pem
TLS_CERT=/etc/miautrix-mail/tls/fullchain.pem
TLS_KEY=/etc/miautrix-mail/tls/privkey.pem
install -d -o miautrix-mail -g miautrix-mail -m 0750 "$DATA_DIR" "$DATA_DIR/storage" "$DATA_DIR/backups" "$DATA_DIR/licensing"
mkdir -p "$NEW_RELEASE"
cp -a "$ROOT/web" "$ROOT/worker" "$ROOT/cli" "$ROOT/seeder" "$ROOT/admin" "$ROOT/webmail" "$ROOT/efbundle" "$ROOT/RELEASE.json" "$NEW_RELEASE/"
chmod 0755 "$NEW_RELEASE/efbundle" "$NEW_RELEASE/web/Miautrix.Mail.Web" "$NEW_RELEASE/worker/Miautrix.Mail.Worker" "$NEW_RELEASE/cli/Miautrix.Mail.Cli" "$NEW_RELEASE/seeder/Miautrix.Mail.Seeder"
find "$NEW_RELEASE" -type f -name '*.pdb' -delete

# Preserve a previous release for rollback and switch current atomically.
if [[ -n "$OLD_CURRENT" && -d "$OLD_CURRENT" ]]; then cp -a "$OLD_CURRENT" "$INSTALL_DIR/previous"; fi
ln -sfn "$NEW_RELEASE" "$INSTALL_DIR/current.next"
mv -Tf "$INSTALL_DIR/current.next" "$INSTALL_DIR/current"

escape_env() { local v=$1; v=${v//\\/\\\\}; v=${v//\"/\\\"}; printf '"%s"' "$v"; }
DB_PASSWORD_ESCAPED=${DB_PASSWORD//\'/\'\'}
DB_CONN="Host=$DB_HOST;Port=$DB_PORT;Database=$DB_NAME;Username=$DB_USER;Password='$DB_PASSWORD_ESCAPED'"
write_env() {
  local file=$1; shift
  { for pair in "$@"; do printf '%s=%s\n' "${pair%%=*}" "$(escape_env "${pair#*=}")"; done; } > "$file"
  chown root:miautrix-mail "$file"; chmod 0640 "$file"
}
COMMON=("DOTNET_ENVIRONMENT=Production" "ASPNETCORE_URLS=http://127.0.0.1:5000" "MIAUTRIX_DB_CONNECTION=$DB_CONN" "MIAUTRIX_STORAGE_DIR=$DATA_DIR/storage" "MIAUTRIX_BACKUP_DIR=$DATA_DIR/backups" "MIAUTRIX_LICENSE_DIR=$DATA_DIR/licensing" "MIAUTRIX_LICENSE_COMMUNITY_MAX_USERS=5" "MIAUTRIX_PUBLIC_BASE_URL=https://$HOSTNAME_VALUE" "MIAUTRIX_HOSTNAME=$HOSTNAME_VALUE" "MIAUTRIX_TLS_CERT_PATH=$TLS_CERT" "MIAUTRIX_TLS_KEY_PATH=$TLS_KEY" "MIAUTRIX_CLAMAV_SOCKET=tcp://127.0.0.1:3310" "MIAUTRIX_CLAMAV_REQUIRED=true" "MIAUTRIX_CLAMAV_SCAN_TIMEOUT_SECONDS=15")
write_env /etc/miautrix-mail/web.env "${COMMON[@]}" "MIAUTRIX_ADMIN_DIR=$INSTALL_DIR/current/admin" "MIAUTRIX_WEBMAIL_DIR=$INSTALL_DIR/current/webmail"
write_env /etc/miautrix-mail/worker.env "${COMMON[@]}"

sed -e "s|__INSTALL_DIR__|$INSTALL_DIR|g" -e "s|__DATA_DIR__|$DATA_DIR|g" "$ROOT/miautrix-mail.service" > /etc/systemd/system/miautrix-mail.service
sed -e "s|__INSTALL_DIR__|$INSTALL_DIR|g" -e "s|__DATA_DIR__|$DATA_DIR|g" "$ROOT/miautrix-mail-worker.service" > /etc/systemd/system/miautrix-mail-worker.service
sed -e "s|__MAIL_HOSTNAME__|$HOSTNAME_VALUE|g" -e "s|__TLS_CERT__|$TLS_CERT|g" -e "s|__TLS_KEY__|$TLS_KEY|g" -e "s|__INSTALL_DIR__|$INSTALL_DIR|g" "$ROOT/miautrix-mail.conf" > /etc/nginx/sites-available/miautrix-mail
ln -sfn /etc/nginx/sites-available/miautrix-mail /etc/nginx/sites-enabled/miautrix-mail
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl daemon-reload

export MIAUTRIX_DB_CONNECTION="$DB_CONN"
export MIAUTRIX_STORAGE_DIR="$DATA_DIR/storage"
log 'applying migrations and seeding baseline data'
(cd "$INSTALL_DIR/current" && ./efbundle)
(cd "$INSTALL_DIR/current/seeder" && ./Miautrix.Mail.Seeder)
if [[ -z "$OLD_CURRENT" ]]; then
  log 'bootstrapping administrator; the CLI prompts for a password interactively'
  (cd "$INSTALL_DIR/current/cli" && ./Miautrix.Mail.Cli users bootstrap-admin --email "$ADMIN_EMAIL" --reset)
fi
unset MIAUTRIX_DB_CONNECTION MIAUTRIX_STORAGE_DIR
unset DB_PASSWORD DB_CONN

if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q '^Status: active'; then
  for port in 25 465 587 993 80 443; do ufw allow "$port/tcp"; done
fi
systemctl enable miautrix-mail miautrix-mail-worker nginx
systemctl restart nginx
systemctl restart miautrix-mail miautrix-mail-worker
for _ in {1..40}; do systemctl is-active --quiet miautrix-mail && systemctl is-active --quiet miautrix-mail-worker && break; sleep 1; done
systemctl is-active --quiet miautrix-mail || die 'Web service did not become active.'
systemctl is-active --quiet miautrix-mail-worker || die 'Worker did not become active.'
curl --fail --silent --show-error --max-time 15 http://127.0.0.1:5000/health >/dev/null || die 'health endpoint check failed.'
for port in 25 465 587 993; do timeout 3 bash -c "</dev/tcp/127.0.0.1/$port" || die "mail port $port is not listening."; done
greeting=$(timeout 5 openssl s_client -quiet -connect 127.0.0.1:993 -servername "$HOSTNAME_VALUE" </dev/null 2>/dev/null | head -n1 || true)
[[ "$greeting" == '* OK'* ]] || die 'IMAPS greeting check failed.'
rm -rf "$INSTALL_DIR/previous"
if [[ -n "$OLD_CURRENT" && -d "$OLD_CURRENT" ]]; then cp -a "$OLD_CURRENT" "$INSTALL_DIR/previous"; fi
trap - EXIT
log "installation/upgrade completed; current release $RELEASE_ID; previous release retained at $INSTALL_DIR/previous"
