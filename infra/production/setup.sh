#!/usr/bin/env bash
# First-time setup: writes .env with new secrets and creates the Tesla key pair and the command
# proxy's certificate under ./tesla. Never overwrites an existing file and never prints a secret.
set -euo pipefail
cd "$(dirname "$0")"

if [[ $# -ne 3 ]]; then
  echo "usage: ./setup.sh <api domain> <telemetry domain> <email for certificates>" >&2
  exit 2
fi
for domain in "$1" "$2"; do
  [[ "$domain" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || { echo "not a domain name: $domain" >&2; exit 2; }
done
[[ "$1" != "$2" ]] || { echo "the two domains must differ" >&2; exit 2; }
[[ "$3" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]] || { echo "not an email address: $3" >&2; exit 2; }

umask 077
if [[ -e .env ]]; then
  echo ".env exists, keeping it"
else
  while IFS= read -r line; do
    line=${line//__API_DOMAIN__/$1}
    line=${line//__TELEMETRY_DOMAIN__/$2}
    line=${line//__ACME_EMAIL__/$3}
    if [[ "$line" == *__SECRET__* ]]; then line=${line//__SECRET__/$(openssl rand -hex 32)}; fi
    printf '%s\n' "$line"
  done < .env.example > .env.partial
  mv .env.partial .env
  echo "wrote .env"
fi

if [[ -e tesla/tesla-private-key.pem ]]; then
  echo "Tesla key pair exists, keeping it"
else
  ../../scripts/tesla/generate-dev-keypair.sh "$PWD/tesla" > /dev/null
  echo "wrote tesla/tesla-private-key.pem and tesla/tesla-public-key.pem"
fi

if [[ -e tesla/tls-key.pem ]]; then
  echo "command proxy certificate exists, keeping it"
else
  openssl req -x509 -nodes -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -sha256 -days 3650 \
    -subj "/CN=command-proxy" -addext "subjectAltName=DNS:command-proxy" -addext "extendedKeyUsage=serverAuth" \
    -keyout tesla/tls-key.pem -out tesla/tls-cert.pem 2> /dev/null
  echo "wrote tesla/tls-key.pem and tesla/tls-cert.pem"
fi
# The API container reads these two as an unprivileged user.
chmod 755 tesla
chmod 644 tesla/tesla-public-key.pem tesla/tls-cert.pem

echo "Back up .env and tesla/tesla-private-key.pem somewhere safe outside this server."
