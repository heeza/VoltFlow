#!/usr/bin/env bash
# Turns a new Ubuntu 24.04 server into the VoltFlow server. Run as root. Safe to run again: it also installs updates.
#   curl -fsSL https://raw.githubusercontent.com/heeza/voltflow/main/infra/production/install.sh | \
#     sudo bash -s -- <api domain> <telemetry domain> <email for certificates>
# The domains must already point at this server, or HTTPS certificates cannot be issued.
set -euo pipefail
main() {
  [[ $# -eq 3 ]] || { echo "usage: install.sh <api domain> <telemetry domain> <email for certificates>" >&2; exit 2; }
  [[ $EUID -eq 0 ]] || { echo "run as root (sudo)" >&2; exit 2; }
  local repo=${VOLTFLOW_REPO:-https://github.com/heeza/voltflow.git} dir=${VOLTFLOW_DIR:-/opt/voltflow}

  echo "== packages"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq git curl openssl cron unattended-upgrades rsyslog logrotate > /dev/null
  # Leaves a Docker from another source alone; the two cannot be installed together.
  docker compose version > /dev/null 2>&1 || apt-get install -y -qq docker.io docker-compose-v2 docker-buildx > /dev/null
  systemctl enable --now docker cron

  echo "== code"
  if [[ -d "$dir/.git" ]]; then git -C "$dir" pull -q --ff-only; else git clone -q "$repo" "$dir"; fi
  cd "$dir/infra/production"

  # A quarter of the memory for Postgres, in huge pages, as the PostgreSQL manual suggests for a dedicated server.
  local shared
  shared=$(awk '/^MemTotal/ { print int($2 / 1024 / 4) }' /proc/meminfo)
  if [[ ! -e /etc/sysctl.d/60-voltflow.conf ]]; then
    echo "vm.nr_hugepages = $((shared / 2 + shared / 20))" > /etc/sysctl.d/60-voltflow.conf
    sysctl -q --system
  fi

  # Who signed in to this server and what they ran with sudo, kept for a year (위치정보 보호조치 고시 제10조).
  echo 'auth,authpriv.* /var/log/voltflow-access.log' > /etc/rsyslog.d/60-voltflow-access.conf
  cat > /etc/logrotate.d/voltflow-access <<'ROTATE'
/var/log/voltflow-access.log {
  monthly
  rotate 13
  compress
  delaycompress
  missingok
  notifempty
  create 0640 syslog adm
  postrotate
    /usr/lib/rsyslog/rsyslog-rotate
  endscript
}
ROTATE
  systemctl restart rsyslog

  echo "== settings"
  # A Tesla key pair made elsewhere, put here beforehand. setup.sh keeps it instead of making a new one.
  if [[ -e /root/voltflow-tesla/tesla-private-key.pem && ! -e tesla/tesla-private-key.pem ]]; then
    install -d -m 755 tesla
    install -m 600 /root/voltflow-tesla/tesla-private-key.pem tesla/
    install -m 644 /root/voltflow-tesla/tesla-public-key.pem tesla/
  fi
  ./setup.sh "$1" "$2" "$3"
  grep -q '^POSTGRES_SHARED_BUFFERS=' .env || echo "POSTGRES_SHARED_BUFFERS=${shared}MB" >> .env

  echo "== start (the first build takes a few minutes)"
  # The profile stays on once the Tesla link has been switched on.
  local profile=()
  if grep -q '^TESLA_FLEET_API_ENABLED=true' .env; then profile=(--profile tesla); fi
  docker compose "${profile[@]}" up -d --build --wait --wait-timeout 600 api
  docker compose "${profile[@]}" up -d

  cat > /etc/cron.d/voltflow <<CRON
30 4 * * * root cd $dir/infra/production && ./backup.sh >> /var/log/voltflow-backup.log 2>&1
0 5 1 * * root cd $dir/infra/production && docker compose --profile tesla ps -q fleet-telemetry | grep -q . && docker compose --profile tesla restart fleet-telemetry
CRON

  echo "== check"
  check "$1"
}

check() {
  local ok=0
  for _ in {1..24}; do
    if curl -fsS -m 5 "https://$1/api/v1/health" > /dev/null 2>&1; then ok=1; break; fi
    sleep 5
  done
  if [[ $ok -eq 1 ]]; then echo "https://$1 answers"
  else echo "https://$1 does not answer yet. Check that the domain points at this server: docker compose logs caddy" >&2; fi

  # Tesla looks the public key up on this domain, so it must be the partner of the private key here.
  local domain published
  domain=$(sed -n 's/^TESLA_DOMAIN=//p' .env)
  published=$(curl -fsS -m 10 "https://$domain/.well-known/appspecific/com.tesla.3p.public-key.pem" 2> /dev/null || true)
  if [[ "$(tr -d '[:space:]' <<< "$published")" == "$(tr -d '[:space:]' < tesla/tesla-public-key.pem)" ]]; then echo "Tesla key matches https://$domain"
  else
    echo "https://$domain serves another Tesla public key. Publish this one there before registering with Tesla:" >&2
    cat tesla/tesla-public-key.pem
  fi
  [[ $ok -eq 1 ]]
}
# Read to the end before anything runs, so a broken download does nothing.
main "$@"
