#!/usr/bin/env bash
# Deploy the public-key Worker: ./deploy.sh <tesla-public-key.pem> [wrangler options]
# Run `npx wrangler login` first, or set CLOUDFLARE_API_TOKEN.
set -euo pipefail

KEY_FILE="$(realpath "${1:?usage: ./deploy.sh <tesla-public-key.pem> [wrangler options]}")"
shift
cd "$(dirname "$0")"

if grep -q "PRIVATE KEY" "$KEY_FILE"; then
  echo "This file holds a private key. Pass the public key file." >&2
  exit 1
fi
if ! openssl pkey -pubin -in "$KEY_FILE" -noout -text 2>/dev/null | grep -Eq "prime256v1|P-256"; then
  echo "Not an ECDSA P-256 (prime256v1) public key: $KEY_FILE" >&2
  exit 1
fi

npx --yes wrangler@4 deploy --var "TESLA_PUBLIC_KEY_PEM:$(cat "$KEY_FILE")" "$@"
