#!/usr/bin/env bash
# Dry-run Tesla partner registration (POST /api/1/partner_accounts).
# Does not call Tesla unless you pass --execute after exporting
# TESLA_PARTNER_REGISTER_CONFIRM=yes. Refuses to run --execute when CI=true.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT/apps/backend"

if [[ ! -f dist/modules/tesla/partner/register-partner.cli.js ]]; then
  npm run build
fi

exec node dist/modules/tesla/partner/register-partner.cli.js "$@"
