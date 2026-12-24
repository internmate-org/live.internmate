#!/usr/bin/env bash
# live.internmate — one-shot VPS setup.
#
#   DOMAIN=live.internmate.com bash deploy/bootstrap.sh
#
# Idempotent: safe to re-run. Generates secrets only once, then starts the stack.

set -euo pipefail

DOMAIN="${DOMAIN:-live.internmate.com}"
APP_DIR="${APP_DIR:-/opt/internmate}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

say() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }

# ---------------------------------------------------------------- docker
if ! command -v docker >/dev/null 2>&1; then
  say "Installing Docker"
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null 2>&1 || true

# ---------------------------------------------------------------- layout
say "Preparing $APP_DIR"
mkdir -p "$APP_DIR/data"

if [ "$REPO_DIR" != "$APP_DIR" ]; then
  rsync -a --delete \
    --exclude node_modules --exclude .next --exclude .git \
    --exclude data --exclude tools --exclude .env.local \
    "$REPO_DIR/" "$APP_DIR/"
fi

cd "$APP_DIR"

# ---------------------------------------------------------------- secrets
rand() { openssl rand -hex "$1"; }

if [ ! -f .env.production ]; then
  say "Generating .env.production"
  LIVEKIT_API_KEY="$(rand 8)"
  LIVEKIT_API_SECRET="$(rand 32)"
  BETTER_AUTH_SECRET="$(rand 32)"

  sed -e "s|__LIVEKIT_API_KEY__|$LIVEKIT_API_KEY|g" \
      -e "s|__LIVEKIT_API_SECRET__|$LIVEKIT_API_SECRET|g" \
      -e "s|__BETTER_AUTH_SECRET__|$BETTER_AUTH_SECRET|g" \
      -e "s|live.internmate.com|$DOMAIN|g" \
      deploy/.env.production.example > .env.production
  chmod 600 .env.production
else
  say ".env.production already exists — leaving it alone"
fi

set -a; . ./.env.production; set +a

# ---------------------------------------------------------------- livekit config
say "Writing deploy/livekit.yaml"
sed -e "s|^  devkey: secret|  ${LIVEKIT_API_KEY}: ${LIVEKIT_API_SECRET}|" \
    -e "s|domain: live.internmate.com|domain: ${DOMAIN}|" \
    -e "s|https://live.internmate.com/api/livekit/webhook|https://${DOMAIN}/api/livekit/webhook|" \
    deploy/livekit.yaml > deploy/livekit.generated.yaml
mv deploy/livekit.generated.yaml deploy/livekit.yaml

say "Writing deploy/egress.yaml"
sed -e "s|^api_key: devkey|api_key: ${LIVEKIT_API_KEY}|" \
    -e "s|^api_secret: secret|api_secret: ${LIVEKIT_API_SECRET}|" \
    deploy/egress.yaml > deploy/egress.generated.yaml
mv deploy/egress.generated.yaml deploy/egress.yaml

say "Writing deploy/Caddyfile"
sed "s|live.internmate.com|${DOMAIN}|g" deploy/Caddyfile > deploy/Caddyfile.generated
mv deploy/Caddyfile.generated deploy/Caddyfile

# ---------------------------------------------------------------- firewall
if command -v ufw >/dev/null 2>&1; then
  say "Configuring ufw"
  ufw allow 22/tcp    >/dev/null
  ufw allow 80/tcp    >/dev/null
  ufw allow 443/tcp   >/dev/null
  ufw allow 7881/tcp  >/dev/null
  ufw allow 50000:60000/udp >/dev/null
  ufw allow 3478/udp  >/dev/null
  ufw allow 5349/tcp  >/dev/null
  ufw --force enable  >/dev/null
fi

# ---------------------------------------------------------------- run
say "Building and starting the stack"
docker compose -f deploy/docker-compose.yml up -d --build

say "Waiting for the app"
for i in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:3000/api/health" >/dev/null 2>&1; then
    echo "app is up"
    break
  fi
  sleep 2
done

say "Done"
echo "  https://$DOMAIN"
echo "  logs: docker compose -f deploy/docker-compose.yml logs -f"
