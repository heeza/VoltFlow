#!/usr/bin/env bash
# Asks for the Tesla app's Client Secret, puts it in .env with the Client ID and restarts the API.
#   sudo ./tesla-app.sh [client id]
# The secret is not shown while typing and never appears in a command line or in the output.
set -euo pipefail
cd "$(dirname "$0")"
[[ -w .env ]] || { echo "run as root (sudo), after setup.sh" >&2; exit 2; }

id=${1:-}
[[ -n "$id" ]] || read -rp "Tesla Client ID: " id
read -rsp "Tesla Client Secret (not shown): " secret
echo
id=$(tr -d '[:space:]' <<< "$id")
secret=$(tr -d '[:space:]' <<< "$secret")
[[ "$id" =~ ^[A-Za-z0-9._-]{8,}$ ]] || { echo "That does not look like a Client ID. Nothing was changed." >&2; exit 1; }
# Single quotes keep every other character as it is in .env.
[[ "$secret" =~ ^[[:graph:]]{8,}$ && "$secret" != *"'"* ]] || { echo "That does not look like a Client Secret. Nothing was changed." >&2; exit 1; }
[[ "$secret" != "$id" ]] || { echo "The ID and the secret are the same. Nothing was changed." >&2; exit 1; }

umask 077
trap 'rm -f .env.partial' EXIT
{
  grep -Ev '^TESLA_CLIENT_(ID|SECRET)=' .env
  printf "TESLA_CLIENT_ID=%s\nTESLA_CLIENT_SECRET='%s'\n" "$id" "$secret"
} > .env.partial
mv .env.partial .env
echo "Saved. Restarting the API..."
docker compose up -d --wait --wait-timeout 120 api > /dev/null 2>&1 || { echo "The API did not come back: docker compose logs api" >&2; exit 1; }
echo "Done. You can close this window."
