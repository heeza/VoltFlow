#!/usr/bin/env bash
# Generate a local ECDSA P-256 key pair for Tesla Virtual Key development.
# The private key is written only under the output directory (gitignored when
# using the default path). This script does not call Tesla and does not print
# the private key.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT_DIR="${1:-$ROOT/infra/vehicle-command-proxy/certs}"
PRIVATE_KEY="$OUT_DIR/tesla-private-key.pem"
PUBLIC_KEY="$OUT_DIR/tesla-public-key.pem"

mkdir -p "$OUT_DIR"

if [[ -f "$PRIVATE_KEY" && "${FORCE:-}" != "1" ]]; then
  echo "Refusing to overwrite an existing private key. Set FORCE=1 to replace it." >&2
  exit 1
fi

umask 077
openssl ecparam -name prime256v1 -genkey -noout -out "$PRIVATE_KEY"
openssl ec -in "$PRIVATE_KEY" -pubout -out "$PUBLIC_KEY"
chmod 600 "$PRIVATE_KEY"
chmod 644 "$PUBLIC_KEY"

if grep -q "PRIVATE KEY" "$PUBLIC_KEY"; then
  echo "Public key file contains a private key header. Removing both files." >&2
  rm -f "$PRIVATE_KEY" "$PUBLIC_KEY"
  exit 1
fi

echo "Public key: $PUBLIC_KEY"
echo "Set TESLA_PUBLIC_KEY_PATH to that file."
echo "Keep the private key in $PRIVATE_KEY (or KMS / Secrets Manager) and mount it only into vehicle-command-proxy."
echo "Do not commit either PEM. This script did not call Tesla."
