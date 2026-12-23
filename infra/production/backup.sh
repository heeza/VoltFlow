#!/usr/bin/env bash
# Dumps the database to $BACKUP_DIR (default ./backups) and keeps the newest $KEEP (default 14) dumps.
# Dumps hold personal data and encrypted Tesla tokens. Copy them off this server.
# pg_dump's warning about circular foreign keys in TimescaleDB's own tables is expected; restore.sh handles it.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
dir=${BACKUP_DIR:-./backups}
keep=${KEEP:-14}
[[ "$keep" =~ ^[1-9][0-9]*$ ]] || { echo "KEEP must be a positive number" >&2; exit 2; }

mkdir -p "$dir"
file="$dir/voltflow-$(date -u +%Y%m%dT%H%M%SZ).dump"
trap 'rm -f "$file.partial"' EXIT
docker compose exec -T postgres pg_dump -U voltflow -Fc voltflow > "$file.partial"
mv "$file.partial" "$file"
echo "$file"

# Names sort by time. Only files this script made match the pattern.
find "$dir" -maxdepth 1 -type f -name 'voltflow-????????T??????Z.dump' | sort -r | tail -n +"$((keep + 1))" |
  while IFS= read -r old; do rm -- "$old"; done
