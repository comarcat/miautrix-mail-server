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
CERTBOT_HOOK=0
FORCE_UNSUPPORTED=0
DRY_RUN=0

usage() {
  cat <<'EOF'
Usage: sudo ./install.sh --hostname mail.example.com --admin-email admin@example.com
       [--db-host HOST] [--db-port PORT] [--db-name NAME] [--db-user USER]
       [--tls-cert PATH --tls-key PATH] [--install-dir PATH] [--data-dir PATH] [--certbot-hook]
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
    --certbot-hook) CERTBOT_HOOK=1; shift;;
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
  if [[ "${ID:-}" == debian ]]; then ICU_PACKAGE=libicu76; else ICU_PACKAGE=libicu74; fi
else
  (( FORCE_UNSUPPORTED || DRY_RUN )) || die '/etc/os-release is missing; cannot verify the operating system.'
  ICU_PACKAGE=libicu76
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
  certbot deploy hook: $([[ $CERTBOT_HOOK == 1 ]] && echo enabled || echo disabled)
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

INSTALL_MARKER=/etc/miautrix-mail/installed
FRESH_INSTALL=1
OLD_CURRENT=
OLD_PREVIOUS=
if [[ -f "$INSTALL_MARKER" ]]; then
  FRESH_INSTALL=0
  OLD_CURRENT=$(readlink -f "$INSTALL_DIR/current" 2>/dev/null || true)
  OLD_PREVIOUS=$(readlink -f "$INSTALL_DIR/previous" 2>/dev/null || true)
elif [[ -x "$INSTALL_DIR/current/web/Miautrix.Mail.Web" && -f /etc/miautrix-mail/web.env && -f /etc/systemd/system/miautrix-mail.service ]]; then
  # Adopt a previously completed 2.7.1 install, which predates the marker. A failed
  # install performed by this script leaves none of these files behind after rollback.
  FRESH_INSTALL=0
  OLD_CURRENT=$(readlink -f "$INSTALL_DIR/current" 2>/dev/null || true)
  OLD_PREVIOUS=$(readlink -f "$INSTALL_DIR/previous" 2>/dev/null || true)
  log 'adopting a completed pre-marker Miautrix installation for upgrade and rollback.'
