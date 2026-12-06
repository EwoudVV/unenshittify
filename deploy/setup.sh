#!/usr/bin/env bash
set -euo pipefail

# Idempotent setup script for the unenshittify SvelteKit app + Wipey Slack bot on a Hack Club Nest VM.
# Run as root (or with sudo) from the repository root:
#   sudo bash deploy/setup.sh

APP_DIR="${APP_DIR:-/opt/unenshittify}"
DATA_DIR="${DATA_DIR:-/var/lib/unenshittify}"
ENV_FILE="${ENV_FILE:-/etc/unenshittify.env}"
SERVICE_USER="${SERVICE_USER:-unenshittify}"
BUN_BIN="${BUN_BIN:-/opt/bun/bin/bun}"
# adapter-bun needs bun 1.4 or newer
BUN_VERSION="${BUN_VERSION:-1.4.5}"
SKIP_LOCAL_POSTGRES="${SKIP_LOCAL_POSTGRES:-0}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Please run as root (e.g. sudo bash deploy/setup.sh)" >&2
  exit 1
fi

log() {
  printf '\n[%s] %s\n' "setup" "$1"
}

ensure_apt_packages() {
  if ! command -v apt-get >/dev/null 2>&1; then
    echo "apt-get not found; ensure curl, unzip, ca-certificates, and postgresql are installed manually."
    return
  fi

  local missing=()
  for pkg in curl unzip ca-certificates; do
    if ! dpkg -s "$pkg" >/dev/null 2>&1; then
      missing+=("$pkg")
    fi
  done

  if ! command -v psql >/dev/null 2>&1; then
    if [[ "$SKIP_LOCAL_POSTGRES" != "1" ]]; then
      missing+=(postgresql postgresql-contrib)
    else
      missing+=(postgresql-client)
    fi
  fi

  if [[ ${#missing[@]} -gt 0 ]]; then
    log "Installing missing system packages: ${missing[*]}"
    apt-get update -y
    DEBIAN_FRONTEND=noninteractive apt-get install -y "${missing[@]}"
  fi
}

ensure_bun() {
  if [[ -x "$BUN_BIN" ]]; then
    log "Bun already installed at $BUN_BIN ($($BUN_BIN --version))"
    return
  fi

  log "Installing Bun $BUN_VERSION to /opt/bun"
  mkdir -p /opt/bun
  BUN_INSTALL=/opt/bun bash -c "curl -fsSL https://bun.sh/install | bash -s -- bun-v${BUN_VERSION}"
  chmod +x "$BUN_BIN"
  ln -sf "$BUN_BIN" /usr/local/bin/bun
}

ensure_user_and_dirs() {
  if ! id -u "$SERVICE_USER" >/dev/null 2>&1; then
    log "Creating system user '$SERVICE_USER'"
    useradd --system --no-create-home --shell /usr/sbin/nologin "$SERVICE_USER"
  fi

  mkdir -p "$APP_DIR" "$DATA_DIR"
  chown -R "$SERVICE_USER:$SERVICE_USER" "$DATA_DIR"
  chmod 700 "$DATA_DIR"
}

ensure_postgres_db() {
  if [[ "$SKIP_LOCAL_POSTGRES" == "1" ]]; then
    log "Skipping local PostgreSQL setup (SKIP_LOCAL_POSTGRES=1)"
    return
  fi

  if ! command -v systemctl >/dev/null 2>&1; then
    return
  fi

  systemctl enable --now postgresql

  local db_pass
  db_pass="$(grep -E '^DATABASE_URL=' "$ENV_FILE" 2>/dev/null | sed -nE 's|^DATABASE_URL=postgresql://[^:]+:([^@]+)@.*|\1|p' || true)"
  if [[ -z "$db_pass" ]]; then
    db_pass="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)"
  fi

  if ! su - postgres -c "psql -tAc \"SELECT 1 FROM pg_roles WHERE rolname='unenshittify'\"" | grep -q 1; then
    log "Creating PostgreSQL role 'unenshittify'"
    su - postgres -c "psql -c \"CREATE USER unenshittify WITH PASSWORD '${db_pass}';\""
  elif ! grep -qE '^DATABASE_URL=.+' "$ENV_FILE"; then
    # the role exists but ENV_FILE has no DATABASE_URL, so give it the password that gets saved there
    log "Setting a new password for PostgreSQL role 'unenshittify'"
    su - postgres -c "psql -c \"ALTER USER unenshittify WITH PASSWORD '${db_pass}';\""
  fi

  if ! su - postgres -c "psql -tAc \"SELECT 1 FROM pg_database WHERE datname='unenshittify'\"" | grep -q 1; then
    log "Creating PostgreSQL database 'unenshittify'"
    su - postgres -c "psql -c \"CREATE DATABASE unenshittify OWNER unenshittify;\""
  fi

  export GENERATED_DATABASE_URL="postgresql://unenshittify:${db_pass}@localhost:5432/unenshittify"
}

ensure_env_file() {
  if [[ -f "$ENV_FILE" ]]; then
    log "Keeping existing $ENV_FILE"
    return
  fi

  log "Creating $ENV_FILE from .env.example"
  cp "$REPO_DIR/.env.example" "$ENV_FILE"

  local api_key
  api_key="$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 32)"
  sed -i.bak -E "s|^BACKEND_API_KEY=.*|BACKEND_API_KEY=${api_key}|" "$ENV_FILE"

  if [[ -n "${GENERATED_DATABASE_URL:-}" ]]; then
    sed -i.bak -E "s|^DATABASE_URL=.*|DATABASE_URL=${GENERATED_DATABASE_URL}|" "$ENV_FILE"
  fi
  rm -f "${ENV_FILE}.bak"

  chmod 600 "$ENV_FILE"
  chown root:root "$ENV_FILE"
}

sync_and_build_app() {
  log "Syncing app files to $APP_DIR"
  mkdir -p "$APP_DIR/prisma"
  cp "$REPO_DIR/package.json" "$REPO_DIR/bun.lock" "$APP_DIR/"
  cp -R "$REPO_DIR/prisma/." "$APP_DIR/prisma/"

  log "Installing dependencies and building in $REPO_DIR"
  cd "$REPO_DIR"
  "$BUN_BIN" install
  "$BUN_BIN" x prisma generate
  "$BUN_BIN" run --bun build

  rm -rf "$APP_DIR/build"
  cp -R "$REPO_DIR/build" "$APP_DIR/build"

  log "Installing production dependencies in $APP_DIR"
  cd "$APP_DIR"
  "$BUN_BIN" install --production --frozen-lockfile
  "$BUN_BIN" x prisma generate

  log "Pushing Prisma schema and immutability triggers to PostgreSQL"
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a

  if [[ -n "${DATABASE_URL:-}" ]]; then
    "$BUN_BIN" x prisma db push
    if [[ -f "$APP_DIR/prisma/audit-immutability.sql" ]]; then
      if ! command -v psql >/dev/null 2>&1; then
        echo "ERROR: psql is required to apply prisma/audit-immutability.sql" >&2
        exit 1
      fi
      psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$APP_DIR/prisma/audit-immutability.sql"
    fi
  else
    echo "WARNING: DATABASE_URL is empty in $ENV_FILE; skipping prisma db push and trigger setup." >&2
  fi

  # the code stays root-owned and world-readable: the service only reads it.
  # only DATA_DIR belongs to the service user
  chown -R root:root "$APP_DIR"
  chmod -R go=rX "$APP_DIR"
}

install_systemd_service() {
  log "Installing systemd service"
  cp "$REPO_DIR/deploy/unenshittify.service" /etc/systemd/system/unenshittify.service
  systemctl daemon-reload
  systemctl enable unenshittify
  systemctl restart unenshittify
}

ensure_apt_packages
ensure_bun
ensure_user_and_dirs
ensure_env_file
ensure_postgres_db

# Save GENERATED_DATABASE_URL in ENV_FILE: replace the .env.example placeholder (ENV_FILE was
# freshly created before ensure_postgres_db) or an empty value, or add it if ENV_FILE has none
if [[ -n "${GENERATED_DATABASE_URL:-}" ]]; then
  if grep -qE '^DATABASE_URL=(postgresql://unenshittify:unenshittify@.*)?$' "$ENV_FILE"; then
    sed -i.bak -E "s|^DATABASE_URL=.*|DATABASE_URL=${GENERATED_DATABASE_URL}|" "$ENV_FILE"
    rm -f "${ENV_FILE}.bak"
  elif ! grep -q '^DATABASE_URL=' "$ENV_FILE"; then
    log "Adding DATABASE_URL to $ENV_FILE"
    printf '\nDATABASE_URL=%s\n' "$GENERATED_DATABASE_URL" >> "$ENV_FILE"
  fi
fi

sync_and_build_app
install_systemd_service

log "Done! Next steps:"
echo "  1. Fill in SLACK_BOT_TOKEN, SLACK_APP_TOKEN (socket mode), SLACK_HELP_CHANNEL_ID, SLACK_TICKETS_CHANNEL_ID, and INITIAL_STAFF_IDS in $ENV_FILE"
echo "  2. Restart service: systemctl restart unenshittify"
echo "  3. Check logs:      journalctl -u unenshittify -f"
