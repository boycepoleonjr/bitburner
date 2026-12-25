# Local Docker server for the Steam game

## Goal

Run the bb server in Docker on the owner's Windows PC (6PRIME), next to the Steam game, now that the Railway
project is deleted. The game's Remote API connects to it on `localhost:12525`; it takes hourly save backups to a
host folder, and `npx bb` works against it. This is step 1 of the new local control system; a web UI comes next.

## Non-goals

- No Chromium, noVNC or Caddy: the game runs natively in Steam, not in the container.
- No watchdog restarts (they `pkill` Chromium) and no automatic check-ins or Discord yet: both stay off
  (`BB_WATCHDOG_MIN=0`, `BB_CHECKIN_AUTO=0`) until a later step.
- No changes to `server/` or `game/` code, the Railway `Dockerfile`, `deploy/start.sh` or `railway.toml`.
- No change to any game option. The owner sets the Remote API reconnection delay in the game.

## Acceptance criteria

1. `docker compose -f deploy/local/compose.yaml up -d --build` (with `BB_DATA_DIR` set) starts one container that
   stays healthy (`GET /healthz` returns 200).
2. The port is published on the loopback interface only: nothing else on the network can reach it.
3. The Steam game connects (`/api/status` shows `game: true`), and `rpc: true` once `agent/rpc.js` runs.
4. `POST /api/backup` writes a valid save (gzip, parses as `BitburnerSaveObject`) into `$BB_DATA_DIR/backups` on
   the host, and the hourly timer keeps doing so.
5. The token comes from `$BB_DATA_DIR/.bb-token` (mounted read-only), so it survives rebuilds and the host CLI can
   use the same value. It is never printed.
6. The container restarts with Docker (`restart: unless-stopped`).
7. `npm test` and `npm audit --audit-level=high` pass.

## Approach

- `deploy/local/Dockerfile`: `node:26-bookworm-slim` (same major as the Railway image and CI), `npm ci --omit=dev`,
  copies `server/`, `game/` and `AGENTS.md`, runs as the `node` user, `CMD node server/index.js`. Inside the container
  `BB_HOST=0.0.0.0`, because Docker forwards the published port to the container's interface; the loopback-only
  limit is set by the compose port mapping instead.
- `deploy/local/compose.yaml`: one service `bb`, port `127.0.0.1:12525:12525`, bind mounts
  `$BB_DATA_DIR/backups` -> `/data/backups`, `$BB_DATA_DIR/state` -> `/data/state` and
  `$BB_DATA_DIR/.bb-token` -> `/app/.bb-token:ro`. `BB_DATA_DIR` is required (compose fails without it), so data never
  lands inside a git worktree by accident.
- `test/local-docker.js`: guards that the port mapping stays on 127.0.0.1 and that the local image's Node major is
  tested by CI.
- `docs/STEAM.md`: how to start it, use the CLI, and set the reconnection delay.

## Risks

- The game's socket at `/` is unauthenticated. Publishing on 127.0.0.1 only keeps it local, as before; the test
  guards the mapping.
- Electron may resolve `localhost` to `::1` first. If the IPv4-only mapping fails to connect, publish on `[::1]` too.
- Backups only run while the game is connected; the game stops at the nightly shutdown, so there are gaps overnight.
- The game also keeps its own autosave in its IndexedDB; this adds versioned copies, it does not replace that.

## Test plan

- `npm ci`, `npm test`, `npm audit --audit-level=high`.
- Build and start the container; check `docker ps` health, `/healthz`, and that `0.0.0.0:12525` is not listening
  on the LAN address.
- With the Steam game running: `/api/status`, then `POST /api/backup`; gunzip the file on the host and check the
  `ctor`.
