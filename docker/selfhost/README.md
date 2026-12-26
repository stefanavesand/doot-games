# Doot on Unraid

This Linux amd64 image runs the Doot server, CLASP and Caddy on one port. The TV runs the game. A fresh install needs a dedicated writable appdata directory and the URL used by the phones and TV. No external account, Cast registration, tunnel, cloud storage or user-supplied token is needed for the default deployment. Create a Doot host account locally.

## First run

Load the local archive with `docker load -i doot-selfhost-amd64.tar.gz` or build from the repository root:

```sh
docker build --platform linux/amd64 -f docker/selfhost/Dockerfile -t doot-selfhost:local .
bash docker/selfhost/smoke.sh doot-selfhost:local
```

On Unraid, replace the example IP with your server address. The example uses a trusted private network. Use HTTPS for credentials and features requiring a secure browser context. Never forward the port to the public internet.

```sh
docker run -d --name Doot-Games --restart unless-stopped \
  -p 3100:3000 -v /mnt/user/appdata/doot:/app/.data \
  -e PUBLIC_BASE_URL=http://192.168.1.50:3100 doot-selfhost:local
```

Open the configured URL on all devices. Check `/api/ready`, then open `/tv` on the display and scan the host QR. Test a new game with two phones. If using a proxy, point it at port 3000 inside the container (3100 on the host), allow WebSocket upgrades at `/relay`, and use the exact external URL, including HTTPS, for the web app. Use that URL instead of the Unraid IP shortcut in this case. Switching origins changes cookies and can invalidate stored absolute image URLs.

For the Unraid GUI before publication, copy the supplied local XML template to `/boot/config/plugins/dockerMan/templates-user/my-Doot-Games.xml` after loading the archive. Select it in Docker → Add Container. Fill in **Doot URL** and verify the appdata mount before applying. The repository version of `doot-games.xml` instead points to the GHCR package.

## Settings

| Environment | Default | Purpose |
| --- | --- | --- |
| PUBLIC_BASE_URL | http://localhost:3000 | Set this to the actual origin. No path, query string or credentials. |
| PUID / PGID | 99 / 100 | Non-root identity. Startup changes only the mount root owner. Existing contents must be writable by that identity. |
| DOOT_TV_NATIVE | 1 | Set to 0 to disable the browser TV flow. |
| TUNNEL_TOKEN | empty | Optional Cloudflare Tunnel token. Requires an HTTPS PUBLIC_BASE_URL. |
| CAST_APP_ID | empty | Optional public Google Cast receiver ID. Register the HTTPS URL ending in `/tv?cast=1`. The prototype has separate pairing and requires Google services. |
| CLASP_RELAY_URL | empty | Blank runs the internal relay. Override with a reachable ws or wss endpoint to use another relay. |
| SESSION_PASSWORD | generated | A random secret persists in appdata. An override must be stable and at least 32 characters. |
| DOOT_STORAGE | local | Optional `s3` uses the existing SPACES variables documented in the repository. |
| DOOT_BACKUP_DISABLED | unset | Set to 1 to disable database snapshots. |

## Optional Cloudflare Tunnel

Configure access restrictions for the entire hostname including WebSockets **before** enabling the tunnel. Doot room codes are not an Internet access boundary. The bundled relay shares the app hostname and port. Leave CLASP_RELAY_URL empty. No separate relay hostname is needed.

**Unraid** Use a dedicated tunnel and route the public hostname to `http://127.0.0.1:3000` (the legacy loopback port 3100 also works). Review all routes before moving an existing tunnel. Stop the previous connector first. Set PUBLIC_BASE_URL to the external HTTPS origin and add TUNNEL_TOKEN as a masked variable. Docker administrators can still read environment variables. Never paste the token into logs or issue reports. Check connectivity in Cloudflare or run `node -e "fetch('http://127.0.0.1:24983/ready').then(r=>console.log(r.status))"` inside the container. A 200 means connected. Container health checks local services only. An invalid token can stop the container. To revert, clear the token and restore the LAN URL.

**Compose** The optional profile keeps the token in a separate container. Set the tunnel origin to `http://doot:3000` for the Compose profile. For an existing separate connector use the Unraid host and mapped port. Do not start two connectors with conflicting routes.

```sh
export PUBLIC_BASE_URL=https://games.example.org
export DOOT_DATA=/mnt/user/appdata/doot
export DOOT_TUNNEL_TOKEN_FILE=/absolute/private/path/to/token
docker compose -f docker/selfhost/compose.yaml --profile cloudflare up -d
```

The token file contains only the token and must be readable by the connector. Only the tunnel service mounts it. Omit the profile for local-only Compose. Never run Compose and the Unraid template against the same directory simultaneously. No tunnel is created by the Doot image. [Cloudflare token file](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/run-parameters/)

## Data and updates

Keep the entire mount private. It contains the database, session secret, uploads, private snapshots and temporary game blobs. Local images are public to anyone with their URL. Temporary blobs expire after 24 hours. Hourly SQLite snapshots expire after seven days. The snapshots do not include images and are on the same disk. Before upgrades, stop Doot and back up the entire mount separately. Replace the container using the same mount and URL. Restore the matching data backup when rolling back a schema change. Restarts end live rooms and pairings. Run a single replica. External media, optional integrations and some individual plugins can still need internet access.

## GitHub and Community Applications

Pushes to branches and PRs build and smoke-test the self-hosted image. Push and manual runs retain a downloadable Doot-Unraid-amd64 bundle for seven days. In stefanavesand/doot-games, pushes to feat/tv-mode-selfhost and main automatically publish the tested image to `ghcr.io/stefanavesand/doot-games:latest`. To republish from the default branch, run **Self-hosted image** with **publish** checked. GitHub supplies the registry token. The workflow tags the tested image with the commit SHA and latest. It does not deploy to Unraid. Make the GHCR package public and verify anonymous pulls before submission. The original upstream deployment job is restricted to its original repository.

For the public listing use a dedicated public templates repository, an OSI license, a real maintainer profile in root `ca_profile.xml`, and `templates/doot-games.xml`. Check the project and icon URLs, package visibility and support channel, test on Unraid, then run Validate and Scan and submit for review. [Unraid submission guide](https://ca.unraid.net/submit/help) · [XML reference](https://ca.unraid.net/submit/help/repository-xml) · [GHCR publishing](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images)
