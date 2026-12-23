#!/usr/bin/env bash
# Starts the bridge and its fixed ngrok address together: `npm run up`. Ctrl+C stops both.
# Reads BRIDGE_SECRET and NGROK_DOMAIN from tools/claude-bridge/.env (never committed).
# On a Mac it also keeps the computer awake while they run.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "Missing tools/claude-bridge/.env. Create it with two lines:"
  echo "  BRIDGE_SECRET=<your secret>"
  echo "  NGROK_DOMAIN=<your-name>.ngrok-free.app (or .ngrok-free.dev)"
  exit 1
fi
set -a
. ./.env
set +a
: "${BRIDGE_SECRET:?Set BRIDGE_SECRET in tools/claude-bridge/.env}"
: "${NGROK_DOMAIN:?Set NGROK_DOMAIN in tools/claude-bridge/.env}"
NGROK_DOMAIN="${NGROK_DOMAIN#https://}"
NGROK_DOMAIN="${NGROK_DOMAIN%/}"
command -v ngrok > /dev/null || { echo "ngrok is not installed: brew install ngrok"; exit 1; }
[ -d node_modules ] || npm install --no-audit --no-fund

node server.mjs &
BRIDGE_PID=$!
trap 'kill "$BRIDGE_PID" 2> /dev/null || true' EXIT INT TERM

for _ in $(seq 1 20); do
  curl -fsS http://127.0.0.1:"${PORT:-8787}"/health > /dev/null 2>&1 && break
  sleep 0.5
done

echo "Tunnel: https://$NGROK_DOMAIN -> http://127.0.0.1:${PORT:-8787}"
if command -v caffeinate > /dev/null; then
  caffeinate -i ngrok http --url="$NGROK_DOMAIN" "${PORT:-8787}" --log=stdout --log-level=warn
else
  ngrok http --url="$NGROK_DOMAIN" "${PORT:-8787}" --log=stdout --log-level=warn
fi
