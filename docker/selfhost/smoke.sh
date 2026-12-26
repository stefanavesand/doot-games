#!/usr/bin/env bash
# No published ports or external network. Exercise a fresh, disposable volume.
set -euo pipefail
image=${1:-doot-selfhost:local}
volume=$(docker volume create)
container=
cleanup() {
  if [[ -n "$container" ]]; then docker rm -f "$container" >/dev/null; fi
  docker volume rm "$volume" >/dev/null
}
trap cleanup EXIT
start() {
  container=$(docker run --network none --platform linux/amd64 -d -v "$volume:/app/.data" "$@" "$image")
  for attempt in {1..30}; do
    if docker exec "$container" node start.mjs health >/dev/null 2>&1; then return; fi
    sleep 1
  done
  docker logs "$container"
  exit 1
}
start
docker exec -i "$container" node --input-type=module < docker/selfhost/check.mjs
docker stop "$container" >/dev/null
docker rm "$container" >/dev/null
container=
start -e DOOT_TV_NATIVE=0 -e CAST_APP_ID=ABC12345
docker exec -i "$container" node --input-type=module - after < docker/selfhost/check.mjs

# The existing tunnel may still target the host's default port on loopback.
docker exec "$container" node -e "fetch('http://127.0.0.1:3100/api/ready').then(r => process.exit(r.ok ? 0 : 1))"
docker exec "$container" cloudflared version

# An invalid token must fail closed without appearing in logs.
token=invalid-offline-test-token
if logs=$(timeout 30 docker run --rm --network none --platform linux/amd64 \
  -e PUBLIC_BASE_URL=https://games.example.org -e TUNNEL_TOKEN="$token" "$image" 2>&1); then
  exit 1
fi
[[ "$logs" == *"cloudflared stopped unexpectedly"* && "$logs" != *"$token"* ]]
