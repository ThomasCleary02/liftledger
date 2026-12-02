#!/usr/bin/env bash
# Emergency rebuild ON the Pi (no new git push).
# Normal deploy: from your PC/WSL →  git push pi main
#
#   cd ~/stacks/liftledger && bash /path/to/app/scripts/deploy-pi.sh
# or simply:
#   cd ~/stacks/liftledger && docker compose up -d --build --remove-orphans

set -euo pipefail

STACK_DIR="${STACK_DIR:-$HOME/stacks/liftledger}"
cd "$STACK_DIR"

echo "==> docker compose up -d --build --remove-orphans (in $STACK_DIR)"
docker compose up -d --build --remove-orphans
docker compose ps
echo "==> logs: docker logs liftledger-web --tail 50"
