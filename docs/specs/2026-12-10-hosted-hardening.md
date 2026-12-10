# Hosted hardening: clean shutdown and a least-privilege monitor token

## Goal
Two fixes from the 2026-12-10 review of the Railway setup.
1. A stop signal (deploy, restart, resize) must not corrupt the game save. `deploy/start.sh` runs as PID 1 under bash with no signal handler, so SIGTERM is ignored and Railway ends the container with SIGKILL while Chromium may be writing IndexedDB (the save lives in `/data/chrome`).
2. The Monitor workflow only calls `GET /api/report`, but held the full `BB_TOKEN` (can run code in the game via `/api/eval`, `/api/js`, `/api/write`). It should hold the read-only token.

## Non-goals
- No change to the image tag, apt packages or the game URL. AGENTS.md says Dependabot owns versions and we do not pin to avoid work; `bitburner-official.github.io` has no versioned URL to pin to.
- No change to the watchdog, check-ins or backups.

## Approach
- `start.sh`: `trap shutdown TERM INT`. The handler stops the Chromium restart loop, sends SIGTERM to Chromium, waits up to `BB_SHUTDOWN_GRACE` seconds (default 10) for it to exit, then SIGKILLs it and exits 0. An EXIT trap takes the other children down when the script ends for any reason. Paths come from `BB_APP_DIR` / `BB_DATA_DIR` (defaults: the script's parent dir and `/data`) so the script can be tested.
- Railway only waits as long as its draining time allows, so the service needs `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` of at least `BB_SHUTDOWN_GRACE` plus a few seconds (owner step, below).
- `monitor.js`: `reportToken(env)` prefers `BB_READONLY_TOKEN`, falls back to `BB_TOKEN` for manual runs. `monitor.yml` passes only `secrets.BB_READONLY_TOKEN`.

## Acceptance
- SIGTERM and SIGINT: Chromium gets SIGTERM and finishes, no restart, exit 0.
- Chromium ignoring SIGTERM is killed after the grace period.
- A core process dying still ends the script with exit 1 and leaves nothing running.
- The monitor workflow no longer references `secrets.BB_TOKEN`.

## Test plan
`test/start-sh-shutdown.js` runs the real script against stub binaries; `test/monitor.js` covers `reportToken` and the workflow wiring.

## Owner steps (dashboard)
1. Railway, service `game`, Variables: set `RAILWAY_DEPLOYMENT_DRAINING_SECONDS=20`. Confirm in Railway's docs that the value is honoured on your plan.
2. Read the read-only token (Railway variable `BB_READONLY_TOKEN` if set, otherwise `/data/state/readonly-token`), add it as GitHub repo secret `BB_READONLY_TOKEN`, then delete the old `BB_TOKEN` repo secret. Until it is added the Monitor only checks `/healthz`.

## Risks
Low. A very slow Chromium exit delays a redeploy by at most the grace period. If the monitor secret is missing, attention sync pauses until it is added.
