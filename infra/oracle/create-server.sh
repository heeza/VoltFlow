#!/usr/bin/env bash
# Creates VoltFlow's server inside Oracle's Always Free limits: 2 ARM cores, 12 GB memory, 100 GB disk, Ubuntu 24.04.
# Needs the oci command signed in to the account's home region, and an SSH public key. Running it again continues
# where it stopped and never makes a second server. It deletes nothing. Prints the server's IP address last.
#   ./create-server.sh <ssh public key file>
set -euo pipefail
OCI=${OCI:-oci}
TRIES=${TRIES:-60}      # Free ARM servers are often sold out for a while; one try a minute.
WAIT=${WAIT:-60}
name=voltflow
shape=VM.Standard.A1.Flex

[[ $# -eq 1 && -f "$1" ]] || { echo "usage: ./create-server.sh <ssh public key file>" >&2; exit 2; }
grep -qE '^(ssh-(ed25519|rsa)|ecdsa-sha2-)' "$1" || { echo "$1 is not an SSH public key" >&2; exit 2; }
key=$1

# The root compartment's id is the account's own id.
account=${OCI_ACCOUNT_ID:-$($OCI iam compartment list --include-root --access-level ANY --query 'data[?starts_with(id, `ocid1.tenancy.`)] | [0].id' --raw-output)}
[[ "$account" == ocid1.tenancy.* ]] || { echo "could not read the account; is oci signed in?" >&2; exit 1; }
region=$($OCI iam region-subscription list --tenancy-id "$account" --query 'data[?"is-home-region"] | [0]."region-name"' --raw-output)
echo "home region: $region"
# Outside the home region the same server costs money.
export OCI_CLI_REGION=$region

# Prints the id of the resource called $name, or nothing. $1: states that count as gone.
find_one() {
  local gone=$1; shift
  $OCI "$@" --compartment-id "$account" --display-name "$name" --all \
    --query "data[?!contains('$gone', \"lifecycle-state\")] | [0].id" --raw-output 2> /dev/null | grep '^ocid1\.' || true
}

vcn=$(find_one 'TERMINATED TERMINATING' network vcn list)
if [[ -z "$vcn" ]]; then
  vcn=$($OCI network vcn create --compartment-id "$account" --display-name "$name" --cidr-blocks '["10.0.0.0/16"]' \
    --wait-for-state AVAILABLE --query data.id --raw-output 2> /dev/null)
  echo "made the network"
fi
gateway=$(find_one 'TERMINATED TERMINATING' network internet-gateway list --vcn-id "$vcn")
if [[ -z "$gateway" ]]; then
  gateway=$($OCI network internet-gateway create --compartment-id "$account" --display-name "$name" --vcn-id "$vcn" --is-enabled true \
    --wait-for-state AVAILABLE --query data.id --raw-output 2> /dev/null)
fi
routes=$($OCI network vcn get --vcn-id "$vcn" --query 'data."default-route-table-id"' --raw-output)
firewall=$($OCI network vcn get --vcn-id "$vcn" --query 'data."default-security-list-id"' --raw-output)
$OCI network route-table update --rt-id "$routes" --force --route-rules \
  "[{\"destination\":\"0.0.0.0/0\",\"destinationType\":\"CIDR_BLOCK\",\"networkEntityId\":\"$gateway\"}]" > /dev/null

# SSH, HTTP for certificates, HTTPS, HTTPS over UDP, and 8443 for the cars. Nothing else comes in.
open() { printf '{"source":"0.0.0.0/0","protocol":"%s","isStateless":false,"%s":{"destinationPortRange":{"min":%s,"max":%s}}}' "$1" "$2" "$3" "$3"; }
$OCI network security-list update --security-list-id "$firewall" --force \
  --ingress-security-rules "[$(open 6 tcpOptions 22),$(open 6 tcpOptions 80),$(open 6 tcpOptions 443),$(open 17 udpOptions 443),$(open 6 tcpOptions 8443)]" \
  --egress-security-rules '[{"destination":"0.0.0.0/0","protocol":"all","isStateless":false}]' > /dev/null

subnet=$(find_one 'TERMINATED TERMINATING' network subnet list --vcn-id "$vcn")
if [[ -z "$subnet" ]]; then
  subnet=$($OCI network subnet create --compartment-id "$account" --display-name "$name" --vcn-id "$vcn" --cidr-block 10.0.0.0/24 \
    --wait-for-state AVAILABLE --query data.id --raw-output 2> /dev/null)
fi

server=$(find_one 'TERMINATED TERMINATING' compute instance list)
if [[ -z "$server" ]]; then
  image=$($OCI compute image list --compartment-id "$account" --operating-system "Canonical Ubuntu" --operating-system-version 24.04 \
    --shape "$shape" --sort-by TIMECREATED --sort-order DESC --query 'data[0].id' --raw-output)
  zones=$($OCI iam availability-domain list --compartment-id "$account" --query 'join(`\n`, data[].name)' --raw-output)
  errors=$(mktemp)
  trap 'rm -f "$errors"' EXIT
  for ((try = 1; try <= TRIES; try++)); do
    while IFS= read -r zone; do
      if server=$($OCI compute instance launch --compartment-id "$account" --availability-domain "$zone" --display-name "$name" \
        --shape "$shape" --shape-config '{"ocpus":2,"memoryInGBs":12}' --image-id "$image" --boot-volume-size-in-gbs 100 \
        --subnet-id "$subnet" --assign-public-ip true --ssh-authorized-keys-file "$key" --query data.id --raw-output 2> "$errors"); then
        break 2
      fi
      server=
      # Anything but a sold-out region is a real mistake that waiting will not fix.
      grep -qiE 'out of (host )?capacity|TooManyRequests' "$errors" || { cat "$errors" >&2; exit 1; }
    done <<< "$zones"
    echo "no free ARM server in $region now (try $try of $TRIES)"
    sleep "$WAIT"
  done
  [[ -n "$server" ]] || { echo "still sold out; run this again later" >&2; exit 3; }
fi
for _ in {1..60}; do
  state=$($OCI compute instance get --instance-id "$server" --query 'data."lifecycle-state"' --raw-output)
  [[ "$state" != RUNNING ]] || break
  sleep 5
done
[[ "$state" == RUNNING ]] || { echo "the server is $state, not RUNNING; look at it in the Oracle console" >&2; exit 1; }
echo "server is running"
$OCI compute instance list-vnics --instance-id "$server" --query 'data[0]."public-ip"' --raw-output