fi
RELEASE_VERSION=$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$ROOT/RELEASE.json" | head -n1)
[[ -n "$RELEASE_VERSION" ]] || RELEASE_VERSION=$(basename "$ROOT" | sed 's/^miautrix-mail-community-//;s/-linux-x64$//')
RELEASE_ID="${RELEASE_VERSION}-$(date -u +%Y%m%dT%H%M%S%NZ)"
RELEASES="$INSTALL_DIR/releases"
NEW_RELEASE="$RELEASES/$RELEASE_ID"
MUTATED=0
CONFIG_BACKUP=$(mktemp -d /run/miautrix-mail-install.XXXXXX)
CLAMD_CONF=/etc/clamav/clamd.conf
CLAMD_CONF_BACKED_UP=0
NGINX_DEFAULT=/etc/nginx/sites-enabled/default
NGINX_DEFAULT_BACKED_UP=0
CONFIG_PATHS=(/etc/systemd/system/clamav-daemon.socket.d/override.conf /etc/miautrix-mail/web.env /etc/miautrix-mail/worker.env /etc/miautrix-mail/tls/fullchain.pem /etc/miautrix-mail/tls/privkey.pem /etc/systemd/system/miautrix-mail.service /etc/systemd/system/miautrix-mail-worker.service /etc/nginx/sites-available/miautrix-mail /etc/nginx/sites-enabled/miautrix-mail /etc/letsencrypt/renewal-hooks/deploy/miautrix-mail)
for i in "${!CONFIG_PATHS[@]}"; do
  relative=${CONFIG_PATHS[$i]#/}
  if [[ -e "${CONFIG_PATHS[$i]}" || -L "${CONFIG_PATHS[$i]}" ]]; then
    mkdir -p "$CONFIG_BACKUP/$(dirname "$relative")"
    cp -a "${CONFIG_PATHS[$i]}" "$CONFIG_BACKUP/$relative"
  else
    touch "$CONFIG_BACKUP/.absent-$i"
  fi
done
restore_config() {
  for i in "${!CONFIG_PATHS[@]}"; do
    path=${CONFIG_PATHS[$i]}; relative=${path#/}
    if [[ -f "$CONFIG_BACKUP/.absent-$i" ]]; then rm -f "$path"; else mkdir -p "$(dirname "$path")"; rm -f "$path"; cp -a "$CONFIG_BACKUP/$relative" "$path"; fi
  done
  # apt owns clamd.conf. Restore its post-install contents only when it existed before our edit;
  # never remove a package-created file during rollback.
  if (( CLAMD_CONF_BACKED_UP )); then cp -a "$CONFIG_BACKUP/clamd.conf" "$CLAMD_CONF"; fi
  # Snapshot nginx's default site after apt, so rollback restores any link created by nginx itself.
  if (( NGINX_DEFAULT_BACKED_UP )) && [[ ! -e "$NGINX_DEFAULT" && ! -L "$NGINX_DEFAULT" ]]; then cp -a "$CONFIG_BACKUP/nginx-default" "$NGINX_DEFAULT"; fi
}
rollback() {
  status=$?
  if (( status != 0 && MUTATED )); then
    log 'installation failed; restoring prior release and restarting services.' >&2
    systemctl stop miautrix-mail-worker miautrix-mail 2>/dev/null || true
    restore_config
    if [[ -n "$OLD_CURRENT" && -d "$OLD_CURRENT" ]]; then ln -sfn "$OLD_CURRENT" "$INSTALL_DIR/current"; else rm -f "$INSTALL_DIR/current" "$INSTALL_DIR/current.next"; fi
    if [[ -n "$OLD_PREVIOUS" && -d "$OLD_PREVIOUS" ]]; then ln -sfn "$OLD_PREVIOUS" "$INSTALL_DIR/previous"; else rm -f "$INSTALL_DIR/previous"; fi
    systemctl daemon-reload 2>/dev/null || true
    nginx -t >/dev/null 2>&1 && systemctl reload nginx 2>/dev/null || true
    [[ -d "$NEW_RELEASE" ]] && rm -rf "$NEW_RELEASE"
    systemctl start miautrix-mail miautrix-mail-worker 2>/dev/null || true
    echo 'Database migrations are forward-only; the database was not rolled back.' >&2
  fi
  rm -rf "$CONFIG_BACKUP"
  exit "$status"
}
trap rollback EXIT

MUTATED=1
systemctl stop miautrix-mail-worker miautrix-mail 2>/dev/null || true
log 'installing apt packages'
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y nginx clamav-daemon clamav-freshclam curl openssl "$ICU_PACKAGE"
if [[ -f "$CLAMD_CONF" ]]; then
  cp -a "$CLAMD_CONF" "$CONFIG_BACKUP/clamd.conf"
  CLAMD_CONF_BACKED_UP=1
fi
if [[ -e "$NGINX_DEFAULT" || -L "$NGINX_DEFAULT" ]]; then
  cp -a "$NGINX_DEFAULT" "$CONFIG_BACKUP/nginx-default"
  NGINX_DEFAULT_BACKED_UP=1
fi
systemctl stop clamav-daemon.socket clamav-daemon.service 2>/dev/null || true

log 'updating ClamAV signatures before starting clamd'
systemctl stop clamav-freshclam 2>/dev/null || true
signature_wait_started=$SECONDS
signature_deadline=$((signature_wait_started + 300))
if ! timeout 270 freshclam; then log 'freshclam reported an update problem; checking for an existing usable signature set.'; fi
if ! timeout 10 systemctl enable --now clamav-freshclam; then log 'clamav-freshclam did not finish starting immediately; continuing to wait for signatures.'; fi
signatures_ready=0
attempt=0
while (( SECONDS < signature_deadline )); do
  attempt=$((attempt + 1))
  if find /var/lib/clamav -maxdepth 1 -type f \( -name '*.cvd' -o -name '*.cld' \) -size +0c -print -quit 2>/dev/null | grep -q .; then signatures_ready=1; break; fi
  elapsed=$((SECONDS - signature_wait_started))
  if (( attempt == 1 || elapsed % 15 < 2 )); then log "waiting for ClamAV signatures (${elapsed}/300 seconds total)"; fi
  sleep 2
done
(( signatures_ready )) || die 'ClamAV signatures were not available after 300 seconds; check journalctl -u clamav-freshclam.'

log 'configuring ClamAV socket activation on local TCP 127.0.0.1:3310'
set_clamd() {
  local key=$1 value=$2
  if grep -qE "^#?[[:space:]]*$key([[:space:]]|$)" "$CLAMD_CONF"; then
    sed -i -E "s|^#?[[:space:]]*$key([[:space:]].*)?$|$key $value|" "$CLAMD_CONF"
  else printf '%s %s\n' "$key" "$value" >> "$CLAMD_CONF"; fi
}
set_clamd TCPAddr 127.0.0.1
sed -i -E 's|^#?[[:space:]]*LocalSocket([[:space:]].*)?$|# LocalSocket disabled; clamd uses the systemd TCP socket activation listener|' "$CLAMD_CONF"
install -d -o root -g root -m 0755 /etc/systemd/system/clamav-daemon.socket.d
cat > /etc/systemd/system/clamav-daemon.socket.d/override.conf <<'EOF'
[Socket]
ListenStream=
ListenStream=127.0.0.1:3310
EOF
systemctl daemon-reload
systemctl enable clamav-daemon.socket
systemctl restart clamav-daemon.socket
clamd_ping() {
  local response
  response=$(timeout 3 bash -c 'exec 3<>/dev/tcp/127.0.0.1/3310; printf "PING\n" >&3; IFS= read -r -t 2 line <&3; printf "%s" "$line"' 2>/dev/null || true)
  [[ "${response%$'\r'}" == PONG ]]
}
clamd_ready=0
for attempt in {1..120}; do
  if clamd_ping; then clamd_ready=1; break; fi
  if (( attempt == 1 || attempt % 15 == 0 )); then log "waiting for clamd PONG on 127.0.0.1:3310 ($attempt/120 seconds)"; fi
  sleep 1
done
(( clamd_ready )) || die 'clamd did not answer PING with PONG on 127.0.0.1:3310 within 120 seconds.'

getent group miautrix-mail >/dev/null || groupadd --system miautrix-mail
id miautrix-mail >/dev/null 2>&1 || useradd --system --gid miautrix-mail --home-dir "$DATA_DIR" --shell /usr/sbin/nologin miautrix-mail
install -d -o root -g root -m 0755 "$RELEASES" "$INSTALL_DIR/backups" /etc/miautrix-mail /etc/nginx/sites-available /etc/nginx/sites-enabled
install -d -o root -g root -m 0755 /var/www/certbot
install -d -o root -g miautrix-mail -m 0750 /etc/miautrix-mail/tls
install -m 0644 -o root -g root "$TLS_CERT" /etc/miautrix-mail/tls/fullchain.pem
install -m 0640 -o root -g miautrix-mail "$TLS_KEY" /etc/miautrix-mail/tls/privkey.pem
TLS_CERT=/etc/miautrix-mail/tls/fullchain.pem
TLS_KEY=/etc/miautrix-mail/tls/privkey.pem
install -d -o miautrix-mail -g miautrix-mail -m 0750 "$DATA_DIR" "$DATA_DIR/storage" "$DATA_DIR/backups"
mkdir -p "$NEW_RELEASE"
cp -R "$ROOT/web" "$ROOT/worker" "$ROOT/cli" "$ROOT/seeder" "$ROOT/admin" "$ROOT/webmail" "$ROOT/efbundle" "$ROOT/RELEASE.json" "$NEW_RELEASE/"
chown -R root:root "$NEW_RELEASE"
find "$NEW_RELEASE" -type d -exec chmod 0755 {} +
find "$NEW_RELEASE" -type f -exec chmod 0644 {} +
chmod 0755 "$NEW_RELEASE/efbundle" "$NEW_RELEASE/web/Miautrix.Mail.Web" "$NEW_RELEASE/worker/Miautrix.Mail.Worker" "$NEW_RELEASE/cli/Miautrix.Mail.Cli" "$NEW_RELEASE/seeder/Miautrix.Mail.Seeder"
if find "$NEW_RELEASE" \( ! -user root -o ! -group root \) -print -quit | grep -q .; then die 'release ownership verification failed; expected root:root.'; fi
find "$NEW_RELEASE" -type f -name '*.pdb' -delete

# Preserve the active release as the previous rollback target and switch current atomically.
if [[ -n "$OLD_CURRENT" && -d "$OLD_CURRENT" ]]; then ln -sfn "$OLD_CURRENT" "$INSTALL_DIR/previous.next"; mv -Tf "$INSTALL_DIR/previous.next" "$INSTALL_DIR/previous"; fi
if (( FRESH_INSTALL )); then rm -f "$INSTALL_DIR/previous"; fi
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
COMMON=("DOTNET_ENVIRONMENT=Production" "ASPNETCORE_URLS=http://127.0.0.1:5000" "MIAUTRIX_DB_CONNECTION=$DB_CONN" "MIAUTRIX_STORAGE_DIR=$DATA_DIR/storage" "MIAUTRIX_BACKUP_DIR=$DATA_DIR/backups" "MIAUTRIX_LICENSE_COMMUNITY_MAX_USERS=5" "MIAUTRIX_PUBLIC_BASE_URL=https://$HOSTNAME_VALUE" "MIAUTRIX_HOSTNAME=$HOSTNAME_VALUE" "MIAUTRIX_TLS_CERT_PATH=$TLS_CERT" "MIAUTRIX_TLS_KEY_PATH=$TLS_KEY" "MIAUTRIX_CLAMAV_SOCKET=tcp://127.0.0.1:3310" "MIAUTRIX_CLAMAV_REQUIRED=true" "MIAUTRIX_CLAMAV_SCAN_TIMEOUT_SECONDS=15")
write_env /etc/miautrix-mail/web.env "${COMMON[@]}" "MIAUTRIX_ADMIN_DIR=$INSTALL_DIR/current/admin" "MIAUTRIX_WEBMAIL_DIR=$INSTALL_DIR/current/webmail"
write_env /etc/miautrix-mail/worker.env "${COMMON[@]}"

sed -e "s|__INSTALL_DIR__|$INSTALL_DIR|g" -e "s|__DATA_DIR__|$DATA_DIR|g" "$ROOT/miautrix-mail.service" > /etc/systemd/system/miautrix-mail.service
sed -e "s|__INSTALL_DIR__|$INSTALL_DIR|g" -e "s|__DATA_DIR__|$DATA_DIR|g" "$ROOT/miautrix-mail-worker.service" > /etc/systemd/system/miautrix-mail-worker.service
sed -e "s|__MAIL_HOSTNAME__|$HOSTNAME_VALUE|g" -e "s|__TLS_CERT__|$TLS_CERT|g" -e "s|__TLS_KEY__|$TLS_KEY|g" -e "s|__INSTALL_DIR__|$INSTALL_DIR|g" "$ROOT/miautrix-mail.conf" > /etc/nginx/sites-available/miautrix-mail
chown root:root /etc/systemd/system/miautrix-mail.service /etc/systemd/system/miautrix-mail-worker.service /etc/nginx/sites-available/miautrix-mail
chmod 0644 /etc/systemd/system/miautrix-mail.service /etc/systemd/system/miautrix-mail-worker.service /etc/nginx/sites-available/miautrix-mail
ln -sfn /etc/nginx/sites-available/miautrix-mail /etc/nginx/sites-enabled/miautrix-mail
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl daemon-reload

log 'applying migrations and seeding baseline data'
export MIAUTRIX_DB_CONNECTION="$DB_CONN" MIAUTRIX_STORAGE_DIR="$DATA_DIR/storage" HOME="$DATA_DIR"
# Keep credentials exclusively in the inherited environment; never put connection strings in runuser argv.
cd "$INSTALL_DIR/current"
runuser --preserve-environment --user miautrix-mail -- ./efbundle
runuser --preserve-environment --user miautrix-mail -- env MIAUTRIX_SEED_DOMAIN="${ADMIN_EMAIL##*@}" ./seeder/Miautrix.Mail.Seeder
log 'bootstrapping administrator if no owner/admin credential exists; the CLI prompts only when needed'
runuser --preserve-environment --user miautrix-mail -- ./cli/Miautrix.Mail.Cli users bootstrap-admin --email "$ADMIN_EMAIL" --if-missing
unset DB_PASSWORD DB_CONN
unset MIAUTRIX_DB_CONNECTION MIAUTRIX_STORAGE_DIR
chown -R miautrix-mail:miautrix-mail "$DATA_DIR"
if find "$DATA_DIR" \( ! -user miautrix-mail -o ! -group miautrix-mail \) -print -quit | grep -q .; then die 'data ownership verification failed; expected miautrix-mail:miautrix-mail.'; fi

if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q '^Status: active'; then
  for port in 25 465 587 993 80 443; do ufw allow "$port/tcp"; done
fi
systemctl enable miautrix-mail miautrix-mail-worker nginx
systemctl restart nginx
systemctl restart miautrix-mail miautrix-mail-worker
wait_for_health() {
  log 'waiting up to 120 seconds for /health (ok or degraded accepted during startup)'
  deadline=$((SECONDS + 120))
  attempt=0
  while (( SECONDS < deadline )); do
    attempt=$((attempt + 1))
    body=$(curl --silent --show-error --max-time 3 http://127.0.0.1:5000/health 2>/dev/null || true)
    if grep -Eq '"status"[[:space:]]*:[[:space:]]*"(ok|degraded)"' <<<"$body"; then return 0; fi
    if (( attempt % 15 == 0 )); then log "still waiting for /health ($attempt/120 seconds)"; fi
    sleep 1
  done
  die '/health did not report ok or degraded within 120 seconds.'
}
wait_for_mail_ports() {
  log 'waiting up to 120 seconds for SMTP and IMAPS listeners'
  deadline=$((SECONDS + 120))
  attempt=0
  while (( SECONDS < deadline )); do
    attempt=$((attempt + 1))
    ready=1
    listeners=$(ss -H -lnt 2>/dev/null || true)
    for port in 25 465 587 993; do grep -Eq "(^|[[:space:]])[^[:space:]]+:$port[[:space:]]" <<<"$listeners" || ready=0; done
    (( ready )) && return 0
    if (( attempt % 15 == 0 )); then log "still waiting for SMTP/IMAPS listeners ($attempt/120 seconds)"; fi
    sleep 1
  done
  die 'SMTP/IMAPS listeners did not become ready within 120 seconds.'
}
wait_for_imaps_greeting() {
  log 'waiting up to 120 seconds for the TLS IMAPS greeting'
  deadline=$((SECONDS + 120))
  attempt=0
  while (( SECONDS < deadline )); do
    attempt=$((attempt + 1))
    greeting=$(timeout 5 openssl s_client -quiet -connect 127.0.0.1:993 -servername "$HOSTNAME_VALUE" </dev/null 2>/dev/null | head -n1 || true)
    [[ "$greeting" == '* OK'* ]] && return 0
    if (( attempt % 15 == 0 )); then log "still waiting for IMAPS greeting ($attempt/120 seconds)"; fi
    sleep 1
  done
  die 'IMAPS greeting did not arrive within 120 seconds.'
}
wait_for_health
wait_for_mail_ports
wait_for_imaps_greeting
current_path=$(readlink -f "$INSTALL_DIR/current")
previous_path=$(readlink -f "$INSTALL_DIR/previous" 2>/dev/null || true)
PRUNE_PATHS=()
log "data ownership verified: $(stat -c '%U:%G %a' "$DATA_DIR")"
if (( CERTBOT_HOOK )); then
  install -d -o root -g root -m 0755 /etc/letsencrypt/renewal-hooks/deploy
  sed "s|__MAIL_HOSTNAME__|$HOSTNAME_VALUE|g" "$ROOT/miautrix-mail-certbot-deploy.sh" > /etc/letsencrypt/renewal-hooks/deploy/miautrix-mail
  chown root:root /etc/letsencrypt/renewal-hooks/deploy/miautrix-mail; chmod 0750 /etc/letsencrypt/renewal-hooks/deploy/miautrix-mail
fi
for release_path in "$RELEASES"/*; do
  [[ -d "$release_path" ]] || continue
  resolved=$(readlink -f "$release_path")
  [[ "$resolved" == "$RELEASES/"* ]] || die "refusing to prune a release outside $RELEASES: $resolved"
  if [[ "$resolved" != "$current_path" && ( -z "$previous_path" || "$resolved" != "$previous_path" ) ]]; then
    PRUNE_PATHS+=("$release_path")
  fi
done
printf '%s\n' "$RELEASE_VERSION" > "$INSTALL_MARKER.tmp"
chown root:root "$INSTALL_MARKER.tmp"; chmod 0644 "$INSTALL_MARKER.tmp"; mv -f "$INSTALL_MARKER.tmp" "$INSTALL_MARKER"
for release_path in "${PRUNE_PATHS[@]:-}"; do
  rm -rf "$release_path" || log "warning: could not prune old release $release_path"
done
rm -rf "$CONFIG_BACKUP"
trap - EXIT
log "installation/upgrade completed; current release $RELEASE_ID; previous release retained at $INSTALL_DIR/previous"
