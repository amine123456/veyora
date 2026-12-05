#!/bin/sh
# Defence in depth for the public interface. The real fixes are elsewhere — FlareSolverr
# is published on 127.0.0.1 and the Camoufox browser server binds loopback — these rules
# only make sure a mistake in either place is not immediately reachable from the internet.
#
# Scoped to the public address, so DigitalOcean VPC traffic on eth0/eth1 is untouched.
# Applied idempotently, so re-running is safe. To undo, run with "off".
set -e

PUBLIC_IP="${PUBLIC_IP:-157.230.28.253}"
IFACE="${IFACE:-eth0}"
# Playwright and similar libraries take a random high port. Nothing on this host serves
# inbound traffic in this range; check with: ss -tlnH | awk '{print $4}'
EPHEMERAL="32768:60999"
FLARESOLVERR_PORT=8191

input_rule="-i $IFACE -d $PUBLIC_IP -p tcp --dport $EPHEMERAL -m conntrack --ctstate NEW -j DROP"
docker_rule="-i $IFACE -p tcp --dport $FLARESOLVERR_PORT -j DROP"

add() { # chain, rule — append only when it is not already there
  chain=$1; shift
  # shellcheck disable=SC2086
  iptables -C "$chain" $* 2>/dev/null || iptables -A "$chain" $*
}

remove() {
  chain=$1; shift
  # shellcheck disable=SC2086
  while iptables -C "$chain" $* 2>/dev/null; do iptables -D "$chain" $*; done
}

case "${1:-on}" in
  on)
    add INPUT $input_rule
    # DOCKER-USER is consulted before Docker's own published-port ACCEPTs, so this holds
    # even if the container is republished on 0.0.0.0. The chain only exists once Docker
    # has started; skip rather than fail when it has not.
    if iptables -n -L DOCKER-USER >/dev/null 2>&1; then
      add DOCKER-USER $docker_rule
    else
      echo "veyora-firewall: DOCKER-USER chain absent, skipping the $FLARESOLVERR_PORT rule" >&2
    fi
    ;;
  off)
    remove INPUT $input_rule
    iptables -n -L DOCKER-USER >/dev/null 2>&1 && remove DOCKER-USER $docker_rule
    ;;
  *)
    echo "usage: $0 [on|off]" >&2
    exit 64
    ;;
esac
