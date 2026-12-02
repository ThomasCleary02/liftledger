#!/usr/bin/env bash
# Deploy / update LiftLedger web on a Raspberry Pi (Docker).
# Run this *on the Pi*, from the repo root.
#
# First time:
#   1. Install Docker: https://docs.docker.com/engine/install/raspberry-pi-os/
#   2. git clone https://github.com/ThomasCleary02/liftledger.git
#   3. cp .env.pi.example .env.pi && edit .env.pi
#   4. bash scripts/deploy-pi.sh
#
# Later updates:
#   git pull && bash scripts/deploy-pi.sh

set -euo pipefail
cd "$(dirname "$0")/.."

ENV_FILE="${ENV_FILE:-.env.pi}"
IMAGE="${IMAGE:-liftledger-web}"
NAME="${NAME:-liftledger-web}"
PORT="${PORT:-3000}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE"
  echo "Copy .env.pi.example to .env.pi and fill in Firebase values + your Pi URL."
  exit 1
fi

# shellcheck disable=SC1090
set -a
source "$ENV_FILE"
set +a

: "${NEXT_PUBLIC_FIREBASE_API_KEY:?set in $ENV_FILE}"
: "${NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:?set in $ENV_FILE}"
: "${NEXT_PUBLIC_BASE_URL:?set in $ENV_FILE}"

echo "==> Building $IMAGE (this can take 10–20+ minutes on a Pi)…"
docker build -t "$IMAGE" \
  --build-arg "NEXT_PUBLIC_FIREBASE_API_KEY=${NEXT_PUBLIC_FIREBASE_API_KEY}" \
  --build-arg "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=${NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN}" \
  --build-arg "NEXT_PUBLIC_BASE_URL=${NEXT_PUBLIC_BASE_URL}" \
  --build-arg "NEXT_PUBLIC_ADMIN_EMAILS=${NEXT_PUBLIC_ADMIN_EMAILS:-}" \
  .

echo "==> Restarting container $NAME on port $PORT…"
docker rm -f "$NAME" 2>/dev/null || true
docker run -d \
  --name "$NAME" \
  -p "${PORT}:3000" \
  --restart unless-stopped \
  "$IMAGE"

echo "==> Up. Open ${NEXT_PUBLIC_BASE_URL} (or http://PI_IP:${PORT})"
docker ps --filter "name=^/${NAME}$"
