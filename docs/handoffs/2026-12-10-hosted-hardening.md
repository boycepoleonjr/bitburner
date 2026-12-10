# 2026-12-10 hosted hardening (clean shutdown, read-only monitor token)
Spec: docs/specs/2026-12-10-hosted-hardening.md. Changed deploy/start.sh (TERM/INT trap: stop the Chromium loop, SIGTERM Chromium, wait
`BB_SHUTDOWN_GRACE` s (default 10), then SIGKILL; EXIT trap reaps children), .github/scripts/monitor.js (`reportToken`), monitor.yml and
docs/GITHUB.md (BB_READONLY_TOKEN). Tests: test/start-sh-shutdown.js (new), test/monitor.js. No in-game files, nothing to `bb push`.
Came from a read-only review of the Railway setup; findings not done here: nothing pinned (Docker tag, apt, live game URL; left to
Dependabot per AGENTS.md), `/rpc` token compare is `!==`, `body()` in server/index.js has no size limit or error handler, GUI_USER baked
in the image, some workflows use checkout/setup-node by tag instead of SHA.
Owner steps after merge: set Railway `RAILWAY_DEPLOYMENT_DRAINING_SECONDS=20`; add GitHub secret `BB_READONLY_TOKEN` and delete `BB_TOKEN`
(the Monitor does health-only checks until then). Verify on the first deploy after merge that the logs show "stop signal received" and the
game save is intact (healthz game:true, last backup age normal).
