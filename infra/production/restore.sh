#!/usr/bin/env bash
# Replaces the whole database with a dump from backup.sh. The API is stopped meanwhile.
# The current database is renamed, not dropped, so a bad restore can be undone.
set -euo pipefail
cd "$(dirname "$0")"
if [[ $# -ne 2 || "$2" != "--replace-database" || ! -f "$1" ]]; then
  echo "usage: ./restore.sh <file.dump> --replace-database" >&2
  exit 2
fi
sql() { docker compose exec -T postgres psql -U voltflow -v ON_ERROR_STOP=1 -q -o /dev/null -d "$1" -c "$2"; }
old="voltflow_before_$(date -u +%Y%m%d%H%M%S)"

docker compose exec -T postgres pg_restore --list < "$1" > /dev/null
sql postgres "CREATE DATABASE voltflow_restore"
trap 'echo "restore failed; the current database is unchanged. Remove voltflow_restore before trying again." >&2' ERR
sql voltflow_restore "CREATE EXTENSION IF NOT EXISTS timescaledb"
sql voltflow_restore "SELECT timescaledb_pre_restore()"
docker compose exec -T postgres pg_restore -U voltflow -d voltflow_restore --no-owner --exit-on-error < "$1"
sql voltflow_restore "SELECT timescaledb_post_restore()"

docker compose stop api
trap 'echo "switching databases failed; check with: docker compose exec postgres psql -U voltflow -d postgres -l" >&2' ERR
for name in voltflow voltflow_restore; do
  sql postgres "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$name' AND pid <> pg_backend_pid()"
  if [[ "$name" == voltflow ]]; then sql postgres "ALTER DATABASE voltflow RENAME TO $old"
  else sql postgres "ALTER DATABASE voltflow_restore RENAME TO voltflow"; fi
done
docker compose up -d api
echo "restored. The previous database is kept as $old; drop it once everything looks right."
