#!/usr/bin/env bash
# One-time setup of TESTIFY at https://test.meritmax.co.in on a DirectAdmin server.
# Run as root:
#
#   bash /home/meritmax/domains/test.meritmax.co.in/testify-app/scripts/server-setup.sh
#
# Safe to run again after a failure. It never reads or changes another database,
# and it writes new secrets instead of reusing any older .env file.
set -euo pipefail

PARENT=meritmax.co.in
SUB=test
DOMAIN="$SUB.$PARENT"
PANEL_USER=meritmax
SERVICE=testify
DB_NAME=testify_live
DB_USER=testify_live
PORT="${PORT:-3000}"
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DA_USER="/usr/local/directadmin/data/users/$PANEL_USER"
HTTPD_CONF="$DA_USER/httpd.conf"
DA_BUILD=/usr/local/directadmin/custombuild

step() { echo; echo "==> $*"; }
die() { echo; echo "STOPPED: $*" >&2; exit 1; }
as_app() { sudo -u "$PANEL_USER" -H env PATH="$PATH" "$@"; }

step "Checking the server"
[ "$(id -u)" = "0" ] || die "Run this as root."
id "$PANEL_USER" >/dev/null 2>&1 || die "User $PANEL_USER does not exist."
command -v sudo >/dev/null || die "Install sudo first."
[ -f "$DA_USER/domains/$PARENT.conf" ] || die "DirectAdmin has no domain $PARENT for $PANEL_USER."
grep -Eq "^[[:space:]]*ServerName $DOMAIN([[:space:]]|$)" "$HTTPD_CONF" || die "Apache has no site called $DOMAIN. Create the subdomain in DirectAdmin first."
[ -x "$DA_BUILD/build" ] || die "DirectAdmin's build tool was not found in $DA_BUILD."
httpd -M 2>/dev/null | grep proxy_http_module >/dev/null || die "Apache needs mod_proxy_http."
UNIT="/etc/systemd/system/$SERVICE.service"
if [ -f "$UNIT" ] && ! grep -qx "WorkingDirectory=$APP_DIR" "$UNIT"; then
  die "$UNIT already runs from another folder. Check it before going on."
fi
if ! systemctl is-active --quiet "$SERVICE" && ss -ltn | grep -q ":$PORT "; then
  die "Port $PORT is in use. Run again with another one, for example: PORT=3001 bash $0"
fi
. /etc/os-release
case "$ID ${ID_LIKE:-}" in
  *rhel* | *fedora* | *almalinux* | *rocky*) FAMILY=rhel ;;
  *debian* | *ubuntu*) FAMILY=debian ;;
  *) die "Unsupported system: $ID. Follow docs/DEPLOYMENT.md by hand." ;;
esac

step "Node.js"
node_ok() { command -v node >/dev/null && node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 20 || (a === 20 && b >= 9) ? 0 : 1)'; }
if ! node_ok; then
  if [ "$FAMILY" = rhel ]; then
    curl -fsSL https://rpm.nodesource.com/setup_24.x | bash -
    dnf install -y nodejs
  else
    curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
    apt-get install -y nodejs
  fi
fi
node_ok || die "Node.js 20.9 or newer is required."
case "$(command -v node)" in /root/*) die "Node.js is installed only for root. Install it system-wide." ;; esac
node -v

step "PostgreSQL"
if ! command -v psql >/dev/null; then
  if [ "$FAMILY" = rhel ]; then
    dnf module reset -y postgresql
    dnf module enable -y postgresql:16
    dnf install -y postgresql-server postgresql
    postgresql-setup --initdb
    sed -i -E 's/^(host\s+all\s+all\s+(127\.0\.0\.1\/32|::1\/128)\s+)ident/\1scram-sha-256/' /var/lib/pgsql/data/pg_hba.conf
  else
    apt-get install -y postgresql
  fi
fi
systemctl enable --now postgresql

step "Database and settings"
ENV_FILE="$APP_DIR/.env"
pg() { (cd /tmp && sudo -u postgres psql -v ON_ERROR_STOP=1 -tAq "$@"); }
if [ ! -f "$ENV_FILE" ]; then
  DB_PASS="$(openssl rand -hex 24)"
  if [ "$(pg -c "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER'")" = "1" ]; then
    echo "ALTER ROLE $DB_USER PASSWORD '$DB_PASS';" | pg
  else
    echo "CREATE ROLE $DB_USER LOGIN PASSWORD '$DB_PASS';" | pg
  fi
  [ "$(pg -c "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'")" = "1" ] || pg -c "CREATE DATABASE $DB_NAME OWNER $DB_USER"
  PGPASSWORD="$DB_PASS" psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -tAc 'SELECT 1' >/dev/null ||
    die "Password login to PostgreSQL failed. Allow scram-sha-256 (or md5) for 127.0.0.1 in pg_hba.conf, reload, and run again."
  (
    umask 077
    cat >"$ENV_FILE" <<EOF
DATABASE_URL=postgres://$DB_USER:$DB_PASS@127.0.0.1:5432/$DB_NAME
DB_SSL=false
DB_LOGGING=false
AUTH_SECRET=$(openssl rand -hex 32)
SCORECARD_SECRET=$(openssl rand -hex 32)
APP_URL=https://$DOMAIN
PAYMENT_MODE=razorpay
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
SMTP_HOST=
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=
SMTP_PASSWORD=
EOF
  )
  echo "Created $ENV_FILE with new secrets."
else
  echo "Keeping the existing $ENV_FILE."
fi
chown -R "$PANEL_USER:$PANEL_USER" "$APP_DIR"
chmod 600 "$ENV_FILE"

step "Installing packages"
cd "$APP_DIR"
as_app npm ci

step "Creating tables and your administrator account"
as_app npm run db:migrate
as_app npm run db:setup

step "Building"
as_app npm run build

step "Starting the service"
cat >"$UNIT" <<EOF
[Unit]
Description=TESTIFY examination portal
After=network.target postgresql.service

[Service]
User=$PANEL_USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
ExecStart=$(command -v npm) run start -- -H 127.0.0.1 -p $PORT
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable "$SERVICE"
systemctl restart "$SERVICE"
for _ in $(seq 1 30); do
  curl -fsS -o /dev/null "http://127.0.0.1:$PORT" && break
  sleep 2
done
curl -fsS -o /dev/null "http://127.0.0.1:$PORT" || die "The application did not start. See: journalctl -u $SERVICE -n 50"

step "Connecting $DOMAIN"
# True only if every $DOMAIN virtual host has the proxy rule and no other site has it.
proxy_is_right() {
  awk -v site="$DOMAIN" -v rule="ProxyPass / http://127.0.0.1:$PORT/" '
    /<VirtualHost/ { name = ""; has = 0 }
    $1 == "ServerName" { name = $2 }
    index($0, rule) { has = 1 }
    /<\/VirtualHost>/ { if (name == site) { total++; if (has) good++ } else if (has) other++ }
    END { exit !(total > 0 && good == total && other == 0) }
  ' "$HTTPD_CONF"
}
# A subdomain's custom settings live in the parent domain's file.
CUSTOM="$DA_USER/domains/$PARENT.cust_httpd"
if proxy_is_right; then
  echo "$DOMAIN is already connected."
else
  if [ -f "$CUSTOM" ] && grep -q "SUB=\"$SUB\"" "$CUSTOM"; then
    die "$CUSTOM already has settings for $SUB. Check them; the application itself is running on port $PORT."
  fi
  if [ -f "$CUSTOM" ]; then cp -p "$CUSTOM" "$CUSTOM.before-testify"; else rm -f "$CUSTOM.before-testify"; fi
  cat >>"$CUSTOM" <<EOF
|*if SUB="$SUB"|
ProxyPreserveHost On
RequestHeader unset X-Forwarded-For
ProxyPass /.well-known !
ProxyPass / http://127.0.0.1:$PORT/
ProxyPassReverse / http://127.0.0.1:$PORT/
|*endif|
EOF
  chown diradmin:diradmin "$CUSTOM"
  (cd "$DA_BUILD" && ./build rewrite_confs)
  if ! proxy_is_right || ! httpd -t; then
    # Put things back so the other websites are exactly as before.
    if [ -f "$CUSTOM.before-testify" ]; then mv -f "$CUSTOM.before-testify" "$CUSTOM"; else rm -f "$CUSTOM"; fi
    (cd "$DA_BUILD" && ./build rewrite_confs)
    die "The web server rule did not apply only to $DOMAIN, so it was removed. The application is running on port $PORT."
  fi
fi

step "Done"
cat <<EOF
The application is running.

Still to do:
  1. In DirectAdmin, issue a Let's Encrypt certificate for $DOMAIN and turn on
     force HTTPS. Sign-in only works over https.
  2. Put your Razorpay and mail details in $ENV_FILE, then run:
     systemctl restart $SERVICE
  3. Sign in at https://$DOMAIN/login?as=admin and fill in Settings.
EOF
